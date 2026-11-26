# Correo para el equipo técnico

**Para:** equipo VTR, DATA y DIT
**Asunto:** El sistema de inventario ya está listo para probarlo — lo que necesitamos de ustedes

> Reescrito el 2026-11-26. La versión anterior era del 2 de septiembre y hablaba de 317 equipos
> cuando hoy hay 412; también describía un sistema que cambió bastante desde entonces.
> Los números de aquí salen del sistema: si pasa tiempo antes de enviarlo, conviene correr
> `scripts/guias/build-guia-data.ts` y actualizarlos.

---

Buenas a todos,

Gracias por el levantamiento que hicieron en agosto. Quiero ser claro con algo desde el
principio: **ese inventario fue, además de un inventario, una prueba.** Queríamos ver qué
pasa cuando se levanta equipo sin una guía clara y sin un sistema que ayude, para después
construir el sistema que evite exactamente esos tropiezos.

Y funcionó. Encontramos cosas muy concretas, y **cada una de ellas ya es un cambio en la
aplicación.** No les vamos a pedir que recuerden reglas: la mayoría de esas reglas ahora las
aplica el app sola.

## Lo que encontramos, y qué hicimos con cada cosa

**Un serial aparecía en 12 equipos distintos.** El `13DS222570029` estaba en un SmallHD Cine
13", tres Atomos Sumo, dos Apollo, dos Odyssey y cuatro SmallHD 702. Es el resultado de
llenar la primera celda y arrastrarla hacia abajo — le pasa a todo el mundo.
→ **Ahora el app lo detecta** al importar y lo dice antes de guardar nada, con el serial y en
cuántas filas está.

**Seis equipos tenían el número del case como código.** El `1265` era el case donde estaban
los cuatro Teradek, no el código de cada uno.
→ **Ahora el app avisa** si el código que escribes coincide con el código de un case.

**La cantidad quedaba dentro del nombre** (`SDI CABLES 12" - 4`), la marca quedaba al final
(`STREAMDECK ELGATO`), o faltaba del todo (`LW-PX300`). 151 de 411 nombres tenían algo de eso.
→ **Ya no se escribe el nombre.** Llenas marca y modelo, y el app lo arma. La cantidad tiene
su propia casilla, así que no puede entrar; la marca va primera por construcción.

**Había tres formas de decir «todavía no tiene código»:** 21 filas con `POR DEFINIR`, 8 con un
guion o un asterisco, y el resto en blanco.
→ **El app reconoce las tres** y asigna el siguiente código libre.

**530 de 857 filas no traían categoría.**
→ **El app lo cuenta** en la vista previa antes de importar.

## Tres cosas que cambiaron y conviene que sepan

**1. El nombre lo arma el app.** Marca + modelo. Si de verdad hace falta escribirlo a mano,
puedes, y el app te avisa si quedó algo raro — pero te deja guardar. Nunca te va a trancar.

**2. «Pendiente» ahora es un campo de verdad.** Antes, si no sabías un dato, lo único que
podías hacer era dejarlo vacío o escribir una nota que nadie volvía a encontrar. Ahora lo
marcas como pendiente, aparece como etiqueta en la tabla, y **se puede buscar**: escribir
«serial» en el buscador trae los equipos a los que les falta el serial.

**3. «Revisar» significa otra cosa.** Antes se usaba para «le falta un dato» y para «esto está
raro físicamente», las dos. Resultado: 175 equipos aparecían como «hay que inspeccionar»
cuando lo único que les faltaba era una casilla, y los que de verdad había que mirar quedaban
perdidos entre ellos. Ahora son dos campos: **Revisar** es el estado físico, y **Pendiente**
es el dato que falta.

## Lo que necesitamos de ustedes

**252 pendientes repartidos en 177 equipos.** No es poco, pero está organizado **por tipo de
trabajo**, no por categoría, porque cada bloque es una pasada distinta por el almacén:

| Trabajo | Equipos |
|---|---|
| Confirmar la etiqueta y asignar el código real | 135 |
| Leer el serial del equipo | 55 |
| Confirmar la categoría (se hace en pantalla) | 54 |
| Contar el lote | 4 |
| Confirmar el modelo | 3 |
| Confirmar el nombre | 1 |

La lista completa, equipo por equipo y con casillas para marcar, está en el documento
**«Pendientes del inventario»**. Está ordenada para poder recorrerla sin brincar de un estante
a otro.

**Una cosa importante: no impriman etiquetas de códigos que empiecen con `TMP-`.** Son
provisionales: significan «este equipo no tenía código o el que tenía ya estaba en uso». El
código real se confirma mirando la etiqueta pegada.

## Cómo va a ser la prueba

No les vamos a entregar el sistema y desaparecer. El plan es:

1. Instalamos la última versión en la computadora que definamos para el almacén.
2. Imprimimos las guías: **un afiche para la pared** y **una hoja de dos caras** que se llevan.
3. Hacemos **un día piloto con un par de módulos**, ustedes trabajando solos, nosotros mirando.
4. Anotamos dónde se traban, qué falla, qué se puede hacer más obvio.
5. Corregimos el app, la guía, o las dos, según lo que salga.

Ese día, **lo que más nos sirve es lo que no funcione.** Si tienen que preguntar algo que el
afiche debería contestar, el afiche está mal y lo arreglamos. Si una pantalla no se entiende,
la pantalla está mal. No es una evaluación de ustedes: es la última pasada al sistema antes de
darlo por terminado.

## Y una pregunta que nos falta resolver

Hay tres grupos cargados como cases que se llaman **MÓDULO VTR 01**, **MÓDULO VTR 02** y
**KIT MANTENIMIENTO**. La diferencia entre un case y un kit en el sistema es una sola: de un
case puedes sacar un equipo para usarlo solo, de un kit no.

Entonces: **¿esos tres salen siempre completos, o a veces se saca una pieza?** Si salen
siempre completos son kits y el sistema debe protegerlos. Si a veces se saca una pieza son
cases. Ustedes saben esto mejor que nosotros.

Gracias de nuevo. Cualquier duda, se pregunta antes de escribir — un dato inventado es peor
que uno ausente, porque el ausente se ve y el inventado se confía.
