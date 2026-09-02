# Duplicados entre hojas y plan de importación con información incompleta

Fecha: 2026-09-02 · Complementa las [decisiones de importación](porto-rico-2026-09-decisiones.md)

Universo: **327 unidades** en los tres documentos (VTR, DATA, DIT), sin contar las
líneas de accesorios que van dentro de cada case.

---

## Lo que obliga el app (no es opinión)

Dos reglas del sistema deciden casi todo lo que sigue:

1. **El código interno es obligatorio.** No se puede crear un equipo sin código.
2. **El código interno es único por workspace.** Si se intenta cargar dos equipos con el
   mismo código, el segundo falla con `Asset code X is already in use`.

Por eso los códigos repetidos **no pueden importarse tal cual**: hay que decidir, para cada
caso, si son el mismo equipo (se fusionan) o equipos distintos (uno cede el código).

Una tercera regla define cómo dejamos rastro: **el buscador del app mira nombre, código,
categoría, ubicación, proyecto, serial y QR — pero no mira las notas.** Una marca escrita
solo en las notas es invisible dentro del app. Por eso el marcador de «pendiente» va en el
código.

---

## 1. Duplicados que sí podemos resolver ahora

El serial es el árbitro: si dos filas de hojas distintas traen el mismo serial, es un solo
equipo físico que dos técnicos anotaron por separado.

### Fusionar → un solo equipo

| Código | Equipo | Hojas | Serial | Por qué |
|---|---|---|---|---|
| 20031 | SMALLHD OLED 22" | VTR, DIT | 22AS223000004 | serial idéntico |
| 2383 | LW- PX300 | VTR, DATA | X69Q2X00695 | serial idéntico |
| 2385 | LW- 400 | VTR, DIT | SUYZ390239 / SUYZ390239H | mismo serial con un carácter de diferencia |

En `2385` los dos seriales difieren en un carácter final (`SUYZ390239` vs `SUYZ390239H`).
Es la misma impresora: se fusiona, pero **el serial queda pendiente por confirmar** cuál de
las dos transcripciones es la correcta.

Al fusionar se conserva el nombre más descriptivo. Por ejemplo `2383` entra como
«EPSON LW-PX300», no como «LABEL PRINTER».

### Un solo equipo con cantidad sumada → forzado por la regla de unicidad

Accesorios sin serial, mismo modelo y marca, que aparecen en DATA y en DIT. Como el código
no puede repetirse, **entran como un solo equipo con la cantidad sumada**. Queda pendiente
confirmar si es un solo lote contado dos veces o dos lotes separados por equipo de trabajo.

| Código | Equipo | Cantidades | Total que entra |
|---|---|---|---|
| 1458 | THUNDERBOLT 2 CABLE | DATA 2 + DIT 1 | 3 |
| 2150 | THUNDERBOLT 2 TO 3 ADAPTER | DATA 1 + DIT 2 | 3 |
| 2178 | SATECHI HUB | DATA 1 + DIT 1 | 2 |
| 2376 | THUNDERBOLT 3 CABLE | DATA 1 + DIT 2 | 3 |

---

## 2. Duplicados que son equipos distintos

Aquí los seriales prueban lo contrario: son equipos diferentes que comparten código por
error. **No se fusionan.** Como no sabemos cuál lleva pegada la etiqueta real, ninguno se
queda con el código original: todos entran con código provisional y el código en disputa
queda anotado y libre hasta que el almacén lo asigne.

### `1265` — 6 equipos

| Hoja | Equipo | Categoría | Serial |
|---|---|---|---|
| VTR | TERADEK SERV PRO | ENC | 65404472 |
| VTR | TERADEK SERV PRO | ENC | 65404506 |
| VTR | TERADEK LINK | AP | 5002389 |
| VTR | TERADEK LINK | AP | 5002243 |
| VTR | TERADEK LINK | AP | 5002448 |
| VTR | TERADEK LINK | AP | 5002422 |

### `1891` — 2 equipos

| Hoja | Equipo | Categoría | Serial |
|---|---|---|---|
| VTR | ADAPTADORES DE VM A GM | BATT | — |
| DIT | USB A - USB 3.0 | ACC | — |

### `20048` — 2 equipos

| Hoja | Equipo | Categoría | Serial |
|---|---|---|---|
| VTR | ELGATO STREAMDECK | STR | AL28K2C81743 |
| DIT | STREAMDECK ELGATO | ACC | AL45K2C55196 |

### `20375` — 2 equipos

| Hoja | Equipo | Categoría | Serial |
|---|---|---|---|
| VTR | APOLLO 7” | REC | 13DS222570029 |
| VTR | APOLLO 7” | REC | 13DS222570029 |

### `20416` — 2 equipos

| Hoja | Equipo | Categoría | Serial |
|---|---|---|---|
| VTR | BATERÍAS RYOBI P102 | BATT | — |
| VTR | BATERIA RYOBI ONE + 18V LITHIUM 4AH P102 | MANT | CS21181N420494 |

Notas de estos casos:

- **`1265`** es el más grave: un mismo código para **6 equipos de dos modelos distintos**
  (2 Teradek Serv Pro + 4 Teradek Link), cada uno con serial propio. Todo indica que se usó
  como código de *modelo*, no de unidad. Necesita 6 códigos nuevos.
- **`20375`** son dos filas idénticas de APOLLO 7”, y su serial es justamente el
  contaminado `13DS222570029`. No hay forma de saber si son dos grabadores o una fila
  duplicada. Entran los dos, marcados, para no perder un equipo que quizá existe.
- **`20416`** puede terminar siendo una fusión: «BATERÍAS RYOBI P102» y «BATERIA RYOBI ONE +
  18V LITHIUM 4AH P102» son probablemente el mismo producto. Uno tiene serial y el otro no,
  así que se confirma en almacén antes de unirlos.
- **`1891`** es la decisión 2 ya tomada: ambos entran pendientes por confirmar.

---

## 3. Cómo importar mientras falta información

### Código provisional `TMP-`

Como el app exige código y no lo podemos inventar de verdad, se usa un código provisional
con un prefijo que **nadie puede confundir con un código real**:

```
TMP-<HOJA>-<NNN>      ejemplos:  TMP-VTR-001   TMP-DIT-014
```

Por qué funciona:

- **Es único**, así que la importación no falla.
- **Es buscable dentro del app**: escribir `TMP` en el buscador de inventario devuelve la
  lista completa de equipos pendientes, sin depender de este documento.
- **Es imposible de confundir**: ningún código real de Metadata empieza con letras.
- **Es reversible**: cuando llega el código real es una edición del equipo, no una
  re-importación.

**Regla dura para el almacén: nunca se imprime una etiqueta de un código `TMP-`.** El QR se
genera a partir del código, así que una etiqueta impresa hoy queda inservible mañana.

Se necesitan **94 códigos provisionales**:

| Grupo | Cuántos |
|---|---|
| «POR DEFINIR» en el VTR | 21 |
| Campo de código vacío | 21 |
| Baterías Gold Mount (código `N/A`) | 30 |
| Código `-` | 6 |
| Código `*` | 2 |
| Equipos que ceden un código en disputa | 14 |

### Nota que acompaña a cada equipo

La nota no es buscable, pero sí es lo que lee quien abre el equipo. Va en una línea, con la
pregunta concreta que hay que responder:

```
PENDIENTE (código) · Documento VTR, fila 142. Sin código asignado en el inventario original.
PENDIENTE (código) · Documento VTR. Compartía el código 1265 con otros 5 equipos.
PENDIENTE (serial) · El inventario traía 13DS222570029, repetido en 12 equipos. Leer el serial físico.
PENDIENTE (cantidad) · DATA reportó 2 y DIT reportó 1. Confirmar si es un lote o dos.
```

### Condición `Review` para lo que no se marca por código

Hay equipos cuyo **código está bien** pero les falta otra cosa: los 12 del serial
contaminado, la impresora `2385`, y los lotes de cantidad dudosa. El prefijo `TMP-` no
aplica ahí. Para esos se usa la condición **`Review`**, que sí es un valor real del app y
se ve en la columna Condición.

**El costo de esto hay que decirlo:** `Review` significa «revisar el equipo físicamente».
Usarlo también para «revisar el dato» mezcla dos cosas. Son pocos equipos, y la alternativa
—que queden invisibles dentro del app— es peor. Si prefieres no mezclarlos, la otra opción
es dejarlos solo en este documento; dímelo y lo cambio antes de importar.

### Lo que NO hay que hacer

- **No inventar códigos que parezcan reales** (seguir la numeración 204xx). Si alguien
  asigna después ese número a otro equipo, el conflicto es peor que el de hoy.
- **No dejar equipos fuera del inventario** por falta de código. Un equipo que existe y no
  está registrado no se puede asignar, ni rastrear, ni reclamar si se pierde.
- **No usar el campo de código heredado** para guardar el código en disputa: el app muestra
  ese campo **en lugar** del código interno, así que volverían a verse los duplicados.

---

## 4. Registro de pendientes

Esto es lo que hay que confirmar con el almacén, en orden de urgencia:

| # | Qué falta | Cuántos equipos | Cómo se cierra |
|---|---|---|---|
| 1 | Código real | 94 | Asignar código y editar el equipo (quita el `TMP-`) |
| 2 | Serial real | 12 | Leer el serial físico de cada monitor/grabador |
| 3 | Dueño del código en disputa | 14 | Ver qué etiqueta está pegada en cuál equipo |
| 4 | Cantidad real | 4 lotes | Contar el lote y decidir si es uno o dos |
| 5 | Serial de la impresora `2385` | 1 | Confirmar si termina en H |
| 6 | Si `20416` es uno o dos equipos | 2 | Verificar en almacén |

**Resultado esperado de la importación: ~320 equipos**, de los cuales 94 entran con
código provisional. Ninguno se queda fuera.
