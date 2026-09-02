// Category and naming corrections for the Porto Rico intake.
//
// The import mapped every category faithfully from the technician documents
// (verified: 0 of 317 differ from the source). These corrections fix what the
// documents themselves had wrong, plus two naming defects.
//
// Goes through the app's updateAsset command so each change produces its event
// and its sync outbox row, exactly like an edit made in the UI. Idempotent by
// commandId, and a second run is a no-op because the rules only match assets
// still sitting in the wrong category.
//
// Dry run by default; set FIX_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-fix.cjs
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createAssetMutationService } from "../../apps/desktop/electron/main/services/data/assetMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const DRY_RUN = process.env.FIX_APPLY !== "1";

const CATEGORY = {
  ABA: "eef4dac6-c328-4dd0-9814-1ce8d4f6b53b",
  ACC: "7cff4c00-0e4c-483e-9e83-e47fe100497d",
  AP: "328103e0-fb29-4234-82db-ad930a47fcef",
  AUDIO: "04dbad5f-ae4e-4ade-8cd3-8c4fa44037e6",
  BATT: "9724e6aa-2938-4c39-bee3-f454b2571567",
  HUB: "9510bd39-d87b-4274-bc3e-66b445bd2a58",
  MON: "cf2de5b0-fda0-48bb-83e5-9ae1e8c49c32",
  SWITCH: "67113b73-0b7c-43b3-ace1-22951bb92b31",
  VIDEO: "eaa31091-c048-4493-b182-324ad8e4c03a",
} as const;

type Rule = {
  /** Why this is a correction and not a matter of taste. */
  reason: string;
  /** Matches on the current category code and the asset name. */
  fromCategory: string;
  namePattern: RegExp;
  toCategory: string;
  /** Optional rename applied at the same time. */
  rename?: { from: RegExp; to: string };
};

const RULES: Rule[] = [
  // --- Plain errors in the source documents ---
  {
    reason: "Un extensor de WiFi no es iluminacion. Era el unico equipo en LITE.",
    fromCategory: "LITE",
    namePattern: /TP-LINK|RANGE EXTENDER/i,
    toCategory: CATEGORY.AP,
  },
  {
    reason: "Existe la categoria Abanicos; estos estaban en Accesorios y Mantenimiento.",
    fromCategory: "ACC",
    namePattern: /^ABANICO/i,
    toCategory: CATEGORY.ABA,
  },
  {
    reason: "Existe la categoria Abanicos; este estaba en Mantenimiento.",
    fromCategory: "MANT",
    namePattern: /^ABANICO$/i,
    toCategory: CATEGORY.ABA,
  },
  {
    reason: "Baterias y cargador de bateria pertenecen a Baterias, no a Mantenimiento.",
    fromCategory: "MANT",
    namePattern: /BATERIA RYOBI|BATTERY CHARGER/i,
    toCategory: CATEGORY.BATT,
  },
  {
    reason: "Existe la categoria Hubs.",
    fromCategory: "ACC",
    namePattern: /SATECHI HUB/i,
    toCategory: CATEGORY.HUB,
  },
  {
    reason: "Un case es un accesorio; estaba en Senal, que no le corresponde.",
    fromCategory: "SIG",
    namePattern: /IPADS CASE/i,
    toCategory: CATEGORY.ACC,
  },
  {
    reason: "Splitter de audio. El otro identico ya estaba en Audio.",
    fromCategory: "SIG",
    namePattern: /WHIRLWIND/i,
    toCategory: CATEGORY.AUDIO,
  },
  {
    reason: "Cargador USB: accesorio. Dejaba a Senal con un solo equipo ajeno.",
    fromCategory: "SIG",
    namePattern: /USB-A CHARGER|ANKER/i,
    toCategory: CATEGORY.ACC,
  },
  {
    reason: "Son monitores de rack; estaban en Video.",
    fromCategory: "VIDEO",
    namePattern: /LILLIPUT/i,
    toCategory: CATEGORY.MON,
  },
  {
    reason: "Dispositivos de entrada/salida de video listados como accesorios.",
    fromCategory: "ACC",
    namePattern: /AJA T-TAP|ULTRASTUDIO/i,
    toCategory: CATEGORY.VIDEO,
  },

  // --- Decisions taken with Ernesto (2026-09-02) ---
  {
    reason: "Decision: los amplificadores/distribuidores de senal van a Video.",
    fromCategory: "STR",
    namePattern: /DIGITAL AMPLIFIER/i,
    toCategory: CATEGORY.VIDEO,
  },
  {
    reason: "Decision: el Streamdeck es una superficie de control, va a Accesorios.",
    fromCategory: "STR",
    namePattern: /STREAMDECK/i,
    toCategory: CATEGORY.ACC,
    // The brand is written two ways across the sheets; same product.
    rename: { from: /^EL GATO STREAMDECK$/i, to: "ELGATO STREAMDECK" },
  },
  {
    reason: "Decision: una regleta es un accesorio de corriente, no una bateria. Los UPS se quedan.",
    fromCategory: "BATT",
    namePattern: /^REGLETAS/i,
    toCategory: CATEGORY.ACC,
  },
  {
    // "SIWTCH" is a typo in the sheet, and it is why a plain /SWITCH/ match
    // missed this one. Corrected here so the name is searchable.
    reason: "Decision: los tres switches de red se unifican en Switches.",
    fromCategory: "ETHER",
    namePattern: /SWITCH|SIWTCH/i,
    toCategory: CATEGORY.SWITCH,
    rename: { from: /SIWTCH/i, to: "NETGEAR POE+ ETHERNET 10 PORT SWITCH" },
  },
];

// Naming fix independent of category: the merge kept the longest name, which
// picked the generic "LABEL PRINTER" over the model. Longest is not the same as
// most descriptive, and the model number is what the warehouse looks for.
const RENAMES: Array<{ internalCode: string; to: string; reason: string }> = [
  {
    internalCode: "2385",
    to: "LW- 400",
    reason: "Al fusionar gano el nombre generico de la hoja DIT sobre el modelo del VTR.",
  },
];

type AssetRow = {
  id: string;
  name: string;
  internal_code: string;
  category_id: string;
  category_code: string;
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
  db.exec("PRAGMA busy_timeout = 10000;");
  const assets = createAssetMutationService(db as unknown as NodeDatabaseSync);

  const rows = db
    .prepare(
      `SELECT a.id, a.name, a.internal_code, a.category_id, c.code AS category_code,
              a.brand, a.model, a.serial_number, a.description, a.default_location_id,
              a.notes, a.ownership_type, a.purchase_price, a.additional_costs,
              a.replacement_value, a.current_book_value, a.qr_code_value, a.is_active,
              s.condition_status, s.total_quantity
       FROM assets a
       JOIN asset_categories c ON c.id = a.category_id
       JOIN asset_current_state s ON s.asset_id = a.id
       WHERE a.workspace_id = ?`,
    )
    .all(WORKSPACE_ID) as AssetRow[];

  type Change = { row: AssetRow; categoryId: string; name: string; reason: string };
  const changes: Change[] = [];

  for (const row of rows) {
    let categoryId = row.category_id;
    let name = row.name;
    let reason = "";

    for (const rule of RULES) {
      if (row.category_code === rule.fromCategory && rule.namePattern.test(row.name)) {
        categoryId = rule.toCategory;
        reason = rule.reason;
        if (rule.rename && rule.rename.from.test(name)) {
          name = rule.rename.to;
        }
        break;
      }
    }
    const rename = RENAMES.find((entry) => entry.internalCode === row.internal_code);
    if (rename && name !== rename.to) {
      name = rename.to;
      reason = reason ? `${reason} ${rename.reason}` : rename.reason;
    }
    if (categoryId !== row.category_id || name !== row.name) {
      changes.push({ row, categoryId, name, reason });
    }
  }

  const codeOf = (id: string) =>
    Object.entries(CATEGORY).find(([, value]) => value === id)?.[0] ?? id.slice(0, 8);

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);
  console.log(`${changes.length} correccion(es) sobre ${rows.length} equipos\n`);
  for (const change of changes) {
    const moved = change.categoryId !== change.row.category_id;
    const renamed = change.name !== change.row.name;
    const parts = [
      moved ? `${change.row.category_code} -> ${codeOf(change.categoryId)}` : null,
      renamed ? `"${change.row.name}" -> "${change.name}"` : null,
    ].filter(Boolean);
    console.log(`  ${change.row.internal_code.padEnd(14)} ${change.row.name.slice(0, 34).padEnd(34)} ${parts.join(" | ")}`);
  }

  if (DRY_RUN) {
    console.log("\n(previsualizacion: no se escribio nada. FIX_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  let applied = 0;
  const failures: string[] = [];
  for (const change of changes) {
    try {
      assets.updateAsset({
        commandId: `fix-cat-pr2609-${change.row.internal_code.toLowerCase()}`,
        workspaceId: WORKSPACE_ID,
        assetId: change.row.id,
        name: change.name,
        internalCode: change.row.internal_code,
        categoryId: change.categoryId,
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

  console.log(`\naplicadas: ${applied} · fallidas: ${failures.length}`);
  for (const failure of failures) console.log(`   ${failure}`);

  console.log("\n=== REPARTO RESULTANTE ===");
  for (const row of db
    .prepare(
      `SELECT c.code, c.name, COUNT(a.id) n
       FROM asset_categories c LEFT JOIN assets a ON a.category_id = c.id
       WHERE c.workspace_id = ? GROUP BY c.id ORDER BY n DESC, c.code`,
    )
    .all(WORKSPACE_ID) as Array<{ code: string; name: string; n: number }>) {
    console.log(`  ${row.code.padEnd(8)} ${row.name.padEnd(22)} ${row.n}`);
  }

  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("FIX_FAILED:", error);
  app.exit(1);
});
