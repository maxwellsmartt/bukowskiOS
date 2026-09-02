// Porto Rico inventory import (September 2026).
//
// Reads the manifest produced by build-manifest.py and creates every asset
// through the app's own createAsset command, so events, scannable codes, the
// current-state row and the sync outbox all behave exactly as if each asset had
// been typed into the app by hand. Nothing is written with raw SQL.
//
// Idempotent: commandId is deterministic per source row
// (import-pr2609-<document>-<row>), so a re-run is absorbed by the command
// receipt check instead of creating a second copy. That is what makes a partial
// failure safe to resume rather than something that forces a wipe and reload.
//
// Dry run by default; set IMPORT_APPLY=1 to write.
//
// Build + run (esbuild bundles the app's TS modules; the output must live under
// apps/desktop so node resolution finds the native sqlite drivers; Electron is
// required because the DB key decrypts via safeStorage under the
// "bukowskiOS Safe Storage" keychain service):
//   node_modules/.pnpm/esbuild@*/node_modules/esbuild/bin/esbuild \
//     scripts/import-porto-rico-2026-09/import.ts --bundle --platform=node \
//     --format=cjs --outfile=apps/desktop/tmp-import.cjs --external:electron \
//     --external:better-sqlite3 --external:better-sqlite3-multiple-ciphers \
//     --external:keytar --tsconfig=apps/desktop/tsconfig.json \
//     --define:import.meta.url=__IMPORT_META_URL__ \
//     --banner:js="const __IMPORT_META_URL__ = require('url').pathToFileURL(__filename).href;"
//   IMPORT_APPLY=1 apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron apps/desktop/tmp-import.cjs
import { readFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

type ManifestAsset = {
  sourceKey: string;
  document: string;
  sourceRow: number;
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

type Manifest = {
  workspaceId: string;
  sourceUnits: number;
  assets: ManifestAsset[];
};

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const MANIFEST_PATH = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08/import-manifest.json`;
const DRY_RUN = process.env.IMPORT_APPLY !== "1";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

const main = async () => {
  const key = await createLocalDatabaseKeyStore().getKey();
  if (!key) {
    console.error("NO_KEY: aborting, never generate a fresh key here.");
    app.exit(2);
    return;
  }

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as Manifest;

  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  db.exec("PRAGMA busy_timeout = 10000;");
  db.exec("PRAGMA foreign_keys = ON;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION (no escribe nada) =====" : "===== IMPORTANDO ====="}`);
  console.log(`manifiesto : ${manifest.assets.length} activos desde ${manifest.sourceUnits} filas fuente`);
  console.log(`workspace  : ${manifest.workspaceId}`);
  console.log(`activos antes: ${count("SELECT COUNT(*) n FROM assets")}`);

  // Fail before writing anything rather than half-way through: every category
  // must exist in this workspace, and no code may already be taken.
  const problems: string[] = [];
  const categoryIds = new Set(
    (
      db
        .prepare("SELECT id FROM asset_categories WHERE workspace_id = ?")
        .all(manifest.workspaceId) as Array<{ id: string }>
    ).map((row) => row.id),
  );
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
  }

  if (problems.length) {
    console.log(`\nBLOQUEADO — ${problems.length} problema(s) antes de escribir:`);
    for (const problem of problems.slice(0, 40)) console.log(`   ${problem}`);
    db.close();
    app.exit(1);
    return;
  }
  console.log("validacion previa: OK (categorias existen, codigos libres, sin repetidos)");

  if (DRY_RUN) {
    const provisional = manifest.assets.filter((a) => a.isProvisionalCode).length;
    const review = manifest.assets.filter((a) => a.conditionStatus === "Review").length;
    console.log(`\nSe crearian ${manifest.assets.length} activos:`);
    console.log(`   codigo provisional TMP- : ${provisional}`);
    console.log(`   condicion Review        : ${review}`);
    console.log(`   limpios                 : ${manifest.assets.filter((a) => a.pending.length === 0).length}`);
    console.log("\n(previsualizacion: no se escribio nada. IMPORT_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let created = 0;
  let repeated = 0;
  const failures: string[] = [];

  for (const asset of manifest.assets) {
    try {
      const result = assets.createAsset({
        commandId: `import-pr2609-${asset.sourceKey}`,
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
      if (result.repeated) repeated += 1;
      else created += 1;
      if ((created + repeated) % 50 === 0) {
        console.log(`   ... ${created + repeated}/${manifest.assets.length}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${asset.internalCode} (${asset.document}#${asset.sourceRow}): ${message}`);
    }
  }

  console.log(`\nRESUMEN`);
  console.log(`   creados      : ${created}`);
  console.log(`   ya existian  : ${repeated}`);
  console.log(`   fallidos     : ${failures.length}`);
  for (const failure of failures.slice(0, 30)) console.log(`      ${failure}`);
  console.log(`\nactivos despues       : ${count("SELECT COUNT(*) n FROM assets")}`);
  console.log(`asset_current_state   : ${count("SELECT COUNT(*) n FROM asset_current_state")}`);
  console.log(`scannable_codes       : ${count("SELECT COUNT(*) n FROM scannable_codes")}`);

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("IMPORT_FAILED:", error);
  app.exit(1);
});
