// Imports the equipment the first pass missed (see build-missing-manifest.py).
//
// Same shape as import.ts: it refuses before writing anything if a category is
// unknown, a code is repeated in the manifest, or a code is already taken — a
// half-applied inventory correction is worse than none. Each asset goes through
// the app's createAsset so it gets its event, its scannable code and its outbox
// row like any other.
//
// Dry run by default; set MISSING_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-missing.cjs
import { readFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

type ManifestAsset = {
  sourceKey: string;
  document: string;
  name: string;
  internalCode: string;
  isProvisionalCode: boolean;
  categoryCode: string;
  categoryId: string;
  brand: string;
  model: string;
  serialNumber: string;
  conditionStatus: string;
  ownershipType: string;
  totalQuantity: number;
  defaultLocationId: string;
  pending: string[];
  notes: string;
};

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const MANIFEST_PATH = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08/missing-assets-manifest.json`;
const DRY_RUN = process.env.MISSING_APPLY !== "1";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

const main = async () => {
  const key = await createLocalDatabaseKeyStore().getKey();
  if (!key) {
    console.error("NO_KEY");
    app.exit(2);
    return;
  }

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as {
    workspaceId: string;
    assets: ManifestAsset[];
  };

  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  db.exec("PRAGMA busy_timeout = 15000;");
  db.exec("PRAGMA foreign_keys = ON;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== IMPORTANDO ====="}`);
  console.log(`manifiesto: ${manifest.assets.length} equipos`);
  console.log(`activos antes: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${manifest.workspaceId}'`)}`);

  const categoryIds = new Set(
    (
      db
        .prepare("SELECT id FROM asset_categories WHERE workspace_id = ?")
        .all(manifest.workspaceId) as Array<{ id: string }>
    ).map((row) => row.id),
  );
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const asset of manifest.assets) {
    if (!categoryIds.has(asset.categoryId)) {
      problems.push(`${asset.internalCode}: categoria ${asset.categoryCode} no existe en el workspace`);
    }
    if (seen.has(asset.internalCode)) {
      problems.push(`${asset.internalCode}: repetido dentro del manifiesto`);
    }
    seen.add(asset.internalCode);
    const taken = db
      .prepare("SELECT id FROM assets WHERE workspace_id = ? AND internal_code = ? LIMIT 1")
      .get(manifest.workspaceId, asset.internalCode) as { id: string } | undefined;
    if (taken) {
      problems.push(`${asset.internalCode}: ya existe en la base (${taken.id})`);
    }
    if (asset.serialNumber) {
      const sameSerial = db
        .prepare("SELECT internal_code FROM assets WHERE workspace_id = ? AND serial_number = ? LIMIT 1")
        .get(manifest.workspaceId, asset.serialNumber) as { internal_code: string } | undefined;
      if (sameSerial) {
        problems.push(`${asset.internalCode}: el serial ${asset.serialNumber} ya lo tiene ${sameSerial.internal_code}`);
      }
    }
  }

  if (problems.length) {
    console.log(`\nBLOQUEADO — ${problems.length} problema(s) antes de escribir:`);
    for (const problem of problems.slice(0, 40)) console.log(`   ${problem}`);
    db.close();
    app.exit(1);
    return;
  }
  console.log("validacion previa: OK (categorias existen, codigos y seriales libres)");

  if (DRY_RUN) {
    for (const asset of manifest.assets) {
      console.log(
        `  ${asset.internalCode.padEnd(14)} ${asset.name.slice(0, 40).padEnd(40)} ${asset.categoryCode.padEnd(6)} ${asset.conditionStatus}`,
      );
    }
    console.log("\n(previsualizacion: no se escribio nada. MISSING_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let created = 0;
  const failures: string[] = [];
  for (const asset of manifest.assets) {
    try {
      assets.createAsset({
        commandId: `import-pr2609-missing-${asset.sourceKey}`,
        workspaceId: manifest.workspaceId,
        name: asset.name,
        internalCode: asset.internalCode,
        categoryId: asset.categoryId,
        brand: asset.brand || undefined,
        model: asset.model || undefined,
        serialNumber: asset.serialNumber || undefined,
        defaultLocationId: asset.defaultLocationId,
        conditionStatus: asset.conditionStatus,
        notes: asset.notes || undefined,
        ownershipType: asset.ownershipType,
        totalQuantity: asset.totalQuantity,
        isActive: true,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      created += 1;
    } catch (error) {
      failures.push(`${asset.internalCode}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\ncreados: ${created} · fallidos: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);
  console.log(`activos despues: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${manifest.workspaceId}'`)}`);

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("MISSING_IMPORT_FAILED:", error);
  app.exit(1);
});
