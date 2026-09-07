# Hallazgos y deuda técnica del sistema de inventario

Levantado durante la importación Porto Rico (septiembre 2026). Cada punto sale de algo
que apareció al importar de verdad, no de una revisión teórica.

Orden: primero lo que muerde, después lo que incomoda.

---

## 0. El arranque borraba datos reales — CORREGIDO

Este es el hallazgo grave, y apareció porque la primera importación se hizo, se
verificó OK, y al arrancar la app quedó destruida en silencio.

**Qué pasaba, en cadena:**

1. `user-ops` es el actor por defecto de toda mutación programática
   (`mutationAuthorization.ts`, `invoiceMutationService`, `quoteMutationService`).
2. Pero `user-ops` también estaba en `DEMO_USER_IDS`, la lista de datos demo que
   `cleanupFoundationDemoData` **borra en cada arranque**.
3. Al borrar ese usuario, toda fila que lo referenciaba quedaba huérfana.
4. Acto seguido, esa misma función corre un barrido: `PRAGMA foreign_key_check` y
   **borra cualquier fila que aparezca como violación**, hasta 25 pasadas. El
   comentario del código justifica el barrido diciendo «la base estaba íntegra
   antes, así que las violaciones solo pueden venir de datos demo». Esa premisa
   era falsa.

**Qué se perdió en la primera importación:** los 317 eventos de creación, las 317
filas de `sync_outbox` y los 317 recibos de comando. Los activos sobrevivieron
porque no referencian al usuario, así que **el inventario se veía perfecto**.
Después, la reparación de arranque reconstruyó el estado actual con la condición
`'Good'` fija en el código, borrando **las 110 marcas de `Review`**.

**El daño silencioso:** sin filas de outbox, nada se subía a Supabase. La nube
quedó con 0 equipos y en la app no había ninguna señal de que faltara algo.

**Qué se corrigió** (`foundationSeed.ts`):

- `user-ops` y `crew-user-ops` salieron de las listas de datos demo. Son
  infraestructura, no demo.
- El barrido ahora tiene tablas protegidas —`sync_outbox`, `command_receipts`,
  `assets`, `asset_events`, `asset_current_state`— de las que nunca borra. Si
  aparece una referencia colgante ahí, la registra en el log y la deja: es un bug
  que hay que ver, no una fila que destruir en silencio.

**Verificado:** el paso «cleanup foundation demo data» pasó de 192 ms a 1 ms (ya
no borra nada), y tras un arranque completo sobreviven los 317 recibos, las 317
filas de outbox y las 110 marcas de `Review`.

**Lo que queda pendiente de esto:** la reparación de arranque
(`localDatabase.ts`, «repair missing asset current state rows») escribe
`'Good'` fijo al reconstruir un estado faltante. Hoy no se dispara, pero si algún
día lo hace, vuelve a borrar condiciones reales. Debería leer la condición del
evento de creación en vez de asumirla.

---

## 1. El buscador no mira las notas

**Qué pasa:** `assetReadService` filtra por nombre, código, categoría, ubicación,
proyecto, unidad, departamento, responsable, serial y QR. **El campo `notes` no entra**,
y `description` tampoco.

**Por qué importa:** las notas son donde vive el porqué de cada equipo — qué le falta,
qué se confirmó, qué se decidió. Hoy esa información solo se ve abriendo el equipo uno
por uno. Fue justamente lo que obligó a meter el marcador de pendiente dentro del
código (`TMP-`) en vez de dejarlo en la nota, que era el lugar natural.

**Qué haría:** agregar `notes` a la lista de campos buscables. Es una línea. El riesgo
es que búsquedas cortas empiecen a traer más ruido, así que conviene medirlo.

---

## 2. No hay forma de marcar «al dato le falta algo» sin ensuciar la condición

**Qué pasa:** el vocabulario de condición (`Good` / `Review` / `Damaged`) describe el
**estado físico** del equipo. No existe ningún campo para decir «el equipo está bien
pero su ficha está incompleta».

**Por qué importa:** en esta importación 110 de 317 equipos quedaron en `Review` por
datos incompletos, no porque haya que revisarlos físicamente. Quien filtre `Review`
buscando equipos dañados va a encontrar un 35% del inventario. La señal se diluye.

**Qué haría:** un campo aparte de «completitud de ficha» (o un sistema de etiquetas
libres), independiente de la condición física. Mientras no exista, la mezcla se
documenta y se acepta, pero es deuda real.

---

## 3. El código interno es obligatorio, y eso fuerza códigos inventados

**Qué pasa:** `internalCode` es `nonEmptyString` y único por workspace. No se puede
crear un equipo sin código.

**Por qué importa:** cuando el inventario real trae equipos sin código —94 en este
caso— hay que inventar uno. De ahí salió el esquema `TMP-`. Funciona, pero es una
convención que vive en la cabeza de quien importó, no en el sistema: nada impide que
alguien imprima una etiqueta `TMP-VTR-001` y la pegue.

**Qué haría:** o permitir código nulo con un estado «sin codificar», o que el sistema
conozca el prefijo provisional y bloquee la generación de etiqueta para esos equipos.
Lo segundo es más barato y ataca el riesgo concreto.

---

## 4. El código heredado tapa al código interno en la UI

**Qué pasa:** `assetReadService` muestra
`COALESCE(legacy_rentman_items.legacy_code, assets.internal_code) AS code`.

**Por qué importa:** el campo de código heredado parece el lugar natural para guardar
«el código que traía el documento original», pero si se usa así, la app deja de mostrar
el código real. En esta importación habría hecho reaparecer en pantalla los duplicados
que acabábamos de resolver. Es una trampa silenciosa: no falla, solo muestra otra cosa.

**Qué haría:** mostrar el código interno siempre, y el heredado como dato secundario
etiquetado. Hoy el orden del `COALESCE` es una decisión de la importación de Rentman
2021 que quedó afectando a todo el sistema.

---

## 5. Categorías del workspace semilla mezcladas con las reales

**Qué pasa:** la base local tiene 32 categorías: 28 del workspace real
(`6e52fcda…`) y 4 del workspace semilla `workspace-metadata` — `LGT Lighting`,
`MON Monitors`, `SUP Support`, `VID Wireless Video`.

**Por qué importa:** **`MON` existe dos veces** con id distinto. Cualquier script o
importación que mapee por código en vez de por id puede mandar los monitores a una
categoría demo. En esta importación se evitó filtrando por workspace, pero la trampa
sigue puesta para la próxima.

**Qué haría:** eliminar el workspace semilla `workspace-metadata` de la base local.
Ya estaba anotado como pendiente: requiere limpiar 45 tablas restringidas.

---

## 6. La validación previa de la importación bloquea reanudar

**Qué pasa:** `import.ts` verifica que ningún código esté tomado antes de escribir. Si
una importación se cayera a la mitad, la segunda corrida se bloquearía por los códigos
que sí alcanzó a crear.

**Por qué importa:** la idempotencia por `commandId` está bien resuelta en
`createAsset` y absorbería la repetición sin duplicar. La validación previa, que existe
para proteger, es más estricta que el mecanismo que protege.

**Qué haría:** que la validación ignore los códigos cuyo activo venga del mismo
`commandId` de esta importación. No se tocó porque la importación corrió completa a la
primera y cambiarlo ahora sería tocar código sin necesidad.

---

## 7. Duplicados detectables por serial que nadie está mirando

**Qué pasa:** al importar aparecieron 3 equipos repetidos que **solo** se detectaban
comparando seriales, no códigos: el mismo aparato cargado dos veces con códigos
distintos, o una vez con código y otra como «por definir».

**Por qué importa:** el sistema garantiza que el código no se repita, pero **no
garantiza nada sobre el serial**. Hoy se pueden crear dos activos con el mismo serial
sin que nada avise, y eso es exactamente un equipo duplicado en el inventario.

**Qué haría:** avisar (no bloquear) al guardar un equipo cuyo serial ya existe en el
workspace. Bloquear sería demasiado — hay seriales legítimamente repetidos entre
fabricantes distintos— pero un aviso habría evitado estos tres casos en el origen.

---

## 8. Una sola ubicación en todo el almacén

**Qué pasa:** el workspace real tiene exactamente una ubicación, `Main warehouse`. Los
317 equipos entraron ahí.

**Por qué importa:** en el manual la ubicación se definió como «dónde está guardado el
equipo dentro del almacén». Con una sola ubicación, el campo no aporta nada todavía.
Los documentos de VTR sí traen información de case/módulo que hoy se está perdiendo.

**Qué haría:** definir con el almacén el árbol real de ubicaciones y, después, una
segunda pasada que asigne cada equipo a la suya. Es trabajo de campo, no de código.

---

## 9. Los accesorios dentro de los cases no existen como datos

**Qué pasa:** de las 771 filas del VTR, **474 son líneas de accesorios** dentro de un
case (sun hoods, power cables, small bags, llaves Allen). No se importaron como activos
porque no son unidades independientes.

**Por qué importa:** esa información existe, describe qué debe traer cada case cuando
sale, y hoy se queda solo en el documento original. Es justamente lo que un kit debería
representar.

**Qué haría:** evaluar cargarlos como contenido de kit una vez definidos los kits
reales. Ahora mismo no hay ningún kit creado en el sistema.

---

---

# Segunda auditoría — las unidades (2026-09-02)

Hecha contra el inventario ya cargado, no contra los documentos.

## 10. 317 registros son en realidad ~438 equipos físicos

**Qué pasa:** 44 registros son **lotes** con cantidad mayor a 1, y entre todos
representan 165 unidades. Los otros 273 son unidades sueltas. El almacén tiene
unos 438 objetos, no 317.

**Por qué importa:** el conteo del app —«317 equipos»— no responde a la pregunta
«cuántas cosas tengo». Los lotes más grandes: 15 C-stand holders bajo un código,
11 cables de 10", 8 V-mount plates, 7 regletas.

**Lo bueno:** verifiqué que **ningún lote tiene serial**. No hay ni un caso de
«cantidad 5 con un solo serial», que sería la contradicción grave. La regla
implícita se respetó: si tiene serial, es una unidad.

**Qué haría:** dejarlo así. Un cable no merece registro individual. Pero el
reporte de inventario debería mostrar las dos cifras —registros y unidades— para
que nadie lea 317 como el total de objetos.

## 11. El mismo accesorio repartido en varios códigos

**Qué pasa:** hay accesorios idénticos, sin serial, bajo códigos distintos:

- `THUNDERBOLT 3 CABLE` en 4 registros (1726×2, 1779×1, 2044×1, 2376×3) = 7 cables
- `C-STAND PEQUEÑO` en 4 registros (1529, 1534, 1534-2, 1534-3)
- `PROAIM C-STAND HOLDER` en 1496 (×15) y 1496-2 (×1)
- `IMPACT 5-PIN HEADER` en 1484 (×3) y 1484-2 (×1)

**Por qué importa:** para saber cuántos cables Thunderbolt 3 hay, alguien tiene
que sumar cuatro filas. Y no se puede distinguir si son lotes distintos a
propósito (uno por carro, por ejemplo) o solo desorden acumulado.

**Qué haría:** preguntarle al almacén si los lotes tienen sentido operativo. Si
no lo tienen, consolidar cada accesorio en un solo registro con la suma.

## 12. Los técnicos ya tienen una convención de sufijos, a medias

**Qué pasa:** 10 códigos usan el patrón `código-N` para «otra unidad del mismo
tipo»: `1534-2`, `1534-3`, `1496-2`, `1516-2`, `1484-2`, `1892-2`, `1899-2`,
`1555-2`, `10004-2`, `20049-2`.

**Por qué importa:** es una convención propia, razonable y **no está
documentada**. En otros casos idénticos usaron códigos completamente distintos.
Media convención confunde más que ninguna.

**Qué haría:** decidir con ellos si el sufijo se adopta o se abandona, y anotarlo
en el manual. Hoy el manual no lo menciona.

## 13. 31 equipos serializables entraron sin serial

**Qué pasa:** aparte de los 15 ya marcados, hay 31 equipos de categorías que sí
llevan serial de fábrica (monitores, grabadores, receptores, cómputo) que
entraron con el campo vacío. No los marcó nadie porque la hoja simplemente venía
en blanco: no había un dato malo que detectar.

**Por qué importa:** es la diferencia entre «el dato estaba mal» y «el dato nunca
estuvo». El segundo caso es invisible para cualquier validación de importación.

**Qué haría:** están listados aparte en la lista de pendientes. Falta decidir si
se marcan como `Review` igual que los demás.

## 14. Nombres en plural para unidades individuales

**Qué pasa:** 61 baterías Gold Mount se llaman «BATERIAS GOLD MOUNT 150WH» —en
plural— pero cada registro es **una** batería con su serial propio y cantidad 1.

**Por qué importa:** quien lee «BATERIAS» en una lista asume que es un lote.

**Otras inconsistencias de escritura:** `LW- 400` y `LW- PX300` con espacio
después del guion; nueve equipos con mayúsculas y minúsculas mezcladas
(`Antenna Array`, `AJA t-tap video`, `Lilliput`) en un inventario que por lo
demás es todo mayúsculas.

**Qué haría:** normalizar. Pero es un cambio masivo de nombres y hay una
instrucción explícita de respetar los nombres que usan los técnicos, así que se
consulta antes de tocar.

## 15. Todo el inventario está en un solo estado

**Qué pasa:** los 317 equipos están en `available` operativo, `available` de
custodia, `owned` de propiedad y en la única ubicación existente.

**Por qué importa:** no es un error —es un inventario recién cargado, nada
asignado todavía—, pero significa que cuatro campos del modelo no aportan
información aún. La primera asignación real a un proyecto será la prueba de
fuego de esos campos.

---

# Tercera auditoría — la hoja de empaque (2026-09-07)

Los técnicos mantienen **dos pestañas**: una de inventario y otra de empaque, con
lo que va dentro de cada case. La importación solo había usado la de inventario.

## 16. 18 equipos existían solo en la hoja de empaque

**Qué pasa:** 18 códigos aparecen empacados en un case pero **nunca estuvieron en
la hoja de inventario**. No son accesorios sueltos: siete traen serial de
fábrica.

- 5 **CARGADOR WATSON PRO** con serial, empacados con las baterías (cases 01–04)
- **TERADEK BOLT 6 1500 MODULE RX** (`20165`), serial 0229900822, en el case 1198
- **UPS CYBER POWER 1500VA AVR** (`1393`), serial CD1MU2002774
- **MODULO DIT 01** (`1407`) y **MODULO DIA 02** (`1408`) — los módulos del DIT
- 2 Freakshow 2x4 12G y varios de grip

**Por qué importa:** ninguna validación de importación podía detectarlos, porque
la hoja que se importó no tenía nada malo — simplemente estaba incompleta. Es el
mismo patrón del punto 13, un nivel más arriba: el dato no estaba mal, estaba en
otra pestaña.

**Resuelto:** 17 cargados (el 18 era el 1891, ver abajo). Diez no traían
categoría y entraron con una inferida, marcados para confirmar.

## 17. El código 1891 estaba resuelto en los documentos

**Qué pasa:** el conflicto del `1891` —adaptadores en VTR contra un cable USB en
DIT— nunca fue una disputa de códigos. En la hoja del DIT, **`1891` es un número
de case**: dos cables USB están marcados como guardados en el case 1891.

La hoja de empaque confirma que 1891 es el convertidor de batería con cantidad 2,
el mismo equipo que traía la hoja de inventario del VTR.

**Por qué importa:** el conflicto se creó al leer una columna como si fuera otra.
Vale la pena revisar si otras columnas «qr code | case» se están leyendo mal — en
DATA esa columna es el QR del propio equipo en las 18 filas, no un case.

**Resuelto:** el código volvió al equipo que lo tenía. Queda pendiente confirmar
la dirección del adaptador: la hoja de empaque dice GOLD-MOUNT a V-MOUNT y la de
inventario dice VM a GM, y existe un `1888` que es la dirección contraria.

## 18. La información de cases solo existe para VTR

**Qué pasa:** el VTR documenta **32 cases** con su contenido. DATA no tiene
ninguno —su columna «qr code | case» es el código QR del propio equipo en las 18
filas— y DIT tiene apenas 5 agrupaciones reales.

**Por qué importa:** reconstruir los kits reales (qué va dentro de cada case) solo
es posible para VTR. Para DIT y DATA habría que levantarlo desde cero en el
almacén.

## 19. Un packing slip no es lo que documentaron los técnicos

**Qué pasa:** en la app un packing slip es un **documento de salida** —proyecto,
departamento, responsable, fecha de devolución, control de retorno—. Lo que
documentaron los muchachos es **qué vive dentro de cada case**, que en el modelo
de la app es un **kit**.

**Por qué importa:** emitir un packing slip **da salida al equipo**: pone custodia
`checked_out`. No es un reporte, es una operación. Conviene que quede dicho,
porque el nombre invita a leerlo como una lista.

**Además:** el modelo tiene un estado `staging` para slips, y el servicio de
lectura los filtra, pero **el servicio de creación no lo usa**: no hay forma de
crear un slip en borrador. Si se quiere preparar un despacho sin despacharlo,
hoy no se puede.

---

# Cuarta auditoría — la regla que dejó 37 equipos fuera (2026-09-07)

## 20. «Sin categoría» no significaba «accesorio de case»

**Qué pasó:** la primera importación descartó toda fila sin categoría, tratándola
como una línea de accesorio dentro de un case. Esa regla se validó contra el
patrón dominante del VTR —SUN HOOD ×24, POWER CABLE ×24, Small bag ×15— y se
aplicó a los tres documentos sin volver a comprobarla.

Pero en estas hojas una fila anidada bajo un case puede ser **un accesorio
genérico o un equipo real que viaja en ese case**. Quedaron fuera 37 equipos, 26
con serial de fábrica: 8 piezas de Teradek Bolt 6 XT MAX, 3 Teradek 1500, 2
módulos Teradek 750, 4 Atomx SDI, 2 Flanders BoxIO, un Blackmagic VideoHub, un
switch TP-Link, un ViewSonic, 4 cargadores Watson y 2 UPS Forza.

**Por qué no lo detectó nada:** la importación validaba lo que entraba —códigos
duplicados, seriales repetidos, categorías inexistentes— pero **nada comparaba el
resultado contra el documento de origen**. Un equipo que nunca entró no viola
ninguna restricción.

**El discriminante correcto** no es la categoría sino si la fila trae **código o
serial propio**. Un accesorio de case no tiene ninguno de los dos; si los tiene,
es un equipo.

**Qué haría distinto:** cualquier importación futura debería terminar con un
recuento contra la fuente —cuántas filas tenía el documento, cuántas se
importaron, cuántas se descartaron y por qué— en vez de solo verificar que lo
cargado sea coherente consigo mismo.

## 21. Dos candidatos quedaron fuera a propósito

`TANGENT COLOR BALLS` (20077, serial 209900449) contra el cargado
`TANGENT RIPPLE ELEMENTS` (20046, serial 20900449): un dígito de diferencia.
`ECOFLOW BATTERY` (3302-1) contra la cargada `ECOFLOW CLASSIC` 20152, cuyo serial
**termina en 3302** — que es casi seguro de donde sale ese código.

Cargar cualquiera de los dos podía duplicar un equipo existente, así que van a la
lista de pendientes para que el almacén los confirme con el aparato delante.

## 22. Un packing slip no se puede corregir — RESUELTO REEMITIENDO

**Qué pasó:** los tres slips se emitieron con 334 equipos. Los 37 recuperados
entraron después y quedaron fuera de los documentos que dicen representar lo que
carga cada módulo.

**El problema de fondo:** la superficie de packing tiene exactamente dos
operaciones de escritura, `create` y `returnItems`. **No hay forma de agregar un
equipo a un slip ya emitido.** Un error de composición solo se arregla cerrando
el documento y emitiéndolo de nuevo.

**Qué se hizo:** se devolvieron los tres slips —lo que los deja en `Closed`— y se
reemitieron completos: PS-0004 (VTR, 339), PS-0005 (DATA, 12), PS-0006 (DIT, 20).
Los originales PS-0001 a PS-0003 quedan en el historial como cerrados.

**El detalle que había que cuidar:** `returnPackingSlipItems` calcula la
condición de vuelta como `conditionIn || condition_out || condition_status`. Si
se le pasa un `conditionIn`, **aplana la condición de todo el slip** — habría
borrado las 135 marcas de `Review` de un plumazo. Se omitió a propósito, y se
verificó antes que `condition_out` coincidiera con la condición actual en las 334
filas. Tras reemitir: 236 `Good` y 135 `Review`, idéntico a antes.

**Qué haría:** una operación para agregar ítems a un slip abierto. Cerrar y
reemitir funciona cuando nadie tiene el documento en la mano, pero deja un ciclo
de salida y devolución que nunca ocurrió; con el papel ya firmado, no es opción.

---

## Estado tras la importación

Actualizado al 2026-09-07, tras cargar los faltantes de la hoja de empaque y
emitir los packing slips.

| | |
|---|---|
| Equipos cargados | 371 |
| Con código provisional `TMP-` | 93 |
| En condición `Review` | 135 |
| Completos, sin nada pendiente | 236 |
| Códigos duplicados | 0 |
| Seriales duplicados | 0 |
| Equipos sin estado actual o sin código QR | 0 |
| Cantidades que no cuadran | 0 |
| Proyecto | PTRC · Porto Rico |
| Packing slips | PS-0004 VTR (339) · PS-0005 DATA (12) · PS-0006 DIT (20) |
| Custodia | 371 `checked_out` |
