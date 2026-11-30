# Auditoría de diseño — bukowskiOS escritorio

**Fechas:** 27 y 30 de noviembre de 2026 · **Herramienta:** Impeccable 4.11.1 ·
**Método:** detector estático sobre `apps/desktop/src` más escaneo **renderizado**
de la app real corriendo, pantalla por pantalla, por CDP

No es una lectura de código: la app se levantó con un puerto de DevTools, se navegó a
**19 pantallas** con datos reales (412 equipos, 9 packing slips, 6 medios de pago) y se
midieron contrastes y tamaños **en píxeles**, como los ve un técnico.

La primera pasada (27 de noviembre) cubrió 9 pantallas y bajó los hallazgos de 1.360 a
17. La segunda (30 de noviembre) amplió el barrido a las 19 pantallas de la app, lo que
destapó 70 hallazgos, y los cerró todos menos uno.

---

## Puntaje

| # | Dimensión | 27 nov | Ahora | Hallazgo principal |
|---|---|---|---|---|
| 1 | Accesibilidad | 3 | 4 | Cero textos bajo AA y cero bajo el piso de 11 px, medidos en la app corriendo |
| 2 | Rendimiento | 3 | 3 | Sin thrash de layout; no se midió carga con dataset grande |
| 3 | Theming | 4 | 4 | Dos tokens nuevos (`--accent-confirm`, `--font-display`); los grises a mano ya no existen |
| 4 | Responsive | 3 | 4 | Sin desbordes ni recortes duros en 14 pantallas × 4 anchos |
| 5 | Integridad de implementación | 3 | 4 | Sin barras laterales, sin tarjetas anidadas, sin retícula decorativa, con cara propia |
| **Total** | | **16/20** | **19/20** | Bueno → **Excelente** |

**Hallazgos renderizados: 1.360 → 70 (al ampliar a 19 pantallas) → 1.**

| Pantalla | 27 nov | 30 nov (inicio) | Ahora |
|---|---|---|---|
| Agenda de proyectos | — | 34 | 0 |
| Finanzas · Resumen | — | 11 | 0 |
| Licencias | — | 8 | 0 |
| Tesorería | 7 | 6 | 0 |
| Kits | 4 | 2 | 0 |
| Equipos · Resumen | 2 · 2 | 1 · 1 | 0 · 0 |
| Packing slips | 1 | 1 | 0 |
| Cotizaciones · Facturas · Asientos | — | 2 · 1 · 1 | 0 · 0 · 0 |
| Ajustes | 1 | 1 | 0 |
| Inbox | — | 1 | **1** |
| Catálogo · Proyectos · Incidentes · RMA · Comparar · Agentes | 0 | 0 | 0 |

**Mediciones independientes del detector, sobre la app corriendo:**

- **Contraste:** barrido de cada nodo de texto de 17 pantallas, componiendo el fondo real
  capa por capa. **0 textos bajo AA.**
- **Recortes:** 14 pantallas × 1440, 1180, 1024 y 900 px. **0 desbordes de página y 0
  recortes duros** (un texto que corta con elipsis no cuenta: eso es lo correcto).
- **Inglés filtrado:** barrido de las 19 pantallas buscando cadenas de interfaz en
  inglés. **0** (quedaban 3; están corregidas).
- **Pruebas:** 507 pasan, 2 saltadas. Sin regresiones.

---

## Veredicto de integridad

**Pasa, y ahora con voz propia.** Lo que en noviembre era "un sistema coherente con
cuatro marcas de UI genérica" ya no tiene ninguna de las cuatro:

- Las **barras de acento lateral** se fueron de tesorería y del panel del asistente. El
  estado lo cargan el borde completo, un tinte de la paleta de estados y la píldora que
  lo dice con palabras.
- El **fondo de retícula decorativa** de la pantalla de entrada se reemplazó por el
  mismo grano SVG que ya llevaban la barra lateral y la barra de título: la primera
  pantalla está hecha del material de la app, no de un patrón de plano.
- Las **tarjetas dentro de tarjetas** desaparecieron: 57 en Kits, 6 en Tesorería, 4 en
  Licencias, 4 en Finanzas y las de Packing. Adentro de una tarjeta hoy hay *pozos*
  planos o filas separadas por un hairline.
- La **tipografía es propia**: Archivo para títulos y cifras, con la pila del sistema
  para el texto corrido.

---

## Resumen ejecutivo

La primera pasada encontró que el 98% de 1.360 hallazgos venía de **dos valores**: el
token de texto apagado y el escalón de 10 px de la escala. Arreglarlos en el token, no
en 1.300 lugares, dejó 17.

La segunda pasada amplió el barrido a toda la app y encontró que las pantallas que la
primera no había visitado tenían el mismo problema una capa más abajo:

1. **Trece reglas por debajo del piso de 11 px**, hasta 8 px, concentradas en el
   cronograma de proyectos. Treinta y cuatro hallazgos venían de ahí.
2. **Quince tarjetas anidadas** repartidas en cinco pantallas.
3. **Un bloque de pantalla grande** (`min-width: 1800px`) que, mientras agrandaba todo
   lo demás, bajaba el título de la tarjeta operativa y el encabezado de tabla a 11.5 px.
4. **Cuatro botones verdes y azules con texto blanco** entre 3.1:1 y 4.3:1 — los que
   confirman una acción.
5. **Una rejilla con el piso en `min-content`** (`grid-template-columns: 1fr` en 45
   lugares, contra `minmax(0, 1fr)` en 168): en Catálogo a 1024 px producía una columna
   de 995 px dentro de una caja de 684.

**Hallazgos por severidad en esta pasada:** P0 0 · P1 3 (resueltos) · P2 9 (resueltos) ·
P3 6 (5 resueltos, 1 abierto).

---

## Lo que se arregló

### Accesibilidad

**[P1] Trece reglas por debajo del piso de legibilidad**
Hasta 8 px, en etiquetas que un técnico necesita leer: las bandas de día del cronograma,
las etiquetas de su barra de herramientas, el centro del donut de gastos, el chip de kit
en packing, la etiqueta de código de licencia, el badge de estado del cronograma. Todas
a `var(--font-2xs)` (11 px); la banda de día creció de 12 a 14 px de alto para alojarlas
y su padding bajó a 1 px para que un día de dos cifras siga entrando en su columna de
16 px. **34 hallazgos.**

**[P1] Blanco sobre verde y blanco sobre azul por debajo de AA**
Los botones que *confirman*: crear equipo (4.25:1), nuevo medio de pago (3.68:1), guardar
línea revisada (3.82:1), y el botón de actualizar de la barra superior (3.64:1). Dos
tokens nuevos —`--accent-confirm: #43b274` y `--accent-confirm-hover: #52c285`— con
`--text-on-accent` encima: **6.5:1 en reposo y 7.8:1 en hover**, mismo verde de familia.
El azul pasó a `--accent-action`, que es el acento de acción declarado del sistema, con
texto oscuro: 6.2:1. El badge de notificaciones (3.55:1) y el foco del menú de peligro
(3.57:1) se oscurecieron a 5.5:1 y 5.75:1.

**[P1] La banda de día del cronograma a 4.4:1**
`rgba(255,255,255,0.44)` escrito a mano, 37 ocurrencias en una sola pantalla. Ahora
`var(--text-muted)`.

**[P2] Un bloque de pantalla grande achicaba por debajo del piso**
`@media (min-width: 1800px)` subía el encabezado de sección a 32 px y la cifra a 26 px, y
en la misma respiración bajaba el título de la tarjeta operativa y el `th` de tabla a
11.5 px. Ambos a `var(--font-xs)`.

**[P2] Cinco frases por debajo de 12 px**
El subtítulo de la cuenta (un `fontSize` en línea en el TSX, el único de la app), el
estado vacío de asientos de licencia, la meta del proveedor de tasas, la nota de fuente
de tasas. Todas a 12 px, y la nota con tope de 72ch.

### Integridad

**[P2] Barras de acento lateral**
`.treasury-review-summary-tile::before` (decorativa, idéntica en cada tile) y
`.treasury-review-row::before` (cargaba estado, pero la fila ya trae una píldora que lo
dice con palabras). También la del panel del asistente, donde activo y hover tenían
**el mismo tinte** y la barra era lo único que los distinguía: ahora el tinte activo es
el de información del sistema.

**[P2] Fondo de retícula decorativa**
Una retícula de 56 px más un campo de puntos de 6 px sobre la pantalla de entrada.
Reemplazados por el grano SVG de la barra lateral y la barra de título.

**[P2] Quince tarjetas dentro de tarjetas**
Kits (57 tarjetas → filas con hairline), licencias (filas con hairline, y el tono de
vencimiento ahora es un tinte de la paleta de estados), tesorería (medios de pago y
filas de revisión → pozos), finanzas (tiles de decisión, tarjetas de proveedor de tasas,
estado vacío guiado), packing (nota y aviso de seguro), proyectos, equipos y ajustes
(tiles de estadística). El criterio quedó escrito en DESIGN.md: *borde + radio + relleno
marca un objeto aparte; un relleno plano agrupa*.

**[P2] Un falso clic**
Los tiles de estadística de Ajustes se levantaban 1 px y cambiaban de borde en hover,
prometiendo un clic que no existe — y el borde usaba `var(--accent)`, un token que la
app no define. Fuera los dos. Lo mismo en los medios de pago de tesorería.

**[P3] Tres kickers sobre el título**
`Finanzas` encima de `Facturas`, `Finanzas · {número}` encima de `Cotización {número}`,
`Factura` encima de `Factura {número}`: los nueve usos del `eyebrow` repetían lo que ya
decía el título o la navegación. El prop salió del componente, las nueve llamadas, las
dos reglas de CSS (tesorería ya lo tenía en `display: none`) y las tres cadenas de
traducción. Nada de información se perdió.

### Tipografía e identidad

**[P3] La tipografía era la del sistema**
Ahora es **Archivo**, variable 400–700, en títulos (`h1`–`h4`, el título de sección, el
título de tarjeta) y en la cifra titular, con `tnum` para que las columnas de números
cuadren. El texto corrido se queda en la pila del sistema, que a 12 y 13 px es lo que el
sistema dibuja mejor.

Archivo es una grotesca cortada para titulares en tamaños chicos, de proporciones algo
estrechas y de ingeniería: el registro del rotulado de equipo, que es exactamente lo que
hace esta app. Se **incrusta como data URI** en `fonts.css`, no se enlaza: en el paquete
el renderer carga desde `file://`, donde una ruta absoluta de asset apunta a la raíz del
disco y la fuente nunca llega sin avisar. Latín y latín extendido, para que las tildes no
caigan a otra fuente en medio de una palabra. 90 KiB, sin red: el almacén no siempre
tiene internet.

**[P3] Una línea de 210 caracteres**
La descripción de un kit, a lo ancho de la tarjeta. Tope de 72ch y `text-wrap: pretty`,
que también resolvió los cinco casos de una palabra sola en el último renglón.

### Responsive

**[P3] Debajo de 900 px se recortaba la barra superior**
Hay un breakpoint nuevo en 900 px. El detalle que lo hacía difícil: el ancho de la barra
lateral es una propiedad personalizada **en línea puesta por JS**, que ninguna regla
sobre `.app-shell` puede ganar; el tope se declara en `.app-shell-body`, debajo, y así lo
lee todo el subárbol.

**[P2] La barra lateral se recortaba a sí misma**
`.shell-sidebar` es un grid sin columna declarada, así que tenía una columna implícita
`auto` = `max-content`: sus hijos salían de 231 px dentro de una caja de 198. Con
`grid-template-columns: minmax(0, 1fr)` y elipsis en la etiqueta del nav, se acabó.

**[P2] Cuarenta y cinco rejillas con el piso en `min-content`**
`grid-template-columns: 1fr` es `minmax(auto, 1fr)`: el piso de la pista es el
`min-content` del hijo, así que un hijo ancho revienta la pista. La app ya escribía
`minmax(0, 1fr)` en 168 lugares; estas 45 eran las rezagadas. Y la rejilla de Proyectos
pedía 320 + 14 + 360 = 694 px dentro de 684 entre 981 y 1024 px.

### Texto

**[P2] Tres cadenas de interfaz en inglés**
`This year` / `This month` / `This quarter` (salen del proceso principal y llegan al
pill de período, al PDF y al CSV del DGII) → `Este año` / `Este mes` / `Este trimestre`,
con los slugs de los archivos exportados sin tildes. El badge de estado del cronograma
mostraba `Active` crudo en vez de pasar por `projects.statuses`. Y `Pending` como total
asegurado, que es un centinela que varios servicios comparan por literal, así que se
traduce al mostrarlo y no se renombra en el origen.

**[P2] `El incidente "X" (—) sigue sin estimación de costo y está Open.`**
Dos errores en una frase de la bandeja: un guion largo de "sin valor" dentro de un
paréntesis, y el estado en inglés en medio de una oración en español. El paréntesis ahora
se omite cuando no hay proyecto, y el estado se traduce. Mismo arreglo en el aviso de
packing slip vencido.

---

## Lo que queda abierto

**[P3 · Datos] 79 guiones largos en la bandeja**
Es lo único que el detector sigue marcando, y no es un defecto de estilo vivo. Son dos
cosas: los títulos que **escribieron los técnicos** (`En reparación — unidad incompleta`),
que no se tocan, y los avisos **ya guardados** con el texto viejo. El servicio de alertas
es idempotente por `alertKey`, así que un aviso que ya existe no se vuelve a emitir: los
guardados conservan su redacción hasta que se lean y la próxima barrida los levante con
el texto nuevo. El arreglo está en el build, verificado en el bundle del proceso
principal.

---

## Lo que se escribió, y por qué importa

**`PRODUCT.md`** — la verdad del producto que ninguna pasada futura debería volver a
deducir: quién es el técnico y en qué situación, por qué el esquema tiene campos que un
inventario genérico no tiene, qué está decidido y qué no, y las cinco decisiones que
siguen en manos de los socios.

**`DESIGN.md`** + **`.impeccable/design.json`** — el sistema visual, con la estrella
polar **"The Flight Case"**: una caja de cámara es oscura y mate, su foam está cortado
para que cada cosa tenga un sitio, sus etiquetas son chicas y legibles bajo una luz de
trabajo, y no tiene un adorno en ninguna parte. De ahí salen las reglas con nombre que
ahora cualquier agente puede seguir sin volver a discutirlas:

- **La regla del matiz semántico.** Un color aparece sólo si significa algo.
- **La regla de nada de blanco sobre color.** Cualquier relleno claro lleva
  `--text-on-accent`.
- **La regla del 11/12.** 11 px es el piso de una etiqueta, 12 px el de una frase.
- **La regla de la voz propia.** Archivo es para títulos y cifras; nada más.
- **La regla de lo plano por dentro.** Dentro de una tarjeta no hay bordes ni sombras.
- **La regla del falso levantamiento.** Lo que no se puede clicar no se levanta en hover.

---

## Patrones sistémicos

- **Los overrides locales son la fuga, y se confirmó dos veces.** En noviembre los 17
  hallazgos que quedaban eran casi todos reglas con un tamaño o un color escrito a mano.
  En esta pasada, los 70 también: trece tamaños bajo el piso, un gris en `rgba`, un
  `fontSize` en línea en un TSX, cuarenta y cinco rejillas con la variante incorrecta de
  `1fr`.
- **Un bloque de pantalla grande puede achicar.** El `min-width: 1800px` agrandaba cinco
  cosas y achicaba dos por debajo del piso. Un breakpoint merece la misma lectura que
  una regla base.
- **El mismo defecto estaba en las pantallas que no se habían visitado.** Ampliar el
  barrido de 9 a 19 pantallas multiplicó los hallazgos por cuatro. Vale la pena correr
  el barrido completo, no el de las pantallas que uno ya mira.

## Lo que ya estaba bien

- **El sistema de tokens existe y se usa.** Por eso dos cambios arreglaron 1.343
  hallazgos en noviembre, y por eso esta pasada pudo cerrar 70 moviendo tokens y no
  componentes.
- **Un color por estado, en toda la app.** Los tokens `--status-*` son la fuente única
  para píldoras, puntos y badges, y fueron la respuesta lista para cada tinte que esta
  pasada necesitó.
- **La convención correcta ya era mayoría.** `minmax(0, 1fr)` estaba en 168 lugares
  contra 45 de la variante que revienta. La app sabía la respuesta; faltaba aplicarla
  parejo.
- **Hay anillo de foco declarado** (`--focus-ring`, WCAG 2.4.7).
- **Cero problemas de rendimiento detectados.**

---

## Siguiente paso

El único trabajo de diseño que queda es el que depende de una decisión que no es técnica:

1. **Las ubicaciones reales del almacén.** La columna *Ubicación* dice `Main warehouse`
   en 412 equipos porque todavía no está cargada la lista de tramos de Iván. Es dato, no
   diseño, pero es lo primero que un técnico va a mirar el día del piloto.
2. **Las cinco decisiones abiertas** de `auditoria-observaciones-socios.md`.

Para volver a medir: levantar la app con `--remote-debugging-port=9222` **antes** de la
ruta, y correr el detector con
`impeccable detect --cdp 9222 --target bukowskiOS --json` pantalla por pantalla.
