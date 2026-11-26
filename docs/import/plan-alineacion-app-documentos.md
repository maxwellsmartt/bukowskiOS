# Plan: alinear el app y los documentos

Fecha: 2026-11-25 · Revisado el mismo día con el contexto del plan piloto
Sale de [la auditoría de los documentos](auditoria-documentos-tecnicos.md)

## Para qué es todo esto

La meta no es un documento correcto. Es esta secuencia:

1. Corregir los hallazgos, en el app y en los documentos.
2. Instalar la última versión del app en la computadora del almacén (todavía sin
   definir cuál es).
3. Imprimir las guías.
4. **Día piloto con un par de módulos**, hecho por los técnicos solos, con nosotros
   mirando.
5. Ver dónde se trancan, qué falla, qué se puede volver más obvio.
6. Corregir app, guía o ambos según lo que aparezca.
7. Cerrar el sistema final.

Todo lo que sigue se ordena por eso: **qué tiene que estar listo para que el día
piloto rinda**. Un hallazgo que solo se puede descubrir viéndolos trabajar no vale
adelantarlo; un hallazgo que los va a trancar el primer día sí.

## Los datos actuales son material de estudio, no patrimonio

Los 411 equipos, los 57 cases, los 3 packing slips y los proyectos cargados son
inventario real levantado por los técnicos, pero fueron una **prueba deliberada**:
ver qué errores comete la gente inventariando sin guía y sin un sistema claro, para
después construir el sistema que los impida. Son el caso de estudio, no el inventario
de producción.

Eso tiene dos consecuencias prácticas:

- **No hay que migrar con cuidado.** La pregunta que quedó abierta —cómo convertir los
  57 kits a cases sin romper los slips— desaparece. Se congela una copia del estado
  actual como caso de estudio, se construye el modelo bien, y se vuelve a sembrar
  desde los documentos originales, que siguen en `.intake/porto-rico-2026-08/`.
- **El valor hay que conservarlo igual, pero como evidencia.** Cada error de esas
  hojas es la justificación de una guarda del app. Si se pierden, se pierde el
  argumento. Antes de tocar nada: exportar el estado actual completo a
  `.intake/caso-estudio-porto-rico/`, con los conteos y los errores identificados.

**El criterio que manda:** el documento actual no es la biblia. Donde el camino a un
sistema robusto, intuitivo y a prueba de errores pase por corregir el app, se corrige
el app y después el documento lo refleja.

Reparto de los 7 desencuentros de la auditoría, según quién está equivocado:

| | Arreglar el app | Arreglar el documento |
|---|---|---|
| A1 · etiquetas de custodia | ✓ (generar las tablas, no copiarlas) | |
| A2 · el valor `ready` | | ✓ |
| A3 · falta `partially_allocated` | | ✓ |
| A4 · no existe el campo case | ✓ | |
| A5 · case contra kit | ✓ | ✓ (después) |
| A6 · `PENDIENTE` no existe | ✓ | ✓ (después) |
| A7 · ubicación vacía | ✓ | ✓ (después) |

---

## 0. El hallazgo que cambia las prioridades

Al verificar cómo el app trata la membresía de kit encontré un problema que **nosotros
mismos creamos** hace dos semanas, al cargar los cases.

En `projectMutationService.ts:288`, la función `ensureAssetsAreNotLockedInActiveKits`
**lanza un error** si se intenta asignar a una unidad de proyecto un equipo que está
dentro de un kit activo:

```
<equipo> is already part of the active kit <código> · <nombre>.
Remove it from the kit before using it in <unidad>.
```

Eso es correcto para un kit: un módulo de VTR no debe salir a medias. Pero nosotros
cargamos los 57 cases del VTR **como kits**, porque era la única forma de agrupar que
el app tiene. Resultado:

> **183 equipos quedaron bloqueados para asignación individual.**

Y un case no es un módulo. Un case es una caja. Sacar un monitor de una caja para usarlo
solo es lo más normal del mundo, y hoy el app lo prohíbe con un mensaje que le dice al
técnico que "lo quite del kit" — es decir, que desarme el case. Si un técnico hace eso,
pierde la agrupación que hace que el case se pueda chequear completo al devolver.

Es exactamente el tipo de cosa que hace falta supervisión para resolver. Va primero.

---

## Fase 1 · Separar case de kit en el app

**El problema:** el app tiene un solo mecanismo de agrupación (kit) con una sola
semántica (bloquea), y lo estamos usando para dos cosas que se comportan al revés.

**La solución, que es más chica de lo que parece:** la tabla `kits` ya tiene todo lo
que un case necesita — `code`, `name`, `description`, miembros con cantidad. Lo único
que sobra es el bloqueo. Entonces no hace falta una tabla nueva: hace falta **una
columna que diga de qué tipo es el grupo**.

```
ALTER TABLE kits ADD COLUMN kind TEXT NOT NULL DEFAULT 'kit'   -- 'kit' | 'case'
```

Y después:

1. **El bloqueo se aplica solo a `kind = 'kit'`.** Un `WHERE kits.kind = 'kit'` en
   `ensureAssetsAreNotLockedInActiveKits`. Los 183 equipos se desbloquean en el acto.
2. **Los 57 grupos `CASE-` pasan a `kind = 'case'`.** Una migración de una línea.
3. **Todo lo que agrupa sigue funcionando sin tocarse:** el PDF del packing slip ya
   imprime el encabezado del grupo con su contenido, el builder ya sabe cuándo un
   grupo va completo, el buscador ya cubre la membresía.
4. **Lo que cambia es lo que el técnico lee:** donde hoy dice «Kit» y «En kit» va a
   decir «Case» cuando el grupo sea un case, con su propio mensaje. Un case no pide
   «quítalo del kit»; un case simplemente dice de dónde salió el equipo.
5. **El editor de equipos gana el campo.** Hoy tiene 14 campos y ninguno dice en qué
   caja vive el equipo — el dato que el técnico tiene delante cuando lo agarra.
6. **El importador de CSV gana la columna `case`**, con sus alias en español. Hoy la
   ignora en silencio, que es la peor forma de perder un dato.

**Por qué esto hace el sistema más a prueba de errores:** el técnico deja de tener que
elegir entre "agrupo el case y pierdo la capacidad de usar un equipo solo" o "uso el
equipo y desarmo el case". Las dos cosas pasan a ser verdad a la vez, que es como es
en el almacén.

---

## Fase 2 · Pendientes como dato de verdad

**El problema:** hoy "este equipo le falta algo" se expresa de tres maneras, ninguna
buena:

- `condition_status = 'Review'` — pero eso significa «revisar físicamente». Hoy hay
  **175 equipos en Review** y la gran mayoría no tiene nada raro: les falta un dato.
  Un técnico que filtre por Review para ver qué inspeccionar recibe 175 equipos y no
  puede saber cuáles mirar de verdad. El dato útil está ahogado.
- Prefijo `TMP-` en el código — honesto, pero le carga al código un significado que
  el manual §03 dice expresamente que el código no debe tener.
- Una nota de texto — **invisible**, porque el buscador no mira las notas.

**La solución:** que el equipo pueda decir qué le falta, y que eso se pueda buscar.

```
CREATE TABLE asset_pending_fields (asset_id, field, note, created_at, resolved_at)
```

Con `field` de una lista cerrada: `codigo`, `serial`, `categoria`, `ubicacion`,
`modelo`, `cantidad`. Y entonces:

1. **`condition_status` vuelve a significar solo el estado físico.** Los equipos que
   solo tenían datos incompletos regresan a `Good`, y `Review` queda para lo que de
   verdad hay que mirar. Esto hay que hacerlo con cuidado y es el paso que más revisión
   necesita: hay que separar, de los 175, cuáles son físicos y cuáles son de dato.
2. **El buscador cubre los pendientes y las notas.** Buscar «serial» trae los equipos
   a los que les falta el serial. Es la deuda que ya estaba anotada y habilita todo
   lo demás.
3. **El app muestra un chip con lo que falta** y una vista «qué hay pendiente», que es
   `pendientes-inventario.md` pero vivo, en pantalla, en vez de un documento que
   caduca a los dos días.
4. **El técnico puede marcar un pendiente mientras trabaja**, sin pedir permiso y sin
   inventar un dato. Es la regla central del manual —«ante la duda, se marca
   pendiente»— por fin posible.
5. **`TMP-` se queda** como código provisional, porque un código hace falta y ese dice
   la verdad. Lo que cambia es que ya no es el único lugar donde vive la información.

---

## Fase 3 · Ubicaciones reales

Existe **una** ubicación, `WH-01 · Main warehouse`, y los 411 equipos están en ella.
El manual enseña a dejar el campo vacío; el app no lo permite. Ninguno de los dos
sirve.

El orden que el propio manual §03 propone es el correcto y sigue siendo válido:
primero el inventario completo, después se decide cómo organizar el almacén. El
inventario ya está. Entonces:

1. Definir las zonas reales del almacén — es una decisión física, no de software.
2. Cargarlas como ubicaciones.
3. Asignar los cases a su zona. Al estar los equipos en cases, esto es asignar ~57
   cosas, no 411.
4. El documento enseña a llenar el campo, no a dejarlo vacío.

Esto depende de la Fase 1: las zonas se asignan a cases, y los cases tienen que existir
como cases primero.

---

## Fase 4 · Las guardas que evitan el error en la entrada

Cada una sale de un error real de los documentos originales. La idea es que el app
atrape el error en el momento, no que el manual pida no cometerlo.

| Error real | Guarda |
|---|---|
| Un serial en 12 equipos (relleno automático) | Avisar al guardar si el serial ya existe en otro equipo, con el nombre de ese equipo |
| 6 equipos con el número del case como código | Avisar si el código que se escribe coincide con un case existente |
| El mismo serial en la laptop, el cargador y el cable | En la importación de CSV, detectar seriales repetidos entre filas **antes** de confirmar |
| «POR DEFINIR», guion, asterisco como código | Reconocer esos tres como «sin código» y ofrecer el siguiente código libre |
| 42 equipos sin categoría | Avisar en la vista previa del CSV cuántas filas no traen categoría |

Ninguna bloquea: todas avisan y dejan seguir. Un bloqueo que el técnico no puede
resolver en set es peor que un aviso.

---

## Fase 4.5 · Equipo que entra a mitad del proyecto

Ernesto lo señaló como el punto donde más fallan y donde más encima hay que estar.
Verifiqué el estado del app y el problema no es que la guía no lo explique: **el app
no tiene cómo hacerlo.**

`packingMutationService` expone exactamente dos operaciones:

```
createPackingSlip(...)        // crear el slip
returnPackingSlipItems(...)   // devolver lo que salió
```

No hay una tercera. **Un packing slip emitido no se puede modificar.** Entonces,
cuando el día 12 de un rodaje llega una renta, el sistema no tiene ninguna respuesta:
el equipo no puede entrar al slip del proyecto. Las salidas que quedan son todas malas
— emitir un segundo slip paralelo, cerrar y reemitir el original (que fue justo lo que
nos pasó al reemitir los de Porto Rico), o no registrarlo y resolverlo por WhatsApp.
Esa es la razón de fondo por la que hay que estar encima: no hay camino correcto.

Tampoco existe:

- Un flujo de **entrada rápida**. Dar de alta un equipo hoy es abrir el editor
  completo de 14 campos, lo cual en set no pasa.
- Una **fecha de devolución al proveedor** para lo rentado. El manual §13 dice «la
  fecha de devolución va en notas» — y las notas son invisibles al buscador, así que
  nadie se va a enterar de que hay que devolver algo.
  (`expected_return_at` sí existe, pero es otra cosa: cuándo vuelve del proyecto al
  almacén, no cuándo hay que devolvérselo al dueño.)

### Lo que hace falta construir

**1. Agregar items a un slip abierto.** La operación que falta. Con su propia fecha,
para que el slip diga «entró el día 12» en vez de fingir que estaba desde el principio.
El PDF lo muestra como una sección aparte: lo que salió al inicio y lo que se sumó
después, con fecha. Eso es lo que hace que el documento siga sirviendo para chequear
contra la realidad.

**2. Entrada rápida desde el proyecto.** Un solo flujo, que el técnico completa de
pie, sin consultar a nadie:

- Qué llegó y de dónde: compra · renta · préstamo de otro departamento · apareció sin
  registrar.
- **El código lo asigna el app**, el siguiente libre de la secuencia. No es una
  decisión del técnico — es donde más se equivocan y donde no hay nada que pensar.
- Lo mínimo obligatorio: categoría y qué es. Todo lo demás entra como pendiente, con
  la maquinaria de la Fase 2.
- Si es renta: proveedor y fecha de devolución **como campos**, y aparece en una lista
  de «hay que devolver».
- Cae directo en el slip abierto del proyecto.

**3. El nombre, por construcción y no por regla.** Esta es la que más rinde y casi no
cuesta.

El manual dedica el §05 entero a una fórmula —`MARCA + MODELO + RASGO`— y a los seis
errores de nombre que encontramos: `LW-PX300` sin marca, `STREAMDECK ELGATO` con la
marca al final, `SDI CABLES 12" - 4` con la cantidad adentro, `Small bag` en minúscula.
Son seis reglas que hay que recordar.

Pero el app **ya tiene `brand` y `model` como campos separados de `name`**. El problema
es que `name` es texto libre y la gente escribe todo ahí. Si el app compone el nombre
desde marca + modelo + rasgo, la fórmula deja de ser una regla que se puede olvidar y
pasa a ser la única forma de escribir un nombre. La cantidad no puede entrar en el
nombre porque tiene su propio campo. Las mayúsculas las pone el app. La marca no puede
ir al final porque va primera por construcción.

Seis reglas del manual se vuelven innecesarias. Eso es lo que significa dumb-proof
aquí: no un aviso, sino que el error no se pueda escribir.

## Fase 5 · Que el documento no pueda volver a desactualizarse

Esta es la parte que evita repetir toda esta auditoría en febrero.

El problema de fondo de la hoja 3 no es que tenga datos viejos: es que **los datos
están copiados a mano**. Las 28 categorías con sus conteos, los valores de cada
vocabulario, las etiquetas que muestra el app — todo eso ya existe en el app y se
transcribió una vez.

**La solución:** un script que genere esas tablas desde la fuente real.

```
scripts/docs/build-referencia-rapida.ts
   ← la base         (categorías y sus conteos, ubicaciones, departamentos)
   ← es.json         (las etiquetas exactas que muestra el app)
   ← el código       (los valores que cada campo acepta)
   → referencia-rapida.html → PDF
```

Lo que se escribe a mano es lo que de verdad es redacción: las reglas, los casos de
estudio, los criterios. Lo que es un dato del sistema se lee del sistema. Correr el
script antes de imprimir y la hoja es verdad ese día.

Y lo mismo para `pendientes-inventario.md`, que ya nació de un script y por eso se
puede regenerar — pero hoy hay que acordarse de hacerlo.

---

## Fase 6 · Reescribir los documentos

Hasta aquí todo era el app. Recién con el app alineado tiene sentido reescribir, para
no escribir dos veces.

### La referencia rápida — dos piezas, no tres hojas

Hoy las 3 hojas pelean entre dos usos distintos en el mismo papel. Se separan:

**Un afiche para la pared.** Se lee a un metro de distancia, de pie, con las manos
ocupadas. Poco texto, tipografía grande, y solo lo que se consulta de memoria:
el árbol de decisión (equipo / accesorio / consumible), las cinco reglas, y los tres
ejes de estado con sus colores. Nada de tablas de valores: a un metro no se leen.

**Una hoja de dos caras para el clipboard.** Es la que se llevan. Aquí sí van las
tablas: los valores exactos de cada campo, las 28 categorías, el checklist de cierre.
Esta es la que el script de la Fase 5 genera.

### El código de color

Hoy el color no codifica nada: es decoración gris. Debe codificar las dos cosas que
más cuesta aprender, y debe ser **el mismo color que el técnico ve en pantalla**, para
que lo aprenda una vez. Los tonos del app:

| | Token del app | Significado |
|---|---|---|
| Verde | `--accent-success` `#6ea987` | Bueno · Disponible · está bien |
| Ámbar | `--accent-warning` `#c89a56` | Revisar · En uso · atención |
| Rojo | `--accent-critical` `#d27070` | Dañado · Retirado · no se usa |
| Azul | `--accent-info` `#9fb2c7` | Asignado · informativo |

Esos valores están calibrados para pantalla oscura y en papel quedan lavados, así que
para impresión se suben de saturación manteniendo el mismo tono — el técnico reconoce
«el ámbar es revisar» en los dos lados sin que nadie se lo explique.

Segundo uso del color: **los tres ejes de estado**. Es el concepto que el manual
declara como «la confusión que más problemas nos ha causado». Cada eje con su propia
franja de color, en el afiche y en pantalla, convierte una explicación de dos párrafos
en algo que se ve.

### El orden

El orden actual de la referencia es: cómo registrar → las reglas → los valores. Para
alguien que nunca abrió el app, la primera pregunta no es «cómo registro» sino **«qué
tengo en la mano y qué hago ahora»**. El orden propuesto arranca por ahí y deja los
valores exactos al final, donde se consultan y no se leen.

### El manual

Cambios de contenido, además de los datos:

- §04 se reescribe con case y kit como lo que el app tendrá: dos cosas distintas, una
  agrupa y la otra agrupa **y** bloquea.
- §08 se reescribe sobre el mecanismo real de pendientes.
- §03 y §14 dejan de decir que la ubicación va vacía.
- §07 deja de presentar como pendiente la decisión del departamento, que ya está.
- CASO 03 (el 1891) se reemplaza por un choque de códigos real, o se cuenta como lo
  que fue: un error de lectura de columna, que también enseña algo.
- Los cuatro puntos de español: `encontrás`, `se saltea`, `recién ahí` ×2, `planilla`.

---

## Orden de ejecución

Ordenado por lo que tiene que estar listo para que el día piloto rinda, no por tamaño.

**Paso 0 — congelar el caso de estudio.** Exportar el estado actual completo a
`.intake/caso-estudio-porto-rico/`: los 411 equipos, los 57 cases, los slips, y el
inventario de errores con su conteo. Es la evidencia que justifica cada guarda. Media
hora, y después el modelo queda libre.

**1. Case ≠ kit** (Fase 1). Primero porque hay 183 equipos bloqueados y porque todo
lo demás —ubicaciones, slips, el afiche— asume que el case existe como case.

**2. El nombre por construcción** (parte de la Fase 4.5). Barata, y elimina seis
reglas del manual antes de que haya que imprimirlas.

**3. Agregar items a un slip abierto + entrada rápida** (resto de la Fase 4.5). Sin
esto el día piloto se tranca el primer día: llega algo a mitad del proyecto y no hay
camino correcto.

**4. Las guardas de entrada** (Fase 4). Cada una es una regla menos que recordar.

**5. Pendientes como dato de verdad** (Fase 2). La más grande. Incluye separar los 175
`Review` entre físicos y de dato.

**6. Ubicaciones reales** (Fase 3). Depende de la 1 y de una decisión física del
almacén: qué zonas hay. Esa decisión se puede tomar el día piloto, caminando.

**7. Generar las tablas del documento** (Fase 5). Cuando los vocabularios ya no vayan
a cambiar.

**8. Reescribir los documentos** (Fase 6). Una sola vez, al final.

**9. Instalar, imprimir, piloto.** Y lo que salga de ahí entra como una segunda vuelta
corta: ese es el punto del piloto.

### Lo que el piloto tiene que responder

Conviene decidirlo antes, para no improvisar ese día:

- ¿Dónde se trancan al dar entrada a algo que llega a mitad del proyecto?
- ¿Entienden los tres ejes de estado sin que nadie se lo explique?
- ¿Encuentran en pantalla la palabra que leyeron en el papel?
- ¿Qué buscan en el buscador que no aparece?
- ¿Cuántas veces preguntan algo que el afiche ya contesta? (si es muchas, el afiche
  está mal, no ellos)
- ¿Qué zonas de almacén nombran solos cuando se les pregunta dónde va un case?

Nada de esto se da por terminado sin ejercitarlo en el app corriendo, no solo con
typecheck: la Fase 1 toca asignación de equipos y la Fase 2 toca el estado de 175.
