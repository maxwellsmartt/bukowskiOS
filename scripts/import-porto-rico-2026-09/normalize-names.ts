// Name normalisation for the Porto Rico inventory.
//
// Equipment names belong to the technicians and are respected verbatim. What is
// corrected here is narrower: a name that contradicts the record it sits on, a
// word spelled two ways in the same inventory, and typographic slips.
//
//   * plural name on a record holding exactly one unit -> singular
//     ("BATERIAS GOLD MOUNT 150WH" for one battery with its own serial).
//     Records that really are lots keep their plural: 7 REGLETAS is 7 regletas.
//   * the same word written two ways -> one spelling (BATERIA/BATERÍA,
//     MODULO/MÓDULO). This is the normalisation Ernesto asked for, not a rename.
//   * "LW- 400" -> "LW-400": a space inside a model number.
//   * mixed case in an inventory that is otherwise uppercase.
//
// Goes through the app's updateAsset so each rename carries its event and its
// sync outbox row. Idempotent by commandId; a second run finds nothing to do.
//
// Dry run by default; set NORMALIZE_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-normalize.cjs
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const DRY_RUN = process.env.NORMALIZE_APPLY !== "1";

// Leading plural -> singular. Applied ONLY when the record holds one unit; a
// record with quantity 7 is genuinely plural and is left alone.
const SINGULARS: Record<string, string> = {
  BATERIAS: "BATERÍA",
  "BATERÍAS": "BATERÍA",
  CABLES: "CABLE",
  ADAPTADORES: "ADAPTADOR",
  REGLETAS: "REGLETA",
  ESTUCHES: "ESTUCHE",
  PLATES: "PLATE",
  MONITORS: "MONITOR",
};

// One spelling per word, applied regardless of quantity.
const SPELLING: Array<[RegExp, string]> = [
  [/\bBATERIAS\b/g, "BATERÍAS"],
  [/\bBATERIA\b/g, "BATERÍA"],
  [/\bMODULO\b/g, "MÓDULO"],
];

const normalize = (name: string, quantity: number): string => {
  let next = name.trim().replace(/\s+/g, " ");

  // An inventory that is otherwise uppercase; the stragglers are spreadsheet
  // artefacts, not deliberate styling.
  if (/[a-z]/.test(next) && /[A-Z]/.test(next)) {
    next = next.toUpperCase();
  }

  // "LW- 400" -> "LW-400": the space belongs to neither side of the model.
  next = next.replace(/(\w)-\s+(\w)/g, "$1-$2");

  if (quantity === 1) {
    const [first, ...rest] = next.split(" ");
    const singular = SINGULARS[first?.toUpperCase() ?? ""];
    if (singular) {
      next = [singular, ...rest].join(" ");
    }
  }

  for (const [pattern, replacement] of SPELLING) {
    next = next.replace(pattern, replacement);
  }

  return next.trim();
};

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
  purchase_price: number | null;
  additional_costs: number | null;
  replacement_value: number | null;
  current_book_value: number | null;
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
  db.exec("PRAGMA busy_timeout = 15000;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);

  const rows = db
    .prepare(
      `SELECT a.id, a.internal_code, a.name, a.category_id, a.brand, a.model, a.serial_number,
              a.description, a.default_location_id, a.notes, a.ownership_type, a.purchase_price,
              a.additional_costs, a.replacement_value, a.current_book_value, a.qr_code_value,
              a.is_active, s.condition_status, s.total_quantity
       FROM assets a
       JOIN asset_current_state s ON s.asset_id = a.id
       WHERE a.workspace_id = ?
       ORDER BY a.internal_code`,
    )
    .all(WORKSPACE_ID) as Row[];

  const changes = rows
    .map((row) => ({ row, next: normalize(row.name, row.total_quantity) }))
    .filter((entry) => entry.next !== entry.row.name);

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);
  console.log(`${changes.length} nombre(s) a normalizar sobre ${rows.length} equipos\n`);
  const sample = changes.slice(0, 25);
  for (const change of sample) {
    console.log(`  ${change.row.internal_code.padEnd(14)} "${change.row.name}"  ->  "${change.next}"`);
  }
  if (changes.length > sample.length) {
    console.log(`  ... y ${changes.length - sample.length} mas`);
  }

  if (DRY_RUN) {
    console.log("\n(previsualizacion: no se escribio nada. NORMALIZE_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let applied = 0;
  const failures: string[] = [];
  for (const change of changes) {
    try {
      assets.updateAsset({
        commandId: `normalize-name-pr2609-${change.row.internal_code.toLowerCase()}`,
        workspaceId: WORKSPACE_ID,
        assetId: change.row.id,
        name: change.next,
        internalCode: change.row.internal_code,
        categoryId: change.row.category_id,
        brand: change.row.brand ?? undefined,
        model: change.row.model ?? undefined,
        serialNumber: change.row.serial_number ?? undefined,
        description: change.row.description ?? undefined,
        defaultLocationId: change.row.default_location_id ?? undefined,
        conditionStatus: change.row.condition_status,
        notes: change.row.notes ?? undefined,
        purchasePrice: change.row.purchase_price ?? undefined,
        additionalCosts: change.row.additional_costs ?? undefined,
        replacementValue: change.row.replacement_value ?? undefined,
        currentBookValue: change.row.current_book_value ?? undefined,
        ownershipType: change.row.ownership_type ?? undefined,
        qrCodeValue: change.row.qr_code_value ?? undefined,
        isActive: Boolean(change.row.is_active),
        totalQuantity: change.row.total_quantity,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      applied += 1;
    } catch (error) {
      failures.push(`${change.row.internal_code}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\naplicados: ${applied} · fallidos: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("NORMALIZE_FAILED:", error);
  app.exit(1);
});
