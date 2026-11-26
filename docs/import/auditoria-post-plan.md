# Auditoría después de ejecutar el plan

Fecha: 2026-11-26 · Después de los 10 commits de hoy
Antecedentes: [auditoría de los documentos](auditoria-documentos-tecnicos.md) · [el plan](plan-alineacion-app-documentos.md)

El objetivo de todo esto sigue siendo el mismo: **que los técnicos usen el sistema sin
supervisión.** Esta auditoría mide qué tan cerca estamos y qué falta, con evidencia.

---

## Lo que quedó hecho

| | Qué cambió | Verificado |
|---|---|---|
| **Caso de estudio congelado** | Los 412 equipos, 57 cases, 9 slips y el inventario de errores de las hojas, en `.intake/caso-estudio-porto-rico/` | 10 archivos + RESUMEN.md |
| **Case ≠ kit** | `kits.kind`; el bloqueo aplica solo a kits | 183 equipos bloqueados → **0** |
| **El nombre se compone** | Marca + modelo → nombre; marca/modelo/serial subieron a campos primarios | 18 tests |
| **Agregar a un slip emitido** | `appendToSlipId`, con fecha y banda impresa | PS-0007 379 → 380 ítems, 1 solo slip |
| **Guardas en la importación** | Serial repetido entre filas, código que es de un case, filas sin categoría, `POR DEFINIR` | 9 tests |
| **Pendientes como dato** | Tabla propia, buscable, con chip y toggles en el editor | 252 pendientes, buscar «serial» trae 55 |
| **`Review` recuperó su significado** | 175 equipos volvieron a `Good` | `Review` = **0** |
| **Fecha de devolución de rentas** | `rental_return_due` + `rental_supplier` | migración aplicada |
| **Las guías se generan del app** | Afiche A3, hoja A4 a dos caras, manual de 12 páginas | 0 voseo en los tres |
| **Documentos reescritos** | Manual v2.0, lista de pendientes, correo | pendientes regenerados del sistema |

**505 tests verdes**, typecheck limpio, app corriendo sin errores de esquema.

---

## A. Lo que hay que resolver antes del día piloto

### A1. Las cuatro migraciones de Supabase no están aplicadas — RIESGO REAL

Escribí cuatro migraciones de nube y **ninguna corrió**:

```
supabase/migrations/20261126120000_kit_kind.sql
supabase/migrations/20261126130000_packing_slip_item_added_at.sql
supabase/migrations/20261126140000_asset_pending_fields.sql
supabase/migrations/20261126150000_asset_rental_return.sql
```

No pude aplicarlas ni verificarlas: esta sesión no tiene permisos sobre el proyecto
`jmxkejpdklrrzhvzjlqm` (`list_migrations`, `get_advisors` y `execute_sql` devuelven
«You do not have permission»).

**Por qué importa, concretamente.** El outbox empuja filas **crudas**:

```ts
// localDatabase.ts:1616
const kits = selectAll("SELECT * FROM kits WHERE id = ?", row.entity_id);
```

`SELECT *` ahora incluye `kind`. Si la tabla `kits` de Supabase no tiene esa columna, el
upsert falla, la fila del outbox se marca fallida y reintenta para siempre. Lo mismo con
`packing_slip_items.added_at`, que viaja en el snapshot operacional
(`operationalSnapshotService.ts:733`, también `SELECT *`).

**Qué hacer:** aplicar las cuatro antes de que el app corra con sesión y sync activo. Si el
día piloto se hace con la máquina del almacén sincronizando, esto se rompe el primer día y de
forma silenciosa — el técnico no vería nada, solo que los cambios no llegan a ningún lado.

**Nota de seguridad sobre la que escribí:** `asset_pending_fields` lleva RLS con los helpers
del proyecto (`is_workspace_member`), con lectura y escritura para cualquier miembro del
workspace — a propósito, porque marcar un pendiente es el acto rutinario que el manual pide, y
pedir permiso de admin para eso lo haría inútil. La primera versión que escribí usaba un join
a mano contra `workspace_memberships`; la cambié al helper del proyecto al ver el patrón que
usa `kit_assets`.

### A2. Los pendientes no sincronizan

`asset_pending_fields` **no está en ningún camino de sync**: no aparece en los targets del
outbox ni en el snapshot operacional. Es decir: un pendiente marcado en la computadora del
almacén **nunca llega a ninguna otra máquina.**

Para el día piloto, con una sola computadora, no estorba. Para el sistema real sí: tú revisas
el inventario desde tu máquina y no verías nada de lo que ellos marcan.

**Qué hacer:** hacer que los pendientes viajen como parte del agregado del equipo, igual que
`kit_assets` viaja con su kit. Es el mismo patrón, ya existe en el código.

### A3. Hay basura de prueba en los datos

Al verificar el agregado al slip creé un equipo `RENT-TEST-MWXR3802` («FLANDERS SCIENTIFIC
DM240») y lo agregué a PS-0007, que ahora tiene 380 ítems. Está en el PDF que te mandé.

No lo borré por una razón: **no existe forma de quitar un ítem de un slip** (ver B1), así que
sacarlo requiere cirugía a mano. Como los datos son caso de estudio y se van a resembrar, lo
dejé y lo documento. Si prefieres que lo limpie ahora, es un script de cinco líneas.

### A4. La Fase 3 necesita tu decisión, no código

Existe **una sola ubicación** (`WH-01 · Main warehouse`) y los 412 equipos están en ella. El
documento ya no dice que el campo va vacío, pero el campo sigue sin servir.

Lo que falta no es software: es decidir **qué zonas tiene el almacén**. Con los equipos ya
dentro de 57 cases, asignar zonas es asignar ~57 cosas, no 412. Es la clase de decisión que se
toma caminando, y el día piloto es el momento.

### A5. Tres grupos están clasificados como cases y probablemente son kits

`CASE-10006 · MÓDULO VTR 01`, `CASE-1406 · MÓDULO VTR 02` y `CASE-1309 · KIT MANTENIMIENTO`.
La migración los marcó como cases porque su código empieza con `CASE-`, pero por la propia
definición del manual un módulo que sale completo es un kit.

No lo decidí yo: depende de si esos tres salen siempre completos o si a veces se saca una
pieza. La pregunta está en el correo al equipo.

---

## B. Huecos del sistema que siguen abiertos

### B1. No se puede quitar un ítem de un packing slip

Hoy `packingMutationService` tiene tres operaciones: crear, **agregar** (nueva hoy) y devolver.
Falta quitar. Si alguien agrega el equipo equivocado al slip, no hay vuelta atrás salvo
devolverlo, que registra un movimiento que no pasó.

Es el espejo exacto del hueco que cerramos hoy, y por la misma razón: deja al técnico sin
camino correcto.

### B2. No hay slip en borrador

Un slip nace emitido. No se puede armar con calma, revisarlo y emitirlo después. Para un
módulo de 380 equipos eso significa que el primer error se emite junto con todo lo demás.

### B3. Los slips no tienen aprobador ni fecha de devolución

En los 9 slips, `approved_by_user_id` y `return_due_date` están nulos, y los tres activos los
preparó `user-ops`, que no es una persona. El manual habla del slip como documento firmado;
hoy le faltan las dos firmas.

### B4. La entrada de un equipo nuevo sigue siendo el editor completo

Mejoró bastante —marca, modelo, serial y los pendientes ahora son campos primarios, el nombre
y el código los pone el app— pero no es un flujo de «llegó esto, dale entrada» de una sola
pantalla, y tampoco cae directo en el slip abierto: hay que crearlo y después agregarlo. Dos
pasos en vez de uno.

### B5. Quedan tres secciones del app sin auditar con los criterios de UX

Según el registro de auditorías: **Cotizaciones, Tesorería y Resumen/Overview**, más el
«reporte de daños» que mencionaste como paso posterior a RMA. También quedaron dos cosas
anotadas: el detail rail de Proyectos sin su X de cierre, y el guard de cambios sin guardar
sin aplicar al packing builder y al catálogo.

No tocan el inventario, así que no bloquean el piloto.

---

## C. Seguridad

### C1. Lo que revisé

La suite de regresión de seguridad tiene **41 tests** y cubre lo que importa aquí: que las
tablas públicas de Supabase estén detrás de RLS, que los handlers de IPC verifiquen acceso al
workspace, que los tokens no lleguen al renderer, que los pulls remotos verifiquen workspace
antes de escribir local, y que la base local cifrada no se degrade a texto plano en silencio.
Todos pasan.

### C2. Lo que agregué, y con qué criterio

| Cambio | Exposición | Criterio |
|---|---|---|
| `kits.kind` | Columna en una tabla que ya tenía RLS | Hereda las políticas de `kits`; el CHECK la limita a `'kit'`/`'case'` |
| `packing_slip_items.added_at` | Columna en tabla existente | Hereda |
| `asset_pending_fields` | **Tabla nueva** | RLS habilitada, scope por el workspace del equipo padre, lectura y escritura a cualquier miembro |
| `assets.rental_supplier/return_due` | Columnas en tabla existente | Hereda |

El criterio de `asset_pending_fields` lo defiendo: marcar un pendiente es rutina y debe poder
hacerlo cualquiera. El dato tampoco es sensible — dice que a un equipo le falta el serial.

### C3. Lo que NO pude verificar

**No tengo permisos sobre el proyecto de Supabase en esta sesión.** Entonces:

- No confirmé que las RLS que escribí sean correctas contra el esquema real.
- No corrí los advisors de seguridad después de los cambios de DDL, que es exactamente cuando
  conviene correrlos (detectan tablas sin RLS).
- No verifiqué si las tablas nuevas quedarían en la publicación de realtime. Hay una migración
  del proyecto llamada `realtime_publication_all_tables`, lo que sugiere que **sí** entran
  automáticamente. Si es así, conviene confirmar que eso es lo que se quiere.

**Esto hay que cerrarlo con alguien que tenga acceso**, y es la recomendación de seguridad más
importante de esta auditoría: no por lo que encontré, sino porque no pude mirar.

### C4. Una cosa que sí noté y conviene arreglar

Los tres packing slips activos los preparó `user-ops`, el actor por defecto de las mutaciones
programáticas. Ese mismo usuario fue el que estuvo en `DEMO_USER_IDS` y casi destruyó la
importación en septiembre. Está fuera de esa lista desde entonces, pero sigue siendo un actor
sin persona detrás firmando documentos operacionales. Para el piloto conviene que cada slip
lo prepare un usuario real.

---

## D. Mejoras que vi de paso

1. **El typecheck y los tests no atraparon un bug real.** Cargué los pendientes *después* del
   filtro que los usa: compiló, 503 tests pasaron, y lanzó `Cannot access 'pendingByAssetId'
   before initialization` la primera vez que corrió de verdad. Ya hay un test que cubre esa
   forma, pero la lección es más general: **ejercitar el read service con datos reales atrapa
   lo que el typecheck no.** Vale tener un script que llame los reads principales contra la
   base real después de cada cambio de lectura.

2. **Los scripts se compilan a mano cada vez.** La receta de esbuild + Electron es siete
   líneas que se repiten en cada script y que ya fallaron dos veces hoy (`esbuild` no estaba
   en el PATH de pnpm, `keytar` sin `--external`). Un `scripts/run.sh <archivo>` lo resolvería.

3. **`pendientes-inventario.md` ya se genera, pero hay que acordarse.** Lo mismo con las
   guías. Un `pnpm docs:guias` que corra los tres generadores en orden quitaría el «acordarse».

4. **Cuatro categorías vacías** (ETHER, LITE, SIG, STR). Las guías ya las marcan en gris.
   Conviene decidir si se archivan o se les mete el equipo que les corresponde.

5. **Los 26 commits siguen sin subir.** Todo el trabajo de hoy y de las sesiones anteriores
   vive solo en este disco. Esto no es un detalle: la máquina del almacén se va a instalar
   desde algún lado.

---

## Lo que yo haría antes del piloto, en orden

1. **Aplicar las cuatro migraciones de Supabase** (A1). Es lo único que puede romperse en
   silencio.
2. **Subir los 26 commits** (D5).
3. **Hacer que los pendientes sincronicen** (A2), si el piloto va a sincronizar.
4. **Decidir las zonas del almacén** (A4) — caminando, el mismo día.
5. **Contestar las tres preguntas del correo** (A5): si MÓDULO VTR 01, MÓDULO VTR 02 y KIT
   MANTENIMIENTO salen completos.
6. **Poner un usuario real como preparador** de los slips (C4).

Lo de B1 a B4 son huecos reales, pero el piloto es justamente para saber cuáles de ellos
estorban de verdad. Adelantarlos sin esa información es adivinar.
