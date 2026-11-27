// Reads the values the technician guides print, FROM THE APP, so they cannot
// drift again.
//
// This is the fix for the worst class of error in the audit. The quick
// reference promised "the bold name is how the app shows it" and was wrong for
// six of eleven state labels — it said "En almacén" where the app says
// "Disponible", "Fuera" where it says "En uso", and listed `ready` as a stored
// value when nothing in the code uses that word. Not because anyone was
// careless: the values were transcribed by hand once, in August, and the app
// moved.
//
// So: whatever is a fact of the system is read from the system. The categories
// and their counts come from the database, the labels from es.json, the stored
// values from the code that writes them. What stays hand-written is what is
// actually writing — the rules, the case studies, the criteria.
//
// Run before printing. Writes .intake/guias/guia-data.json
//
// Build + run: same esbuild + Electron recipe, --outfile=apps/desktop/tmp-guia-data.cjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const REPO = `${process.env.HOME}/Dev/bukowskiOS`;
const OUT_DIR = `${REPO}/.intake/guias`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

/** Walks the nested i18n object so a dotted key can be looked up. */
const flattenTranslations = (node: unknown, prefix = "", into: Record<string, string> = {}) => {
  if (node && typeof node === "object" && !Array.isArray(node)) {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      flattenTranslations(value, prefix ? `${prefix}.${key}` : key, into);
    }
  } else if (typeof node === "string") {
    into[prefix] = node;
  }
  return into;
};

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
  const all = <T,>(sql: string, ...params: unknown[]) => db.prepare(sql).all(...params) as T[];
  const count = (sql: string, ...params: unknown[]) =>
    (db.prepare(sql).get(...params) as { n: number } | undefined)?.n ?? 0;

  const es = flattenTranslations(JSON.parse(readFileSync(`${REPO}/apps/desktop/src/i18n/locales/es.json`, "utf8")));
  const label = (key: string) => es[key] ?? `(falta la clave ${key})`;

  // Stored value -> how the app shows it. The stored values are the ones the
  // code actually writes; see assetMutationService (condition, ownership) and
  // deriveCustodyStatus in assetQuantityFoundationBootstrap (custody).
  const vocabularies = {
    condicion: {
      title: "Condición · qué tan sano está el equipo",
      question: "¿en qué estado físico está?",
      values: [
        { stored: "Good", label: label("assets.condition.good"), tone: "ok", when: "Funciona completo y sin daños. Es el valor por defecto." },
        { stored: "Review", label: label("assets.condition.review"), tone: "warn", when: "Hay algo raro físicamente y todavía no se confirma. Alguien tiene que mirarlo." },
        { stored: "Damaged", label: label("assets.condition.damaged"), tone: "bad", when: "Tiene un daño confirmado. El detalle del daño va en notas, nunca aquí." },
      ],
    },
    custodia: {
      title: "Custodia · quién lo tiene ahora",
      question: "¿dónde está y con quién?",
      note: "El sistema la calcula solo, a partir de los movimientos. No se escribe a mano.",
      values: [
        { stored: "available", label: label("assets.status.available"), tone: "ok", when: "Está en el almacén y nadie lo tiene tomado." },
        { stored: "assigned", label: label("assets.status.assigned"), tone: "info", when: "Apartado para un proyecto, pero todavía no salió." },
        { stored: "checked_out", label: label("assets.status.checkedOut"), tone: "warn", when: "Salió del almacén: está en set o con alguien." },
        { stored: "partial_assigned", label: label("assets.status.partial.assigned").replace("{{ratio}}", "3/8"), tone: "warn", when: "De la cantidad total, una parte está apartada." },
        { stored: "partial_checked_out", label: label("assets.status.partial.checkout").replace("{{ratio}}", "3/8"), tone: "warn", when: "De la cantidad total, una parte salió." },
        { stored: "partially_allocated", label: label("assets.status.split"), tone: "warn", when: "Una parte apartada y otra parte fuera, a la vez." },
        { stored: "maintenance", label: label("assets.status.maintenance"), tone: "warn", when: "Apartado por mantenimiento. No se puede asignar." },
        { stored: "retired", label: label("assets.status.retired"), tone: "bad", when: "Ya no se usa, pero se conserva en el historial. Nunca se borra." },
      ],
    },
    propiedad: {
      title: "Propiedad · de quién es",
      question: "¿es nuestro?",
      values: [
        { stored: "owned", label: label("assets.editor.ownershipTypes.owned"), tone: "ok", when: "Es nuestro. La mayoría del inventario." },
        { stored: "rented", label: label("assets.editor.ownershipTypes.rented"), tone: "info", when: "Alquilado a un tercero." },
        { stored: "consigned", label: label("assets.editor.ownershipTypes.consigned"), tone: "info", when: "De un tercero, bajo nuestra custodia." },
      ],
    },
  };

  const categories = all<{ code: string; name: string; n: number }>(
    `SELECT c.code, c.name, COUNT(a.id) n
       FROM asset_categories c
       LEFT JOIN assets a ON a.category_id = c.id AND a.is_active = 1
      WHERE c.workspace_id = ?
      GROUP BY c.id ORDER BY n DESC, c.code`,
    WORKSPACE_ID,
  );

  const pendingFields = all<{ field: string; n: number }>(
    `SELECT field, COUNT(*) n FROM asset_pending_fields WHERE resolved_at IS NULL GROUP BY field ORDER BY n DESC`,
  );

  const groups = all<{ kind: string; n: number; members: number }>(
    `SELECT k.kind, COUNT(DISTINCT k.id) n, COUNT(ka.asset_id) members
       FROM kits k LEFT JOIN kit_assets ka ON ka.kit_id = k.id
      WHERE k.workspace_id = ? GROUP BY k.kind`,
    WORKSPACE_ID,
  );

  const locations = all<{ code: string; name: string; n: number }>(
    `SELECT l.code, l.name, COUNT(a.id) n
       FROM locations l LEFT JOIN assets a ON a.default_location_id = l.id AND a.is_active = 1
      WHERE l.workspace_id = ? GROUP BY l.id ORDER BY n DESC`,
    WORKSPACE_ID,
  );

  const departments = all<{ code: string; name: string }>(
    `SELECT code, name FROM departments WHERE workspace_id = ? ORDER BY code`,
    WORKSPACE_ID,
  );

  // The fields the asset editor actually shows, in the order it shows them.
  // Hand-listed because it is a UI decision, not a database fact — but it is
  // checked against the editor in the same commit that changes it.
  const columns = [
    { field: "Marca", required: true, what: "Como la escribe el fabricante en el equipo, no como la llamamos nosotros.", example: "SMALLHD" },
    { field: "Modelo", required: true, what: "El modelo del equipo que tienes en la mano, no el de la caja.", example: 'CINE 24"' },
    { field: "Nombre", required: true, what: "Lo arma el app con la marca y el modelo. No se escribe a mano salvo que haga falta.", example: 'SMALLHD CINE 24"' },
    { field: "Serial", required: false, what: "Leído del equipo, uno por uno. Nunca copiado de la fila de arriba.", example: "24DS221670029" },
    { field: "Código", required: true, what: "El número de la etiqueta pegada. Único y permanente. Si no tiene etiqueta, el app le pone uno: escríbelo en el equipo y queda marcado como pendiente.", example: "20194" },
    { field: "Categoría", required: true, what: "De la lista cerrada. Nunca se inventa una nueva.", example: "MON" },
    { field: "Ubicación", required: true, what: "Dónde se guarda en el almacén.", example: locations[0]?.name ?? "—" },
    { field: "Condición", required: true, what: "El estado físico. Solo Bueno, Revisar o Dañado.", example: label("assets.condition.good") },
    { field: "Cantidad", required: true, what: "1 cuando el código es de una unidad. El número real cuando el código es de artículo: cables, adaptadores, gastables, repuestos.", example: "1" },
  ];

  const data = {
    generatedAt: new Date().toISOString(),
    totals: {
      assets: count(`SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1`, WORKSPACE_ID),
      withPending: count(
        `SELECT COUNT(DISTINCT asset_id) n FROM asset_pending_fields WHERE resolved_at IS NULL`,
      ),
      inReview: count(
        `SELECT COUNT(*) n FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
          WHERE a.workspace_id = ? AND a.is_active = 1 AND s.condition_status = 'Review'`,
        WORKSPACE_ID,
      ),
      categories: categories.length,
      cases: groups.find((row) => row.kind === "case")?.n ?? 0,
      kits: groups.find((row) => row.kind === "kit")?.n ?? 0,
      locations: locations.length,
      departments: departments.length,
    },
    vocabularies,
    categories,
    emptyCategories: categories.filter((row) => row.n === 0).map((row) => row.code),
    singleAssetCategories: categories.filter((row) => row.n === 1).map((row) => row.code),
    pendingFields,
    locations,
    departments,
    columns,
    groupKinds: {
      case: { label: label("catalog.kit.kind.case"), hint: label("catalog.kit.kind.caseHint") },
      kit: { label: label("catalog.kit.kind.kit"), hint: label("catalog.kit.kind.kitHint") },
    },
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/guia-data.json`, JSON.stringify(data, null, 1));

  const missing = Object.entries(es).length
    ? JSON.stringify(data).match(/\(falta la clave [^)]+\)/g) ?? []
    : ["es.json no se pudo leer"];

  console.log(`\n═══ datos de las guías, leídos del app ═══`);
  console.log(`  equipos               ${data.totals.assets}`);
  console.log(`  con algo pendiente    ${data.totals.withPending}`);
  console.log(`  en Review (físico)    ${data.totals.inReview}`);
  console.log(`  categorías            ${data.totals.categories} (${data.emptyCategories.length} vacías: ${data.emptyCategories.join(", ") || "ninguna"})`);
  console.log(`  cases / kits          ${data.totals.cases} / ${data.totals.kits}`);
  console.log(`  ubicaciones           ${data.totals.locations}`);
  console.log(`  departamentos         ${data.totals.departments}`);
  console.log(`\n  etiquetas leídas de es.json:`);
  for (const [name, block] of Object.entries(vocabularies)) {
    console.log(`     ${name.padEnd(10)} ${block.values.map((value) => value.label).join(" · ")}`);
  }
  if (missing.length) {
    console.log(`\n  AVISO — claves de traducción que faltan: ${missing.join(", ")}`);
  }
  console.log(`\n-> ${OUT_DIR}/guia-data.json`);

  db.close();
  app.exit(missing.length ? 1 : 0);
};

app.whenReady().then(main).catch((error) => {
  console.error("BUILD_FAILED:", error);
  app.exit(1);
});
