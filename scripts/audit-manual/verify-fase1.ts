// Verifies Phase 1 against the real database: a case must no longer lock its
// members, while a kit still must.
//
// This runs the same query the app uses to refuse an assignment
// (ensureAssetsAreNotLockedInActiveKits), so it proves the behaviour and not
// just the column.
//
// Build + run: same esbuild + Electron recipe, --outfile=apps/desktop/tmp-verify-fase1.cjs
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
  const one = <T,>(sql: string, ...p: unknown[]) => db.prepare(sql).get(...p) as T | undefined;
  const all = <T,>(sql: string, ...p: unknown[]) => db.prepare(sql).all(...p) as T[];

  const columns = all<{ name: string }>("PRAGMA table_info(kits)").map((row) => row.name);
  if (!columns.includes("kind")) {
    console.log("\nLa migración 0030 todavía no corrió: la columna `kind` no existe.");
    console.log("Arranca el app una vez (aplica migraciones al iniciar) y vuelve a correr esto.");
    db.close();
    app.exit(3);
    return;
  }

  console.log("\n═══ FASE 1 · verificación contra la base real ═══\n");

  for (const row of all<{ kind: string; n: number; miembros: number }>(
    `SELECT k.kind, COUNT(DISTINCT k.id) n, COUNT(ka.asset_id) miembros
       FROM kits k LEFT JOIN kit_assets ka ON ka.kit_id = k.id
      WHERE k.workspace_id = ? GROUP BY k.kind ORDER BY k.kind`,
    WORKSPACE_ID,
  )) {
    console.log(`  ${row.kind.padEnd(6)} ${String(row.n).padStart(3)} grupo(s) · ${String(row.miembros).padStart(3)} miembro(s)`);
  }

  // The exact predicate the app refuses on.
  const lockedNow = one<{ n: number }>(
    `SELECT COUNT(DISTINCT kit_assets.asset_id) n
       FROM kit_assets JOIN kits ON kits.id = kit_assets.kit_id
      WHERE kits.is_active = 1 AND kits.kind = 'kit' AND kits.workspace_id = ?`,
    WORKSPACE_ID,
  )?.n ?? 0;
  const lockedBefore = one<{ n: number }>(
    `SELECT COUNT(DISTINCT kit_assets.asset_id) n
       FROM kit_assets JOIN kits ON kits.id = kit_assets.kit_id
      WHERE kits.is_active = 1 AND kits.workspace_id = ?`,
    WORKSPACE_ID,
  )?.n ?? 0;

  console.log(`\n  equipos que el app bloqueaba antes  ${lockedBefore}`);
  console.log(`  equipos que el app bloquea ahora    ${lockedNow}`);
  console.log(`  desbloqueados                       ${lockedBefore - lockedNow}`);

  const miscoded = all<{ code: string; kind: string }>(
    `SELECT code, kind FROM kits
      WHERE workspace_id = ? AND ((code LIKE 'CASE-%' AND kind <> 'case') OR (code NOT LIKE 'CASE-%' AND kind = 'case'))`,
    WORKSPACE_ID,
  );
  console.log(`\n  grupos con el tipo mal puesto       ${miscoded.length}`);
  for (const row of miscoded.slice(0, 10)) console.log(`     ${row.code} → ${row.kind}`);

  const sample = all<{ code: string; name: string; kind: string; n: number }>(
    `SELECT k.code, k.name, k.kind, COUNT(ka.asset_id) n
       FROM kits k LEFT JOIN kit_assets ka ON ka.kit_id = k.id
      WHERE k.workspace_id = ? GROUP BY k.id ORDER BY n DESC LIMIT 4`,
    WORKSPACE_ID,
  );
  console.log("\n  los grupos mas grandes:");
  for (const row of sample) {
    console.log(`     ${row.code.padEnd(12)} ${row.kind.padEnd(5)} ${String(row.n).padStart(2)} miembros · ${row.name.slice(0, 40)}`);
  }

  const ok = lockedNow === 0 && miscoded.length === 0;
  console.log(`\n  ${ok ? "OK — ningún equipo queda bloqueado por un case" : "REVISAR"}\n`);

  db.close();
  app.exit(ok ? 0 : 1);
};

app.whenReady().then(main).catch((error) => {
  console.error("VERIFY_FAILED:", error);
  app.exit(1);
});
