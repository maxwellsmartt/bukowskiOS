// Proves the point of the whole change: a pending mark is now findable.
//
// Before, the mark lived in a note and the asset search did not look at notes,
// so "which equipment still needs a serial" had no answer inside the app. This
// runs the real read service, not SQL, so it tests what the UI actually calls.
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createFoundationReadService } from "../../apps/desktop/electron/main/services/data/foundationReadService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";
import type { DatabaseSync as NodeDatabaseSync } from "node:sqlite";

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
  const reads = createFoundationReadService(db as unknown as NodeDatabaseSync);

  const list = (search: string) =>
    (reads.getAssets({ workspaceId: WORKSPACE_ID, search, sortBy: "name", sortDirection: "asc" }) as Array<{
      code: string;
      name: string;
      condition: string;
      pendingFields: string[];
    }>);

  console.log("\n═══ el pendiente ahora se puede buscar ═══\n");

  const all = list("");
  console.log(`  equipos en total                 ${all.length}`);
  console.log(`  con algún pendiente abierto      ${all.filter((row) => row.pendingFields.length).length}`);
  console.log(`  en condición Review              ${all.filter((row) => row.condition === "Review").length}`);

  for (const term of ["serial", "categoria", "codigo", "cantidad"]) {
    const found = list(term);
    const withThatPending = found.filter((row) => row.pendingFields.includes(term));
    console.log(`\n  buscar "${term}"  ->  ${found.length} resultado(s), ${withThatPending.length} con ese pendiente`);
    for (const row of withThatPending.slice(0, 3)) {
      console.log(`     ${row.code.padEnd(16)} ${row.name.slice(0, 32).padEnd(34)} [${row.pendingFields.join(", ")}]`);
    }
  }

  // The counts per field, which is the per-item pending list the docs needed.
  console.log("\n  pendientes abiertos por campo:");
  for (const row of db
    .prepare(
      `SELECT field, COUNT(*) n FROM asset_pending_fields WHERE resolved_at IS NULL GROUP BY field ORDER BY n DESC`,
    )
    .all() as Array<{ field: string; n: number }>) {
    console.log(`     ${row.field.padEnd(12)} ${row.n}`);
  }

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("VERIFY_FAILED:", error);
  app.exit(1);
});
