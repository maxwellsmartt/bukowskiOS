# Decisiones de importación — inventario Porto Rico

Fecha: 2026-09-02 · Decidido por: Ernesto · Estado: pendiente de aplicar

Estas decisiones se toman **antes** de importar y se aplican durante la carga. Cada una
deja rastro en el equipo importado para que el almacén pueda cerrarla después.
Documento complementario: [Guía de importación](GUIA-IMPORTACION-EQUIPOS.md) y el Manual
de inventario entregado al equipo técnico.

Fuente: documentos VTR, DATA y DIT levantados por los técnicos (agosto 2026).

---

## 1. Serial repetido `13DS222570029` → entra como PENDIENTE

**Qué pasa:** el mismo serial aparece en **12 unidades** del VTR, repartidas en
**5 modelos distintos** (1303, 702” TOUCH, 7Q”, APOLLO 7”, SUMO 19"). Un serial es único por definición, así que
esto no es un equipo duplicado: es un valor arrastrado hacia abajo al llenar la hoja.

**Decisión:** las unidades entran, pero **ninguna conserva ese serial**. Se importan con el
serial vacío y marcadas como pendientes, con nota de revisión. El almacén tiene que leer el
serial físico de cada equipo y cargarlo uno por uno.

**No hacer:** dejarlo tal cual. Se rompe la unicidad y cualquier búsqueda por ese serial
devuelve 12 equipos.

| Código | Equipo | Marca | Modelo |
|---|---|---|---|
| 20182 | SMALLHD CINE 13" | SMALLHD 1303 | 1303 |
| 20111 | ATOMOS SUMO 19" | ATOMOS | SUMO 19" |
| 20125 | ATOMOS SUMO 19" | ATOMOS | SUMO 19" |
| 20122 | ATOMOS SUMO 19" | ATOMOS | SUMO 19" |
| 20375 | APOLLO 7” | APOLLO 7” | APOLLO 7” |
| 20375 | APOLLO 7” | APOLLO 7” | APOLLO 7” |
| 20376 | ODYSSEY 7Q” | ODYSSEY | 7Q” |
| 20172 | ODYSSEY 7Q” | ODYSSEY | 7Q” |
| 20180 | SMALLHD 702” TOUCH | SMALLHD | 702” TOUCH |
| 20177 | SMALLHD 702” TOUCH | SMALLHD | 702” TOUCH |
| 20173 | SMALLHD 702” TOUCH | SMALLHD | 702” TOUCH |
| 20175 | SMALLHD 702” TOUCH | SMALLHD | 702” TOUCH |

---

## 2. Código `1891` duplicado → pendiente por confirmar

**Qué pasa:** dos equipos distintos, en documentos distintos, reclaman el mismo código.
El código es con lo que el almacén ubica el equipo, así que no pueden coexistir.

| Documento | Equipo | Categoría | Modelo | Cant. |
|---|---|---|---|---|
| VTR | ADAPTADORES DE VM A GM | BATT | ADAPTADORES DE VM A GM | 2 |
| DIT | USB A - USB 3.0 | ACC | CABLE | 2 |

**Decisión:** ambos entran marcados como **pendientes por confirmar**. Hay que preguntarle
al almacén cuál de los dos tiene pegada la etiqueta 1891; el otro recibe código nuevo antes
de darse por bueno.

---

## 3. Las 21 unidades «POR DEFINIR» → entran marcadas, con nota de revisión

**Qué pasa:** 21 unidades del VTR traen literalmente `DEFINIR` en el campo de código.
No son filas basura: casi todas tienen serial real y son equipos de alto valor (Teradek Bolt,
Ruckus, Starlink). Simplemente todavía no se les asignó código.

**Decisión:** **se importan igual**, marcadas y con nota de que están pendientes por revisar.
No se inventan códigos ni se dejan fuera: un equipo que existe pero no está registrado es peor
que uno registrado a medias.

| # | Categoría | Equipo | Serial |
|---|---|---|---|
| 1 | TX | TERADEK BOLT 4K MAX TX | 212100559 |
| 2 | RX | TERADEK BOLT 4K MAX RX | 212200962 |
| 3 | RX | TERADEK BOLT 4K MAX RX | 212200963 |
| 4 | RX | TERADEK BOLT 4K MAX RX | 222208578 |
| 5 | TX | TERADEK BOLT 4K LT MAX TX | 222106234 |
| 6 | RX | TERADEK BOLT 4K LT MAX RX | 222205747 |
| 7 | RX | TERADEK BOLT 4K LT MAX RX | 221200688 |
| 8 | RX | TERADEK BOLT 4K LT MAX RX | 221206762 |
| 9 | RX | TERADEK BOLT 4K LT MAX RX | — |
| 10 | TX | TERADEK BOLT 1000XT TX | 196602164 |
| 11 | RX | TERADEK BOLT 1000XT RX | 196702887 |
| 12 | TX | TERADEK BOLT 1000XT TX | 196601449 |
| 13 | RX | TERADEK BOLT 1000XT RX | 196701938 |
| 14 | AP | RUCKUS R720 | 101903005279 |
| 15 | SWITCH | NETGEAR POE+ SWITCH 8 PORTS | 77D155DMD04AF |
| 16 | AP | RUCKUS R720 | 391703008080 |
| 17 | AP | RUCKUS R720 | 351703002242 |
| 18 | AP | RUCKUS R710 | 951703000107 |
| 19 | AP | STARLINK GEN 1 | — |
| 20 | STR | FREAKSHOW DIGITAL AMPLIFIER | — |
| 21 | STR | FREAKSHOW DIGITAL AMPLIFIER | — |

---

## Pendiente de decidir

Al verificar las cifras aparecieron otros grupos que **no** quedan cubiertos por las tres
decisiones de arriba. La resolución de los códigos duplicados y el esquema para importar con
información incompleta están en [duplicados y plan de importación](porto-rico-2026-09-duplicados.md). Se listan para que el almacén los cierre; mientras tanto el criterio
seguro es el mismo del punto 3: entran marcados y pendientes por revisar.

### a) 21 unidades con el código completamente vacío

Distintas de las «POR DEFINIR» (que sí traen un marcador). Coincidencia a tener presente:
también son 21, así que conviene no confundir un grupo con el otro al importar.

| # | Categoría | Equipo |
|---|---|---|
| 1 | VIDEO | DELTACAST 3G |
| 2 | VIDEO | THUNDERFACE DUO |
| 3 | AUDIO | SCARLETT 2I2 |
| 4 | ETHER | NETGEAR POE+ ETHERNET 10 PORT SIWTCH |
| 5 | STR | EL GATO STREAMDECK |
| 6 | VIDEO | BM VIDEOHUB 40X40 |
| 7 | VIDEO | DECIMATOR QUAD |
| 8 | VIDEO | BM MULTIVIEW |
| 9 | AUDIO | WHIRLWIND SP1X2 |
| 10 | AUDIO | POWER MUTE |
| 11 | VIDEO | Lilliput 8x2" 1RU Rackmount Monitors |
| 12 | DOCK | TREBLET MAC MINI DOCK |
| 13 | VIDEO | AJA IOXT |
| 14 | VIDEO | AJA IOXT |
| 15 | AUDIO | SCARLETT 2I2 |
| 16 | VIDEO | BM VIDEOHUB 20X20 |
| 17 | VIDEO | QOD+ |
| 18 | VIDEO | DECIMATOR QUAD |
| 19 | VIDEO | AJA GEN10 |
| 20 | DOCK | OWC THUNDERBOLT 3 DOCK |
| 21 | ETHER | NETGEAR 4 PORT ETHERNET SWITCH |

### b) 30 unidades con código `N/A` — resuelto

Todas son «BATERIAS GOLD MOUNT 150WH». **Ya no hay duda de qué son:** las 30 traen serial
real y distinto (2025030274, 2025030277, 2025030224…) y cantidad 1. Son 30 baterías
individuales, no un lote. Cada una necesita su propio código.

Lo único que falta es el código. Entran con código provisional, igual que el grupo 3.

### c) 6 unidades con código `-`

- MANT · RYOBI RCF18-0 FAN
- MANT · RYOBI RHV18-0 VACCUMN
- MANT · RYOBI R18PI-0 COMPRESSOR
- MANT · LINTERNA
- MANT · LINTERNA
- COM · LAPTOP DE DATA H

### d) Mismo equipo listado en dos documentos

Estos códigos aparecen en dos hojas distintas con el **mismo nombre de equipo**: casi seguro
es un solo equipo físico que dos técnicos anotaron por separado. **La importación no debe
crear dos activos.** Hay que confirmar y quedarse con uno.

| Código | Equipo | Documentos |
|---|---|---|
| 1458 | THUNDERBOLT 2 CABLE | DATA, DIT |
| 20031 | SMALLHD OLED 22" | DIT, VTR |
| 2150 | THUNDERBOLT 2 TO 3 ADAPTER | DATA, DIT |
| 2178 | SATECHI HUB | DATA, DIT |
| 2376 | THUNDERBOLT 3 CABLE | DATA, DIT |

### e) Códigos repetidos entre equipos con nombre distinto

Conflictos reales de código, del mismo tipo que el `1891` del punto 2:

| Código | Veces | Equipos |
|---|---|---|
| 1265 | 6 | VTR: TERADEK LINK · VTR: TERADEK SERV PRO |
| 20048 | 2 | DIT: STREAMDECK ELGATO · VTR: ELGATO STREAMDECK |
| 20375 | 2 | VTR: APOLLO 7” |
| 20416 | 2 | VTR: BATERIA RYOBI ONE + 18V LITHIUM 4AH P102 · VTR: BATERÍAS RYOBI P102 |
| 2383 | 2 | DATA: LABEL PRINTER · VTR: LW- PX300 |
| 2385 | 2 | DIT: LABEL PRINTER · VTR: LW- 400 |
