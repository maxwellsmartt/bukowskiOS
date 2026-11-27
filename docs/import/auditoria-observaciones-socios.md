# Observaciones de los socios, contrastadas con el sistema

**Fecha:** 27 de noviembre de 2026
**Fuentes:** `Metadata_Cine_Observaciones_Almacen` (Iván, 6 puntos) · transcript de la
reunión del 26 de noviembre (Iván, Carlos, Ernesto) · recap automático de esa reunión
**Contra qué se contrasta:** el estado real del código y de la base hoy, no el manual
**Dato base de hoy:** 412 equipos · 28 categorías · 57 cases · 0 kits · 1 ubicación ·
177 equipos con algún dato pendiente · 7 departamentos

Las tres fuentes se grabaron sobre la **versión anterior** de la guía y del manual.
Varias observaciones ya estaban resueltas en la versión del 26 de noviembre, y otras
tocan cosas que la app ya hacía y que no se veían. Eso también es un hallazgo: si tres
socios creen que la app no puede hacer algo que sí puede, para el técnico es como si no
existiera.

---

## 1. Veredicto, de un vistazo

| # | Observación | Qué hay hoy | Qué falta | Tamaño |
|---|---|---|---|---|
| 01 | Código individual vs. código de artículo con cantidad | **El modelo ya lo soporta** (cantidad total / disponible / asignada / en uso por equipo, y cantidad por miembro de kit) | La **regla de decisión** escrita, y corregir el manual: hoy dice que accesorios y consumibles van "sin código" — y la app no puede guardar un equipo sin código | Documento + validación chica |
| 01b | ¿50" son pulgadas o pies? | El manual dice `50"` | Son **pies**. El manual está mal escrito y hay que corregirlo | Una línea |
| 02 | Armar y reconfigurar kits | **Ya se puede**, en Catálogo → Kits: editor con miembros, cantidad por miembro y tipo kit/case | Está escondido (la página de Kits solo deja hacer checkout y disolver) y **no deja historial**: al reconfigurar se borra y se reinserta | Chico (botón) + chico (evento) |
| 02b | Qué accesorios son compatibles e intercambiables | Nada | Una relación de compatibilidad. Pero el problema de fondo no es la app: **esas monturas y módulos no están inventariados** | No antes del piloto |
| 03 | Gastable de un solo uso vs. repuesto | Ninguna de las dos existe como categoría (hay MANT, 8 equipos) | Dos categorías y la decisión de **si se controla cantidad o no** | Dato + una decisión |
| 04 | Ubicación física alfanumérica | La app soporta ubicaciones con código único; **hay una sola cargada**, "Main warehouse", con los 412 equipos | Cargar los tramos. Es dato, no código | Dato |
| 04b | Espacio, peso, dimensiones como criterio | Nada | Nada, y **recomiendo que siga así**: es juicio humano, no un cálculo | No hacer |
| 04c | Carritos como artículo individual, salvo la estación de VTR | **Ya se expresa** con kit/case: carrito = equipo (categoría CAR, 20), estación = kit | Decidir si MÓDULO VTR 01/02 son kit o case (hoy son case) | Una decisión |
| 05 | Valor de reposición en USD, actualizable, con reporte de seguros, fuera del packing | **4 de 5 ya están**: campo de valor de reposición, moneda, export de seguro aparte en USD/DOP con tasa, y el packing del cliente no lleva ningún monto | Reporte de seguro del **inventario completo** (hoy es por packing slip), la fórmula base, y que el valor **no lo vea cualquiera** | Medio |
| 06 | Movimientos y sustituciones fuera del almacén | Un slip emitido ya puede crecer con sección fechada; hay asignaciones con fecha de regreso, incidentes con costo, RMA, y evento por equipo | Lo que falta es **una sola distinción**: el equipo que se manda a resolver una emergencia y **no entra** al packing del proyecto | Chico y de alto valor |
| — | Separar físicamente lo dañado | No es software, pero la app puede ayudar | Un tramo "cuarentena" cuando existan las ubicaciones | Dato |
| — | Que un equipo descompleto no pase por bueno | "Bueno" significa hoy *funciona completo y sin daños*; si falta una pieza hay que ponerlo Revisar o Dañado | Una marca **"incompleto · falta X"** aparte de la condición | Chico, ataca el comportamiento directo |
| — | Fotos del tramo como referencia de orden | Se adjuntan archivos a equipos, no a ubicaciones | Adjuntar archivos a una ubicación | Chico |
| — | La pistolita / escanear códigos | **Los códigos QR ya existen** por entidad y se imprimen | Falta el otro lado: un campo donde escanear dispare la operación | Medio, alto valor para el piloto |
| — | App móvil que arme el packing sola | No existe | El frente. **Las herramientas ya existen**: crear equipo, crear packing slip, asignar/mover, registrar devolución, abrir incidente, abrir RMA | No antes del piloto |
| — | Cotizaciones con disponibilidad y uso estratégico | Las líneas de cotización son texto libre, sin vínculo al inventario | Ligar línea ↔ equipo y calcular disponibilidad por fechas. **Es el cambio más grande de toda la lista** | Fuera del piloto |
| — | Autorizaciones con límite de tiempo | Hay roles y permisos, no hay autorización temporal | Todo | Fuera del piloto |

---

## 2. Punto por punto

### Punto 01 · Codificación

**Lo que pide Iván:** dos tipos de código. Individual, para llevar historial de una unidad.
De artículo, para identificar un tipo exacto con varias unidades bajo el mismo código.
Cables, adaptadores y ciertos accesorios van por artículo, con cantidad en el inventario,
el packing list y el conduce.

**Lo que ya hay.** Esto está construido desde hace tiempo y no se está usando. Cada equipo
tiene cantidad total, disponible, asignada y en uso, por separado; un miembro de kit tiene
su propia cantidad; una asignación tiene cantidad; el packing slip agrupa e imprime
cantidades. Un "código de artículo" con ocho unidades es, literalmente, una fila con
cantidad total 8. La custodia incluso tiene valores para los casos mixtos: *Asignado 3/8*,
*En uso 3/8*, *Asignación mixta*. Nada de eso hay que construirlo.

**El conflicto real, y es grande.** El manual dice hoy, en §04, que un accesorio y un
consumible van **"sin código"**. Eso es imposible en la app: el código interno es
obligatorio y único. Y es exactamente lo que Iván está pidiendo que cambie, con razón
práctica: sin código, "se me dañó el XXX05, mándame otro" no se puede decir, y el técnico
termina mandando fotos — que es lo que Carlos describió que lo pone loco.

**La regla que propongo escribir**, que es la de Iván puesta en una pregunta:

> ¿Si mañana se daña uno, necesito saber **cuál de todos** es?
> **Sí** → código individual, cantidad 1. (Tiene serial de fábrica, puede irse a RMA por
> su cuenta, o cuesta lo suficiente para que importe cuál.)
> **No** → código de artículo, cantidad real. El código identifica el **tipo**: tipo,
> especificación, calibre y largo.

Todo lleva código. Lo que cambia es si el código nombra una unidad o un tipo. Eso elimina
la tercera categoría ("sin código"), que es la que produjo los 24 códigos repetidos en 66
filas de agosto.

**Cables.** El criterio de Iván es implementable tal cual, porque el nombre ya se arma por
partes. Lo que hay que fijar es qué va en cada parte: marca donde hay marca que importe,
la **especificación** en el campo de modelo (RG59 / RG59 Mini / RG6 / USB-C a USB-C 3.2) y
el largo en el nombre. Y la respuesta a la duda de Carlos sobre el grosor: **si el grosor
cambia lo que el cable puede hacer, cambia el código.** RG59 Mini y RG59 no son el mismo
artículo. Dos largos del mismo cable tampoco. Dos marcas del mismo cable con la misma
especificación, sí.

**Lo que hay que corregir en el manual:** el criterio dice "cables de más de 50\"". Son
**pies**, no pulgadas; 50 pulgadas son cuatro pies y no tiene sentido como umbral. El
manual se genera desde el código, así que es una línea.

**Falta una categoría:** hay BNC (10 cables) pero no hay nada para datos. USB-C, Thunderbolt
y Ethernet hoy caen en ACC (53 equipos), que es donde cae todo lo que no tiene dónde caer.

---

### Punto 02 · Accesorios intercambiables y configuración de kits

**La buena noticia primero:** armar y reconfigurar kits **ya se puede**. En Catálogo → Kits
hay un editor donde se eligen los miembros, se le pone cantidad a cada uno y se marca si el
grupo es kit o case. En la reunión se dijo que no se podía. Eso es un problema de
descubribilidad, no de capacidad: la página de Kits —la que uno abre cuando piensa en
kits— solo ofrece sacar el kit y disolverlo. **Arreglo: un botón "Editar miembros" en la
página de Kits que abra el editor que ya existe.** Es media hora.

**Lo que de verdad falta, y es el pedido explícito de Iván:** *"sin perder el historial de
los equipos ni de sus configuraciones anteriores"*. Hoy al reconfigurar un kit se borran
todos sus miembros y se vuelven a insertar. No queda rastro. No se puede responder "qué
traía el módulo 3 en agosto", que es justo la pregunta que surge cuando se desplazan los
módulos 3 y 4 para meterles los 1500' y dejar los principales aparte. El arreglo correcto
es registrar un evento por equipo cada vez que entra o sale de un kit — la tabla de eventos
ya existe y ya guarda metadatos. Mediano, y vale la pena antes de que empiecen a mover
configuraciones.

**La compatibilidad ("qué módulo sirve en este monitor") no existe** y aquí sí recomiendo
frenar. El ejemplo del SmallHD 702 con Bolt 4K 750'/1500' o Bolt 6, con montura SmallHD o
Wooden Camera, con placa Gold Mount o V-Mount, es real y el sistema no lo sabe. Pero antes
de modelar compatibilidad hay que notar una cosa: **esas piezas no están en el inventario**.
Están, como dijo Iván, en una gaveta. Si se registran como equipos, con su ubicación y su
cantidad, se contesta hoy mismo el 80% de lo que él pidió: *qué tenemos, cuántos,
dónde están, si están libres*. La cuarta pregunta —*con qué son compatibles*— es la única
que necesita código nuevo, y es la que menos duele porque un técnico que ve "MÓDULO BOLT 4K
1500 · tramo B3 · disponible" ya sabe para qué sirve.

Mi recomendación: registrar las piezas antes del piloto, y dejar la tabla de compatibilidad
para después del piloto, cuando sepamos si de verdad hizo falta.

---

### Punto 03 · Gastables y repuestos

Los dos conceptos de Iván **no existen hoy**. Las 28 categorías no incluyen ninguna de las
dos; lo más cercano es MANT (Mantenimiento) con 8 equipos.

Y la distinción que él y Carlos hicieron en la reunión es correcta y útil: una lata de aire
se gasta y desaparece; una goma, un tornillo o una montura de repuesto **sobrevive varios
proyectos** y necesita que se sepa cuál goma es. Son dos cosas distintas con reglas
distintas.

**Lo barato y suficiente:** dos categorías nuevas —gastable de un solo uso, y repuesto— y la
regla del Punto 01 aplicada: los dos llevan código de artículo con cantidad; el repuesto
lleva la especificación en el código (la goma *de qué*, el tornillo *de qué medida*), el
gastable no la necesita. No hace falta esquema nuevo.

El "kit de gastables preparado" que Iván ya armó a mano es, en el sistema, un **case** con
cantidades. Eso ya se puede hacer hoy.

**La decisión que hay que tomar, y es la que importa:** ¿se controla la cantidad de los
gastables? Hoy no hay ninguna operación de "consumir 3". Si se registra cantidad y nadie la
baja, el número miente desde la primera semana, y un número que miente es peor que no tener
número. Dos caminos honestos:

- **A.** Los gastables no llevan cantidad confiable: llevan código y se compran por ciclo.
  El sistema dice qué existe y dónde, no cuánto queda. Barato y cierto.
- **B.** Cantidad con mínimo y aviso de reposición, y una operación de consumo que alguien
  tiene que hacer todos los días.

Recomiendo **A para el piloto** y **B después**, solo si el piloto demuestra que la
disciplina diaria existe. Los repuestos sí llevan cantidad desde el principio, porque son
pocos y se mueven poco.

---

### Punto 04 · Ubicación física

**Hoy hay una sola ubicación en el sistema:** "Main warehouse", y los 412 equipos están en
ella. Toda la identificación alfanumérica que ya existe físicamente en el almacén —y el
criterio de Iván, letra = tramo, número = nivel— **no está cargada**. Esto es dato, no
desarrollo: el código de ubicación es libre y único, así que B3 entra tal cual.

Mientras eso no esté, la pregunta "¿dónde está?" no tiene respuesta en la app, y es la
pregunta que origina la mitad de las llamadas de las que se habló en la reunión.

**Espacio, peso y dimensiones como criterio de asignación: recomiendo no construirlo.**
Carlos ya dijo en la reunión que ese tema conviene diferirlo porque no hay respuesta, y
tiene razón por una razón más de fondo: dónde cabe una maleta de ocho es una decisión
humana, con el tramo delante. Un sistema que opine sobre eso va a estar equivocado la mitad
de las veces y va a gastar credibilidad. Lo que sí sirve es lo contrario: que la app guarde
**dónde quedó**, no dónde debería quedar.

**Fotos del tramo.** La idea de Carlos —fotografiar todo como está ahora— y la de Iván
—pegar en el tramo una referencia simple, como la tapa de un reloj— son la misma solución y
son buenas. Hoy se pueden adjuntar archivos a un equipo, pero no a una ubicación. Es un
cambio chico y lo haría, porque convierte el orden en algo verificable sin supervisión.

**Lo dañado separado de lo usable.** Esto no es software, pero el software puede sostenerlo:
cuando existan los tramos, un tramo de cuarentena más el estado Dañado hace que "sácalo de
la vista de ellos" sea una ubicación real y no una costumbre.

**Carritos.** El criterio de Iván ya se expresa con lo que hay: el carrito es un equipo
(categoría CAR, 20 equipos), y la estación de VTR/Qtake para 4 cámaras es un **kit** —sale y
vuelve como una unidad, y ningún equipo suyo se puede asignar suelto. Nota pendiente: hoy el
sistema tiene **57 cases y 0 kits**, y MÓDULO VTR 01 y 02 están como case. Si esos módulos
no deben salir a medias, son kits. Es una decisión de ustedes, de dos minutos, y cambia el
comportamiento del sistema.

---

### Punto 05 · Valor de reposición

De los cinco requisitos de Iván, **cuatro ya están**:

- El campo existe (valor de reposición, además de precio de compra, costos adicionales y
  valor en libros).
- Se puede actualizar: es un campo del equipo.
- Hay reporte para seguros: un PDF **aparte** del packing slip, que convierte a USD o DOP
  con tasa y fecha, y que avisa cuántos ítems salen sin valor.
- **No aparece en el packing list del cliente.** Lo verifiqué línea por línea: el documento
  que ellos ven no lleva ningún monto. El requisito de que el cliente no vea los $450,000
  ya está cumplido.

Lo que falta:

1. **El reporte es por packing slip, no del inventario completo.** Para la póliza hace falta
   el total del almacén, no el de una salida. Es trabajo medio y es el que yo haría primero
   de este punto.
2. **La fórmula base.** Hoy el valor que sale en el reporte se resuelve por prioridad: valor
   en libros, si no valor de reposición, si no precio de compra más costos adicionales. Eso
   no es la fórmula que describió Iván —costo de traerlo, impuestos, lo que implica la
   aduana— ni contempla el caso del equipo que ya no se fabrica y por lo tanto no se
   deprecia. Lo que él pidió es exactamente lo correcto: **una fórmula base en el sistema
   que se pueda sobreescribir a mano**, porque en el 95% de los casos la fórmula acierta y
   el 5% hay que revisarlo. La parte de "se puede sobreescribir" ya está; falta la fórmula.
3. **Quién puede verlo.** Hoy el permiso de inventario es uno solo: quien puede ver equipos
   ve el valor de reposición. Si la idea es que ese número no esté expuesto a ese nivel,
   hace falta separar el permiso. Es el único punto de esta auditoría que yo clasificaría
   como tema de seguridad y no de funcionalidad.

Y una observación de orden, de Iván mismo: **la valoración se hace al final**, con el
inventario terminado. No bloquea el piloto. Lo que sí conviene decidir antes es que el valor
de reposición se guarde **siempre en USD**, para que el reporte no tenga que adivinar.

---

### Punto 06 · Movimientos y sustituciones fuera del almacén

Este es el punto donde más hay y donde falta lo más específico.

**Ya está:**

- Un packing slip emitido **puede crecer**: se le agregan equipos después y el documento
  impreso los muestra en una sección fechada aparte, con su día de llegada. Esto se
  construyó ayer, precisamente por este escenario. Ninguno de los tres lo ha visto todavía.
- Asignaciones con fecha de regreso esperada, y devolución con condición de salida y de
  entrada por ítem.
- Incidentes con costo estimado y severidad; casos de RMA con fabricante.
- Historial por equipo, con quién hizo cada movimiento y desde qué canal.
- Los equipos alquilados ya tienen proveedor y fecha de devolución al proveedor, que antes
  "iba en notas".

**Lo que falta es una sola distinción, y es la que Iván describió con el monitor:**

> *"Ese monitor no es que se va a meter en el proyecto. El monitor va para que tú resuelvas
> un tema y sigas rodando."*

Hoy el sistema no puede expresar eso. Todo lo que se manda o entra al packing del proyecto,
o no existe. El arreglo es chico: que un packing slip tenga **propósito** —el packing del
proyecto, o un apoyo temporal— de modo que el apoyo temporal tenga su propio documento, su
fecha de regreso y su trazabilidad, sin contaminar lo que el proyecto declara llevar. Es una
columna, un filtro y una etiqueta en el PDF. Lo pondría antes del piloto: es el escenario que
ellos viven "un millón de veces".

Dos cosas más de este punto, con su tamaño real:

- **Compra en ruta entregada al técnico en el set.** Se puede hacer hoy: crear el equipo y
  agregarlo al slip. Pero son dos pantallas y nadie lo va a hacer desde un set en Río San
  Juan. Esto coincide con una tarea que ya estaba pendiente de la auditoría anterior:
  **entrada rápida en una sola pantalla que caiga directo en el slip abierto.** Súbanla de
  prioridad: es el punto que Ernesto marcó como el que más falla, equipo que entra a mitad
  de proyecto.
- **El equipo que se manda a revisar y puede volver o no.** Hay retiro, hay incidente y hay
  RMA. Lo que no hay es el protocolo escrito de qué se usa cuándo. Eso es documento, no
  código, y va en el manual.

---

## 3. Lo que recomiendo **no** hacer todavía

No por capricho: cada una de estas gasta semanas y ninguna mueve la aguja del día piloto.

- **App móvil.** Lo que describió Ernesto —el técnico dicta códigos y cantidades y el
  packing se arma solo— es más cercano de lo que parece, porque las herramientas de
  automatización ya existen en el sistema: crear equipo, crear packing slip, asignar y
  mover, registrar devolución, abrir incidente, abrir RMA. Falta el frente, no el motor.
  Pero el piloto existe precisamente para saber si hace falta. Construirla antes es decidir
  sin dato.
- **Cotizaciones con disponibilidad.** Hoy las líneas de cotización son texto libre: la app
  no sabe que "monitor de 24" es un equipo suyo, y por lo tanto no puede decir si está
  libre en esas fechas. Ligar la cotización al inventario y calcular disponibilidad por
  fechas es el cambio más grande de toda esta lista. La arquitectura lo permite (las
  asignaciones tienen fechas y los proyectos tienen ventanas por unidad), que es lo que
  Ernesto señaló en la reunión y es cierto. Pero es un proyecto aparte.
- **Autorizaciones con vigencia** ("llévate dos, pero solo hasta mañana"). Hay roles y
  permisos; no hay autorización con fecha de vencimiento. Depende de que exista el flujo de
  adiciones, que depende del punto anterior.
- **Peso y espacio como criterio del sistema.** Explicado arriba: es juicio humano.
- **Tabla de compatibilidad entre accesorios.** Después del piloto, y solo si registrar las
  piezas no resolvió el problema.

---

## 4. Un hallazgo que no estaba en ninguna de las tres fuentes

Las tres fuentes hablan de equipo dañado. Ninguna nombra lo que para mí es el agujero más
caro, y sale del mismo relato de Iván sobre el power:

> *"Que se quiten de la mente que hay cosas que están faltando de piezas."*

Hoy el sistema no puede decir "esto está bien pero le falta una pieza". La condición tiene
tres valores: Bueno significa *funciona completo y sin daños*, Revisar significa *hay algo
raro físicamente*, Dañado significa *daño confirmado*. Un equipo al que le falta el power no
es ninguno de los tres, y el técnico —que lo ve funcionando— lo va a dejar en Bueno. Así se
normaliza exactamente lo que Iván quiere matar.

La solución es la misma que ya usamos para los datos pendientes: una marca aparte,
**"incompleto · falta X"**, independiente de la condición, visible en la lista y buscable. Es
chico, y es el cambio que más directamente ataca un comportamiento.

---

## 5. Orden propuesto, contra el día piloto

**Antes del piloto** (todo chico, todo sostiene a un técnico sin supervisión). Estado al 27
de noviembre:

| # | Qué | Estado |
|---|---|---|
| 1 | Cargar las ubicaciones reales del almacén (letra+número) y un tramo de cuarentena | **Falta la lista de Iván.** Es lo único que bloquea; el campo existe y acepta B3 tal cual |
| 2 | Corregir el manual: regla de código individual vs. artículo, "sin código" fuera, 50 **pies** | **Hecho.** Afiche, hoja y manual regenerados |
| 3 | Dos categorías nuevas: gastable y repuesto | **Hechas** (GAST, REP). La decisión A/B sobre cantidad sigue abierta y no bloquea |
| 4 | Botón "Editar miembros" en la página de Kits | **Hecho.** Abre el editor del catálogo con ese kit cargado |
| 5 | Propósito del packing slip: proyecto vs. apoyo temporal | **Hecho.** Se elige al emitir, se ve en la lista y en el detalle, y el PDF lo dice en la cabecera |
| 6 | La marca "incompleto · falta X" | **Hecho.** Campo propio, buscable, columna "Le falta", separado de Condición |
| 7 | Entrada rápida que caiga en el slip abierto | **Hecho.** Botón "Equipo nuevo" dentro del slip: una pantalla, registra y agrega en un paso |
| 8 | Decidir si MÓDULO VTR 01/02 y KIT MANTENIMIENTO son kit o case | **Falta.** Dos minutos de ustedes |

Dos cosas que aparecieron haciendo esto y también quedaron resueltas:

- **El PDF del slip nunca mostraba la sección fechada.** La capacidad de agregar a un slip
  emitido se construyó el 26 de noviembre y el documento sabía dibujar la banda "AGREGADO EL",
  pero la app no le pasaba la fecha: solo mi script de exportación lo hacía. En la app real la
  banda no salía nunca.
- **El código ya no bloquea el registro.** Si el equipo llega sin etiqueta, la app le pone un
  código de seis caracteres sin ceros ni oes —para que se pueda escribir con marcador y leer
  después— lo muestra antes de guardar, y lo marca como código pendiente. Antes la hoja
  impresa prometía que "el app asigna el siguiente libre" y eso no era cierto: el guardado
  fallaba con el código vacío.

**Durante el piloto, a medir:** si hace falta escanear, si hace falta contar gastables, si
hace falta saber compatibilidades, y en qué se trancan al registrar equipo que entra a
mitad de proyecto.

**Después del piloto:** historial de configuraciones de kit, reporte de seguros del
inventario completo, fórmula de valor de reposición, permiso separado para ver valores,
escaneo, fotos por ubicación. Y más adelante, como proyectos propios: cotizaciones con
disponibilidad, y el frente móvil.

---

## 6. Decisiones que necesito de ustedes

1. **Gastables: A o B.** Código y existencia sin cantidad confiable (A), o cantidad con
   mínimo y consumo diario (B).
2. **La regla de código individual.** ¿Serial de fábrica, o puede ir a RMA solo, o cuesta
   más de cuánto? Hace falta el monto, si va por monto.
3. **MÓDULO VTR 01, MÓDULO VTR 02 y KIT MANTENIMIENTO: ¿salen completos o no?** Kit si no
   pueden salir a medias; case si sí.
4. **Valor de reposición: ¿siempre en USD?** Y quién debe poder verlo.
5. **¿Los tramos los cargo yo con la lista de Iván, o los carga él en la app?** Es la tarea
   que desbloquea más cosas y no depende de código.
