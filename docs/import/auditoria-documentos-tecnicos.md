# Auditoría de los documentos del equipo técnico

Fecha: 2026-11-25 · Contrastado contra la base real (411 equipos) y el código del app

Documentos auditados:

- `MANUAL_INVENTARIO_METADATA.pdf` — 17 páginas, §00 a §14 (31 ago 2026)
- `REFERENCIA_RAPIDA_INVENTARIO.pdf` — 3 hojas (31 ago 2026)
- `docs/import/plantilla-equipos.csv` — la plantilla oficial de importación
- `docs/import/correo-equipo-tecnico.md` y `pendientes-inventario.md` — ya revisados aparte

Método: cada afirmación verificable de los documentos se comparó contra dos fuentes —
el código del app (qué valores acepta, qué campos existen, qué etiquetas muestra) y la
base de datos real (qué hay cargado hoy). Lo que sigue no es opinión de redacción:
son los puntos donde el documento y el app dicen cosas distintas.

**Resumen:** los documentos son sólidos en lo conceptual y siguen siendo la mejor
explicación que tenemos del tema. El problema es otro: fueron escritos el 31 de agosto
contra las **hojas** de los técnicos, antes de que existiera el inventario cargado. Dos
meses y medio después describen un sistema que cambió debajo de ellos. Hay **7 puntos
donde un técnico que siga el documento al pie de la letra va a hacer algo incorrecto**.

---

## A. Errores que harían equivocarse a un técnico

### A1. Cinco de los nombres que el documento atribuye al app son otros

La hoja 3 cierra con una promesa explícita: «los valores en gris son los que se
escriben; el nombre en negrita es cómo los muestra el app». Para la condición y la
propiedad es cierto. Para la custodia y el estado operativo, no:

| Valor guardado | La hoja 3 dice que el app muestra | El app muestra realmente |
|---|---|---|
| `available` | En almacén | **Disponible** |
| `assigned` | Reservado | **Asignado** |
| `checked_out` | Fuera | **En uso** |
| `partial_assigned` | Parcial reservado | **Asignado 3/8** |
| `partial_checked_out` | Parcial fuera | **En uso 3/8** |
| `maintenance` | En reparación | **Mantenimiento** |

Fuente: `apps/desktop/src/i18n/locales/es.json` (claves `assets.status.*`) y
`apps/desktop/src/shared/lib/assetStatusPresentation.ts`.

Esto es lo más grave de la lista, no por difícil sino por dónde ocurre: un técnico
busca en pantalla la palabra que leyó en el papel pegado en la pared y no la encuentra.
Seis veces de once.

### A2. El valor `ready` no existe

La hoja 3, bajo «ESTADO OPERATIVO · SE ESCRIBE», pone `ready` → «En stock».

El app nunca usa `ready`. Al crear un equipo escribe `available`
(`assetMutationService.ts:1456`), y los **411 equipos cargados tienen `available`**.
La palabra `ready` no aparece en el código del inventario.

### A3. Falta un valor de custodia

El app tiene un séptimo estado que el documento no lista: `partially_allocated`, que
se muestra como **«Asignación mixta»**. Aparece cuando del mismo equipo hay una parte
asignada y otra parte ya fuera. Es justo el caso que más confunde al contar.

Fuente: `deriveCustodyStatus` en `assetQuantityFoundationBootstrap.ts:18`.

### A4. La columna «Case» no existe en el app

Es una de las siete columnas que el manual enseña en §01 y tiene su propia fila en la
hoja 1 de la referencia, con ejemplo (`1007`).

- El editor de equipos tiene 14 campos. Ninguno es case.
- El importador de CSV reconoce 23 nombres de columna con sus alias en español.
  Ninguno es case.

Un técnico que llene esa columna como enseña el documento la pierde al importar, sin
aviso. Lo que el app sí tiene es **kits**: hay 57, y los 57 llevan código `CASE-NNNN`,
porque así reconstruimos los cases del VTR.

### A5. Y por eso el manual se contradice con el app de frente

§04 es explícito: «**NO ES UN KIT** — una caja donde se guardan cosas sueltas, eso es
un case». Pero en el app no hay otra manera de agrupar, el PDF del packing slip
imprime `PAQUETE · CASE 1007 · SMALLHD CINE 24"` y el equipo que lea ese papel va a
ver la palabra case donde el sistema guarda un kit.

**Esto necesita una decisión antes de reescribir el capítulo** — está al final del
documento, en «Lo que hay que decidir».

### A6. `PENDIENTE` no existe en los datos

El §08 construye todo sobre una distinción de tres: `N/A` (no aplica, cerrado),
`PENDIENTE` (falta verificar, es tarea) y vacío (nadie pasó). Es la idea más útil de
los dos documentos y la que más repiten: «ante la duda, se marca pendiente».

En los 411 equipos cargados:

| | |
|---|---|
| literal `PENDIENTE` en código o serial | **0** |
| serial `N/A` | **0** |
| serial vacío | **215** |
| código `TMP-` | **133** |

El mecanismo que usamos de verdad es otro, y por una razón buena que está en
`hallazgos-sistema-inventario.md`: **el buscador del app no mira las notas**, así que
una marca escrita ahí es invisible. Por eso lo pendiente va en el código, como
prefijo `TMP-`. Pero el documento enseña un mecanismo que el sistema no tiene.

### A7. «La ubicación se deja vacía a propósito» ya no es cierto

El §03 lo explica bien y el checklist §14 lo repite como comprobación: «la ubicación
puede ir vacía — es lo esperado hasta que se organice el almacén».

En la base: **los 411 equipos tienen ubicación** `WH-01 · Main warehouse`, y hay
**0 equipos sin ubicación**. Existe una sola ubicación en todo el sistema. El campo no
se dejó vacío: se llenó con el único valor que había.

---

## B. Datos que caducaron

### B1. Los conteos de las 28 categorías están todos corridos

Siguen siendo 28 categorías, pero el inventario pasó de 317 a 411 equipos y la pasada
de corrección de categorías movió mucho. Las diferencias grandes:

| Categoría | Hoja 3 | Hoy |
|---|---|---|
| CAR · Carros | 57 | **20** |
| RX · Receptores | 31 | **43** |
| ACC · Accesorios | 43 | **53** |
| BATT · Baterías | 104 | **97** |
| MON · Monitores | 32 | **26** |
| RIG · Rigs | 1 | **21** |
| GRIP · Grip | 30 | **29** |

### B2. El aviso de «categorías con un solo equipo» apunta a las equivocadas

La hoja 3 marca con `!` cinco categorías —LUT, SWITCH, HUB, LITE, RIG— con la nota de
que «casi siempre eso significa que ese equipo va en otra categoría».

Hoy RIG tiene 21 equipos, SWITCH 4, LUT 3 y HUB 2. Las que de verdad quedaron sin un
solo equipo son otras cuatro: **ETHER, LITE, SIG y STR, en cero**. El aviso sigue
siendo correcto como idea; señala las categorías equivocadas.

### B3. La «decisión pendiente» del §07 ya está decidida e implementada

§07 cierra con: «hay que decidir si el departamento es una categoría o un campo
aparte. Recomendación: campo aparte».

Es campo aparte, y existen 7: VTR, DIT, DAT (Data Management), COL (Color Grading),
DAI (Dailies Lab), MAN (Management), UPL (Uploads). La recomendación se aplicó. Leerlo
hoy como pendiente hace dudar de algo que ya funciona.

### B4. §07 dice «hoy tenemos 29 categorías conviviendo»

Era verdad de las hojas de los técnicos, no del app. Hoy son 28, cerradas y cargadas.
Está escrito en presente y se lee como si el desorden siguiera ahí.

### B5. El caso 1891 estaba mal planteado

CASO 03 lo presenta como dos equipos distintos peleando por un código: «ADAPTADORES DE
VM A GM» en VTR y «USB A - USB 3.0» en DIT.

Al resolverlo resultó ser un error de lectura de columna: el 1891 de DIT era un número
de case, no un código. **No hay conflicto.** El caso de estudio enseña bien cómo
detectar un choque de códigos, pero su ejemplo no es uno.

### B6. Los ocho códigos fantasma ya entraron

§11 y CASO 04 citan 1342, 1481, 1875, 1876, 1900, 20141, 20151 y 2437 como equipos que
salieron a Porto Rico sin existir en el inventario. Ya se les dio entrada.

### B7. El correo y la lista de pendientes traen números viejos

| Documento | Dice | Hoy |
|---|---|---|
| `correo-equipo-tecnico.md` | 317 equipos | **411** |
| `pendientes-inventario.md` | 137 pendientes de 371 | **175 en Review de 411** |

Ninguno de los dos menciona los 57 cases, que cambian cómo se chequea al devolver.

---

## C. La plantilla CSV enseña el error que el manual prohíbe

`plantilla-equipos.csv` tiene como primera fila de ejemplo:

```
"SMALLHD CINE 24""",1007,MON,SMALLHD,"CINE 24""",24DS221670029,Good,1,owned,...
```

El código es **1007**. Pero 1007 es el número del **case**, y el manual §01 muestra
ese mismísimo monitor con código **20194**. La plantilla oficial imprime exactamente
el CASO 02 del manual —«el case que se usó como código»— como ejemplo a seguir.

Además trae `location` y `warehouse` llenos («Almacén principal», «Estante A-3»)
cuando el manual dice dejar la ubicación vacía, y la ubicación «Estante A-3» no existe
en el sistema.

---

## D. Español

El manual está escrito en español neutro salvo cuatro puntos:

| Dónde | Dice | Debería decir |
|---|---|---|
| §10, paso 04 | «Si **encontrás** un dato… puede ser que **estés** viendo otro equipo» | «Si **encuentras**… puede ser que **estés**» (el *encontrás* es voseo) |
| §09 | «Siete pasos, ninguno **se saltea**» | «ninguno **se omite**» |
| §03 y §13 | «**Recién ahí** se nombran las ubicaciones» | «**Solo entonces**» |
| Referencia hoja 1 | «trabajar encima de una **planilla** vieja» | «**plantilla**», como dice el manual |

---

## E. Cosas del app que los documentos no cubren

No son errores, son huecos que el técnico va a encontrar en pantalla:

- **«En kit» como estado de disponibilidad.** El app lo muestra con su propio mensaje:
  «Parte de un kit activo. Quítalo del kit para usarlo por separado». El manual explica
  el concepto en §04 pero no dice que va a aparecer así.
- **Tres condiciones de legado:** el app todavía sabe mostrar `Regular`, `Malo` y
  `Necesita reparación`. El editor solo ofrece las tres documentadas —eso está bien—
  pero si una aparece en pantalla, el papel no la explica.
- **Los packing slips no tienen fecha de devolución ni aprobador.** En los 9 slips,
  `return_due_date` y `approved_by_user_id` están nulos, y los tres activos los
  preparó `user-ops`, no una persona. El §11 habla del packing slip como documento
  cerrado y firmado; hoy le faltan esas dos cosas.

---

## F. Estado del repositorio

Revisado aparte, porque hacía falta saber si el app en esta computadora está al día:

- **No hay nada pendiente por traer.** `git fetch` al día; `origin/main` está en
  `92bc3b98` (31 ago) y no tiene ningún commit que no tengamos.
- **Hay 16 commits locales sin subir** en `codex/sync-phase1`, que es todo el trabajo
  de esta temporada: el arreglo del arranque que destruía datos, la importación, los
  cases, los bugs de UI. Están solo en esta máquina.
- La rama remota `claude/flamboyant-hugle-af70d4` es un resto de mayo (integración de
  graphify e «Initial commit»). No aporta nada.

El app en esta computadora **está al día y adelante del remoto**. El riesgo no es
estar desactualizado: es que 16 commits de trabajo real vivan en un solo disco.

---

## Lo que hay que decidir antes de reescribir

Tres preguntas. Las demás correcciones salen solas.

**1. Case y kit: ¿se alinea el documento al app, o el app al documento?**

Hoy el app no tiene cases: tiene kits, y los 57 cases del VTR están cargados como
kits con código `CASE-NNNN`. Dos caminos:

- **Alinear el documento (más rápido).** Se enseña: «en el app, el case se registra
  como un kit». Se reescribe §04 y el bloque «kit no es lo mismo que case» de la hoja
  2. Cuesta una tarde y no toca código. Precio: la distinción conceptual se pierde, y
  era buena — una caja no es lo mismo que un módulo que sale junto.
- **Alinear el app (más correcto).** Se agrega un campo `case` al equipo, separado del
  kit. Cuesta trabajo real: migración, editor, importador de CSV, buscador, PDF del
  slip. Y los 57 kits habría que convertirlos.

Mi recomendación: **alinear el documento ahora** y dejar el campo `case` en la lista de
deuda con su razón escrita. El kit ya hace el trabajo que importa en el papel —agrupar
para que el case se chequee completo al devolver— y la distinción se puede enseñar sin
que el sistema la modele.

**2. `PENDIENTE` o `TMP-`: ¿qué le enseñamos?**

El documento enseña `PENDIENTE` en el campo; el sistema usa `TMP-` en el código. La
idea de fondo —distinguir «no aplica» de «falta verificar»— vale y hay que conservarla.
Lo que cambia es dónde se escribe. Recomiendo enseñar lo que el app hace hoy y anotar
en la deuda que lo correcto sería un campo de revisión propio, buscable, en vez de
cargarle ese significado al código.

**3. La ubicación: ¿se deja de pedir vacía?**

Existe una sola ubicación y los 411 equipos están en ella. O se crean las ubicaciones
reales del almacén —que es la Fase 2 que ya está planteada— o el documento deja de
enseñar que el campo va vacío. Las dos cosas a la vez no.
