// Loads the equipment that appears in the VTR packing sheet but never made it
// into the inventory sheet, and recovers the disputed code 1891.
//
// The technicians keep two tabs: one inventory list and one packing list with
// what lives inside each case. 18 codes appear only in the packing tab — five
// Watson chargers with real serials, a Teradek Bolt 6 RX module, a UPS, the two
// DIT modules and some grip. They are real equipment the system did not have.
//
// 1891 is the exception: it is not created here. The packing sheet corroborates
// that 1891 is the battery mount converter with quantity 2 — the same item the
// inventory sheet carries, which lost the code during the import because DIT
// also claimed it. DIT's "1891" turned out to be a case number, not an
// equipment code, so the dispute is settled and the code goes back to the asset
// that already exists rather than to a second copy of it.
//
// Ten of these rows have no category in the sheet; the category is inferred
// from the equipment and the asset is marked Review so the warehouse confirms
// it, rather than the guess passing as fact.
//
// Dry run by default; set GAPS_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-gaps.cjs
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const MAIN_WAREHOUSE = "2bd3225d-fae8-4636-a997-1c3b811de8e4";
const DRY_RUN = process.env.GAPS_APPLY !== "1";

const CATEGORY = {
  ACC: "7cff4c00-0e4c-483e-9e83-e47fe100497d",
  BATT: "9724e6aa-2938-4c39-bee3-f454b2571567",
  BNC: "a286cecc-af68-47b0-96ec-217057e0bae6",
  GRIP: "fbe79981-7c2b-48c9-81e3-8a84bcfeecb0",
  RX: "f24b9ba6-9ee9-4473-aa57-112fad82eee6",
  VIDEO: "eaa31091-c048-4493-b182-324ad8e4c03a",
  VTR: "434befd4-dc16-4cde-b7b3-ef780b98ddc0",
};

type Gap = {
  code: string;
  name: string;
  categoryId: string;
  /** True when the sheet had no category and this one was inferred. */
  categoryInferred?: boolean;
  brand?: string;
  model?: string;
  serial?: string;
  quantity: number;
  /** Extra sentence appended to the note. */
  caveat?: string;
};

const GAPS: Gap[] = [
  // Battery chargers packed with the Gold Mount cases. Complete records.
  { code: "1333", name: "CARGADOR WATSON PRO", categoryId: CATEGORY.BATT, brand: "WATSON PRO", model: "C-AM-2E", serial: "2020040470", quantity: 1 },
  { code: "1335", name: "CARGADOR WATSON PRO", categoryId: CATEGORY.BATT, brand: "WATSON PRO", model: "C-AM-4E", serial: "2020110503", quantity: 1 },
  { code: "1336", name: "CARGADOR WATSON PRO", categoryId: CATEGORY.BATT, brand: "WATSON PRO", model: "C-AM-4E", serial: "2020110488", quantity: 1 },
  { code: "1337", name: "CARGADOR WATSON PRO", categoryId: CATEGORY.BATT, brand: "WATSON PRO", model: "C-AM-4E", serial: "2020110490", quantity: 1 },
  { code: "1338", name: "CARGADOR WATSON PRO", categoryId: CATEGORY.BATT, brand: "WATSON PRO", model: "C-AM-4E", serial: "2020110468", quantity: 1 },

  { code: "20165", name: "TERADEK BOLT 6 1500 MODULE RX", categoryId: CATEGORY.RX, categoryInferred: true, serial: "0229900822", quantity: 1 },
  { code: "1393", name: "UPS CYBER POWER 1500VA AVR", categoryId: CATEGORY.BATT, categoryInferred: true, brand: "CYBER POWER", model: "1500VA AVR", serial: "CD1MU2002774", quantity: 1 },

  { code: "20141", name: "FREAKSHOW 2X4 12G", categoryId: CATEGORY.VIDEO, categoryInferred: true, brand: "FREAK SHOW HD", model: "2X4 12G RECLOCKER", quantity: 1 },
  { code: "20151", name: "FREAKSHOW 2X4 12G", categoryId: CATEGORY.VIDEO, categoryInferred: true, brand: "FREAK SHOW VD", model: "2X4 12G SWITCH", quantity: 1 },

  { code: "1481", name: "MATTHEWS BABY PIN", categoryId: CATEGORY.GRIP, quantity: 6 },
  { code: "1875", name: "PIN CON CLAMP", categoryId: CATEGORY.GRIP, quantity: 1 },
  { code: "1876", name: "PIN INDIVIDUAL", categoryId: CATEGORY.GRIP, categoryInferred: true, quantity: 2 },
  { code: "2437", name: "KONDOR BLUE MINI LOCK QUICK RELEASE PLATE", categoryId: CATEGORY.GRIP, brand: "KONDOR", model: "BLUE MINI LOCK", quantity: 1 },
  { code: "1342", name: "BARRILITOS", categoryId: CATEGORY.BNC, categoryInferred: true, quantity: 16 },

  { code: "1900", name: "REGLETA IKEA BLANCA", categoryId: CATEGORY.ACC, categoryInferred: true, quantity: 2 },

  // The DIT modules. The sheet gives only the name — no category, no quantity,
  // no serial — and "DIA" is almost certainly a typo for DIT, left as written.
  { code: "1407", name: "MODULO DIT 01", categoryId: CATEGORY.VTR, categoryInferred: true, quantity: 1, caveat: "La hoja solo traia el nombre: sin categoria, cantidad ni serial." },
  { code: "1408", name: "MODULO DIA 02", categoryId: CATEGORY.VTR, categoryInferred: true, quantity: 1, caveat: "La hoja solo traia el nombre y dice 'DIA', probablemente por 'DIT'. Confirmar el nombre real." },
];

// The asset that gets its disputed code back.
const RECOVER = {
  fromCode: "TMP-VTR-056",
  toCode: "1891",
  note:
    "Codigo 1891 recuperado. La hoja de empaque confirma que 1891 es este convertidor de bateria "
    + "con cantidad 2; el '1891' de la hoja DIT era un numero de case, no un codigo de equipo. "
    + "PENDIENTE (nombre) - Las hojas discrepan en la direccion: empaque dice GOLD-MOUNT A V-MOUNT "
    + "y el inventario dice VM A GM. Confirmar cual es, y su relacion con el 1888.",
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
  db.exec("PRAGMA foreign_keys = ON;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);
  console.log(`activos antes: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${WORKSPACE_ID}'`)}`);

  // Refuse before writing anything if a code is already taken.
  const problems: string[] = [];
  for (const gap of GAPS) {
    const taken = db
      .prepare("SELECT internal_code FROM assets WHERE workspace_id = ? AND internal_code = ? LIMIT 1")
      .get(WORKSPACE_ID, gap.code) as { internal_code: string } | undefined;
    if (taken) problems.push(`${gap.code}: ya existe`);
  }
  const source = db
    .prepare("SELECT * FROM assets WHERE workspace_id = ? AND internal_code = ? LIMIT 1")
    .get(WORKSPACE_ID, RECOVER.fromCode) as Row | undefined;
  if (!source) problems.push(`${RECOVER.fromCode}: no se encontro para recuperar el codigo ${RECOVER.toCode}`);
  const target = db
    .prepare("SELECT internal_code FROM assets WHERE workspace_id = ? AND internal_code = ? LIMIT 1")
    .get(WORKSPACE_ID, RECOVER.toCode) as { internal_code: string } | undefined;
  if (target) problems.push(`${RECOVER.toCode}: el codigo ya esta ocupado`);

  if (problems.length) {
    console.log(`\nBLOQUEADO — ${problems.length} problema(s):`);
    for (const problem of problems) console.log(`   ${problem}`);
    db.close();
    app.exit(1);
    return;
  }

  console.log(`\n${GAPS.length} equipos a crear:`);
  for (const gap of GAPS) {
    const flag = gap.categoryInferred ? " [categoria inferida]" : "";
    console.log(`  ${gap.code.padEnd(8)} ${gap.name.slice(0, 40).padEnd(40)} cant=${gap.quantity} ser=${gap.serial ?? "—"}${flag}`);
  }
  console.log(`\nrecuperar codigo: ${RECOVER.fromCode} -> ${RECOVER.toCode} ("${source!.name}")`);

  if (DRY_RUN) {
    console.log("\n(previsualizacion: no se escribio nada. GAPS_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let created = 0;
  const failures: string[] = [];
  for (const gap of GAPS) {
    const pending = Boolean(gap.categoryInferred) || Boolean(gap.caveat);
    const notes = [
      "Cargado desde la hoja de empaque del VTR: aparecia empacado en un case pero faltaba en la hoja de inventario.",
      gap.categoryInferred ? "PENDIENTE (categoria) - La hoja no traia categoria; se infirio del equipo. Confirmar." : "",
      gap.caveat ?? "",
    ]
      .filter(Boolean)
      .join(" ");
    try {
      assets.createAsset({
        commandId: `import-pr2609-gap-${gap.code.toLowerCase()}`,
        workspaceId: WORKSPACE_ID,
        name: gap.name,
        internalCode: gap.code,
        categoryId: gap.categoryId,
        brand: gap.brand,
        model: gap.model,
        serialNumber: gap.serial,
        defaultLocationId: MAIN_WAREHOUSE,
        conditionStatus: pending ? "Review" : "Good",
        notes,
        ownershipType: "owned",
        totalQuantity: gap.quantity,
        isActive: true,
        actorType: "agent",
        sourceChannel: "desktop",
      });
      created += 1;
    } catch (error) {
      failures.push(`${gap.code}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  try {
    assets.updateAsset({
      commandId: `import-pr2609-recover-${RECOVER.toCode}`,
      workspaceId: WORKSPACE_ID,
      assetId: source!.id,
      name: source!.name,
      internalCode: RECOVER.toCode,
      categoryId: source!.category_id,
      brand: source!.brand ?? undefined,
      model: source!.model ?? undefined,
      serialNumber: source!.serial_number ?? undefined,
      description: source!.description ?? undefined,
      defaultLocationId: source!.default_location_id ?? undefined,
      conditionStatus: "Review",
      notes: RECOVER.note,
      ownershipType: source!.ownership_type ?? undefined,
      isActive: Boolean(source!.is_active),
      totalQuantity: source!.total_quantity,
      actorType: "agent",
      sourceChannel: "desktop",
    });
    console.log(`\ncodigo recuperado: ${RECOVER.fromCode} -> ${RECOVER.toCode}`);
  } catch (error) {
    failures.push(`recuperar ${RECOVER.toCode}: ${error instanceof Error ? error.message : String(error)}`);
  }

  console.log(`\ncreados: ${created} · fallidos: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);
  console.log(`activos despues: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${WORKSPACE_ID}'`)}`);
  console.log(`codigos TMP- restantes: ${count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = '${WORKSPACE_ID}' AND internal_code LIKE 'TMP-%'`)}`);

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("GAPS_FAILED:", error);
  app.exit(1);
});
