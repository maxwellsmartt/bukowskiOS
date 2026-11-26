// Read-only audit of the technician documents against the live database.
//
// The manual and the quick reference print exact values — category codes,
// state vocabularies, counts. This asks the database what those actually are
// today, so the documents can be corrected against reality instead of memory.
//
// Build + run: same esbuild + Electron recipe as the import scripts, with
// --outfile=apps/desktop/tmp-audit-docs.cjs
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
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
  const rows = <T,>(sql: string, ...params: unknown[]) => db.prepare(sql).all(...params) as T[];

  const section = (title: string) => console.log(`\n═══ ${title} ═══`);

  section("TOTALES");
  for (const [label, sql] of [
    ["equipos activos", `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1`],
    ["equipos inactivos", `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 0`],
    ["kits", `SELECT COUNT(*) n FROM kits WHERE workspace_id = ?`],
    ["ubicaciones", `SELECT COUNT(*) n FROM locations WHERE workspace_id = ?`],
    ["departamentos", `SELECT COUNT(*) n FROM departments WHERE workspace_id = ?`],
    ["categorias", `SELECT COUNT(*) n FROM asset_categories WHERE workspace_id = ?`],
  ] as const) {
    console.log(`  ${label.padEnd(20)} ${(rows<{ n: number }>(sql, WORKSPACE_ID)[0]?.n ?? 0)}`);
  }

  section("CATEGORIAS — codigo, nombre, cuantos equipos");
  for (const row of rows<{ code: string; name: string; n: number }>(
    `SELECT c.code, c.name, COUNT(a.id) n
       FROM asset_categories c
       LEFT JOIN assets a ON a.category_id = c.id AND a.is_active = 1
      WHERE c.workspace_id = ?
      GROUP BY c.id ORDER BY n DESC, c.code`,
    WORKSPACE_ID,
  )) {
    console.log(`  ${row.code.padEnd(8)} ${row.name.slice(0, 26).padEnd(28)} ${String(row.n).padStart(4)}${row.n <= 1 ? "  <- una sola" : ""}`);
  }

  section("UBICACIONES");
  for (const row of rows<{ code: string; name: string; n: number }>(
    `SELECT l.code, l.name, COUNT(a.id) n
       FROM locations l
       LEFT JOIN assets a ON a.default_location_id = l.id AND a.is_active = 1
      WHERE l.workspace_id = ? GROUP BY l.id ORDER BY n DESC`,
    WORKSPACE_ID,
  )) {
    console.log(`  ${(row.code ?? "").padEnd(14)} ${(row.name ?? "").padEnd(28)} ${String(row.n).padStart(4)} equipos`);
  }
  const noLocation = rows<{ n: number }>(
    `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND (default_location_id IS NULL OR default_location_id = '')`,
    WORKSPACE_ID,
  )[0]?.n;
  console.log(`  (sin ubicacion: ${noLocation})`);

  section("DEPARTAMENTOS");
  for (const row of rows<{ code: string; name: string }>(
    `SELECT code, name FROM departments WHERE workspace_id = ? ORDER BY code`,
    WORKSPACE_ID,
  )) console.log(`  ${(row.code ?? "").padEnd(10)} ${row.name}`);

  for (const [label, column] of [
    ["CONDICION", "condition_status"],
    ["ESTADO OPERATIVO", "operational_status"],
    ["CUSTODIA", "custody_status"],
  ] as const) {
    section(`${label} — valores realmente guardados`);
    for (const row of rows<{ v: string; n: number }>(
      `SELECT COALESCE(s.${column}, '(nulo)') v, COUNT(*) n
         FROM assets a LEFT JOIN asset_current_state s ON s.asset_id = a.id
        WHERE a.workspace_id = ? AND a.is_active = 1 GROUP BY v ORDER BY n DESC`,
      WORKSPACE_ID,
    )) console.log(`  ${row.v.padEnd(24)} ${String(row.n).padStart(4)}`);
  }

  section("PROPIEDAD — valores realmente guardados");
  for (const row of rows<{ v: string; n: number }>(
    `SELECT COALESCE(ownership_type, '(nulo)') v, COUNT(*) n FROM assets
      WHERE workspace_id = ? AND is_active = 1 GROUP BY v ORDER BY n DESC`,
    WORKSPACE_ID,
  )) console.log(`  ${row.v.padEnd(24)} ${String(row.n).padStart(4)}`);

  section("CODIGOS PROVISIONALES Y PENDIENTES");
  const tmp = rows<{ n: number }>(
    `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND internal_code LIKE 'TMP-%'`,
    WORKSPACE_ID,
  )[0]?.n;
  const literalPending = rows<{ n: number }>(
    `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1
       AND (UPPER(COALESCE(serial_number,'')) LIKE '%PENDIENTE%' OR UPPER(COALESCE(internal_code,'')) LIKE '%PENDIENTE%')`,
    WORKSPACE_ID,
  )[0]?.n;
  const naSerial = rows<{ n: number }>(
    `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND UPPER(COALESCE(serial_number,'')) IN ('N/A','NA')`,
    WORKSPACE_ID,
  )[0]?.n;
  const emptySerial = rows<{ n: number }>(
    `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND COALESCE(serial_number,'') = ''`,
    WORKSPACE_ID,
  )[0]?.n;
  console.log(`  codigo TMP-                 ${tmp}`);
  console.log(`  literal "PENDIENTE"         ${literalPending}`);
  console.log(`  serial N/A                  ${naSerial}`);
  console.log(`  serial vacio                ${emptySerial}`);

  section("KITS — cuantos son cases");
  const kitRows = rows<{ code: string; name: string; n: number }>(
    `SELECT k.code, k.name, COUNT(ka.asset_id) n FROM kits k
       LEFT JOIN kit_assets ka ON ka.kit_id = k.id
      WHERE k.workspace_id = ? GROUP BY k.id ORDER BY k.code`,
    WORKSPACE_ID,
  );
  const caseKits = kitRows.filter((row) => (row.code ?? "").startsWith("CASE-"));
  console.log(`  kits en total               ${kitRows.length}`);
  console.log(`  kits cuyo codigo es CASE-   ${caseKits.length}`);
  console.log(`  miembros en total           ${kitRows.reduce((sum, row) => sum + row.n, 0)}`);
  console.log(`  ejemplos: ${kitRows.slice(0, 3).map((row) => `${row.code} (${row.n})`).join(" · ")}`);

  section("PACKING SLIPS");
  const cols = rows<{ name: string }>("PRAGMA table_info(packing_slips)").map((row) => row.name);
  console.log(`  columnas: ${cols.join(", ")}`);
  for (const row of rows<Record<string, unknown>>(
    `SELECT * FROM packing_slips WHERE workspace_id = ? ORDER BY rowid`,
    WORKSPACE_ID,
  )) {
    const pick = (key: string) => (row[key] === null || row[key] === undefined ? "—" : String(row[key]));
    console.log(`  ${pick(cols.find((c) => c.includes("number")) ?? "id").padEnd(12)} estado ${pick("status").padEnd(12)} vence ${pick("due_date").padEnd(12)} preparo ${pick("prepared_by_user_id")} · aprobo ${pick("approved_by_user_id")} · responsable ${pick("responsible_user_id")}`);
  }

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("AUDIT_FAILED:", error);
  app.exit(1);
});
