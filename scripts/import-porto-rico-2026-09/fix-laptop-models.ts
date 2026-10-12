// Recovers the laptop models the VTR sheet lost, and clears one wrong value.
//
// The VTR sheet put the equipment name in the model column, so the laptops
// carry no specification at all there. The DATA and DIT sheets name the same two
// machines differently — "MACBOOK PRO F", "MACBOOK PRO J" — and do record the
// model. Those are matched by serial, not by name.
//
// TMP-VTR-034 is the one case in the whole inventory where a model field holds
// another asset's name: it says "LAPTOP DE DIT/QTAKE F", which is 1291. That is
// worse than empty — it points at a different machine — so it is cleared and
// flagged instead.
//
// The three laptops with no model anywhere are flagged too, so the warehouse can
// identify them with the machine in hand.
//
// Dry run by default; set LAPTOPS_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-laptops.cjs
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const DRY_RUN = process.env.LAPTOPS_APPLY !== "1";

type Change = {
  internalCode: string;
  /** New model; empty string clears it. */
  model: string;
  /** Appended to the notes, and puts the asset in Review. */
  pendingNote?: string;
  reason: string;
};

const CHANGES: Change[] = [
  {
    internalCode: "1291",
    model: "MACBOOK PRO M1 MAX",
    reason: "La hoja del DIT lo llama MACBOOK PRO F y sí trae el modelo; mismo serial RQQ076R3Q1.",
  },
  {
    internalCode: "1299",
    model: "MACBOOK PRO M1 MAX",
    reason: "La hoja de DATA lo llama MACBOOK PRO J y sí trae el modelo; mismo serial Q1W2NDHWTV.",
  },
  {
    internalCode: "TMP-VTR-034",
    model: "",
    pendingNote:
      "PENDIENTE (modelo) - El inventario traia como modelo 'LAPTOP DE DIT/QTAKE F', que es el nombre de "
      + "otra laptop (la 1291), no el modelo de esta. Se limpio. Identificar la maquina y cargar su modelo real.",
    reason: "El modelo era el nombre de otro equipo.",
  },
  {
    internalCode: "1293",
    model: "",
    pendingNote:
      "PENDIENTE (modelo) - Ninguna de las tres hojas trae el modelo de esta laptop. "
      + "Identificar la maquina y cargarlo.",
    reason: "El modelo solo repetia el nombre del equipo.",
  },
  {
    internalCode: "1301",
    model: "",
    pendingNote:
      "PENDIENTE (modelo) - Solo se sabe que es Lenovo; ninguna hoja trae el modelo. "
      + "Identificar la maquina y cargarlo.",
    reason: "El modelo solo repetia la marca.",
  },
];

type Row = {
  id: string;
  internal_code: string;
  name: string;
  category_id: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  description: string | null;
  default_location_id: string | null;
  notes: string | null;
  ownership_type: string | null;
  qr_code_value: string | null;
  is_active: number;
  condition_status: string;
  total_quantity: number;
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
  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  db.exec("PRAGMA busy_timeout = 20000;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);

  const rows = new Map<string, Row>();
  const missing: string[] = [];
  for (const change of CHANGES) {
    const row = db
      .prepare(
        `SELECT a.id, a.internal_code, a.name, a.category_id, a.brand, a.model, a.serial_number,
                a.description, a.default_location_id, a.notes, a.ownership_type, a.qr_code_value,
                a.is_active, s.condition_status, s.total_quantity
         FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
         WHERE a.workspace_id = ? AND a.internal_code = ? LIMIT 1`,
      )
      .get(WORKSPACE_ID, change.internalCode) as Row | undefined;
    if (!row) {
      missing.push(change.internalCode);
      continue;
    }
    rows.set(change.internalCode, row);
    const from = row.model?.trim() || "(vacio)";
    console.log(`  ${change.internalCode.padEnd(14)} ${row.name.slice(0, 26).padEnd(26)} modelo: "${from}" -> "${change.model || "(vacio)"}"`);
    console.log(`     ${change.reason}`);
  }

  if (missing.length) {
    console.log(`\nBLOQUEADO — no se encontraron: ${missing.join(", ")}`);
    db.close();
    app.exit(1);
    return;
  }

  if (DRY_RUN) {
    console.log("\n(previsualizacion: no se escribio nada. LAPTOPS_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let applied = 0;
  const failures: string[] = [];
  for (const change of CHANGES) {
    const row = rows.get(change.internalCode)!;
    const notes = change.pendingNote
      ? [row.notes?.trim(), change.pendingNote].filter(Boolean).join(" ")
      : row.notes ?? undefined;
    try {
      assets.updateAsset({
        commandId: `pr2609-laptop-model-${change.internalCode.toLowerCase()}`,
        workspaceId: WORKSPACE_ID,
        assetId: row.id,
        name: row.name,
        internalCode: row.internal_code,
        categoryId: row.category_id,
        brand: row.brand ?? undefined,
        model: change.model || undefined,
        serialNumber: row.serial_number ?? undefined,
        description: row.description ?? undefined,
        defaultLocationId: row.default_location_id ?? undefined,
        conditionStatus: change.pendingNote ? "Review" : row.condition_status,
        notes: notes || undefined,
        ownershipType: row.ownership_type ?? undefined,
        qrCodeValue: row.qr_code_value ?? undefined,
        isActive: Boolean(row.is_active),
        totalQuantity: row.total_quantity,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      applied += 1;
    } catch (error) {
      failures.push(`${change.internalCode}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\naplicados: ${applied} · fallidos: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);

  console.log("\n=== laptops despues ===");
  for (const row of db
    .prepare(
      `SELECT a.internal_code, a.name, COALESCE(NULLIF(a.model,''),'(vacio)') model, s.condition_status
       FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
       JOIN asset_categories c ON c.id = a.category_id
       WHERE a.workspace_id = ? AND c.code = 'COM' ORDER BY a.internal_code`,
    )
    .all(WORKSPACE_ID) as Array<{ internal_code: string; name: string; model: string; condition_status: string }>) {
    console.log(`  ${row.internal_code.padEnd(14)} ${row.name.slice(0, 26).padEnd(26)} ${row.model.padEnd(20)} ${row.condition_status}`);
  }

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("LAPTOPS_FAILED:", error);
  app.exit(1);
});
