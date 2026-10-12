// Closes the three Porto Rico packing slips and reissues them with the full
// inventory.
//
// The slips were issued when the inventory held 334 assets. The 37 recovered
// afterwards were left off them, and a packing slip cannot be amended: the
// packing surface only offers create and returnItems. So the way to get one
// correct document per module is to return everything — which closes the slip —
// and issue it again complete.
//
// Returning deliberately passes no conditionIn: the service falls back to the
// condition recorded when each item went out, which was verified to match every
// asset's current condition. Passing one would flatten the Review markings.
//
// Nothing physically moved in either direction; both the checkout and this
// return are paper acts on equipment sitting in the warehouse.
//
// Dry run by default; set REISSUE_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-reissue.cjs
import { readFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createPackingMutationService } from "../../apps/desktop/electron/main/services/data/packingMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const INTAKE = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const PROJECT_CODE = "PTRC";
const DRY_RUN = process.env.REISSUE_APPLY !== "1";
/** Identifies this reissue round; change it for every new one. */
const REISSUE_ROUND = process.env.REISSUE_ROUND ?? "pr2610-cases";

const MODULES = [
  {
    key: "VTR",
    departmentId: "department-vtr-mohesg2r",
    departmentName: "VTR",
    responsibleUserId: "user-daniel-de-la-cruz-0zmt6n",
    responsibleName: "Daniel de la Cruz",
  },
  {
    key: "DATA",
    departmentId: "department-dat-molgycrj-5",
    departmentName: "Data Management",
    responsibleUserId: "user-jorge-messina-zpkoe3",
    responsibleName: "Jorge Messina",
  },
  {
    key: "DIT",
    departmentId: "department-dit-molgycrj-3",
    departmentName: "DIT",
    responsibleUserId: "user-jorge-perez-bo7j6t",
    responsibleName: "Jorge Pérez",
  },
] as const;

type ModuleKey = (typeof MODULES)[number]["key"];

// Assets loaded outside the two manifests, or whose code changed afterwards.
const EXTRA_ASSIGNMENTS: Record<string, ModuleKey> = {
  "1333": "VTR", "1335": "VTR", "1336": "VTR", "1337": "VTR", "1338": "VTR",
  "20165": "VTR", "1393": "VTR", "20141": "VTR", "20151": "VTR",
  "1481": "VTR", "1875": "VTR", "1876": "VTR", "2437": "VTR", "1342": "VTR",
  "1900": "VTR",
  // Recovered from TMP-VTR-056 when the 1891 dispute was settled.
  "1891": "VTR",
  "1407": "DIT",
  "1408": "DIT",
};

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

const main = async () => {
  const key = await createLocalDatabaseKeyStore().getKey();
  if (!key) {
    console.error("NO_KEY");
    app.exit(2);
    return;
  }

  const readManifest = (file: string) =>
    (JSON.parse(readFileSync(`${INTAKE}/${file}`, "utf8")) as { assets: Array<{ internalCode: string; document: string }> })
      .assets;

  const moduleByCode = new Map<string, ModuleKey>();
  for (const asset of [...readManifest("import-manifest.json"), ...readManifest("missing-assets-manifest.json")]) {
    moduleByCode.set(asset.internalCode, asset.document as ModuleKey);
  }
  // The equipment recovered from inside the cases is all VTR.
  for (const asset of (JSON.parse(readFileSync(`${INTAKE}/case-equipment-manifest.json`, "utf8")) as {
    assets: Array<{ internalCode: string }>;
  }).assets) {
    moduleByCode.set(asset.internalCode, "VTR");
  }
  for (const [code, moduleKey] of Object.entries(EXTRA_ASSIGNMENTS)) {
    moduleByCode.set(code, moduleKey);
  }

  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  db.exec("PRAGMA busy_timeout = 15000;");
  db.exec("PRAGMA foreign_keys = ON;");
  const packing = createPackingMutationService(db as unknown as NodeDatabaseSync);

  const project = db
    .prepare("SELECT id FROM projects WHERE workspace_id = ? AND code = ? LIMIT 1")
    .get(WORKSPACE_ID, PROJECT_CODE) as { id: string } | undefined;
  if (!project) {
    console.error(`Proyecto ${PROJECT_CODE} no encontrado.`);
    db.close();
    app.exit(1);
    return;
  }

  const openSlips = db
    .prepare(
      `SELECT id, status FROM packing_slips
       WHERE workspace_id = ? AND project_id = ? AND status != 'Closed'
       ORDER BY id`,
    )
    .all(WORKSPACE_ID, project.id) as Array<{ id: string; status: string }>;

  const assets = db
    .prepare(
      `SELECT a.id, a.internal_code, a.name, s.custody_status
       FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
       WHERE a.workspace_id = ? ORDER BY a.internal_code`,
    )
    .all(WORKSPACE_ID) as Array<{ id: string; internal_code: string; name: string; custody_status: string }>;

  const buckets = new Map<ModuleKey, string[]>(MODULES.map((module) => [module.key, []]));
  const orphans: string[] = [];
  for (const asset of assets) {
    const moduleKey = moduleByCode.get(asset.internal_code);
    if (!moduleKey) {
      orphans.push(`${asset.internal_code} · ${asset.name}`);
      continue;
    }
    buckets.get(moduleKey)!.push(asset.id);
  }

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== REEMITIENDO ====="}`);
  console.log(`equipos en el workspace: ${assets.length}`);
  console.log(`slips abiertos a cerrar: ${openSlips.map((slip) => `${slip.id} (${slip.status})`).join(", ") || "ninguno"}`);
  for (const module of MODULES) {
    console.log(`  ${module.key.padEnd(6)} ${module.departmentName.padEnd(18)} ${String(buckets.get(module.key)!.length).padStart(3)} equipos · ${module.responsibleName}`);
  }

  if (orphans.length) {
    console.log(`\nBLOQUEADO — ${orphans.length} equipo(s) sin modulo asignado:`);
    for (const orphan of orphans.slice(0, 20)) console.log(`   ${orphan}`);
    db.close();
    app.exit(1);
    return;
  }
  // A kit only groups on the slip when every one of its members is on that same
  // slip; a case split across two departments would silently lose its grouping
  // and, worse, be refused as kit-protected.
  const splitKits: string[] = [];
  for (const kit of db
    .prepare(
      `SELECT k.code, k.name, GROUP_CONCAT(a.internal_code) AS members
       FROM kits k JOIN kit_assets ka ON ka.kit_id = k.id JOIN assets a ON a.id = ka.asset_id
       WHERE k.workspace_id = ? GROUP BY k.id`,
    )
    .all(WORKSPACE_ID) as Array<{ code: string; name: string; members: string }>) {
    const modules = new Set((kit.members ?? "").split(",").map((code) => moduleByCode.get(code.trim())));
    if (modules.size > 1) splitKits.push(`${kit.code} (${[...modules].join(", ")})`);
  }
  if (splitKits.length) {
    console.log(`\nBLOQUEADO — ${splitKits.length} case(s) repartidos entre departamentos:`);
    for (const kit of splitKits) console.log(`   ${kit}`);
    db.close();
    app.exit(1);
    return;
  }
  console.log(`validacion previa: OK (todos con modulo; ${
    (db.prepare("SELECT COUNT(*) n FROM kits WHERE workspace_id = ?").get(WORKSPACE_ID) as { n: number }).n
  } cases, ninguno partido entre departamentos)`);

  if (DRY_RUN) {
    console.log("\n(previsualizacion: no se escribio nada. REISSUE_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  const failures: string[] = [];

  for (const slip of openSlips) {
    try {
      // No assetIds and no conditionIn: return everything, and let each item
      // keep the condition it left with.
      const result = packing.returnPackingSlipItems({
        commandId: `pr2609-close-${slip.id}`,
        workspaceId: WORKSPACE_ID,
        packingSlipId: slip.id,
        notes: "Cerrado para reemitir el slip con el inventario completo.",
        actorType: "agent",
        sourceChannel: "desktop",
      });
      console.log(`  cerrado ${slip.id}: ${result.processedAssetIds.length} equipos devueltos · estado ${result.slipStatus}`);
    } catch (error) {
      failures.push(`cerrar ${slip.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (failures.length) {
    console.log(`\nABORTADO al cerrar:`);
    for (const failure of failures) console.log(`   ${failure}`);
    db.close();
    app.exit(1);
    return;
  }

  const stillOut = db
    .prepare(
      `SELECT COUNT(*) n FROM asset_current_state s JOIN assets a ON a.id = s.asset_id
       WHERE a.workspace_id = ? AND s.custody_status != 'available'`,
    )
    .get(WORKSPACE_ID) as { n: number };
  if (stillOut.n > 0) {
    console.log(`\nABORTADO: ${stillOut.n} equipo(s) siguen fuera despues de cerrar los slips.`);
    db.close();
    app.exit(1);
    return;
  }
  console.log("todos los equipos volvieron a 'available'");

  for (const module of MODULES) {
    const bucket = buckets.get(module.key)!;
    if (!bucket.length) continue;
    try {
      const result = packing.createPackingSlip({
        // Bumped per reissue round: createPackingSlip is idempotent by commandId,
        // so reusing an earlier one returns the old receipt and silently creates
        // nothing — which is exactly what happened on the cases round.
        commandId: `${REISSUE_ROUND}-${module.key.toLowerCase()}`,
        workspaceId: WORKSPACE_ID,
        assetIds: bucket,
        projectId: project.id,
        departmentId: module.departmentId,
        responsibleUserId: module.responsibleUserId,
        notes: `Modulo ${module.departmentName} — inventario Porto Rico completo (reemitido tras recuperar los equipos que faltaban).`,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      console.log(`  ${module.key.padEnd(6)} slip ${result.slipNumber} · ${result.processedAssetIds.length} equipos · ${module.responsibleName}`);
    } catch (error) {
      failures.push(`${module.key}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\nfallidos: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);

  for (const row of db
    .prepare(
      `SELECT s.custody_status, COUNT(*) n FROM asset_current_state s
       JOIN assets a ON a.id = s.asset_id WHERE a.workspace_id = ? GROUP BY s.custody_status`,
    )
    .all(WORKSPACE_ID) as Array<{ custody_status: string; n: number }>) {
    console.log(`custodia ${row.custody_status}: ${row.n}`);
  }
  for (const row of db
    .prepare(
      `SELECT s.condition_status, COUNT(*) n FROM asset_current_state s
       JOIN assets a ON a.id = s.asset_id WHERE a.workspace_id = ? GROUP BY s.condition_status`,
    )
    .all(WORKSPACE_ID) as Array<{ condition_status: string; n: number }>) {
    console.log(`condicion ${row.condition_status}: ${row.n}`);
  }

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("REISSUE_FAILED:", error);
  app.exit(1);
});
