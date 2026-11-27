# Auditoría de diseño — bukowskiOS escritorio

**Fecha:** 27 de noviembre de 2026 · **Herramienta:** Impeccable 4.11.1 (se actualizó
desde 4.1.2, de agosto) · **Método:** detector estático sobre `apps/desktop/src` más
escaneo **renderizado** de la app real corriendo, pantalla por pantalla, por CDP

No es una lectura de código: la app se levantó con un puerto de DevTools, se navegó a
cada pantalla con datos reales (412 equipos, 9 packing slips) y se midieron contrastes
y tamaños **en píxeles**, como los ve un técnico.

---

## Puntaje

| # | Dimensión | Antes | Ahora | Hallazgo principal |
|---|---|---|---|---|
| 1 | Accesibilidad | 1 | 3 | 1.308 textos funcionales bajo 11 px y 42 contrastes bajo 4.5:1 |
| 2 | Rendimiento | 3 | 3 | Sin thrash de layout detectado; no se midió carga con dataset grande |
| 3 | Theming | 2 | 4 | Sistema de tokens sólido, pero el token de texto apagado no pasaba AA |
| 4 | Responsive | 3 | 3 | Sin desbordes de página hasta 900 px; por debajo, la barra superior se corta |
| 5 | Integridad de implementación | 3 | 3 | Sistema coherente y propio; cuatro marcas de UI genérica |
| **Total** | | **12/20** | **16/20** | Aceptable → **Bueno** |

**Hallazgos renderizados: 1.360 → 17.**

| Pantalla | Antes | Ahora |
|---|---|---|
| Equipos | 421 | 2 |
| Resumen | 421 | 2 |
| Tesorería | 93 | 7 |
| Packing slips | 47 | 1 |
| Proyectos | 18 | 0 |
| Catálogo | 12 | 0 |
| Kits | 10 | 4 |
| Incidentes · Reparaciones | 7 · 7 | 0 · 0 |
| Ajustes | — | 1 |

---

## Veredicto de integridad

**Pasa.** La implementación expresa un sistema propio y coherente: una paleta oscura de
operación con acentos calmados, un set de tokens real (superficies, hairlines, texto,
estados, escala tipográfica) que el CSS sí usa, y estados de equipo con color
consistente en toda la app. No se parece a un producto genérico; se parece a una
herramienta de almacén.

Lo que lo rebaja son cuatro marcas, no un problema de fondo:

- Dos **barras de acento lateral** de 3 px en tarjetas de tesorería, el tell más
  reconocible de UI generada.
- Un **fondo de retícula decorativa** dibujada con gradientes de línea fina.
- La familia tipográfica es la pila de sistema (`Helvetica Neue`), que no estorba pero
  tampoco dice nada. Una cara propia es lo que separa "una app" de "nuestra app".

---

## Resumen ejecutivo

Antes de esta sesión el problema no era el diseño: era el **tamaño y el contraste del
texto**, y venía de dos valores.

1. `--text-muted: #79818c` medía entre **3.9:1 y 4.4:1** contra las ocho superficies
   donde realmente aparece. Todas por debajo del mínimo AA de 4.5:1. Ese token pinta el
   código interno debajo del nombre del equipo, que es el dato que un técnico lee más
   que ningún otro.
2. La escala tipográfica empezaba en **10 px**, y 68 reglas de CSS la usaban. Texto
   funcional bajo 11 px no se lee a distancia de brazo en una pantalla de alta
   densidad, que es exactamente la situación: una laptop en un carro, alguien de pie
   frente a un tramo.

Los dos se arreglaron en el token, no en 1.300 lugares. El resto de la app no cambió de
forma.

**Hallazgos por severidad:** P0 0 · P1 2 (resueltos) · P2 9 · P3 6.

---

## Lo que se arregló en esta sesión

**[P1 · Accesibilidad] El texto apagado no pasaba AA en ninguna superficie**
`src/shared/styles/tokens.css` — `--text-muted`
De `#79818c` a `#909aa7`: mismo tono y saturación, más luz. Ahora mide entre 4.57:1 y
6.12:1 contra las mismas ocho superficies. Resolvió 42 hallazgos de contraste, incluidos
los placeholders de todos los buscadores.

**[P1 · Accesibilidad] La escala tipográfica empezaba bajo el piso de legibilidad**
`tokens.css` (`--font-2xs` 10→11 px, `--font-xs` 11→12 px) y 75 reglas literales en
`global.css` (10→11 px, 10.5→11.5 px).
Resolvió 1.308 hallazgos. Verificado en la app corriendo a 1440, 1180, 1024 y 900 px: no
rompió ninguna tabla ni panel.

**[P2 · Theming] Cuatro grises escritos a mano**
`global.css` — `rgba(166, 178, 190, 0.68 / 0.74)` en las filas del riel de detalle, que
esquivaban el token y por eso no se arreglaban solas. Ahora usan `var(--text-muted)`.

**[P2 · Accesibilidad] Los placeholders usaban el gris del navegador**
El campo "Nota opcional" medía **2.8:1**, el peor texto de la app, justo donde la gente
escribe. Ahora todos los `input` y `textarea` heredan el token.

**[P2 · Tipografía] El subtítulo de cada tarjeta a 11 px**
`.surface-card-subtitle` → 12 px. Es la línea donde cada tarjeta explica para qué sirve;
bajo 12 px el texto corrido deja de leerse.

---

## Lo que queda abierto

**[P2 · Integridad] Barras de acento lateral en tesorería**
`global.css:23895` y `:24098` — `.treasury-review-summary-tile::before`,
`.treasury-review-row::before`. Franja absoluta de 3 px a la izquierda de una tarjeta
redondeada. Reemplazar por un borde completo, un tinte de fondo o un icono guía.
→ `/impeccable polish`

**[P2 · Integridad] Fondo de retícula decorativa**
`global.css:1413`. Una retícula de líneas finas tiene sentido sobre un lienzo, un mapa o
un plano. Aquí es decoración y es una firma de UI generada.
→ `/impeccable distill`

**[P2 · Jerarquía] Tarjetas dentro de tarjetas**
8 casos: `div.summary-row` dentro de la tarjeta de packing, `div.kit-card` (57
ocurrencias) y cuatro en tesorería. Cada borde y cada sombra marca un objeto aparte; al
anidarlos, la jerarquía se aplana y todo pesa lo mismo.
→ `/impeccable layout`

**[P2 · Contraste] Blanco sobre verde en píldoras de estado**
`#ffffff` sobre `#348a60` (4.2:1) en Resumen y sobre `#379662` (3.7:1) en Tesorería.
Oscurecer el verde o invertir a texto oscuro sobre fondo claro.
→ `/impeccable colorize`

**[P2 · Tipografía] Cuatro textos corridos a 11 y 11.5 px**
`h2.surface-card-title` en Resumen (11.5 px), `p` en Tesorería, `strong` y
`.packing-return-hint` en Packing. Son overrides locales que esquivan la escala.
→ `/impeccable typeset`

**[P3 · Lectura] Línea de 210 caracteres en la descripción de un kit**
`p.kit-card-description`. Sobre 80 caracteres el ojo pierde el renglón al volver.
→ `/impeccable layout`

**[P3 · Responsive] Bajo 900 px se corta la barra superior**
`shell-main` y `top-context-bar` recortan contenido. La página nunca desborda
horizontalmente hasta 900 px, que es el caso real de uso; debajo de eso no está pensado.
→ `/impeccable adapt`

**[P3 · Identidad] La tipografía es la del sistema**
`Helvetica Neue`. Funciona y no estorba, pero no es nuestra. Una cara propia para
títulos, dejando el texto corrido en la pila de sistema, es el cambio de identidad más
barato que existe.
→ `/impeccable typeset`

**[P3 · Contexto] Faltan PRODUCT.md y DESIGN.md**
Impeccable los pide para que cada comando sepa para quién es el producto y cuál es el
sistema visual. Sin ellos, cada pasada vuelve a deducirlo.
→ `/impeccable init` y después `/impeccable document`

---

## Patrones sistémicos

- **Dos valores explicaban el 98% de los hallazgos.** No era descuido repartido: era un
  token de color y un escalón de tipografía. Esa es la buena noticia de tener un sistema
  de tokens de verdad.
- **Los overrides locales son la fuga.** Los 17 hallazgos que quedan son casi todos
  reglas que escribieron un tamaño o un color a mano en vez de usar el token. Vale una
  regla de lint, o una pasada de `/impeccable extract`.
- **La densidad es una decisión, no un accidente.** La app es densa a propósito y eso
  está bien para una herramienta de operación. Lo que no funciona es densidad con texto
  ilegible: lo primero es una elección, lo segundo era un defecto.

## Lo que ya estaba bien

- **El sistema de tokens existe y se usa.** Superficies, hairlines, texto, acentos,
  estados y escala tipográfica, todo nombrado y en un solo archivo. Por eso dos cambios
  arreglaron 1.343 hallazgos.
- **Un color por estado, en toda la app.** Los tokens de estado son la fuente única para
  píldoras, puntos y badges: verde, ámbar y rojo significan lo mismo en Equipos, en
  Packing y en Incidentes.
- **Hay anillo de foco declarado** (`--focus-ring`, WCAG 2.4.7) y no es el outline por
  defecto del navegador.
- **Cero problemas de rendimiento detectados** en la pasada estática.
- **Ninguna pantalla desborda horizontalmente** en el rango de tamaños en que se usa.

---

## Orden recomendado

1. **[P2] `/impeccable polish`** — las dos barras laterales de tesorería y los cuatro
   textos corridos que esquivan la escala.
2. **[P2] `/impeccable layout`** — las tarjetas anidadas, empezando por `kit-card`, que
   son 57.
3. **[P2] `/impeccable colorize`** — el blanco sobre verde de las píldoras de estado.
4. **[P3] `/impeccable init`** y **`/impeccable document`** — PRODUCT.md y DESIGN.md, para
   que la próxima pasada no vuelva a deducir el contexto.
5. **[P3] `/impeccable typeset`** — la cara tipográfica propia, si se quiere identidad.
6. **[P3] `/impeccable adapt`** — solo si alguna vez se usa bajo 900 px.
