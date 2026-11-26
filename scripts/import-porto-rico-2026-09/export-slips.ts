// Exports one packing slip PDF per department, straight from the app's own
// generator — the same code the Export button calls, so the output is what the
// technicians would get from the UI.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-export-slips.cjs
import { mkdirSync, writeFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createDocumentGenerationService } from "../../apps/desktop/electron/main/services/data/documentGenerationService";
import { createFoundationReadService } from "../../apps/desktop/electron/main/services/data/foundationReadService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const OUT_DIR = process.env.SLIPS_OUT ?? `${process.env.HOME}/Desktop/packing-slips-porto-rico`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";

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

  const reads = createFoundationReadService(db as unknown as NodeDatabaseSync);
  const documents = createDocumentGenerationService();

  const slips = db
    .prepare(
      `SELECT ps.id, COALESCE(d.name, 'Sin departamento') AS department
       FROM packing_slips ps LEFT JOIN departments d ON d.id = ps.department_id
       WHERE ps.workspace_id = ? AND ps.status != 'Closed' ORDER BY ps.id`,
    )
    .all(WORKSPACE_ID) as Array<{ id: string; department: string }>;

  mkdirSync(OUT_DIR, { recursive: true });
  console.log(`\n${slips.length} packing slip(s) activos -> ${OUT_DIR}\n`);

  for (const slip of slips) {
    const detail = reads.getPackingSlipDetail(slip.id) as {
      slip: Record<string, string | number | null> | null;
      items: Array<Record<string, string | number | null>>;
    };
    if (!detail.slip) {
      console.log(`  ${slip.id}: no se encontro`);
      continue;
    }

    const pdf = await documents.createPackingSlipPdf({
      slipNumber: detail.slip.number,
      projectCode: detail.slip.projectCode,
      projectName: detail.slip.project,
      departmentCode: detail.slip.departmentCode,
      departmentName: detail.slip.department,
      responsibleName: detail.slip.responsible,
      preparedByName: detail.slip.preparedBy ?? "bukowskiOS",
      issueDate: detail.slip.issueDate,
      issueDateCompact: detail.slip.issueDateCompact,
      dueDate: detail.slip.dueDate,
      status: detail.slip.status,
      notes: detail.slip.notes ?? "",
      primaryCodeValue: detail.slip.primaryCodeValue,
      summary: {
        itemCount: detail.slip.itemCount,
        returnedCount: detail.slip.returnedCount,
        pendingCount: detail.slip.pendingCount,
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

    const safeDepartment = slip.department.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
    const fileName = `${detail.slip.number}-${safeDepartment}.pdf`;
    writeFileSync(`${OUT_DIR}/${fileName}`, pdf.buffer);
    const grouped = detail.items.filter((item) => item.kitId).length;
    console.log(`  ${fileName.padEnd(34)} ${detail.items.length} equipos · ${grouped} agrupados en cases`);
  }

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("EXPORT_FAILED:", error);
  app.exit(1);
});
