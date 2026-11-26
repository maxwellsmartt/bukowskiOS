// Moves "this asset is missing a field" out of the notes and out of
// condition_status, into asset_pending_fields.
//
// Why both: the import wrote markers like "PENDIENTE (serial) - Leer el serial
// de fabrica" into the notes AND set condition_status = 'Review'. Neither works.
//
//   * The asset search does not look at notes, so the mark is invisible: there
//     was no way to ask the app which equipment still needs a serial.
//   * 'Review' on asset_current_state means "something looks physically wrong,
//     go look at it". All 175 assets in Review are there for missing data and
//     NOT ONE has a physical concern — so a technician filtering Review to find
//     equipment to inspect gets 175 false positives and zero real ones.
//
// So: parse the markers into rows, and hand Review back its meaning. The notes
// keep their prose (they explain what to do), they just stop being the only
// record.
//
// Dry run by default; PENDING_APPLY=1 to write.
//
// Build + run: same esbuild + Electron recipe, --outfile=apps/desktop/tmp-pending.cjs
import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c";
const DRY_RUN = process.env.PENDING_APPLY !== "1";

// The closed list. Anything the notes say that is not one of these is reported
// rather than invented as a new field.
const KNOWN_FIELDS = new Set(["codigo", "serial", "categoria", "ubicacion", "modelo", "cantidad", "nombre"]);

const stripAccents = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "");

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

  const hasTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'asset_pending_fields'")
    .get() as { name: string } | undefined;
  if (!hasTable) {
    console.log("\nLa migración 0032 no corrió todavía. Arranca el app una vez y repite.");
    db.close();
    app.exit(3);
    return;
  }

  const rows = db
    .prepare(
      `SELECT a.id, a.internal_code, a.name, COALESCE(a.notes, '') AS notes, s.condition_status
         FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
        WHERE a.workspace_id = ? AND a.is_active = 1`,
    )
    .all(WORKSPACE_ID) as Array<{
    id: string;
    internal_code: string;
    name: string;
    notes: string;
    condition_status: string;
  }>;

  const marker = /PENDIENTE\s*\(([^)]+)\)\s*-?\s*([^.]*)\.?/gi;
  const planned: Array<{ assetId: string; code: string; field: string; note: string }> = [];
  const unknownFields = new Map<string, number>();
  const reviewWithMarkers = new Set<string>();
  const reviewWithoutMarkers: Array<{ code: string; name: string; notes: string }> = [];

  for (const row of rows) {
    const found: Array<{ field: string; note: string }> = [];
    for (const match of row.notes.matchAll(marker)) {
      const field = stripAccents(match[1].trim().toLowerCase());
      const note = match[2].trim();
      if (!KNOWN_FIELDS.has(field)) {
        unknownFields.set(field, (unknownFields.get(field) ?? 0) + 1);
        continue;
      }
      found.push({ field, note });
    }

    for (const entry of found) {
      planned.push({ assetId: row.id, code: row.internal_code, field: entry.field, note: entry.note });
    }

    if (row.condition_status === "Review") {
      if (found.length) {
        reviewWithMarkers.add(row.id);
      } else {
        // Review with no data marker is the real thing: a physical concern.
        // These keep Review.
        reviewWithoutMarkers.push({ code: row.internal_code, name: row.name, notes: row.notes.slice(0, 80) });
      }
    }
  }

  const byField = new Map<string, number>();
  for (const entry of planned) byField.set(entry.field, (byField.get(entry.field) ?? 0) + 1);

  console.log(`\n${DRY_RUN ? "===== PREVISUALIZACION =====" : "===== APLICANDO ====="}`);
  console.log(`equipos activos                      ${rows.length}`);
  console.log(`pendientes a registrar               ${planned.length}`);
  for (const [field, count] of [...byField.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`   ${field.padEnd(12)} ${count}`);
  }
  console.log(`\nen Review por datos faltantes        ${reviewWithMarkers.size}  -> vuelven a Good`);
  console.log(`en Review por algo fisico            ${reviewWithoutMarkers.length}  -> se quedan en Review`);
  for (const row of reviewWithoutMarkers.slice(0, 10)) {
    console.log(`   ${row.code.padEnd(16)} ${row.name.slice(0, 32).padEnd(34)} ${row.notes}`);
  }
  if (unknownFields.size) {
    console.log(`\ncampos que las notas nombran y no estan en la lista cerrada:`);
    for (const [field, count] of unknownFields) console.log(`   ${field} (${count}) — revisar a mano`);
  }

  if (DRY_RUN) {
    console.log("\n(previsualizacion: no se escribio nada. PENDING_APPLY=1 para aplicar)");
    db.close();
    app.exit(0);
    return;
  }

  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    const insert = db.prepare(
      `INSERT INTO asset_pending_fields (asset_id, field, note, created_at, resolved_at)
       VALUES (?, ?, ?, ?, NULL)
       ON CONFLICT(asset_id, field) DO UPDATE SET note = excluded.note`,
    );
    for (const entry of planned) insert.run(entry.assetId, entry.field, entry.note || null, now);

    // Review goes back to meaning "look at this physically".
    const restore = db.prepare(
      "UPDATE asset_current_state SET condition_status = 'Good', updated_at = ? WHERE asset_id = ? AND condition_status = 'Review'",
    );
    for (const assetId of reviewWithMarkers) restore.run(now, assetId);

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    console.error("FALLO, nada se escribio:", error);
    db.close();
    app.exit(1);
    return;
  }

  const open = db.prepare("SELECT COUNT(*) n FROM asset_pending_fields WHERE resolved_at IS NULL").get() as { n: number };
  const review = db
    .prepare(
      `SELECT COUNT(*) n FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
        WHERE a.workspace_id = ? AND a.is_active = 1 AND s.condition_status = 'Review'`,
    )
    .get(WORKSPACE_ID) as { n: number };
  console.log(`\npendientes abiertos ahora            ${open.n}`);
  console.log(`en Review ahora                      ${review.n}`);

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("MIGRATE_FAILED:", error);
  app.exit(1);
});
