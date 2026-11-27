/**
 * The two categories the partners' notes asked for, which the taxonomy did not
 * have.
 *
 * The distinction is theirs and it is a real one: a can of compressed air is
 * consumed and gone, while a rubber grommet, a screw or a spare mount survives
 * several projects and has to be identifiable — "la goma de cuál", in Iván's
 * words. One of them needs a code that says what it is; the other does not.
 * MANT (Mantenimiento) was the closest thing and it is neither.
 *
 * Both go through the catalog mutation service rather than straight SQL, so the
 * sync outbox row is written in the same transaction and the cloud learns about
 * them the way every other category does.
 *
 * Run it with the esbuild + Electron recipe in docs/import/README-guias.md.
 */
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { createCatalogMutationService } from "../../apps/desktop/electron/main/services/data/catalogMutationService";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

const CATEGORIES = [
  {
    code: "GAST",
    name: "Gastables",
    description:
      "Se consume y desaparece: cintillos, lata de aire, materiales de limpieza. Va por cantidad, no por unidad.",
  },
  {
    code: "REP",
    name: "Repuestos",
    description:
      "Pieza de reemplazo que dura varios proyectos: tornillos, gomas, monturas, adaptadores. El código dice de qué es.",
  },
] as const;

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
  const catalog = createCatalogMutationService(database);

  for (const category of CATEGORIES) {
    const existing = database
      .prepare("SELECT id, name FROM asset_categories WHERE workspace_id = ? AND code = ?")
      .get(WORKSPACE_ID, category.code) as { id: string; name: string } | undefined;

    if (existing) {
      console.log(`· ${category.code} ya existe (${existing.name})`);
      continue;
    }

    catalog.createEntity({
      workspaceId: WORKSPACE_ID,
      entityType: "category",
      code: category.code,
      name: category.name,
      description: category.description,
    });

    console.log(`+ ${category.code} · ${category.name}`);
  }

  const rows = database
    .prepare(
      `SELECT asset_categories.code, asset_categories.name, COUNT(assets.id) AS n
         FROM asset_categories
         LEFT JOIN assets ON assets.category_id = asset_categories.id AND assets.is_active = 1
        WHERE asset_categories.workspace_id = ?
        GROUP BY asset_categories.id
        ORDER BY n DESC, asset_categories.code`,
    )
    .all(WORKSPACE_ID) as Array<{ code: string; name: string; n: number }>;

  console.log(`\n${rows.length} categorías:`);
  rows.forEach((row) => console.log(`  ${row.code.padEnd(8)} ${String(row.n).padStart(4)}  ${row.name}`));

  app.quit();
};

app.whenReady().then(main).catch((error) => {
  console.error(error);
  app.exit(1);
});
