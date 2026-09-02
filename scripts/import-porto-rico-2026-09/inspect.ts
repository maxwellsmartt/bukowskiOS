// Read-only inspection of the target workspace before the Porto Rico import.
// Build + run: see import.ts header (same esbuild + Electron recipe).
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const DB_PATH = `${USER_DATA}/bukowski-foundation.sqlite`;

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
  const all = <T,>(sql: string, ...p: unknown[]): T[] => db.prepare(sql).all(...(p as never[])) as T[];

  console.log("=== WORKSPACES ===");
  for (const w of all<{ id: string; name: string }>("SELECT id, name FROM workspaces")) {
    const n = all<{ n: number }>("SELECT COUNT(*) n FROM assets WHERE workspace_id = ?", w.id)[0]?.n ?? 0;
    console.log(`  ${w.id}  ${w.name}  · activos: ${n}`);
  }

  console.log("\n=== CATEGORÍAS ===");
  const cats = all<{ id: string; code: string; name: string; workspace_id: string; is_active: number }>(
    "SELECT id, code, name, workspace_id, is_active FROM asset_categories ORDER BY workspace_id, code",
  );
  console.log(`  total: ${cats.length}`);
  for (const c of cats)
    console.log(`  ws=${c.workspace_id.slice(0, 18).padEnd(20)} ${c.code.padEnd(8)} ${c.name.padEnd(24)} activa=${c.is_active} ${c.id}`);

  console.log("\n=== UBICACIONES ===");
  const locs = all<{ id: string; name: string; workspace_id: string }>("SELECT id, name, workspace_id FROM locations ORDER BY name");
  console.log(`  total: ${locs.length}`);
  for (const l of locs) console.log(`  ws=${l.workspace_id.slice(0, 18).padEnd(20)} ${l.name.padEnd(28)} ${l.id}`);

  console.log("\n=== SCANNABLE CODES ===");
  for (const s of all<{ entity_type: string; entity_id: string; code_value: string }>(
    "SELECT entity_type, entity_id, code_value FROM scannable_codes",
  ))
    console.log(`  ${s.entity_type} ${s.entity_id} -> ${s.code_value}`);

  console.log("\n=== INVENTARIO ACTUAL ===");
  for (const t of ["assets", "asset_current_state", "scannable_codes", "kits", "sync_outbox"]) {
    console.log(`  ${t.padEnd(22)} ${all<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)[0]?.n ?? "?"}`);
  }

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("INSPECT_FAILED:", error);
  app.exit(1);
});
