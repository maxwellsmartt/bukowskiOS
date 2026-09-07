// Creates the Porto Rico project and issues one packing slip per work module.
//
// This is an operational act, not a report: issuing a slip checks the equipment
// out, sets custody to checked_out and assigns it to the project. Ernesto asked
// for it deliberately, knowing the whole inventory ends up dispatched.
//
// One slip per module, matching how the technicians keep their documents and
// the departments that already exist in the workspace:
//
//   VTR            -> Daniel de la Cruz
//   Data Management -> Jorge Messina
//   DIT            -> Jorge Pérez
//
// Every asset must land on exactly one slip. The mapping comes from the import
// manifest (which records the document each asset came from), plus explicit
// entries for the equipment loaded later from the packing sheet. If any asset
// is unaccounted for, the script refuses rather than silently leaving it behind.
//
// Dry run by default; set SLIPS_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-slips.cjs
import { readFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createPackingMutationService } from "../../apps/desktop/electron/main/services/data/packingMutationService";
import { createProjectMutationService } from "../../apps/desktop/electron/main/services/data/projectMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const MANIFEST_PATH = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08/import-manifest.json`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const DRY_RUN = process.env.SLIPS_APPLY !== "1";

const PROJECT = { code: "PTRC", name: "Porto Rico" };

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

// Assets loaded after the main import, which the manifest does not cover.
// The DIT modules go with DIT; everything else came off the VTR packing sheet.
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

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as {
    assets: Array<{ internalCode: string; document: string }>;
  };
  const moduleByCode = new Map<string, ModuleKey>();
  for (const asset of manifest.assets) {
    moduleByCode.set(asset.internalCode, asset.document as ModuleKey);
  }
  for (const [code, moduleKey] of Object.entries(EXTRA_ASSIGNMENTS)) {
    moduleByCode.set(code, moduleKey);
  }

  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  db.exec("PRAGMA busy_timeout = 15000;");
  db.exec("PRAGMA foreign_keys = ON;");
  const projects = createProjectMutationService(db as unknown as NodeDatabaseSync);
  const packing = createPackingMutationService(db as unknown as NodeDatabaseSync);

  const assets = db
    .prepare(
      `SELECT a.id, a.internal_code, a.name, s.custody_status
       FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
       WHERE a.workspace_id = ? ORDER BY a.internal_code`,
    )
    .all(WORKSPACE_ID) as Array<{ id: string; internal_code: string; name: string; custody_status: string }>;

  const buckets = new Map<ModuleKey, Array<{ id: string; internal_code: string }>>(
    MODULES.map((module) => [module.key, []]),
  );
  const orphans: string[] = [];
  const alreadyOut: string[] = [];
  for (const asset of assets) {
    if (asset.custody_status !== "available") {
      alreadyOut.push(`${asset.internal_code} (${asset.custody_status})`);
    }
    const moduleKey = moduleByCode.get(asset.internal_code);
    if (!moduleKey) {
      orphans.push(`${asset.internal_code} · ${asset.name}`);
      continue;
    }
    buckets.get(moduleKey)!.push({ id: asset.id, internal_code: asset.internal_code });
  }

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);
  console.log(`equipos en el workspace: ${assets.length}`);
  for (const module of MODULES) {
    const bucket = buckets.get(module.key)!;
    console.log(
      `  ${module.key.padEnd(6)} ${module.departmentName.padEnd(18)} ${String(bucket.length).padStart(3)} equipos · ${module.responsibleName}`,
    );
  }

  if (orphans.length) {
    console.log(`\nBLOQUEADO — ${orphans.length} equipo(s) sin modulo asignado:`);
    for (const orphan of orphans.slice(0, 20)) console.log(`   ${orphan}`);
    db.close();
    app.exit(1);
    return;
  }
  if (alreadyOut.length) {
    console.log(`\nBLOQUEADO — ${alreadyOut.length} equipo(s) ya no estan disponibles:`);
    for (const item of alreadyOut.slice(0, 20)) console.log(`   ${item}`);
    db.close();
    app.exit(1);
    return;
  }
  console.log("\nvalidacion previa: OK (todos asignados a un modulo y disponibles)");

  const existingProject = db
    .prepare("SELECT id, name FROM projects WHERE workspace_id = ? AND code = ? LIMIT 1")
    .get(WORKSPACE_ID, PROJECT.code) as { id: string; name: string } | undefined;

  if (DRY_RUN) {
    console.log(`\nproyecto: ${existingProject ? `ya existe (${existingProject.id})` : `se creara ${PROJECT.code} · ${PROJECT.name}`}`);
    console.log("se emitirian 3 packing slips. OJO: esto da salida al equipo (custodia checked_out).");
    console.log("\n(previsualizacion: no se escribio nada. SLIPS_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let projectId = existingProject?.id;
  if (!projectId) {
    const created = projects.createProject({
      workspaceId: WORKSPACE_ID,
      code: PROJECT.code,
      name: PROJECT.name,
      actorType: "agent",
      sourceChannel: "desktop",
    } as Parameters<typeof projects.createProject>[0]);
    projectId = (created as { projectId?: string; id?: string }).projectId ?? (created as { id: string }).id;
    console.log(`\nproyecto creado: ${PROJECT.code} · ${PROJECT.name} (${projectId})`);
  } else {
    console.log(`\nproyecto existente: ${PROJECT.code} (${projectId})`);
  }

  const failures: string[] = [];
  for (const module of MODULES) {
    const bucket = buckets.get(module.key)!;
    if (!bucket.length) continue;
    try {
      const result = packing.createPackingSlip({
        commandId: `pr2609-slip-${module.key.toLowerCase()}`,
        workspaceId: WORKSPACE_ID,
        assetIds: bucket.map((asset) => asset.id),
        projectId: projectId!,
        departmentId: module.departmentId,
        responsibleUserId: module.responsibleUserId,
        notes: `Modulo ${module.departmentName} — carga inicial del inventario Porto Rico segun los documentos de los tecnicos.`,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      console.log(
        `  ${module.key.padEnd(6)} slip ${result.slipNumber} · ${result.processedAssetIds.length} equipos · ${module.responsibleName}`,
      );
    } catch (error) {
      failures.push(`${module.key}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\nfallidos: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);

  const custody = db
    .prepare(
      `SELECT s.custody_status, COUNT(*) n FROM asset_current_state s
       JOIN assets a ON a.id = s.asset_id WHERE a.workspace_id = ? GROUP BY s.custody_status`,
    )
    .all(WORKSPACE_ID) as Array<{ custody_status: string; n: number }>;
  console.log("\ncustodia resultante:");
  for (const row of custody) console.log(`  ${row.custody_status}: ${row.n}`);

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("SLIPS_FAILED:", error);
  app.exit(1);
});
