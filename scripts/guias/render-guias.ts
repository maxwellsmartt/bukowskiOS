// Renders the two printed pieces the warehouse needs, from guia-data.json.
//
// Two pieces, not three sheets, because the old quick reference was fighting two
// jobs on the same paper. A poster is read standing up, a metre away, with your
// hands full: few words, big type, no lookup tables. A sheet is read on a
// clipboard with the equipment in front of you: that is where the tables belong.
//
// Colour carries meaning here, and it is THE SAME colour the app uses, so
// "amber means check this" is learned once and works on both. The app's tokens
// are tuned for a dark screen (--accent-success #6ea987 etc.) and go washed out
// on paper, so each one is pushed to print saturation at the same hue.
//
// Run build-guia-data.ts first. Writes the PDFs to ~/Desktop/guias-inventario/.
//
// Build + run: same esbuild + Electron recipe, --outfile=apps/desktop/tmp-render-guias.cjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { BrowserWindow, app } from "electron";

import { MANUAL_SECTIONS, type ManualSection } from "./manual-sections";

const REPO = `${process.env.HOME}/Dev/bukowskiOS`;
const DATA = `${REPO}/.intake/guias/guia-data.json`;
const OUT = process.env.GUIAS_OUT ?? `${process.env.HOME}/Desktop/guias-inventario`;

app.setName("bukowskiOS");

type Tone = "ok" | "warn" | "bad" | "info";

type GuiaData = {
  generatedAt: string;
  totals: Record<string, number>;
  vocabularies: Record<
    string,
    {
      title: string;
      question: string;
      note?: string;
      values: Array<{ stored: string; label: string; tone: Tone; when: string }>;
    }
  >;
  categories: Array<{ code: string; name: string; n: number }>;
  emptyCategories: string[];
  singleAssetCategories: string[];
  pendingFields: Array<{ field: string; n: number }>;
  locations: Array<{ code: string; name: string; n: number }>;
  departments: Array<{ code: string; name: string }>;
  columns: Array<{ field: string; required: boolean; what: string; example: string }>;
  groupKinds: Record<string, { label: string; hint: string }>;
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The app's accent hues at print saturation. Same hue family so a technician
 * recognizes the meaning across paper and screen; darker and more saturated so
 * it survives toner and a warehouse light.
 */
const SHARED_CSS = `
  :root {
    --ink: #16191d;
    --ink-soft: #4a5058;
    --ink-faint: #878d96;
    --rule: #d4d8de;
    --rule-soft: #e8eaee;
    --paper: #ffffff;
    --paper-tint: #f6f7f9;

    /* app --accent-success #6ea987 */ --ok: #2f7d55;        --ok-bg: #e8f3ec;
    /* app --accent-warning #c89a56 */ --warn: #9a6a16;      --warn-bg: #fbf2e0;
    /* app --accent-critical #d27070 */ --bad: #b23c3c;      --bad-bg: #fbeaea;
    /* app --accent-info #9fb2c7    */ --info: #3f648f;      --info-bg: #e9eff6;
  }

  * { box-sizing: border-box; }

  html, body {
    margin: 0;
    padding: 0;
    background: var(--paper);
    color: var(--ink);
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .tone-ok   { --tone: var(--ok);   --tone-bg: var(--ok-bg); }
  .tone-warn { --tone: var(--warn); --tone-bg: var(--warn-bg); }
  .tone-bad  { --tone: var(--bad);  --tone-bg: var(--bad-bg); }
  .tone-info { --tone: var(--info); --tone-bg: var(--info-bg); }

  .kicker {
    font-size: 8pt;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--ink-faint);
    font-weight: 600;
  }

  .masthead {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16pt;
    padding-bottom: 8pt;
    border-bottom: 2.5pt solid var(--ink);
  }

  .masthead h1 {
    margin: 2pt 0 0;
    font-size: 26pt;
    line-height: 1.02;
    letter-spacing: -0.015em;
    font-weight: 700;
  }

  .masthead .meta { text-align: right; font-size: 7.5pt; color: var(--ink-faint); line-height: 1.5; }

  .chip {
    display: inline-block;
    padding: 1.5pt 6pt;
    border: 1pt solid var(--tone, var(--rule));
    border-radius: 3pt;
    background: var(--tone-bg, transparent);
    color: var(--tone, var(--ink));
    font-size: 8pt;
    font-weight: 700;
    white-space: nowrap;
  }

  .mono {
    font-family: "SFMono-Regular", Menlo, Consolas, monospace;
    font-size: 8.5pt;
    letter-spacing: -0.01em;
  }

  table { width: 100%; border-collapse: collapse; }
  th {
    text-align: left;
    font-size: 7pt;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-faint);
    font-weight: 600;
    padding: 0 6pt 3pt 0;
    border-bottom: 1pt solid var(--rule);
  }
  td {
    padding: 4pt 6pt 4pt 0;
    font-size: 8.5pt;
    line-height: 1.35;
    border-bottom: 0.5pt solid var(--rule-soft);
    vertical-align: top;
  }
  tr:last-child td { border-bottom: none; }
`;

const buildPoster = (data: GuiaData) => {
  const axis = (key: string, tone: Tone) => {
    const block = data.vocabularies[key];
    return `
      <div class="axis tone-${tone}">
        <div class="axis-head">
          <span class="axis-name">${escapeHtml(block.title.split(" · ")[0])}</span>
          <span class="axis-q">${escapeHtml(block.question)}</span>
        </div>
        <div class="axis-values">
          ${block.values
            .slice(0, 4)
            .map((value) => `<span class="chip tone-${value.tone}">${escapeHtml(value.label)}</span>`)
            .join("")}
        </div>
      </div>`;
  };

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Cómo inventariamos</title><style>
${SHARED_CSS}
@page { size: A3; margin: 14mm; }
body { font-size: 11pt; }
.masthead h1 { font-size: 40pt; }
.lede { margin: 10pt 0 0; font-size: 12.5pt; line-height: 1.4; color: var(--ink-soft); max-width: 62ch; }

.section { margin-top: 20pt; }
.section > h2 {
  margin: 0 0 10pt;
  font-size: 9pt;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--ink-faint);
  font-weight: 700;
}

/* The one question that decides what a row is. */
.tree-q {
  margin: 0 0 12pt;
  font-size: 19pt;
  line-height: 1.22;
  font-weight: 700;
  letter-spacing: -0.012em;
}
.tree { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12pt; }
.branch {
  border: 1.5pt solid var(--tone);
  border-top-width: 7pt;
  border-radius: 5pt;
  padding: 11pt 12pt 13pt;
  background: var(--tone-bg);
}
.branch .answer { font-size: 9pt; font-weight: 700; color: var(--tone); letter-spacing: 0.06em; text-transform: uppercase; }
.branch .what { margin: 5pt 0 7pt; font-size: 21pt; font-weight: 700; line-height: 1; letter-spacing: -0.02em; }
.branch .rule { font-size: 10.5pt; line-height: 1.4; color: var(--ink); font-weight: 600; }
.branch .eg { margin-top: 8pt; font-size: 9.5pt; line-height: 1.4; color: var(--ink-soft); }

.rules { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10pt; }
.rule-card { border-top: 3pt solid var(--ink); padding-top: 8pt; }
.rule-card .n { font-size: 8pt; font-weight: 700; color: var(--ink-faint); letter-spacing: 0.1em; }
.rule-card p { margin: 4pt 0 0; font-size: 11pt; line-height: 1.33; font-weight: 600; }

.axes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12pt; }
.axis { border-left: 5pt solid var(--tone); padding: 2pt 0 2pt 11pt; }
.axis-head { display: flex; flex-direction: column; gap: 1pt; }
.axis-name { font-size: 13pt; font-weight: 700; letter-spacing: -0.01em; }
.axis-q { font-size: 9.5pt; color: var(--ink-soft); }
.axis-values { display: flex; flex-wrap: wrap; gap: 4pt; margin-top: 7pt; }
.axes-note { margin: 9pt 0 0; font-size: 9.5pt; color: var(--ink-soft); line-height: 1.4; }

.never { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7pt 20pt; }
.never div { font-size: 10.5pt; line-height: 1.38; padding-left: 15pt; position: relative; }
.never div::before {
  content: "✕";
  position: absolute;
  left: 0;
  top: 0;
  color: var(--bad);
  font-weight: 700;
}

.closing {
  margin-top: 22pt;
  padding-top: 10pt;
  border-top: 2.5pt solid var(--ink);
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16pt;
}
.closing strong { font-size: 13pt; letter-spacing: -0.01em; }
.closing span { font-size: 8.5pt; color: var(--ink-faint); }
</style></head><body>

<div class="masthead">
  <div>
    <div class="kicker">Metadata Cine · Almacén</div>
    <h1>Cómo inventariamos</h1>
  </div>
  <div class="meta">
    ${data.totals.assets} equipos · ${data.totals.categories} categorías<br>
    ${data.totals.cases} cases · ${data.totals.departments} departamentos<br>
    Generado del sistema el ${data.generatedAt.slice(0, 10)}
  </div>
</div>

<p class="lede">
  Un inventario sirve cuando cualquiera puede responder tres preguntas sin llamar a nadie:
  <strong>qué es</strong>, <strong>dónde está</strong> y <strong>si se puede usar</strong>.
</p>

<div class="section">
  <h2>Antes de registrar nada</h2>
  <p class="tree-q">Si mañana se daña uno, ¿necesito saber cuál de todos es?</p>
  <div class="tree">
    <div class="branch tone-ok">
      <div class="answer">Sí</div>
      <div class="what">Código individual</div>
      <div class="rule">Un código · cantidad 1</div>
      <div class="eg">Monitores, transmisores, laptops, carros. Serial de fábrica, o se va a servicio solo, o cuesta lo suficiente para que importe cuál fue.</div>
    </div>
    <div class="branch tone-info">
      <div class="answer">No</div>
      <div class="what">Código de artículo</div>
      <div class="rule">Un código · cantidad real</div>
      <div class="eg">Cables, adaptadores, tornillos, gomas. El código dice el tipo: especificación, calibre y largo. Debajo hay ocho y da igual cuál sale.</div>
    </div>
    <div class="branch tone-bad">
      <div class="answer">Nunca</div>
      <div class="what">Sin código</div>
      <div class="rule">No existe</div>
      <div class="eg">Sin código no se puede pedir un reemplazo sin mandar fotos. Si no sabes el código todavía, se registra igual y se marca <strong>código pendiente</strong>.</div>
    </div>
  </div>
</div>

<div class="section">
  <h2>Las cinco reglas que resuelven casi todo</h2>
  <div class="rules">
    <div class="rule-card"><div class="n">01</div><p>Un equipo, un código. No se repite, no se reutiliza y no cambia nunca.</p></div>
    <div class="rule-card"><div class="n">02</div><p>El código dice qué es. El case dice dónde está. Son cosas distintas.</p></div>
    <div class="rule-card"><div class="n">03</div><p>El serial se lee del equipo, nunca de la fila de arriba.</p></div>
    <div class="rule-card"><div class="n">04</div><p>Lo que se rastrea uno por uno lleva código propio y cantidad 1. Lo demás, un código por artículo con la cantidad real.</p></div>
    <div class="rule-card"><div class="n">05</div><p>Si no sabes un dato, no lo inventes: se marca pendiente.</p></div>
  </div>
</div>

<div class="section">
  <h2>Un equipo tiene tres estados, no uno</h2>
  <div class="axes">
    ${axis("condicion", "ok")}
    ${axis("custodia", "info")}
    ${axis("propiedad", "warn")}
  </div>
  <p class="axes-note">
    Un monitor puede estar <strong>físicamente perfecto</strong>, estar <strong>en manos de Frankie en set</strong>
    y ser <strong>rentado</strong>, todo a la vez. Son tres preguntas distintas y cada una tiene su propia columna.
    La custodia la calcula el sistema solo: no se escribe a mano.
  </p>
</div>

<div class="section">
  <h2>Lo que nunca se hace</h2>
  <div class="never">
    <div>Arrastrar el serial hacia abajo. Cada serial se lee del equipo.</div>
    <div>Usar el número del case como código de lo que va adentro.</div>
    <div>Repetir un código porque «es el mismo modelo».</div>
    <div>Dejar un equipo en POR DEFINIR, con guion o con asterisco.</div>
    <div>Escribir la cantidad dentro del nombre.</div>
    <div>Meter comentarios en la columna de condición.</div>
    <div>Poner un dato inventado en lugar de marcarlo pendiente.</div>
    <div>Trabajar encima de una plantilla vieja en vez de una limpia.</div>
  </div>
</div>

<div class="closing">
  <strong>Ante cualquier duda: se pregunta antes de escribir.</strong>
  <span>Un dato inventado es peor que uno ausente, porque el ausente se ve y el inventado se confía.</span>
</div>

</body></html>`;
};

const buildSheet = (data: GuiaData) => {
  const vocabTable = (key: string) => {
    const block = data.vocabularies[key];
    return `
      <div class="vocab">
        <h3>${escapeHtml(block.title)}</h3>
        ${block.note ? `<p class="vocab-note">${escapeHtml(block.note)}</p>` : ""}
        <table>
          <thead><tr><th style="width:21%">Lo que muestra el app</th><th style="width:19%">Valor guardado</th><th>Cuándo se usa</th></tr></thead>
          <tbody>
            ${block.values
              .map(
                (value) => `<tr>
                  <td><span class="chip tone-${value.tone}">${escapeHtml(value.label)}</span></td>
                  <td class="mono">${escapeHtml(value.stored)}</td>
                  <td>${escapeHtml(value.when)}</td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>`;
  };

  const categoryCells = data.categories
    .map((row) => {
      const flag = row.n === 0 ? " is-empty" : row.n === 1 ? " is-thin" : "";
      return `<span class="cat${flag}"><b class="mono">${escapeHtml(row.code)}</b> ${escapeHtml(row.name)} <i>${row.n}</i></span>`;
    })
    .join("");

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Referencia de inventario</title><style>
${SHARED_CSS}
@page { size: A4; margin: 11mm; }
body { font-size: 9pt; }
td { padding: 2.5pt 6pt 2.5pt 0; }
th { padding: 0 6pt 2.5pt 0; }
.page { page-break-after: always; }
.page:last-child { page-break-after: auto; }
.masthead h1 { font-size: 21pt; }

.section { margin-top: 10pt; }
.section > h2 {
  margin: 0 0 5pt;
  font-size: 8pt;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink-faint);
  font-weight: 700;
}

.formula {
  display: flex;
  align-items: baseline;
  gap: 10pt;
  padding: 9pt 11pt;
  border: 1.5pt solid var(--ink);
  border-radius: 4pt;
  background: var(--paper-tint);
  margin-bottom: 9pt;
}
.formula .lhs { font-size: 7.5pt; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-faint); font-weight: 700; white-space: nowrap; }
.formula .rhs { font-size: 13pt; font-weight: 700; letter-spacing: -0.01em; }
.formula .eg { margin-left: auto; font-size: 9pt; color: var(--ink-soft); }

.req { font-size: 7pt; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700; color: var(--bad); }
.opt { font-size: 7pt; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700; color: var(--ink-faint); }

.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 11pt; }
.card { border: 1pt solid var(--rule); border-radius: 4pt; padding: 9pt 10pt; }
.card h3 { margin: 0 0 4pt; font-size: 10.5pt; letter-spacing: -0.01em; }
.card p { margin: 0; font-size: 8.5pt; line-height: 1.4; color: var(--ink-soft); }

.missing { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10pt; }
.missing .card { border-left: 4pt solid var(--tone); }
.missing .card h3 { font-family: "SFMono-Regular", Menlo, Consolas, monospace; font-size: 10pt; color: var(--tone); }

.vocab { margin-bottom: 7pt; }
.vocab h3 { margin: 0 0 2pt; font-size: 10pt; letter-spacing: -0.01em; }
.vocab-note { margin: 0 0 5pt; font-size: 8pt; color: var(--ink-soft); font-style: italic; }

.cats { display: flex; flex-wrap: wrap; gap: 4pt; }
.cat {
  display: inline-flex;
  align-items: baseline;
  gap: 4pt;
  padding: 3pt 7pt;
  border: 0.75pt solid var(--rule);
  border-radius: 3pt;
  font-size: 8pt;
}
.cat b { font-weight: 700; }
.cat i { font-style: normal; color: var(--ink-faint); font-variant-numeric: tabular-nums; }
.cat.is-thin { border-color: var(--warn); background: var(--warn-bg); }
.cat.is-empty { border-color: var(--rule-soft); color: var(--ink-faint); background: var(--paper-tint); }
.cats-note { margin: 6pt 0 0; font-size: 8pt; color: var(--ink-soft); line-height: 1.4; }

.checklist { display: grid; grid-template-columns: 1fr 1fr; gap: 3pt 18pt; page-break-inside: avoid; }
.checklist div { font-size: 8.5pt; line-height: 1.4; padding-left: 15pt; position: relative; }
.checklist div::before {
  content: "";
  position: absolute;
  left: 0;
  top: 1.5pt;
  width: 8pt;
  height: 8pt;
  border: 1pt solid var(--ink-soft);
  border-radius: 1.5pt;
}

.footer {
  margin-top: 9pt;
  padding-top: 5pt;
  border-top: 1pt solid var(--rule);
  display: flex;
  justify-content: space-between;
  font-size: 7.5pt;
  color: var(--ink-faint);
}
</style></head><body>

<div class="page">
  <div class="masthead">
    <div>
      <div class="kicker">Metadata Cine · Almacén</div>
      <h1>Registrar un equipo</h1>
    </div>
    <div class="meta">Cara 1 de 2<br>${data.generatedAt.slice(0, 10)}</div>
  </div>

  <div class="section">
    <h2>El nombre lo arma el app</h2>
    <div class="formula">
      <span class="lhs">Siempre</span>
      <span class="rhs">MARCA + MODELO</span>
      <span class="eg">SMALLHD + CINE 24" &nbsp;→&nbsp; <b>SMALLHD CINE 24"</b></span>
    </div>
    <p class="card" style="border:none;padding:0">
      Llenas marca y modelo, y el nombre aparece solo. Por eso la cantidad no puede quedar
      dentro del nombre y la marca no puede quedar al final: ya no se escriben en la misma casilla.
      Solo si de verdad hace falta, puedes escribirlo a mano.
    </p>
  </div>

  <div class="section">
    <h2>Qué va en cada campo</h2>
    <table>
      <thead><tr><th style="width:15%">Campo</th><th style="width:10%"></th><th>Qué se escribe</th><th style="width:22%">Ejemplo</th></tr></thead>
      <tbody>
        ${data.columns
          .map(
            (column) => `<tr>
              <td><b>${escapeHtml(column.field)}</b></td>
              <td><span class="${column.required ? "req" : "opt"}">${column.required ? "obligatorio" : "si tiene"}</span></td>
              <td>${escapeHtml(column.what)}</td>
              <td class="mono">${escapeHtml(column.example)}</td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="section">
    <h2>Cuando un dato no está</h2>
    <div class="missing">
      <div class="card tone-ok"><h3>N/A</h3><p>Este equipo no tiene ese dato y nunca lo va a tener. Un cable no tiene serial. Está cerrado: no genera trabajo.</p></div>
      <div class="card tone-warn"><h3>Pendiente</h3><p>El dato existe pero no lo tengo a mano. Se marca en el campo «Pendiente» del equipo y queda buscable. Alguien tiene que ir a mirarlo.</p></div>
      <div class="card tone-info"><h3>Vacío</h3><p>Nadie pasó por aquí todavía. No dice si falta o no aplica — por eso conviene no dejarlo así.</p></div>
    </div>
  </div>

  <div class="section">
    <h2>Case y kit agrupan, pero no son lo mismo</h2>
    <div class="pair">
      <div class="card tone-info" style="border-left:4pt solid var(--info)">
        <h3>${escapeHtml(data.groupKinds.case.label)}</h3>
        <p>${escapeHtml(data.groupKinds.case.hint)}</p>
      </div>
      <div class="card tone-warn" style="border-left:4pt solid var(--warn)">
        <h3>${escapeHtml(data.groupKinds.kit.label)}</h3>
        <p>${escapeHtml(data.groupKinds.kit.hint)}</p>
      </div>
    </div>
  </div>

  <div class="footer">
    <span>Referencia de inventario · generada del sistema</span>
    <span>Cara 1 de 2</span>
  </div>
</div>

<div class="page">
  <div class="masthead">
    <div>
      <div class="kicker">Metadata Cine · Almacén</div>
      <h1>Los valores exactos</h1>
    </div>
    <div class="meta">Cara 2 de 2<br>Listas cerradas: no se inventan valores</div>
  </div>

  <div class="section">
    <h2>Los tres estados, con lo que muestra el app</h2>
    ${vocabTable("condicion")}
    ${vocabTable("custodia")}
    ${vocabTable("propiedad")}
  </div>

  <div class="section">
    <h2>Las ${data.totals.categories} categorías del sistema</h2>
    <div class="cats">${categoryCells}</div>
    <p class="cats-note">
      El número es cuántos equipos hay hoy en cada una.
      ${data.singleAssetCategories.length ? `En ámbar, las que tienen un solo equipo (${data.singleAssetCategories.join(", ")}): casi siempre ese equipo va en otra. ` : ""}
      ${data.emptyCategories.length ? `En gris, las que quedaron vacías (${data.emptyCategories.join(", ")}). ` : ""}
      Si algo no encaja en ninguna, se consulta: agregar una categoría es una decisión, no un trámite.
    </p>
  </div>

  <div class="section">
    <h2>Antes de dar por cerrada una hoja</h2>
    <div class="checklist">
      <div>Ningún código aparece dos veces.</div>
      <div>Ningún serial aparece dos veces.</div>
      <div>Ningún equipo quedó sin código ni en POR DEFINIR.</div>
      <div>Todas las filas tienen categoría.</div>
      <div>La condición usa solo Bueno, Revisar o Dañado.</div>
      <div>Las marcas están escritas igual en todas las filas.</div>
      <div>Ningún nombre lleva la cantidad adentro.</div>
      <div>Los accesorios no repiten el serial de su equipo.</div>
      <div>Si a un equipo le falta una pieza, está marcado — no basta con que encienda.</div>
      <div>Lo que falta está marcado como pendiente, no vacío.</div>
      <div>Si es packing slip: todos los códigos ya existen.</div>
    </div>
  </div>

  <div class="footer">
    <span>${data.totals.assets} equipos · ${data.totals.withPending} con algo pendiente · ${data.totals.inReview} a revisar físicamente</span>
    <span>Cara 2 de 2</span>
  </div>
</div>

</body></html>`;
};

// One window for both renders. Destroying and recreating one between loads made
// the second loadFile fail with a bare ERR_FAILED.
let renderWindow: BrowserWindow | null = null;

/** Minimal inline markdown: **bold**, `code`. Escaped first, so prose is safe. */
const inline = (value: string) =>
  escapeHtml(value)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, '<code class="mono">$1</code>');

const buildManual = (data: GuiaData) => {
  const vocabRows = (key: string) => {
    const block = data.vocabularies[key];
    return `<table>
      <thead><tr><th style="width:20%">Lo que muestra el app</th><th style="width:18%">Valor guardado</th><th>Cuándo se usa</th></tr></thead>
      <tbody>${block.values
        .map(
          (value) => `<tr>
            <td><span class="chip tone-${value.tone}">${escapeHtml(value.label)}</span></td>
            <td class="mono">${escapeHtml(value.stored)}</td>
            <td>${escapeHtml(value.when)}</td>
          </tr>`,
        )
        .join("")}</tbody></table>`;
  };

  const tables: Record<string, () => string> = {
    columns: () => `<table>
      <thead><tr><th style="width:14%">Campo</th><th style="width:11%"></th><th>Qué se escribe</th><th style="width:20%">Ejemplo</th></tr></thead>
      <tbody>${data.columns
        .map(
          (column) => `<tr>
            <td><strong>${escapeHtml(column.field)}</strong></td>
            <td><span class="${column.required ? "req" : "opt"}">${column.required ? "obligatorio" : "si tiene"}</span></td>
            <td>${escapeHtml(column.what)}</td>
            <td class="mono">${escapeHtml(column.example)}</td>
          </tr>`,
        )
        .join("")}</tbody></table>`,
    condicion: () =>
      `${vocabRows("condicion")}<p class="axis-caption">Y los otros dos ejes:</p>${vocabRows("custodia")}${vocabRows("propiedad")}`,
    custodia: () => vocabRows("custodia"),
    propiedad: () => vocabRows("propiedad"),
    categorias: () =>
      `<div class="cats">${data.categories
        .map((row) => {
          const flag = row.n === 0 ? " is-empty" : row.n === 1 ? " is-thin" : "";
          return `<span class="cat${flag}"><b class="mono">${escapeHtml(row.code)}</b> ${escapeHtml(row.name)} <i>${row.n}</i></span>`;
        })
        .join("")}</div>
      <p class="cats-note">El número es cuántos equipos hay hoy. ${
        data.singleAssetCategories.length
          ? `En ámbar, las que tienen un solo equipo (${data.singleAssetCategories.join(", ")}). `
          : ""
      }${data.emptyCategories.length ? `En gris, las que quedaron vacías (${data.emptyCategories.join(", ")}). ` : ""}Esta lista sale de la base: es la que el app ofrece hoy.</p>`,
    pendientes: () =>
      data.pendingFields.length
        ? `<table>
            <thead><tr><th style="width:24%">Campo pendiente</th><th style="width:16%">Equipos</th><th>Qué hay que hacer</th></tr></thead>
            <tbody>${data.pendingFields
              .map(
                (row) => `<tr>
                  <td><span class="chip tone-warn">${escapeHtml(row.field)}</span></td>
                  <td class="mono">${row.n}</td>
                  <td>Buscar <code class="mono">${escapeHtml(row.field)}</code> en Equipos los trae todos.</td>
                </tr>`,
              )
              .join("")}</tbody></table>
            <p class="cats-note">Son los pendientes abiertos hoy. La lista equipo por equipo está en <code class="mono">docs/import/pendientes-inventario.md</code>, que se genera del sistema.</p>`
        : `<p class="cats-note">Hoy no hay ningún pendiente abierto.</p>`,
    grupos: () => `<div class="pair">
      <div class="card tone-info" style="border-left:4pt solid var(--info)">
        <h3>${escapeHtml(data.groupKinds.case.label)}</h3>
        <p>${escapeHtml(data.groupKinds.case.hint)}</p>
      </div>
      <div class="card tone-warn" style="border-left:4pt solid var(--warn)">
        <h3>${escapeHtml(data.groupKinds.kit.label)}</h3>
        <p>${escapeHtml(data.groupKinds.kit.hint)}</p>
      </div>
    </div>`,
  };

  const renderSection = (section: ManualSection) => `
    <section class="chapter">
      <div class="chapter-head">
        <span class="chapter-number">${escapeHtml(section.number)}</span>
        <h2>${escapeHtml(section.title)}</h2>
      </div>
      ${section.lede ? `<p class="chapter-lede">${inline(section.lede)}</p>` : ""}
      ${(section.body ?? []).map((paragraph) => `<p>${inline(paragraph)}</p>`).join("")}
      ${(section.list ?? [])
        .map(
          (group) => `<div class="steps">
            <h3>${escapeHtml(group.title)}</h3>
            <ol>${group.items.map((item) => `<li>${inline(item)}</li>`).join("")}</ol>
          </div>`,
        )
        .join("")}
      ${section.table ? tables[section.table]() : ""}
      ${
        section.checklist
          ? `<div class="checklist">${section.checklist.map((item) => `<div>${inline(item)}</div>`).join("")}</div>`
          : ""
      }
      ${(section.callouts ?? [])
        .map(
          (callout) => `<div class="callout tone-${
            callout.kind === "note" ? "info" : callout.kind === "warn" ? "warn" : callout.kind === "bad" ? "bad" : "ok"
          }">
            ${callout.title ? `<strong>${escapeHtml(callout.title)}</strong>` : ""}
            <p>${inline(callout.body)}</p>
          </div>`,
        )
        .join("")}
    </section>`;

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Manual de inventario</title><style>
${SHARED_CSS}
@page { size: A4; margin: 16mm 15mm 14mm; }
body { font-size: 9.5pt; line-height: 1.5; }

.cover { height: 232mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
.cover h1 { margin: 0; font-size: 44pt; line-height: 1; letter-spacing: -0.025em; font-weight: 700; }
.cover .sub { margin: 14pt 0 0; font-size: 14pt; line-height: 1.4; color: var(--ink-soft); max-width: 46ch; }
.cover .facts { display: flex; gap: 26pt; flex-wrap: wrap; }
.cover .fact b { display: block; font-size: 22pt; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.cover .fact span { font-size: 8pt; letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-faint); }
.cover .foot { font-size: 8.5pt; color: var(--ink-faint); border-top: 1pt solid var(--rule); padding-top: 8pt; }

.toc { page-break-after: always; }
.toc h2 { margin: 0 0 10pt; font-size: 9pt; letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink-faint); }
.toc ol { margin: 0; padding: 0; list-style: none; }
.toc li { display: flex; gap: 10pt; padding: 4pt 0; border-bottom: 0.5pt solid var(--rule-soft); font-size: 10.5pt; }
.toc li b { font-family: "SFMono-Regular", Menlo, monospace; color: var(--ink-faint); font-size: 9pt; min-width: 20pt; }

.chapter { page-break-inside: avoid; margin-top: 18pt; }
.chapter:first-of-type { margin-top: 0; }
.chapter-head { display: flex; align-items: baseline; gap: 9pt; border-bottom: 2pt solid var(--ink); padding-bottom: 5pt; margin-bottom: 9pt; }
.chapter-number { font-family: "SFMono-Regular", Menlo, monospace; font-size: 12pt; color: var(--ink-faint); font-weight: 700; }
.chapter h2 { margin: 0; font-size: 16pt; letter-spacing: -0.015em; font-weight: 700; }
.chapter-lede { margin: 0 0 8pt; font-size: 11pt; line-height: 1.45; color: var(--ink-soft); }
.chapter p { margin: 0 0 7pt; }
.axis-caption { margin: 9pt 0 4pt !important; font-size: 8pt; letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-faint); font-weight: 700; }

.steps { margin: 4pt 0 9pt; }
.steps h3 { margin: 0 0 5pt; font-size: 8pt; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-faint); font-weight: 700; }
.steps ol { margin: 0; padding-left: 16pt; }
.steps li { margin-bottom: 4.5pt; line-height: 1.45; }

.callout { margin: 8pt 0; padding: 8pt 11pt; border-left: 4pt solid var(--tone); background: var(--tone-bg); border-radius: 0 4pt 4pt 0; }
.callout strong { display: block; font-size: 9pt; color: var(--tone); margin-bottom: 2pt; }
.callout p { margin: 0 !important; font-size: 9pt; line-height: 1.45; }

.req { font-size: 7pt; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700; color: var(--bad); }
.opt { font-size: 7pt; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700; color: var(--ink-faint); }

.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; margin: 6pt 0; }
.card { border: 1pt solid var(--rule); border-radius: 4pt; padding: 8pt 10pt; }
.card h3 { margin: 0 0 3pt; font-size: 10.5pt; }
.card p { margin: 0 !important; font-size: 9pt; line-height: 1.4; color: var(--ink-soft); }

.cats { display: flex; flex-wrap: wrap; gap: 3.5pt; margin: 4pt 0; }
.cat { display: inline-flex; align-items: baseline; gap: 4pt; padding: 2.5pt 6pt; border: 0.75pt solid var(--rule); border-radius: 3pt; font-size: 8pt; }
.cat i { font-style: normal; color: var(--ink-faint); font-variant-numeric: tabular-nums; }
.cat.is-thin { border-color: var(--warn); background: var(--warn-bg); }
.cat.is-empty { border-color: var(--rule-soft); color: var(--ink-faint); background: var(--paper-tint); }
.cats-note { font-size: 8.5pt; color: var(--ink-soft); }

.checklist { display: grid; grid-template-columns: 1fr 1fr; gap: 4pt 16pt; margin: 4pt 0 8pt; }
.checklist div { font-size: 9pt; line-height: 1.4; padding-left: 15pt; position: relative; }
.checklist div::before { content: ""; position: absolute; left: 0; top: 2pt; width: 8pt; height: 8pt; border: 1pt solid var(--ink-soft); border-radius: 1.5pt; }

code.mono { background: var(--paper-tint); padding: 0.5pt 3pt; border-radius: 2pt; }
</style></head><body>

<div class="cover">
  <div>
    <div class="kicker">Metadata Cine · Operaciones de almacén</div>
    <h1>Cómo inventariamos<br>los equipos</h1>
    <p class="sub">
      Un inventario sirve cuando cualquiera puede responder tres preguntas sin llamar a nadie:
      qué es, dónde está y si se puede usar. Esta guía fija las reglas para lograrlo — y cada una
      nace de un error real que encontramos en nuestros propios documentos.
    </p>
  </div>
  <div class="facts">
    <div class="fact"><b>${data.totals.assets}</b><span>equipos</span></div>
    <div class="fact"><b>${data.totals.categories}</b><span>categorías</span></div>
    <div class="fact"><b>${data.totals.cases}</b><span>cases</span></div>
    <div class="fact"><b>${data.totals.departments}</b><span>departamentos</span></div>
    <div class="fact"><b>${data.totals.withPending}</b><span>con algo pendiente</span></div>
  </div>
  <div class="foot">
    Versión 2.0 · ${data.generatedAt.slice(0, 10)} · Aplica a VTR · DIT · Data · Cámara · Grip<br>
    Las tablas de valores, categorías y conteos se generan del sistema. Lo demás se escribe a mano.
  </div>
</div>

<div class="toc">
  <h2>Contenido</h2>
  <ol>
    ${MANUAL_SECTIONS.map((section) => `<li><b>${escapeHtml(section.number)}</b> ${escapeHtml(section.title)}</li>`).join("")}
  </ol>
</div>

${MANUAL_SECTIONS.map(renderSection).join("")}

</body></html>`;
};

const renderPdf = async (html: string, fileName: string, landscape = false) => {
  if (!renderWindow) {
    renderWindow = new BrowserWindow({ show: false, width: 1240, height: 1754 });
  }

  // Loaded from a file, not a data: URL — Chromium caps those well below the
  // size of a full sheet, and the sheet failed to load at all.
  const sourcePath = `${OUT}/${fileName.replace(/\.pdf$/, "")}.html`;
  writeFileSync(sourcePath, html);
  await renderWindow.loadFile(sourcePath);
  // Give webkit a beat to lay the fonts out before measuring page breaks.
  await new Promise((resolve) => setTimeout(resolve, 500));
  const pdf = await renderWindow.webContents.printToPDF({
    printBackground: true,
    landscape,
    preferCSSPageSize: true,
  });
  writeFileSync(`${OUT}/${fileName}`, pdf);
  console.log(`  ${fileName.padEnd(38)} ${(pdf.length / 1024).toFixed(0)} KB`);
};

const main = async () => {
  const data = JSON.parse(readFileSync(DATA, "utf8")) as GuiaData;
  mkdirSync(OUT, { recursive: true });

  console.log(`\n═══ guías imprimibles ═══\n`);
  await renderPdf(buildPoster(data), "afiche-almacen.pdf");
  await renderPdf(buildSheet(data), "referencia-inventario.pdf");
  await renderPdf(buildManual(data), "manual-inventario.pdf");

  console.log(`\n  afiche     A3, para la pared`);
  console.log(`  referencia A4 a dos caras, para el clipboard`);
  console.log(`  manual     A4, el documento completo`);
  console.log(`\n-> ${OUT}`);
  renderWindow?.destroy();
  app.exit(0);
};

app.whenReady().then(main).catch((error) => {
  console.error("RENDER_FAILED:", error);
  app.exit(1);
});
