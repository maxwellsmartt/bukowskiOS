// Read-only export of the live inventory to JSON, so the audit can run over the
// real database state rather than over the manifest that produced it.
//
// Build + run: same esbuild + Electron recipe as import.ts, with
// --outfile=apps/desktop/tmp-export.cjs
import { writeFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const OUT = `${process.env.HOME}/Dev/bukowskiOS/.intake/porto-rico-2026-08/inventory-live.json`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

app
  .whenReady()
  .then(async () => {
    const key = await createLocalDatabaseKeyStore().getKey();
    if (!key) {
      console.error("NO_KEY");
      app.exit(2);
      return;
    }
    const db = new DatabaseSync(`${USER_DATA}/bukowski-foundation.sqlite`, {
      cipher: { key, profile: "sqlcipher-legacy4" },
    });
    db.exec("PRAGMA busy_timeout = 15000;");

    const rows = db
      .prepare(
        `SELECT a.id, a.internal_code, a.name, c.code AS category, c.name AS category_name,
                a.brand, a.model, a.serial_number, a.notes, a.ownership_type,
                a.default_location_id, a.is_active,
                s.condition_status, s.operational_status, s.custody_status,
                s.total_quantity, s.available_quantity
         FROM assets a
         JOIN asset_categories c ON c.id = a.category_id
         JOIN asset_current_state s ON s.asset_id = a.id
         WHERE a.workspace_id = ?
         ORDER BY c.code, a.name`,
      )
      .all(WORKSPACE_ID);

    writeFileSync(OUT, JSON.stringify(rows, null, 1));
    console.log(`${(rows as unknown[]).length} equipos -> ${OUT}`);
    db.close();
    app.exit(0);
  })
  .catch((error) => {
    console.error("EXPORT_FAILED:", error);
    app.exit(1);
  });
