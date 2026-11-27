/**
 * Exercises today's changes against the real warehouse database, not a fixture.
 *
 * This exists because of the bug that got through last time: typecheck passed,
 * 503 tests passed, and the asset list threw on its first real call because the
 * pendings were loaded after the filter that reads them. A read service is only
 * proven by reading real rows.
 *
 * It applies the tracked migrations the way the app does at startup, then runs
 * every read path today's work touched. It writes nothing.
 *
 * Build + run with the esbuild + Electron recipe in docs/import/README-guias.md,
 * --outfile=apps/desktop/tmp-verify-prepilot.cjs
 */
import { app } from "electron";

import { readFileSync } from "node:fs";
import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { applyTrackedSqlMigrations } from "../../apps/desktop/electron/main/services/data/localDatabaseSupport";
import { createFoundationReadService } from "../../apps/desktop/electron/main/services/data/foundationReadService";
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

  const database = new DatabaseSync(`${USER_DATA}/bukowski-foundation.sqlite`, {
    cipher: { key, profile: "sqlcipher-legacy4" },
  });
  database.exec("PRAGMA busy_timeout = 20000;");

  console.log("1 · migraciones");
  // Read from disk rather than through the @db barrel: the registry imports
  // each file with Vite's `?raw`, which esbuild cannot resolve on its own. The
  // file name is the version, which is exactly how the registry names them.
  //
  // The order and the membership both come from the registry, not from the
  // directory: one file on disk (0020) is deliberately not registered, and
  // replaying it duplicates a column.
  const dbSrc = `${process.env.HOME}/Dev/bukowskiOS/packages/db/src`;
  const registry = readFileSync(`${dbSrc}/sqlite/foundationMigration.ts`, "utf8");
  const migrations = [...registry.matchAll(/\{ version: "([^"]+)"/g)].map((match) => ({
    version: match[1]!,
    sql: readFileSync(`${dbSrc}/migrations/${match[1]}.sql`, "utf8"),
  }));
  console.log(`   ${migrations.length} migraciones declaradas`);
  applyTrackedSqlMigrations(database, migrations);
  const columns = (table: string) =>
    (database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name);
  console.log(`   packing_slips.purpose      ${columns("packing_slips").includes("purpose") ? "ok" : "FALTA"}`);
  console.log(
    `   asset_missing_parts        ${
      (database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='asset_missing_parts'").all() as unknown[])
        .length
        ? "ok"
        : "FALTA"
    }`,
  );

  const reads = createFoundationReadService(database);

  console.log("2 · lista de equipos (lee asset_missing_parts y filtra por ella)");
  const assets = reads.getAssets({ workspaceId: WORKSPACE_ID, sortBy: "name", sortDirection: "asc" });
  console.log(`   ${assets.length} equipos · ${assets.filter((row) => row.missingParts.length).length} con piezas faltantes`);
  console.log(`   ${assets.filter((row) => row.pendingFields.length).length} con datos pendientes`);

  console.log("3 · búsqueda (una pieza faltante tiene que ser encontrable)");
  const searched = reads.getAssets({ workspaceId: WORKSPACE_ID, search: "power", sortBy: "name", sortDirection: "asc" });
  console.log(`   "power" → ${searched.length} equipos`);

  console.log("4 · packing slips (lee purpose)");
  const slips = reads.getPackingSlips({ workspaceId: WORKSPACE_ID, sortBy: "number", sortDirection: "asc" });
  const byPurpose = slips.reduce<Record<string, number>>((into, row) => {
    into[row.purpose] = (into[row.purpose] ?? 0) + 1;
    return into;
  }, {});
  console.log(`   ${slips.length} slips · ${JSON.stringify(byPurpose)}`);

  if (slips.length) {
    const detail = reads.getPackingSlipDetail(slips[0]!.id);
    console.log(
      `5 · detalle de ${detail.slip?.number} · purpose=${detail.slip?.purpose} · ${detail.items.length} renglones · ` +
        `${detail.items.filter((item) => item.addedAt).length} agregados después`,
    );
  }

  console.log("6 · detalle y editor de un equipo");
  const sample = assets[0];

  if (sample) {
    const detail = reads.getAssetDetail(sample.id);
    console.log(
      `   ${sample.name} · pendientes=${detail.editor?.pendingFields.length ?? 0} · ` +
        `piezas faltantes=${detail.editor?.missingParts.length ?? 0}`,
    );
  }

  console.log("\nSin errores.");
  app.quit();
};

app.whenReady().then(main).catch((error) => {
  console.error("FALLÓ:", error);
  app.exit(1);
});
