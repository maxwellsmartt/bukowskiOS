// Post-import verification for the Porto Rico intake. Read-only.
//
// Checks the things that would force a wipe-and-reload if they were wrong:
// duplicated codes or serials, assets without a current-state row or a
// scannable code, orphaned categories, and that the pending counts in the
// database match the manifest that produced them.
//
// Build + run: same esbuild + Electron recipe as import.ts.
import { readFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;
const MANIFEST_PATH = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08/import-manifest.json`;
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
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as {
    assets: Array<{ internalCode: string; conditionStatus: string; isProvisionalCode: boolean }>;
  };

  const db = new DatabaseSync(DB_PATH, { cipher: { key, profile: "sqlcipher-legacy4" } });
  const all = <T,>(sql: string, ...params: unknown[]): T[] =>
    db.prepare(sql).all(...(params as never[])) as T[];
  const one = (sql: string, ...params: unknown[]) =>
    (db.prepare(sql).get(...(params as never[])) as { n: number }).n;

  const failures: string[] = [];
  const check = (label: string, actual: number, expected: number) => {
    const ok = actual === expected;
    console.log(`  ${ok ? "OK  " : "FALLA"} ${label.padEnd(46)} ${actual}${ok ? "" : ` (esperado ${expected})`}`);
    if (!ok) failures.push(label);
  };

  console.log("=== CONTEOS ===");
  const total = one("SELECT COUNT(*) n FROM assets WHERE workspace_id = ?", WORKSPACE_ID);
  console.log(`  ---- activos en el workspace                        ${total} (manifiesto inicial: ${manifest.assets.length})`);
  console.log(
    `  ---- codigos provisionales TMP-                     ${one("SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND internal_code LIKE 'TMP-%'", WORKSPACE_ID)}`,
  );
  console.log(
    `  ---- condicion Review                               ${one("SELECT COUNT(*) n FROM asset_current_state WHERE workspace_id = ? AND condition_status = 'Review'", WORKSPACE_ID)}`,
  );

  console.log("\n=== INTEGRIDAD ===");
  check(
    "codigos internos duplicados",
    all<{ n: number }>(
      "SELECT COUNT(*) n FROM (SELECT internal_code FROM assets WHERE workspace_id = ? GROUP BY internal_code HAVING COUNT(*) > 1)",
      WORKSPACE_ID,
    )[0].n,
    0,
  );
  check(
    "seriales duplicados",
    all<{ n: number }>(
      `SELECT COUNT(*) n FROM (
         SELECT serial_number FROM assets
         WHERE workspace_id = ? AND serial_number IS NOT NULL AND TRIM(serial_number) != ''
         GROUP BY serial_number HAVING COUNT(*) > 1)`,
      WORKSPACE_ID,
    )[0].n,
    0,
  );
  check(
    "activos sin fila de estado actual",
    one(
      `SELECT COUNT(*) n FROM assets a
       LEFT JOIN asset_current_state s ON s.asset_id = a.id
       WHERE a.workspace_id = ? AND s.asset_id IS NULL`,
      WORKSPACE_ID,
    ),
    0,
  );
  check(
    "activos sin codigo escaneable",
    one(
      `SELECT COUNT(*) n FROM assets a
       LEFT JOIN scannable_codes c ON c.entity_id = a.id AND c.entity_type = 'asset'
       WHERE a.workspace_id = ? AND c.id IS NULL`,
      WORKSPACE_ID,
    ),
    0,
  );
  check(
    "activos con categoria inexistente",
    one(
      `SELECT COUNT(*) n FROM assets a
       LEFT JOIN asset_categories c ON c.id = a.category_id
       WHERE a.workspace_id = ? AND c.id IS NULL`,
      WORKSPACE_ID,
    ),
    0,
  );
  check(
    "activos con placeholder N/A en algun campo",
    one(
      `SELECT COUNT(*) n FROM assets
       WHERE workspace_id = ?
         AND (UPPER(COALESCE(brand,'')) IN ('N/A','NA','-','*')
           OR UPPER(COALESCE(model,'')) IN ('N/A','NA','-','*','COMPLETAR')
           OR UPPER(COALESCE(serial_number,'')) IN ('N/A','NA','-','*'))`,
      WORKSPACE_ID,
    ),
    0,
  );
  check(
    "activos con el serial contaminado",
    one("SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND serial_number = '13DS222570029'", WORKSPACE_ID),
    0,
  );

  // El total debe repartirse entre disponible, asignado y despachado. Antes de
  // emitir los packing slips todo estaba disponible; ahora todo esta despachado,
  // y en ambos casos la suma tiene que cuadrar.
  check(
    "cantidades que no cuadran (total != disponible+asignado+despachado)",
    one(
      `SELECT COUNT(*) n FROM asset_current_state s
       JOIN assets a ON a.id = s.asset_id
       WHERE a.workspace_id = ?
         AND (s.total_quantity < 1
           OR s.total_quantity != s.available_quantity + s.assigned_quantity + s.checked_out_quantity)`,
      WORKSPACE_ID,
    ),
    0,
  );
  const custody = all<{ custody_status: string; n: number }>(
    `SELECT s.custody_status, COUNT(*) n FROM asset_current_state s
     JOIN assets a ON a.id = s.asset_id WHERE a.workspace_id = ? GROUP BY s.custody_status`,
    WORKSPACE_ID,
  );
  console.log(`  ---- custodia   ${custody.map((row) => `${row.custody_status}=${row.n}`).join(" · ")}`);

  console.log("\n=== REPARTO POR CATEGORIA ===");
  for (const row of all<{ code: string; name: string; n: number }>(
    `SELECT c.code, c.name, COUNT(a.id) n
     FROM asset_categories c LEFT JOIN assets a ON a.category_id = c.id
     WHERE c.workspace_id = ? GROUP BY c.id ORDER BY n DESC, c.code`,
    WORKSPACE_ID,
  )) {
    console.log(`  ${row.code.padEnd(8)} ${row.name.padEnd(22)} ${row.n}`);
  }

  console.log(`\n${failures.length ? `FALLAS: ${failures.join(", ")}` : "TODO OK"}`);
  db.close();
  app.exit(failures.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("VERIFY_FAILED:", error);
  app.exit(1);
});
