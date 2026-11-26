// Regenerates the per-item pending list for the warehouse, from the real
// asset_pending_fields table.
//
// The previous version parsed the notes, because that was the only place the
// information lived. It said "137 pendientes de 371" and was two imports out of
// date within a week. Now there is a table, so this is a straight read and can
// be regenerated before any walk through the warehouse.
//
// Ordered by TYPE OF WORK, not by category, because each block is a different
// activity: reading serials is one pass through the shelves, confirming labels
// is another, counting batches is another. Within a block it goes by category so
// you can walk it without jumping from shelf to shelf.
//
// Build + run: same esbuild + Electron recipe, --outfile=apps/desktop/tmp-pendientes.cjs
import { writeFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const OUT = `${process.env.HOME}/Dev/bukowskiOS/docs/import/pendientes-inventario.md`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";

app.setName("bukowskiOS");
app.setPath("userData", USER_DATA);

// What each pending field means as a piece of warehouse work, in the order it
// makes sense to do it: label first, because every other answer hangs off a
// code you can write down.
const WORK = [
  {
    field: "codigo",
    title: "Confirmar la etiqueta y asignar el código real",
    what:
      "Estos equipos entraron con un código provisional (`TMP-...`) porque la hoja no traía uno, " +
      "o porque el que traía ya estaba en uso por otro equipo. Hay que ver el equipo, leer la " +
      "etiqueta pegada, y cargar ese número. Si no tiene etiqueta, se le asigna el siguiente libre " +
      "y se etiqueta.",
    warning: "No imprimir etiquetas de códigos que empiecen con `TMP-`: son provisionales.",
  },
  {
    field: "serial",
    title: "Leer el serial del equipo",
    what:
      "Entraron sin serial, o con uno que estaba repetido en varias filas de la hoja (el caso del " +
      "`13DS222570029`, que aparecía en 12 equipos de 5 modelos distintos). Hay que leerlo del " +
      "equipo físico, uno por uno. Si de verdad no tiene serial visible, se marca N/A y queda cerrado.",
    warning: null,
  },
  {
    field: "categoria",
    title: "Confirmar la categoría",
    what:
      "La hoja no traía categoría y se infirió por el nombre. Hay que confirmar que la que quedó es " +
      "la correcta. Se puede hacer desde la pantalla, sin tener el equipo en la mano.",
    warning: null,
  },
  {
    field: "cantidad",
    title: "Contar el lote",
    what: "Son lotes donde la cantidad de la hoja no cuadraba o no estaba. Hay que contarlos físicamente.",
    warning: null,
  },
  {
    field: "modelo",
    title: "Confirmar el modelo",
    what: "Falta el modelo, o el que trae la hoja no corresponde al equipo. Se lee del equipo, no de la caja.",
    warning: null,
  },
  {
    field: "nombre",
    title: "Confirmar el nombre",
    what: "El nombre de la hoja era genérico o ambiguo. Con la marca y el modelo correctos, el app lo arma solo.",
    warning: null,
  },
  {
    field: "ubicacion",
    title: "Definir dónde se guarda",
    what: "Falta decir en qué zona del almacén vive. Depende de que las zonas estén definidas.",
    warning: null,
  },
] as const;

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

  const rows = db
    .prepare(
      `SELECT p.field, p.note, a.internal_code, a.name, a.serial_number,
              COALESCE(c.code, '—') AS category_code, COALESCE(c.name, 'Sin categoría') AS category_name,
              COALESCE((SELECT k.code FROM kit_assets ka JOIN kits k ON k.id = ka.kit_id
                         WHERE ka.asset_id = a.id AND k.is_active = 1 LIMIT 1), '') AS group_code
         FROM asset_pending_fields p
         JOIN assets a ON a.id = p.asset_id
         LEFT JOIN asset_categories c ON c.id = a.category_id
        WHERE p.resolved_at IS NULL AND a.workspace_id = ? AND a.is_active = 1
        ORDER BY c.code, a.name, a.internal_code`,
      WORKSPACE_ID,
    )
    .all(WORKSPACE_ID) as Array<{
    field: string;
    note: string | null;
    internal_code: string;
    name: string;
    serial_number: string | null;
    category_code: string;
    category_name: string;
    group_code: string;
  }>;

  const assetsWithPending = new Set(rows.map((row) => row.internal_code)).size;
  const totalAssets = (
    db.prepare(`SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1`).get(WORKSPACE_ID) as {
      n: number;
    }
  ).n;
  const byField = new Map<string, typeof rows>();
  for (const row of rows) byField.set(row.field, [...(byField.get(row.field) ?? []), row]);

  const blocks = WORK.filter((work) => (byField.get(work.field) ?? []).length);
  const unexpected = [...byField.keys()].filter((field) => !WORK.some((work) => work.field === field));

  const lines: string[] = [];
  lines.push("# Pendientes del inventario — lista de revisión");
  lines.push("");
  lines.push(
    `Generado del sistema el ${new Date().toISOString().slice(0, 10)} con ` +
      "`scripts/guias/build-pendientes.ts`. **No se edita a mano:** se vuelve a generar.",
  );
  lines.push("");
  lines.push(
    `**${assetsWithPending} equipos** tienen algo pendiente, de ${totalAssets} cargados — ` +
      `${rows.length} pendientes en total, porque un equipo puede tener más de uno.`,
  );
  lines.push("");
  lines.push("## Cómo usar esta lista");
  lines.push("");
  lines.push(
    "Está ordenada por **tipo de trabajo**, no por categoría, porque cada bloque es una actividad " +
      "distinta: leer seriales es una pasada por el almacén, confirmar etiquetas es otra, contar lotes " +
      "es otra. Dentro de cada bloque van por categoría para poder recorrerlos sin brincar de un " +
      "estante a otro.",
  );
  lines.push("");
  lines.push("En el app los mismos equipos se encuentran así:");
  lines.push("");
  lines.push("- Buscar el nombre del campo —`serial`, `categoria`, `codigo`— trae los que lo tienen pendiente.");
  lines.push("- La columna **Pendiente** de la tabla de equipos dice qué le falta a cada uno.");
  lines.push(
    "- La condición `Revisar` ya **no** significa «falta un dato»: significa que hay algo " +
      "físicamente raro. Son dos cosas distintas y ahora se filtran por separado.",
  );
  lines.push("");
  lines.push("| Trabajo | Equipos |");
  lines.push("|---|---|");
  for (const work of blocks) {
    lines.push(`| ${work.title} | ${(byField.get(work.field) ?? []).length} |`);
  }
  lines.push("");

  for (const work of blocks) {
    const items = byField.get(work.field) ?? [];
    lines.push("---");
    lines.push("");
    lines.push(`## ${work.title}`);
    lines.push("");
    lines.push(`**${items.length} equipos.** ${work.what}`);
    lines.push("");
    if (work.warning) {
      lines.push(`> ${work.warning}`);
      lines.push("");
    }

    const byCategory = new Map<string, typeof items>();
    for (const item of items) {
      const label = `${item.category_code} · ${item.category_name}`;
      byCategory.set(label, [...(byCategory.get(label) ?? []), item]);
    }

    for (const [category, categoryItems] of byCategory) {
      lines.push(`### ${category} (${categoryItems.length})`);
      lines.push("");
      lines.push("| | Código | Equipo | Serial | Case |");
      lines.push("|---|---|---|---|---|");
      for (const item of categoryItems) {
        const serial = (item.serial_number ?? "").trim() || "—";
        lines.push(
          `| ☐ | \`${item.internal_code}\` | ${item.name} | ${serial} | ${item.group_code || "—"} |`,
        );
      }
      lines.push("");
    }
  }

  if (unexpected.length) {
    lines.push("---");
    lines.push("");
    lines.push("## Campos que el generador no conoce");
    lines.push("");
    lines.push(
      `Aparecieron en la base y no están en la lista de tipos de trabajo: ${unexpected.join(", ")}. ` +
        "Hay que agregarlos a `WORK` en el generador o corregir el dato.",
    );
    lines.push("");
  }

  writeFileSync(OUT, `${lines.join("\n")}\n`);

  console.log(`\n═══ lista de pendientes ═══`);
  console.log(`  equipos con algo pendiente   ${assetsWithPending} de ${totalAssets}`);
  console.log(`  pendientes en total          ${rows.length}`);
  for (const work of blocks) {
    console.log(`     ${work.field.padEnd(12)} ${(byField.get(work.field) ?? []).length}`);
  }
  if (unexpected.length) console.log(`  AVISO — campos desconocidos: ${unexpected.join(", ")}`);
  console.log(`\n-> ${OUT}`);

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("BUILD_FAILED:", error);
  app.exit(1);
});
