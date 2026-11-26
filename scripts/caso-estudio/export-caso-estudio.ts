// Freezes the Porto Rico data as a case study before the model is rebuilt.
//
// The 411 assets, 57 cases and 3 slips are real inventory the technicians
// levantaron, but they were a deliberate experiment: find out what people get
// wrong with no guidance, then build the system that makes those mistakes
// impossible. So this is evidence, not production data — and every guard the app
// grows from here cites a count in this export. Without it, in three months
// somebody removes a guard because "it gets in the way".
//
// Writes one JSON per table plus a readable RESUMEN.md.
//
// Build + run: same esbuild + Electron recipe as the import scripts, with
// --outfile=apps/desktop/tmp-caso-estudio.cjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { app } from "electron";

import { createLocalDatabaseKeyStore } from "../../apps/desktop/electron/main/services/auth/databaseKeyStore";
import { DatabaseSync } from "../../apps/desktop/electron/main/services/data/nodeSqliteShim";

const USER_DATA = `${process.env.HOME}/Library/Application Support/@bukowski/desktop`;
const OUT = `${process.env.HOME}/Dev/bukowskiOS/.intake/caso-estudio-porto-rico`;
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
  const all = <T,>(sql: string, ...params: unknown[]) => db.prepare(sql).all(...params) as T[];
  const one = (sql: string, ...params: unknown[]) => (db.prepare(sql).get(...params) as { n: number } | undefined)?.n ?? 0;

  mkdirSync(OUT, { recursive: true });
  const dump = (name: string, rows: unknown[]) => {
    writeFileSync(`${OUT}/${name}.json`, JSON.stringify(rows, null, 1));
    console.log(`  ${name.padEnd(26)} ${String(rows.length).padStart(5)} filas`);
  };

  console.log("\n═══ congelando el caso de estudio ═══");

  dump(
    "equipos",
    all(
      `SELECT a.*, s.condition_status, s.operational_status, s.custody_status,
              s.total_quantity, s.available_quantity, s.assigned_quantity, s.checked_out_quantity,
              c.code AS category_code, c.name AS category_name, l.code AS location_code
         FROM assets a
         LEFT JOIN asset_current_state s ON s.asset_id = a.id
         LEFT JOIN asset_categories c ON c.id = a.category_id
         LEFT JOIN locations l ON l.id = a.default_location_id
        WHERE a.workspace_id = ? ORDER BY a.internal_code`,
      WORKSPACE_ID,
    ),
  );
  dump("cases-y-kits", all(`SELECT * FROM kits WHERE workspace_id = ? ORDER BY code`, WORKSPACE_ID));
  dump(
    "cases-miembros",
    all(
      `SELECT k.code AS kit_code, k.name AS kit_name, a.internal_code, a.name AS asset_name, ka.quantity
         FROM kit_assets ka
         JOIN kits k ON k.id = ka.kit_id
         JOIN assets a ON a.id = ka.asset_id
        WHERE k.workspace_id = ? ORDER BY k.code, a.internal_code`,
      WORKSPACE_ID,
    ),
  );
  dump("packing-slips", all(`SELECT * FROM packing_slips WHERE workspace_id = ? ORDER BY id`, WORKSPACE_ID));
  dump(
    "packing-slip-items",
    all(
      `SELECT ps.id AS slip_id, a.internal_code, a.name AS asset_name, psi.*
         FROM packing_slip_items psi
         JOIN packing_slips ps ON ps.id = psi.packing_slip_id
         LEFT JOIN assets a ON a.id = psi.asset_id
        WHERE ps.workspace_id = ? ORDER BY ps.id, a.internal_code`,
      WORKSPACE_ID,
    ),
  );
  dump("proyectos", all(`SELECT * FROM projects WHERE workspace_id = ? ORDER BY code`, WORKSPACE_ID));
  dump("categorias", all(`SELECT * FROM asset_categories WHERE workspace_id = ? ORDER BY code`, WORKSPACE_ID));
  dump("ubicaciones", all(`SELECT * FROM locations WHERE workspace_id = ? ORDER BY code`, WORKSPACE_ID));
  dump("departamentos", all(`SELECT * FROM departments WHERE workspace_id = ? ORDER BY code`, WORKSPACE_ID));

  // The error inventory: each line is the evidence for one guard in the app.
  const counts = {
    equipos: one(`SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1`, WORKSPACE_ID),
    cases: one(`SELECT COUNT(*) n FROM kits WHERE workspace_id = ? AND code LIKE 'CASE-%'`, WORKSPACE_ID),
    miembrosEnCases: one(
      `SELECT COUNT(*) n FROM kit_assets ka JOIN kits k ON k.id = ka.kit_id WHERE k.workspace_id = ? AND k.code LIKE 'CASE-%'`,
      WORKSPACE_ID,
    ),
    codigoProvisional: one(
      `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND internal_code LIKE 'TMP-%'`,
      WORKSPACE_ID,
    ),
    serialVacio: one(
      `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND COALESCE(serial_number,'') = ''`,
      WORKSPACE_ID,
    ),
    enReview: one(
      `SELECT COUNT(*) n FROM assets a JOIN asset_current_state s ON s.asset_id = a.id
        WHERE a.workspace_id = ? AND a.is_active = 1 AND s.condition_status = 'Review'`,
      WORKSPACE_ID,
    ),
    nombreConCantidad: one(
      `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1
         AND (name GLOB '*[0-9]' OR name LIKE '% x %' OR name LIKE '%-[0-9]')`,
      WORKSPACE_ID,
    ),
    sinMarca: one(
      `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND COALESCE(brand,'') = ''`,
      WORKSPACE_ID,
    ),
    sinModelo: one(
      `SELECT COUNT(*) n FROM assets WHERE workspace_id = ? AND is_active = 1 AND COALESCE(model,'') = ''`,
      WORKSPACE_ID,
    ),
  };

  // The database shows 0 duplicate serials — not because the technicians got
  // them right, but because the import cleared them. The errors that justify a
  // guard live in the original sheets, counted by build-evidencia.py.
  const liveDuplicateSerials = all<{ serial_number: string; n: number; codes: string }>(
    `SELECT serial_number, COUNT(*) n, GROUP_CONCAT(internal_code, ' ') codes
       FROM assets WHERE workspace_id = ? AND is_active = 1 AND COALESCE(serial_number,'') <> ''
      GROUP BY serial_number HAVING n > 1 ORDER BY n DESC`,
    WORKSPACE_ID,
  );
  dump("seriales-duplicados-hoy", liveDuplicateSerials);

  type SheetEvidence = {
    filasEnLasHojas: number;
    sinCodigo: number;
    sinSerial: number;
    sinCategoria: number;
    codigoPorDefinir: number;
    codigoGuionOAsterisco: number;
    codigosRepetidos: { distintos: number; filasAfectadas: number; peor: number };
    serialesRepetidos: { distintos: number; filasAfectadas: number; peor: number };
  };
  let sheets: SheetEvidence | null = null;
  try {
    sheets = JSON.parse(readFileSync(`${OUT}/evidencia-hojas.json`, "utf8")) as SheetEvidence;
  } catch {
    console.log("\n  AVISO: falta evidencia-hojas.json — corre primero:");
    console.log("         python3 -I scripts/caso-estudio/build-evidencia.py");
  }

  writeFileSync(`${OUT}/conteos.json`, JSON.stringify({ counts, liveDuplicateSerials, sheets }, null, 1));

  const ev = sheets;
  const resumen = `# Caso de estudio · inventario Porto Rico

Congelado el ${new Date().toISOString().slice(0, 10)} desde la base real, antes de
reconstruir el modelo de datos.

## Qué es esto

Inventario real levantado por los técnicos de VTR, DATA y DIT en agosto de 2026, en
una prueba deliberada: ver qué errores comete la gente inventariando **sin guía y sin
un sistema claro**, para después construir el sistema que los haga imposibles.

No es el inventario de producción. Es la evidencia. Cada guarda que el app gane de
aquí en adelante cita un número de esta carpeta, y por eso la carpeta no se borra:
sin ella, en tres meses alguien quita una guarda porque «molesta».

## Dos conteos distintos, y hay que no confundirlos

**Las hojas originales** dicen qué errores se cometieron de verdad. **La base** dice
cómo quedó el inventario después de repararlo. Para justificar una guarda sirve el
primero.

El ejemplo claro: hoy la base tiene **${liveDuplicateSerials.length} seriales repetidos**, porque la
importación los limpió — las 12 unidades que compartían \`13DS222570029\` entraron con
el serial vacío. Si solo se mirara la base, parecería que ese error nunca pasó.

## Lo que pasó en las hojas

${ev ? `| | |
|---|---|
| Filas levantadas | ${ev.filasEnLasHojas} |
| Sin código | ${ev.sinCodigo} |
| — de esos, escritos \`POR DEFINIR\` | ${ev.codigoPorDefinir} |
| — de esos, un guion o un asterisco | ${ev.codigoGuionOAsterisco} |
| Sin serial | ${ev.sinSerial} |
| Sin categoría | ${ev.sinCategoria} |
| Códigos repetidos | ${ev.codigosRepetidos.distintos} distintos en ${ev.codigosRepetidos.filasAfectadas} filas · el peor en ${ev.codigosRepetidos.peor} |
| Seriales repetidos | ${ev.serialesRepetidos.distintos} distintos en ${ev.serialesRepetidos.filasAfectadas} filas · el peor en ${ev.serialesRepetidos.peor} |

El detalle de cada código y cada serial repetido, con el equipo donde apareció, está
en \`evidencia-hojas.json\`.` : "_(falta `evidencia-hojas.json`: corre `python3 -I scripts/caso-estudio/build-evidencia.py`)_"}

## Cómo quedó la base

| | |
|---|---|
| Equipos cargados | ${counts.equipos} |
| Cases reconstruidos | ${counts.cases} |
| Equipos dentro de un case | ${counts.miembrosEnCases} |
| Con código provisional \`TMP-\` | ${counts.codigoProvisional} |
| Sin serial | ${counts.serialVacio} |
| En condición \`Review\` | ${counts.enReview} |
| Sin marca | ${counts.sinMarca} |
| Sin modelo | ${counts.sinModelo} |

## Los errores que justifican cada guarda

| Error en las hojas | Evidencia | Guarda que lo impide |
|---|---|---|
| El mismo serial arrastrado hacia abajo | ${ev ? `${ev.serialesRepetidos.distintos} seriales en más de un equipo, el peor en ${ev.serialesRepetidos.peor}` : "—"} | Avisar al guardar si el serial ya existe en otro equipo |
| El número del case usado como código | ${ev ? `${ev.codigosRepetidos.distintos} códigos repetidos en ${ev.codigosRepetidos.filasAfectadas} filas` : "—"}; el 1265 en 6 equipos | Avisar si el código coincide con un case existente |
| La cantidad escrita dentro del nombre | \`SDI CABLES 12" - 4\` | El nombre se compone de marca + modelo + rasgo; la cantidad tiene campo propio |
| La marca al final o ausente | ${counts.sinMarca} equipos sin marca en la base | La marca es campo propio y va primera por construcción |
| Tres formas de decir «no tiene código» | ${ev ? `${ev.codigoPorDefinir} \`POR DEFINIR\` + ${ev.codigoGuionOAsterisco} con guion o asterisco` : "—"} | Reconocerlas como «sin código» y ofrecer el siguiente libre |
| Equipos sin categoría | ${ev ? `${ev.sinCategoria} de ${ev.filasEnLasHojas} filas` : "—"} | Avisar en la vista previa del CSV cuántas filas no traen categoría |
| Dato faltante escrito como dato real | ${counts.serialVacio} seriales vacíos sin marca de pendiente | Pendientes como campo propio, buscable |
| Observaciones en una hoja aparte | Las notas del VTR, ligadas solo por posición de fila | La nota es un campo del equipo |

## Los archivos

| Archivo | Qué trae |
|---|---|
| \`equipos.json\` | Los ${counts.equipos} equipos con su estado, categoría y ubicación |
| \`cases-y-kits.json\` | Los ${counts.cases} cases como estaban cargados (como kits) |
| \`cases-miembros.json\` | Qué equipo está en qué case |
| \`packing-slips.json\` + \`packing-slip-items.json\` | Los slips emitidos y su contenido |
| \`proyectos.json\` | Los proyectos cargados |
| \`categorias.json\`, \`ubicaciones.json\`, \`departamentos.json\` | Los catálogos |
| \`evidencia-hojas.json\` | Los errores de las hojas originales, con el detalle de cada uno |
| \`seriales-duplicados-hoy.json\` | Los que quedan en la base (deberían ser cero) |
| \`conteos.json\` | Todo lo anterior en números, para citar |

Las hojas originales de los técnicos siguen en \`.intake/porto-rico-2026-08/\`.
`;
  writeFileSync(`${OUT}/RESUMEN.md`, resumen);
  console.log(`\n  conteos.json y RESUMEN.md escritos`);
  console.log(`\n-> ${OUT}`);

  db.close();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("EXPORT_FAILED:", error);
  app.exit(1);
});
