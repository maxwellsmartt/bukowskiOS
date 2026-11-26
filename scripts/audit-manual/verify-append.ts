// End-to-end check of the day-12 case against the real database: a rental shows
// up mid-project, joins the slip the crew already has, and the printed PDF says
// when it arrived.
//
// This is the scenario that had no correct move before. Run it against the real
// Porto Rico slips (the data is a frozen case study, see
// .intake/caso-estudio-porto-rico/RESUMEN.md).
//
// Build + run: same esbuild + Electron recipe, --outfile=apps/desktop/tmp-verify-append.cjs
import { writeFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { createDocumentGenerationService } from "../../apps/desktop/electron/main/services/data/documentGenerationService";
import { createFoundationReadService } from "../../apps/desktop/electron/main/services/data/foundationReadService";
import { createPackingMutationService } from "../../apps/desktop/electron/main/services/data/packingMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const OUT = `${process.env.HOME}/Desktop/packing-slips-porto-rico`;
const STAMP = Date.now().toString(36);

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

const main = async () => {
  const key = await createLocalDatabaseKeyStore().getKey();
  if (!key) {
    console.error("NO_KEY");
    app.exit(2);
    return;
  }
  const db = new DatabaseSync(`${USER_DATA}/bukowski-foundation.sqlite`, {
    cipher: { key, profile: "sqlcipher-legacy4" },
  });
  db.exec("PRAGMA busy_timeout = 20000;");

  const columns = (db.prepare("PRAGMA table_info(packing_slip_items)").all() as Array<{ name: string }>).map((r) => r.name);
  if (!columns.includes("added_at")) {
    console.log("\nLa migración 0031 no corrió todavía. Arranca el app una vez y repite.");
    db.close();
    app.exit(3);
    return;
  }

  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);
  const packing = createPackingMutationService(db as unknown as NodeDatabaseSync);
  const reads = createFoundationReadService(db as unknown as NodeDatabaseSync);
  const documents = createDocumentGenerationService();

  const slip = db
    .prepare(
      `SELECT ps.id, ps.project_id, COALESCE(d.name,'-') dept,
              (SELECT COUNT(*) FROM packing_slip_items WHERE packing_slip_id = ps.id) n
         FROM packing_slips ps LEFT JOIN departments d ON d.id = ps.department_id
        WHERE ps.workspace_id = ? AND ps.status != 'Closed'
        ORDER BY n DESC LIMIT 1`,
    )
    .get(WORKSPACE_ID) as { id: string; project_id: string; dept: string; n: number } | undefined;

  if (!slip) {
    console.log("\nNo hay ningún packing slip abierto para probar.");
    db.close();
    app.exit(1);
    return;
  }

  console.log(`\n═══ el caso del día 12 ═══`);
  console.log(`  slip destino      ${slip.id} · ${slip.dept} · ${slip.n} items`);

  const category = db
    .prepare("SELECT id FROM asset_categories WHERE workspace_id = ? AND code = 'MON' LIMIT 1")
    .get(WORKSPACE_ID) as { id: string } | undefined;
  const location = db
    .prepare("SELECT id FROM locations WHERE workspace_id = ? LIMIT 1")
    .get(WORKSPACE_ID) as { id: string } | undefined;

  const rentalCode = `RENT-TEST-${STAMP.toUpperCase()}`;
  assets.createAsset({
    commandId: `verify-append-asset-${STAMP}`,
    workspaceId: WORKSPACE_ID,
    name: "FLANDERS SCIENTIFIC DM240",
    internalCode: rentalCode,
    categoryId: category!.id,
    defaultLocationId: location!.id,
    conditionStatus: "Good",
    ownershipType: "rented",
    totalQuantity: 1,
    notes: "Renta que llega a mitad del proyecto. Creado por verify-append.",
    isActive: true,
    actorType: "agent",
    sourceChannel: "desktop",
  });
  const rental = db
    .prepare("SELECT id FROM assets WHERE workspace_id = ? AND internal_code = ?")
    .get(WORKSPACE_ID, rentalCode) as { id: string };
  console.log(`  renta creada      ${rentalCode}`);

  const before = reads.getPackingSlipDetail(slip.id) as { slip: { number?: unknown } | null; items: unknown[] };
  const result = packing.createPackingSlip({
    commandId: `verify-append-${STAMP}`,
    workspaceId: WORKSPACE_ID,
    appendToSlipId: slip.id,
    assetIds: [rental.id],
    projectId: slip.project_id,
    actorType: "agent",
    sourceChannel: "desktop",
  });
  console.log(`  resultado         ${result.summary}`);
  console.log(`  mismo documento   ${result.packingSlipId === slip.id ? "sí" : "NO — se creó otro"}`);

  const after = reads.getPackingSlipDetail(slip.id) as {
    slip: Record<string, unknown> | null;
    items: Array<Record<string, unknown>>;
  };
  console.log(`  items antes/ahora ${before.items.length} → ${after.items.length}`);

  const added = after.items.filter((item) => item.addedAt);
  console.log(`  marcados con fecha ${added.length}`);
  for (const item of added) console.log(`     ${String(item.code)} · ${String(item.asset).slice(0, 34)} · ${String(item.addedAt).slice(0, 10)}`);

  const slipCount = db
    .prepare("SELECT COUNT(*) n FROM packing_slips WHERE workspace_id = ? AND project_id = ?")
    .get(WORKSPACE_ID, slip.project_id) as { n: number };
  console.log(`  slips del proyecto ${slipCount.n} (no debe haber crecido)`);

  // And the printed document: the dated band has to show up on paper.
  const detail = after;
  const pdf = await documents.createPackingSlipPdf({
    slipNumber: detail.slip!.number,
    projectCode: detail.slip!.projectCode,
    projectName: detail.slip!.project,
    departmentCode: detail.slip!.departmentCode,
    departmentName: detail.slip!.department,
    responsibleName: detail.slip!.responsible,
    preparedByName: detail.slip!.preparedBy ?? "bukowskiOS",
    issueDate: detail.slip!.issueDate,
    issueDateCompact: detail.slip!.issueDateCompact,
    dueDate: detail.slip!.dueDate,
    status: detail.slip!.status,
    notes: detail.slip!.notes ?? "",
    primaryCodeValue: detail.slip!.primaryCodeValue,
    summary: {
      itemCount: detail.slip!.itemCount,
      returnedCount: detail.slip!.returnedCount,
      pendingCount: detail.slip!.pendingCount,
    },
    items: detail.items.map((item) => ({
      code: item.code,
      name: item.asset,
      serialNumber: item.serialNumber,
      quantity: item.quantity,
      conditionOut: item.conditionOut,
      conditionIn: item.conditionIn,
      location: item.location,
      responsible: item.responsible,
      status: item.status,
      addedAt: item.addedAt,
      kitId: item.kitId,
      kitName: item.kitName,
      kitCode: item.kitCode,
      kitKind: item.kitKind,
      kitDescription: item.kitDescription,
    })),
  } as Parameters<typeof documents.createPackingSlipPdf>[0]);

  const path = `${OUT}/VERIFY-append-${String(detail.slip!.number)}.pdf`;
  writeFileSync(path, pdf.buffer);
  console.log(`\n  PDF             ${path}`);

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("VERIFY_FAILED:", error);
  app.exit(1);
});
