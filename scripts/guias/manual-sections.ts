// The prose of the inventory manual.
//
// Separated from the renderer because this is writing, not layout: the rules,
// the criteria and the case studies are the part a person has to decide. The
// values they refer to — labels, categories, counts — come from the app through
// guia-data.json, which is what keeps the two from drifting apart again.
//
// Corrections carried over from the November audit of the August edition:
//   * §03/§14 no longer say the location field goes empty. It cannot: every
//     asset has one, and there is exactly one location to choose from.
//   * §04 is rewritten. The old text said "a box is not a kit"; the app now has
//     both, and they differ in exactly one way — whether a member can go out
//     alone.
//   * §07's "pending decision" about departments is settled: they are a field,
//     and there are seven.
//   * §08 is rewritten on the real mechanism. The old text said to write
//     PENDIENTE in the field; that appeared zero times in 411 assets, because
//     the search could not see it.
//   * CASO 03 (code 1891) was a column-reading error, not a code clash. It is
//     told as what it was, which teaches something of its own.
//   * Four Spanish fixes: encontrás → encuentras, se saltea → se omite, recién
//     ahí → solo entonces, planilla → plantilla.

export type ManualCallout = { kind: "note" | "warn" | "bad" | "ok"; title?: string; body: string };

export type ManualSection = {
  number: string;
  title: string;
  lede?: string;
  body?: string[];
  callouts?: ManualCallout[];
  /** Rendered by the template, filled from guia-data.json. */
  table?: "columns" | "condicion" | "custodia" | "propiedad" | "categorias" | "pendientes" | "grupos";
  list?: { title: string; items: string[] }[];
  checklist?: string[];
};

export const MANUAL_SECTIONS: ManualSection[] = [
  {
    number: "00",
    title: "Las cinco reglas que resuelven casi todo",
    lede: "Si solo recuerdas esta página, ya estamos bien. Todo lo demás son detalles de estas cinco.",
    list: [
      {
        title: "Las reglas",
        items: [
          "**Un equipo, un código.** No se repite, no se reutiliza y no cambia nunca.",
          "**El código dice qué es. El case dice dónde está.** Son dos cosas distintas y cada una tiene su campo.",
          "**El serial se lee del equipo**, nunca de la fila de arriba. Si no tiene, va `N/A`.",
          "**Lo que se rastrea uno por uno** lleva código propio y cantidad 1.",
          "**Si no sabes un dato, no lo inventes ni lo copies:** se marca pendiente.",
        ],
      },
    ],
    callouts: [
      {
        kind: "note",
        title: "De dónde salen",
        body:
          "Cada una nace de un error real que encontramos en nuestros propios documentos de agosto, no de " +
          "una revisión teórica. Los números están en la auditoría: 8 seriales repetidos, el peor en 12 " +
          "equipos; 24 códigos repetidos en 66 filas; 530 de 857 filas sin categoría.",
      },
    ],
  },
  {
    number: "01",
    title: "Anatomía de una fila bien hecha",
    lede: "Qué significa cada campo. Esta tabla sale del app: es exactamente lo que el formulario pide y en el orden en que lo pide.",
    table: "columns",
    callouts: [
      {
        kind: "ok",
        title: "El nombre ya no se escribe a mano",
        body:
          "Llenas marca y modelo, y el app arma el nombre. Por eso la cantidad no puede quedar dentro del " +
          "nombre y la marca no puede quedar al final: ya no comparten casilla. Si de verdad hace falta, " +
          "puedes tomar el nombre y escribirlo tú — y entonces el app te avisa si le falta la marca o si " +
          "quedó una cantidad adentro, pero te deja guardar.",
      },
    ],
  },
  {
    number: "02",
    title: "Un equipo tiene tres estados, no uno",
    lede:
      "Esta es la confusión que más problemas nos ha causado, y la más fácil de arreglar. Meter todo en " +
      "una sola columna hace que la información se contradiga sola.",
    body: [
      "Un monitor puede estar físicamente perfecto, ser rentado, y al mismo tiempo estar en manos de " +
        "Frankie en set. Las tres cosas son verdad a la vez y responden preguntas distintas.",
      "La **condición** es el estado físico. La **custodia** es dónde está y con quién: el sistema la " +
        "calcula solo, a partir de los movimientos, y no se escribe a mano. La **propiedad** dice de quién es.",
    ],
    table: "condicion",
    callouts: [
      {
        kind: "bad",
        title: "Qué pasó cuando no los separamos",
        body:
          "En el inventario del VTR había un segundo estado escrito dentro de las observaciones " +
          "(«Estado (DLC): Activo / Reparación») que competía con la columna de condición. Al cruzarlos " +
          "aparecieron 13 equipos donde los dos se contradicen. Ninguno de los dos es confiable mientras " +
          "se contradigan.",
      },
      {
        kind: "warn",
        title: "La condición no lleva comentarios",
        body:
          "Apareció `DAMAGED HANDLE` escrito dentro del campo de condición. Eso no es un estado, es una " +
          "observación: el estado es Dañado y el detalle («asa rota») va en notas. El campo admite solo " +
          "los tres valores de la tabla.",
      },
    ],
  },
  {
    number: "03",
    title: "El código identifica; el case ubica",
    lede: "El código interno es el nombre verdadero del equipo. Es lo único que no cambia aunque el equipo se renombre, cambie de categoría, se mude de case o se preste diez veces.",
    list: [
      {
        title: "Tres propiedades que el código debe cumplir",
        items: [
          "**Único.** Dos equipos jamás comparten código, aunque sean idénticos.",
          "**Permanente.** Una vez asignado no se cambia: la etiqueta ya está pegada y todo el historial cuelga de ese número.",
          "**Sin significado.** El código no debe intentar decir qué tipo de equipo es. Es tentador que empiece por categoría, pero los equipos cambian de categoría y de departamento, y ahí el código empieza a mentir.",
        ],
      },
    ],
    body: [
      "**Compartir case es normal; compartir código, nunca.** El case 1265 guardaba cuatro Teradek: un " +
        "solo case, cuatro códigos distintos, porque cada uno se daña, se presta y se repara por separado.",
      "Hoy conviven códigos de cuatro y de cinco dígitos. No los vamos a cambiar: las etiquetas ya están " +
        "pegadas y renumerar rompe la trazabilidad. De aquí en adelante, todo código nuevo lo asigna el " +
        "app, continuando desde el número más alto en uso. Un código retirado no se recicla jamás.",
    ],
    callouts: [
      {
        kind: "bad",
        title: "En nuestros documentos",
        body:
          "El código 1265 aparecía en seis equipos distintos porque se usó el número del case para todo " +
          "el contenido. El 20375 estaba en dos Apollo 7\" físicamente distintos. 21 Teradek quedaron con " +
          "«POR DEFINIR», y otros 8 equipos llevaban un guion o un asterisco — tres formas distintas de " +
          "decir «todavía no tiene», cuando todas significan lo mismo. El app ahora reconoce las tres y " +
          "asigna el siguiente código libre.",
      },
      {
        kind: "note",
        title: "La ubicación",
        body:
          "El case es la caja o el carro en que vive el equipo: viaja con él al set. La ubicación es el " +
          "lugar del almacén donde se guarda ese case cuando está en casa. **Hoy existe una sola " +
          "ubicación** y todos los equipos están en ella; cuando se definan las zonas reales del almacén, " +
          "se asignan por case, que son muchos menos que equipos.",
      },
    ],
  },
  {
    number: "04",
    title: "Un código por unidad, o un código por artículo",
    lede: "Todo lleva código. Lo que cambia es si ese código nombra una unidad o nombra un tipo con varias unidades detrás.",
    body: [
      "**Si mañana se daña uno, ¿necesito saber cuál de todos es?**",
      "**Sí → código individual, cantidad 1.** Tiene serial de fábrica, puede irse a servicio por su " +
        "cuenta, o cuesta lo suficiente para que importe cuál de todos fue. Un monitor, un transmisor, " +
        "una computadora.",
      "**No → código de artículo, cantidad real.** El código identifica el **tipo**: tipo, " +
        "especificación, calibre y largo. Debajo de ese código hay ocho unidades y da igual cuál sale. " +
        "Un cable, un adaptador, un tornillo.",
      "Lo que no existe es **sin código**. El app no puede guardar un equipo sin código, y aunque " +
        "pudiera, sin código no se puede decir «se me dañó el XXX05, mándame otro»: hay que mandar " +
        "fotos y adivinar. De las hojas de agosto salieron 24 códigos repetidos en 66 filas justamente " +
        "por eso.",
      "**Cables.** Si el grosor o la especificación cambian lo que el cable puede hacer, es otro " +
        "artículo y lleva otro código: RG59 Mini no es RG59, 6G no es 3G, y 10 pies no es 50 pies. Dos " +
        "marcas del mismo cable con la misma especificación sí son el mismo artículo. Los de más de " +
        "**50 pies** y los de fibra llevan código individual, porque cuál se dañó importa.",
      "**Gastables y repuestos no son lo mismo.** Un gastable se consume y desaparece: una lata de " +
        "aire, cintillos, limpieza. Un repuesto sobrevive varios proyectos y hay que saber de cuál se " +
        "trata — la goma *de qué*, el tornillo *de qué medida*. Los dos van por cantidad; la diferencia " +
        "es que el código del repuesto dice qué es, y el del gastable no hace falta que lo diga.",
    ],
    table: "grupos",
    callouts: [
      {
        kind: "warn",
        title: "La diferencia que importa entre un case y un kit",
        body:
          "Los dos agrupan equipos con código y los dos se imprimen juntos en el packing slip. Se " +
          "diferencian en **una sola cosa**: un kit no deja que un equipo salga solo, y un case sí. " +
          "Por eso el módulo de VTR completo es un kit —si sale a medias, llega incompleto al set— " +
          "y la caja donde guardas cuatro baterías es un case: sacar una batería para usarla es normal.",
      },
      {
        kind: "note",
        title: "El caso que más confunde",
        body:
          "Tres Thunderbolt 3 idénticos pueden ser tres equipos rastreables (si se prestan por separado e " +
          "importa cuál volvió) o una cantidad de tres (si son intercambiables). Las dos respuestas son " +
          "válidas — lo que no vale es mezclarlas en la misma hoja. En el packing slip de Data había tres " +
          "Thunderbolt 3 con tres códigos distintos y, dos filas más abajo, un Thunderbolt 2 con un " +
          "código y cantidad 2.",
      },
    ],
  },
  {
    number: "05",
    title: "El nombre, y por qué ya no es un problema",
    lede: "El nombre es para buscar. Si dos personas escriben el mismo equipo distinto, el buscador deja de funcionar y el inventario aparenta tener más cosas de las que tiene.",
    body: [
      "La fórmula es **marca + modelo**, y el app la aplica por ti. La marca primero, porque es como se " +
        "busca. El modelo como lo dice el fabricante en el equipo, no en la caja.",
      "Esto cerró seis errores de una vez. En las hojas de agosto había `LW-PX300` sin marca, " +
        "`STREAMDECK ELGATO` con la marca al final, `SDI CABLES 12\" - 4` con la cantidad adentro, " +
        "`Small bag` en minúscula. 151 de 411 nombres rompían la fórmula de alguna de esas formas. " +
        "Ninguno era falta de disciplina: el nombre era una casilla de texto libre y todo caía ahí.",
    ],
    callouts: [
      {
        kind: "warn",
        title: "Cuidado con esto",
        body:
          "Normalizar significa unificar cómo se escribe un nombre, nunca cambiarlo por otro. Hay marcas " +
          "que se parecen y no son la misma. Ante la duda se deja como está y se pregunta — nunca se " +
          "«corrige» hacia una marca distinta. Variantes reales que sí eran la misma marca: " +
          "CYBER POWER / CYBERPOWER · FREAK SHOW / FREAKSHOW · TP LINK / TP-LINK · EL GATO / ELGATO.",
      },
    ],
  },
  {
    number: "06",
    title: "El serial se lee del equipo",
    lede: "El serial es la única prueba de que este objeto es este y no otro idéntico. Es lo que vale ante un seguro, una aduana o una garantía.",
    body: [
      "Por eso hay una sola forma de llenarlo: mirando el equipo. No se deduce, no se copia de la fila de " +
        "arriba y no se arrastra con el mouse. Si el equipo no tiene serial visible, se escribe `N/A` — y " +
        "eso es una respuesta válida y completa.",
      "Al transcribirlo se respeta exactamente como viene: mismas mayúsculas, mismos guiones, mismos " +
        "ceros. Un cero no es una O. Si está borroso o inaccesible, se marca pendiente en vez de aproximar.",
    ],
    callouts: [
      {
        kind: "bad",
        title: "El error más caro que encontramos",
        body:
          "Doce equipos distintos compartían el serial `13DS222570029`: un SmallHD Cine 13\", tres Atomos " +
          "Sumo 19\", dos Apollo 7\", dos Odyssey 7Q\" y cuatro SmallHD 702\" Touch. El serial es de uno " +
          "solo; se arrastró con relleno automático. El mismo patrón estaba en los otros documentos: en " +
          "Data, el MacBook Pro, su cargador y su cable compartían `Q1W2NDHWTV`. Un cargador no tiene el " +
          "serial de la laptop.",
      },
      {
        kind: "ok",
        title: "Ahora el app avisa",
        body:
          "Al importar un CSV, la vista previa detecta un serial que aparece en más de una fila y lo dice " +
          "antes de guardar nada, con el serial y en cuántas filas está. No bloquea: avisa.",
      },
    ],
  },
  {
    number: "07",
    title: "Categorías: pocas y estables",
    lede: "La categoría sirve para filtrar. Solo funciona si la lista es corta, cerrada y la misma para todos.",
    table: "categorias",
    body: [
      "Una categoría con un solo equipo casi nunca es una categoría: es un equipo que no supimos dónde " +
        "poner. La lista debe caber en la cabeza de quien la usa.",
    ],
    callouts: [
      {
        kind: "ok",
        title: "La decisión del departamento ya está tomada",
        body:
          "La edición de agosto dejaba abierto si el departamento era una categoría o un campo aparte, y " +
          "recomendaba campo aparte. Es campo aparte, y ya están cargados. Un monitor sigue siendo un " +
          "monitor aunque lo use otro departamento, y así el mismo equipo rota sin reclasificarse.",
      },
      {
        kind: "note",
        title: "Si algo no encaja",
        body: "Se consulta antes de escribir. Agregar una categoría es una decisión, no un trámite.",
      },
    ],
  },
  {
    number: "08",
    title: "Cuando falta información",
    lede: "Muchos equipos ya existentes tienen datos incompletos, y va a seguir pasando. Lo importante es distinguir tres situaciones que no son lo mismo.",
    body: [
      "**`N/A`** significa que este equipo no tiene ese dato y nunca lo va a tener. Un cable no tiene " +
        "serial. Está cerrado y no genera trabajo.",
      "**Pendiente** significa que el dato existe pero no lo tengo a mano. Se marca en el campo " +
        "«Pendiente» del equipo, que es un campo de verdad: aparece como etiqueta en la tabla y **se " +
        "puede buscar**. Buscar «serial» trae los equipos a los que les falta el serial.",
      "**Vacío** significa que nadie pasó por aquí todavía. No distingue entre las dos anteriores, y por " +
        "eso es el peor de los tres.",
    ],
    table: "pendientes",
    callouts: [
      {
        kind: "bad",
        title: "Por qué cambió esto",
        body:
          "La edición de agosto decía «se marca PENDIENTE» en el campo. Eso apareció **cero veces** en " +
          "411 equipos, y con razón: la marca terminaba en las notas, y el buscador del app no miraba las " +
          "notas. Una marca invisible no es una marca. Ahora el pendiente es un campo propio y el " +
          "buscador también lee las notas.",
      },
      {
        kind: "warn",
        title: "Revisar ya no significa «falta un dato»",
        body:
          "La condición `Revisar` significa que hay algo físicamente raro y alguien tiene que mirarlo. " +
          "Durante un tiempo se usó también para «le falta un dato», y el resultado fue que 175 equipos " +
          "aparecían como «hay que inspeccionar» cuando lo único que les faltaba era una casilla — y los " +
          "que de verdad había que mirar quedaban indistinguibles. Son dos cosas y van en dos campos.",
      },
      {
        kind: "bad",
        title: "Al equipo le falta una pieza, no un dato",
        body:
          "Son dos cosas distintas y ahora tienen dos campos distintos. «Pendiente» es que falta un " +
          "dato en la ficha; **«Le falta»** es que al equipo le falta una pieza física: el power, un " +
          "cable, una montura. Un equipo descompleto enciende, así que el técnico lo deja en Bueno y " +
          "nadie se entera — hasta que llega al set sin el power y hay un repuesto en el almacén que " +
          "nadie sacó. Si le falta algo, se escribe qué le falta, aunque funcione.",
      },
      {
        kind: "ok",
        title: "La regla que nunca se rompe",
        body:
          "Ante la duda, se marca pendiente. Un dato inventado es peor que un dato ausente, porque el " +
          "ausente se ve y el inventado se confía.",
      },
    ],
  },
  {
    number: "09",
    title: "Paso a paso: dar entrada a equipo nuevo",
    lede: "Para todo lo que llega — comprado, alquilado o devuelto de un set sin registrar. Siete pasos, ninguno se omite.",
    list: [
      {
        title: "Los siete pasos",
        items: [
          "**Recibir y verificar contra la factura.** Qué llegó, cuántos, y si viene completo. Lo que no coincide se anota antes de seguir: después nadie se acuerda.",
          "**Decidir si es equipo o cantidad.** La pregunta del §04: ¿necesito saber cuál de todos es?",
          "**El código: el de la etiqueta, o el que pone el app.** Si el equipo trae etiqueta, se carga ese número. Si no trae, el app le pone uno y lo muestra antes de guardar: ese es el que se escribe en el equipo, y queda marcado como código pendiente hasta que se confirme. Inventar un código a mano es donde más se equivocaba la gente.",
          "**Etiquetar físicamente.** Etiqueta con el código y su QR, visible, donde no estorbe ni se despegue con el uso. En equipos que se calientan o se limpian con alcohol, conviene una zona protegida.",
          "**Registrar leyendo el equipo.** Marca, modelo y serial transcrito del equipo, no de la caja. La caja miente: a veces trae el modelo de la familia, no el de la unidad.",
          "**Fijar la condición y dónde queda guardado.** La custodia la calcula el sistema.",
          "**Fotografiar** el equipo y su etiqueta. Resuelve discusiones futuras sobre en qué estado salió o volvió.",
        ],
      },
    ],
  },
  {
    number: "10",
    title: "Paso a paso: completar un equipo que ya existe",
    lede: "Buena parte del almacén ya está registrado pero incompleto. Este es el orden para cerrarlo sin romper lo que ya funciona.",
    list: [
      {
        title: "Los cinco pasos",
        items: [
          "**Buscar por código, nunca por nombre.** El nombre pudo escribirse de varias formas; el código es único. Si el equipo no tiene etiqueta, hay que buscar por serial antes de asumir que no existe.",
          "**Confirmar que el código del sistema es el de la etiqueta.** Si no coinciden, se detiene y se consulta. Nunca se cambia el código por cuenta propia.",
          "**Completar solo los campos vacíos o marcados pendiente.** Lo que ya tiene dato no se toca, salvo que sea evidentemente incorrecto.",
          "**Si encuentras un dato que contradice al registrado**, no se sobrescribe: se anota en notas y se avisa. Puede ser que estés viendo otro equipo.",
          "**Al cerrar un pendiente, se marca resuelto.** Así deja de aparecer en la lista y el conteo de lo que falta es real.",
        ],
      },
    ],
    callouts: [
      {
        kind: "note",
        title: "Equipo que está en set sin inventariar",
        body:
          "El caso más común. No hay que esperar a que vuelva al almacén: se registra con lo que se pueda " +
          "ver, marcando lo que falte como pendiente. Un equipo registrado a medias es infinitamente " +
          "mejor que uno que no existe.",
      },
    ],
  },
  {
    number: "11",
    title: "Inventario y packing slip no son lo mismo",
    lede: "Los dos usan la misma tabla, y por eso se confunden. Pero responden preguntas distintas y se leen en momentos distintos.",
    body: [
      "El **inventario** responde qué tenemos, vive siempre, contiene todo esté donde esté, y es la " +
        "fuente de verdad de los códigos. El **packing slip** responde qué salió a este proyecto, se " +
        "congela el día que sale, contiene solo lo que se va, y usa los mismos códigos: nunca códigos nuevos.",
      "La consecuencia práctica: un packing slip no puede tener un código que no exista en el inventario. " +
        "Si aparece uno nuevo, ese equipo nunca se inventarió, y hay que darle entrada antes de que salga.",
    ],
    callouts: [
      {
        kind: "ok",
        title: "Equipo que llega a mitad del proyecto",
        body:
          "Una renta que aparece el día 12 se agrega al slip que el crew ya tiene, con la fecha de ese " +
          "día. El slip impreso lo muestra en su propia sección, bajo una banda que dice «AGREGADO EL», " +
          "para que lo que salió al inicio y lo que llegó después se puedan distinguir al chequear. " +
          "No se emite un slip paralelo y no se cierra el original para reemitirlo.",
      },
      {
        kind: "ok",
        title: "Equipo que se compra o aparece en ruta",
        body:
          "Se registra desde el propio slip, con el botón **Equipo nuevo**: marca, modelo, categoría y " +
          "cantidad. Queda en el inventario y en el slip en un solo paso. Si todavía no tiene código, " +
          "el app le pone uno y te lo dice para que lo escribas en el equipo con cinta; el código y el " +
          "serial quedan marcados como pendientes. Lo que no se vale es que salga sin registrar: " +
          "después nadie puede reconstruir qué era ni de dónde salió.",
      },
      {
        kind: "warn",
        title: "Apoyo temporal no es parte del proyecto",
        body:
          "El monitor que mandas para que sigan rodando mientras llega el bueno **no entra al packing " +
          "del proyecto**: va como **apoyo temporal**, que se elige al emitir la salida. Tiene su " +
          "propio documento, su número y su fecha de regreso, el papel lo dice en grande, y no " +
          "contamina lo que el proyecto declara que llevó. Cuando el equipo se incorpora de verdad, " +
          "ahí sí se agrega al slip del proyecto.",
      },
      {
        kind: "warn",
        title: "Sobre trabajar encima de una plantilla vieja",
        body:
          "Cada inventario y cada packing slip arranca de una plantilla limpia. Reutilizar un documento " +
          "anterior arrastra observaciones y estados de equipos que ya no aplican, y después nadie sabe " +
          "qué línea es de ahora y cuál quedó de antes.",
      },
    ],
  },
  {
    number: "12",
    title: "Casos de estudio",
    lede: "Situaciones reales de nuestros propios inventarios: qué pasó, cómo se detecta, cómo se arregla y qué cambió en el app para que no vuelva a pasar.",
    list: [
      {
        title: "Caso 01 · El serial que se multiplicó",
        items: [
          "**Qué pasó.** Doce equipos de cinco modelos distintos quedaron con el serial `13DS222570029`. Alguien llenó la primera fila y arrastró la celda hacia abajo.",
          "**Cómo se detecta.** Ordenar por la columna de serial: los repetidos quedan juntos y saltan a la vista.",
          "**Cómo se arregla.** El serial se le deja solo al equipo cuyo prefijo coincide — aquí el Cine 13\", porque los de 13\" usan `13DS` y los de 24\" usan `24DS`. Los otros once pasan a pendiente y se verifican físicamente.",
          "**Qué cambió.** La vista previa del CSV ahora detecta un serial repetido entre filas y lo dice antes de importar.",
        ],
      },
      {
        title: "Caso 02 · El case que se usó como código",
        items: [
          "**Qué pasó.** Seis equipos —dos Teradek Serv Pro y cuatro Teradek Link— quedaron todos con el código `1265`, que era el número del case donde estaban guardados.",
          "**Cómo se detecta.** Buscar filas donde el código y el case sean el mismo número.",
          "**Cómo se arregla.** El case 1265 se queda en la columna de case, para los seis. Cada equipo recibe su propio código y se etiqueta.",
          "**Qué cambió.** Al importar, el app avisa si un código coincide con el código de un case existente.",
        ],
      },
      {
        title: "Caso 03 · El conflicto que no era",
        items: [
          "**Qué pasó.** El código `1891` aparecía en VTR como «ADAPTADORES DE VM A GM» y en DIT como «USB A - USB 3.0». Parecían dos equipos peleando por un código.",
          "**Qué era en realidad.** Un error de lectura de columna: el 1891 de DIT era un número de **case**, no un código. No había conflicto.",
          "**Qué enseña.** Antes de resolver un choque de códigos hay que confirmar que las dos filas están hablando de la misma columna. La mitad de los «conflictos» entre departamentos son esto.",
        ],
      },
      {
        title: "Caso 04 · Equipos que salieron sin existir",
        items: [
          "**Qué pasó.** Ocho equipos aparecían en el packing slip de Porto Rico con códigos que no estaban en ningún inventario: salieron a un proyecto sin haber sido registrados.",
          "**Cómo se detecta.** Cruzar los códigos del packing slip contra el inventario antes de que el camión salga.",
          "**Cómo se arregla.** Se les da entrada con la custodia ya en el proyecto. No hay que esperar a que vuelvan.",
          "**Cómo se evita.** El packing slip se arma seleccionando del inventario, nunca escribiendo a mano.",
        ],
      },
      {
        title: "Caso 05 · El kit que compartió todo",
        items: [
          "**Qué pasó.** El «KIT MACBOOK PRO J DATA» tenía la mochila, la laptop, el cargador y el cable con el mismo código `1299` y el mismo serial de la laptop.",
          "**Qué está bien y qué no.** Agrupar está bien: es una unidad de trabajo real. Lo que está mal es que la laptop —cara, asegurable y con serial propio— quedó sin identidad, y que el cargador y el cable heredaron un serial que no es suyo.",
          "**Cómo se arregla.** La laptop recibe su propio código y su serial. El cargador y el cable son accesorios de esa laptop, con serial `N/A`. Si el paquete sale y vuelve siempre junto, se arma como kit: el kit no reemplaza los códigos, los agrupa.",
          "**La regla que sale de aquí.** Todo lo que tenga serial propio o valor asegurable lleva su código.",
        ],
      },
    ],
  },
  {
    number: "13",
    title: "Excepciones: cuando la regla no encaja",
    lede: "Estas son las situaciones donde la gente se traba y termina inventando una solución distinta cada vez. Aquí está la respuesta acordada para cada una.",
    list: [
      {
        title: "Las ocho",
        items: [
          "**Equipo alquilado o prestado que entra al almacén.** Se registra igual, con propiedad «Rentado» y la fecha de devolución anotada. No se le pega etiqueta permanente: etiqueta removible.",
          "**Equipos idénticos sin serial.** Cinco placas de batería iguales, ninguna con número de fábrica. El código es la única identidad: cada una lleva el suyo, serial `N/A`. Es exactamente para esto que existe el código.",
          "**Un equipo se desarma y sus partes se usan por separado.** Si una parte se usa de forma independiente, es un equipo con su propio código. Si siempre viaja con el mismo padre, es accesorio.",
          "**Se daña en set, lejos del almacén.** No hay que esperar al regreso: se cambia la condición a Dañado el mismo día, con nota de qué pasó. La custodia sigue en set hasta que vuelva.",
          "**Aparece un equipo sin etiqueta y nadie sabe si está inventariado.** Se busca por serial primero, y por marca y modelo después. Solo si no aparece en ninguna de las dos búsquedas se da de alta como nuevo: duplicar es peor que demorar.",
          "**Dos equipos iguales, uno bueno y uno para piezas.** El de piezas no se borra: se marca Retirado y se anota que es fuente de repuestos. Borrarlo hace que reaparezca en el próximo conteo como equipo nuevo.",
          "**El equipo cambia de departamento.** Se cambia el campo de departamento. El código no se toca nunca, aunque la etiqueta parezca «de otro departamento».",
          "**La etiqueta se despegó o quedó ilegible.** Se reimprime con el mismo código, jamás con uno nuevo. Si no hay forma de saber qué código tenía, se busca por serial; si tampoco aparece, solo entonces se le asigna uno nuevo y se anota que reemplaza a uno perdido.",
        ],
      },
    ],
  },
  {
    number: "14",
    title: "Antes de dar por cerrada una hoja",
    lede: "Diez comprobaciones que toman cinco minutos y evitan semanas de reconciliación.",
    checklist: [
      "Ningún código aparece dos veces.",
      "Ningún serial aparece dos veces.",
      "Ningún equipo quedó sin código ni en «POR DEFINIR».",
      "Todas las filas tienen categoría.",
      "La condición usa solo Bueno, Revisar o Dañado, sin comentarios adentro.",
      "Las marcas están escritas igual en todas las filas.",
      "Ningún nombre lleva la cantidad adentro.",
      "Los accesorios cuelgan de su equipo padre y no repiten su serial.",
      "Lo que falta está marcado como pendiente, no vacío.",
      "Si es packing slip: todos los códigos existen ya en el inventario.",
    ],
    callouts: [
      {
        kind: "ok",
        title: "Por qué esto importa",
        body:
          "Un inventario confiable es lo que permite cotizar sin adivinar, saber qué hay que comprar, " +
          "reclamar un seguro con evidencia y que nadie pierda una mañana buscando un equipo que estaba " +
          "en otro case. Cada regla de aquí nació de un problema que ya nos pasó.",
      },
    ],
  },
];
