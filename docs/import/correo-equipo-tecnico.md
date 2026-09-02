# Correo para el equipo técnico

**Para:** equipo VTR, DATA y DIT
**Asunto:** Inventario cargado al sistema — lo que necesitamos que confirmen (sin prisa)

---

Buenas a todos,

Ya cargamos al sistema el inventario que levantaron: **317 equipos**. Gracias, en serio
— la información estaba mucho más completa de lo que esperábamos y eso hizo posible
cargar todo de una vez.

Sé que están en set, así que **esto no es urgente y no hay que hacerlo de un tirón**.
La idea es que lo vayan resolviendo en los ratos libres. Todo el inventario ya está
cargado y funcionando; lo que falta son detalles que solo se pueden confirmar con el
equipo en la mano.

## Cómo funciona el sistema, en corto

Tres cosas que conviene entender porque explican todo lo demás:

**1. El código es la identidad del equipo.** Es único: dos equipos no pueden tener el
mismo código, igual que dos personas no pueden tener la misma cédula. Si dos equipos
comparten código, el sistema no puede guardar el segundo.

**2. El serial es del fabricante y no se repite nunca.** Por eso el serial es lo que
usamos para saber si dos líneas de dos hojas distintas son el mismo equipo o son dos
equipos diferentes. Es el dato más valioso que nos pueden dar.

**3. Un equipo que existe pero no está registrado, para el sistema no existe.** No se
puede asignar a un proyecto, no se puede rastrear y no se puede reclamar si se pierde.
Por eso cargamos **todo**, incluso lo que estaba incompleto, en vez de dejarlo fuera.

## Lo que encontramos

Nada de esto es un regaño. Son cosas normales cuando se llena una hoja de cálculo entre
varias personas y en distintos momentos. Las listo para que se entienda el porqué de lo
que les vamos a pedir.

### El serial 13DS222570029 quedó repetido en 12 equipos

Aparece en 12 equipos de 5 modelos distintos: SmallHD Cine 13", Atomos Sumo 19",
Apollo 7", Odyssey 7Q" y SmallHD 702" Touch. Como un serial no se puede repetir, es
casi seguro que se arrastró la celda hacia abajo al llenar la hoja.

Esos 12 equipos entraron **sin serial**, porque un serial equivocado es peor que uno
vacío: si mañana buscamos por ese número, aparecen 12 equipos y no sabemos cuál es.

### Un mismo código en varios equipos

El caso más grande es el **1265**, que quedó en 6 equipos distintos: 2 Teradek Serv Pro
y 4 Teradek Link. Cada uno tiene su serial propio, así que son 6 equipos reales — pero
un solo código no alcanza para seis.

Pasó parecido con el **1891** (unos adaptadores VM a GM en la hoja de VTR y un cable
USB en la de DIT) y con el **20416** (dos baterías Ryobi).

Como no sabemos cuál de esos equipos es el que tiene la etiqueta pegada, **ninguno se
quedó con el código original**. Todos entraron con código provisional y el código
original quedó libre, esperando que ustedes nos digan cuál lo tiene.

### Equipos que aparecían en dos hojas

Varios equipos estaban en dos hojas a la vez. Cuando el serial coincidía, supimos que
era el mismo equipo y lo unificamos en un solo registro:

- La impresora de etiquetas Epson LW-PX300 estaba en VTR y en DATA
- El SmallHD OLED 22" estaba en VTR y en DIT
- Un Ruckus R710 estaba dos veces en la misma hoja de VTR

Ese último es un buen ejemplo de por qué el serial importa tanto: una línea decía "POR
DEFINIR" en el código y la otra ya traía el 20431. Gracias al serial supimos que era el
mismo aparato y no cargamos dos.

En cambio hubo dos casos donde el mismo serial trae **códigos distintos** y ahí sí
necesitamos que confirmen:

- **SmallHD OLED 22"** — VTR dice `20058`, DIT dice `1042`
- **Elgato Streamdeck** — VTR dice `20049`, DIT dice `20048`

### Dos seriales que no se pudieron leer

- El **SmallHD 702" Touch (código 20174)** tiene el nombre del equipo escrito en la
  columna del serial
- El **iPad #2 (código 20370)** tiene el serial con caracteres tapados: `GG7DR#####GF`

### Accesorios contados en dos hojas

Cables Thunderbolt, adaptadores y el hub Satechi aparecen en DATA y en DIT con el mismo
código y cantidades distintas. Como no tienen serial, no hay manera de saber si es un
solo lote que se contó dos veces o si cada equipo tiene el suyo. Por ahora sumamos las
cantidades.

### Equipos sin código

Hay equipos que entraron sin código asignado, entre ellos cosas de valor: los Teradek
Bolt, los Ruckus, el Starlink y las 30 baterías Gold Mount. Todos existen y todos están
cargados; solo les falta el código.

## Lo que necesitamos de ustedes

**Todo lo que está pendiente aparece marcado en el sistema de dos formas:**

- Si el código empieza con **`TMP-`**, es un código provisional. Búsquenlo escribiendo
  `TMP` en el buscador de inventario y sale la lista completa.
- Si la condición dice **`Review`**, es que a ese equipo le falta confirmar algún dato.
  Cada uno tiene una nota que dice exactamente qué falta.

**Una regla importante: no impriman etiquetas de códigos que empiecen con `TMP-`.** Ese
código va a cambiar cuando nos den el real, y la etiqueta quedaría inservible.

En orden de importancia, lo que más ayuda:

**1. Los seriales de los 12 equipos del serial repetido.** Son monitores y grabadores
caros; sin serial no los podemos reclamar a un seguro ni identificar si se confunden con
los de otra casa.

**2. Cuál equipo tiene pegado el código 1265** (y el 1891 y el 20416). Con mirar la
etiqueta física basta.

**3. Los códigos de los equipos que están con `TMP-`.** Si un equipo nunca ha tenido
código, díganlo también — le asignamos uno nuevo.

**4. Los dos códigos en conflicto:** el SmallHD OLED 22" y el Elgato Streamdeck. Nos
dicen cuál etiqueta está pegada y listo.

**5. Los seriales del SmallHD 702" Touch y del iPad #2.**

**6. Las cantidades reales de los cables y adaptadores.**

## Cómo pasarnos la información

Como sea más cómodo: una foto de la etiqueta por WhatsApp sirve perfectamente. Si es una
foto, que se lea el código y el serial. No hace falta llenar ninguna planilla.

De aquí en adelante, para que esto no se vuelva a acumular, tres costumbres ayudan
muchísimo:

- **Cada equipo, su propio código.** Nunca el mismo código en dos equipos, aunque sean
  idénticos.
- **El serial se copia del equipo, nunca de la fila de arriba.** Si no se puede leer,
  mejor dejarlo vacío que poner cualquier cosa.
- **Si algo no aplica, dejarlo vacío.** No hace falta escribir "N/A".

Cualquier duda me escriben. Y de nuevo, gracias — con esto ya podemos empezar a trabajar
de verdad sobre el inventario.

Ernesto
