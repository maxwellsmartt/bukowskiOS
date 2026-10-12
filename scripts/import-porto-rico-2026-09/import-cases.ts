// Loads the equipment hiding inside the cases, then builds the cases as kits.
//
// Two stages, in order, because the kits reference the assets:
//
//   1. 40 accessory rows that are really equipment — a branded device with a
//      factory serial. They enter with a provisional TMP- code and a pending
//      serial, which is exactly what they are: equipment missing the data it
//      should have.
//   2. 57 kits, one per case that holds more than one thing. Members are the
//      coded equipment plus the assets from stage 1; the consumables — cables,
//      thumbscrews, bags, sun hoods — go in the kit description, which is what
//      the packing slip prints under the case header.
//
// The slips must be reissued afterwards: a slip item records the kit it came
// from at the moment it was issued, so slips created before the kits exist
// carry no grouping.
//
// Dry run by default; set CASES_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-cases.cjs
import { readFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { createCatalogMutationService } from "../../apps/desktop/electron/main/services/data/catalogMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

type EquipmentRow = {
  sourceKey: string;
  case: string;
  name: string;
  internalCode: string;
  categoryCode: string;
  categoryId: string;
  conditionStatus: string;
  ownershipType: string;
  totalQuantity: number;
  defaultLocationId: string;
  pending: string[];
  notes: string;
};

type CaseRow = {
  code: string;
  name: string;
  sourceCase: string;
  memberCodes: string[];
  description: string;
  contentCount: number;
};

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const INTAKE = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const DRY_RUN = process.env.CASES_APPLY !== "1";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

const main = async () => {
  const key = await createLocalDatabaseKeyStore().getKey();
  if (!key) {
    console.error("NO_KEY");
    app.exit(2);
    return;
  }

  const equipment = (JSON.parse(readFileSync(`${INTAKE}/case-equipment-manifest.json`, "utf8")) as { assets: EquipmentRow[] }).assets;
  const cases = (JSON.parse(readFileSync(`${INTAKE}/cases-manifest.json`, "utf8")) as { cases: CaseRow[] }).cases;

  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  db.exec("PRAGMA busy_timeout = 20000;");
  db.exec("PRAGMA foreign_keys = ON;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);
  const catalog = createCatalogMutationService(db as unknown as NodeDatabaseSync);
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);
  console.log(`equipos a crear: ${equipment.length} · cases a crear: ${cases.length}`);
  console.log(`activos antes: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${WORKSPACE_ID}'`)} · kits antes: ${count("SELECT COUNT(*) n FROM kits")}`);

  // Refuse before writing: codes free, categories real, members resolvable.
  const problems: string[] = [];
  const categoryIds = new Set(
    (db.prepare("SELECT id FROM asset_categories WHERE workspace_id = ?").all(WORKSPACE_ID) as Array<{ id: string }>).map((row) => row.id),
  );
  const seenCodes = new Set<string>();
  for (const row of equipment) {
    if (!categoryIds.has(row.categoryId)) problems.push(`${row.internalCode}: categoria ${row.categoryCode} no existe`);
    if (seenCodes.has(row.internalCode)) problems.push(`${row.internalCode}: repetido en el manifiesto`);
    seenCodes.add(row.internalCode);
    const taken = db
      .prepare("SELECT id FROM assets WHERE workspace_id = ? AND internal_code = ? LIMIT 1")
      .get(WORKSPACE_ID, row.internalCode) as { id: string } | undefined;
    if (taken) problems.push(`${row.internalCode}: ya existe en la base`);
  }

  const liveCodes = new Set(
    (db.prepare("SELECT internal_code FROM assets WHERE workspace_id = ?").all(WORKSPACE_ID) as Array<{ internal_code: string }>)
      .map((row) => row.internal_code),
  );
  const seenCaseCodes = new Set<string>();
  for (const row of cases) {
    if (seenCaseCodes.has(row.code)) problems.push(`${row.code}: case repetido en el manifiesto`);
    seenCaseCodes.add(row.code);
    const taken = db
      .prepare("SELECT id FROM kits WHERE workspace_id = ? AND code = ? LIMIT 1")
      .get(WORKSPACE_ID, row.code) as { id: string } | undefined;
    if (taken) problems.push(`${row.code}: el kit ya existe`);
    for (const member of row.memberCodes) {
      if (!liveCodes.has(member) && !seenCodes.has(member)) {
        problems.push(`${row.code}: el miembro ${member} no existe ni se va a crear`);
      }
    }
  }

  if (problems.length) {
    console.log(`\nBLOQUEADO — ${problems.length} problema(s):`);
    for (const problem of problems.slice(0, 30)) console.log(`   ${problem}`);
    db.close();
    app.exit(1);
    return;
  }
  console.log("validacion previa: OK (codigos libres, categorias reales, miembros resolubles)");

  if (DRY_RUN) {
    console.log("\nprimeros cases:");
    for (const row of cases.slice(0, 8)) {
      console.log(`  ${row.code.padEnd(13)} ${row.name.slice(0, 40).padEnd(40)} ${row.memberCodes.length} equipo(s)`);
      if (row.description) console.log(`      ${row.description.slice(0, 110)}`);
    }
    console.log("\n(previsualizacion: no se escribio nada. CASES_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  const failures: string[] = [];
  let createdAssets = 0;
  for (const row of equipment) {
    try {
      assets.createAsset({
        commandId: `pr2609-case-eq-${row.sourceKey}`,
        workspaceId: WORKSPACE_ID,
        name: row.name,
        internalCode: row.internalCode,
        categoryId: row.categoryId,
        defaultLocationId: row.defaultLocationId,
        conditionStatus: row.conditionStatus,
        notes: row.notes,
        ownershipType: row.ownershipType,
        totalQuantity: row.totalQuantity,
        isActive: true,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      createdAssets += 1;
    } catch (error) {
      failures.push(`activo ${row.internalCode}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(`\nequipos creados: ${createdAssets} · fallidos: ${failures.length}`);

  if (failures.length) {
    console.log("ABORTADO antes de crear los cases:");
    for (const failure of failures.slice(0, 20)) console.log(`   ${failure}`);
    db.close();
    app.exit(1);
    return;
  }

  const idByCode = new Map(
    (db.prepare("SELECT id, internal_code FROM assets WHERE workspace_id = ?").all(WORKSPACE_ID) as Array<{ id: string; internal_code: string }>)
      .map((row) => [row.internal_code, row.id] as const),
  );

  let createdCases = 0;
  for (const row of cases) {
    try {
      catalog.createEntity({
        entityType: "kit",
        workspaceId: WORKSPACE_ID,
        code: row.code,
        name: row.name,
        description: row.description || undefined,
        notes: `Reconstruido desde el case ${row.sourceCase} del inventario del VTR.`,
        assetIds: row.memberCodes.map((code) => idByCode.get(code)).filter((id): id is string => Boolean(id)),
      } as Parameters<typeof catalog.createEntity>[0]);
      createdCases += 1;
    } catch (error) {
      failures.push(`case ${row.code}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`cases creados: ${createdCases} · fallidos: ${failures.length}`);
  for (const failure of failures.slice(0, 20)) console.log(`   ${failure}`);
  console.log(`\nactivos despues: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${WORKSPACE_ID}'`)}`);
  console.log(`kits: ${count("SELECT COUNT(*) n FROM kits")} · miembros: ${count("SELECT COUNT(*) n FROM kit_assets")}`);

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("CASES_FAILED:", error);
  app.exit(1);
});
