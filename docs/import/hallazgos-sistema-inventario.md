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

## Estado tras la importación

| | |
|---|---|
| Equipos cargados | 317 |
| Con código provisional `TMP-` | 91 |
| En condición `Review` | 110 |
| Completos, sin nada pendiente | 207 |
| Códigos duplicados | 0 |
| Seriales duplicados | 0 |
| Equipos sin estado actual o sin código QR | 0 |
