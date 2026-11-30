---
name: bukowskiOS
description: The operational record of a film equipment rental house, built to be read standing up in a warehouse.
colors:
  bg-app: "#0e1012"
  bg-shell: "#111316"
  bg-sidebar: "#121518"
  bg-panel: "#15181c"
  bg-elevated: "#1a1e23"
  bg-hover: "#1d2126"
  text-primary: "#f3f5f7"
  text-secondary: "#afb6c0"
  text-muted: "#909aa7"
  text-on-accent: "#1a1a1a"
  accent-action: "#5c99ff"
  accent-confirm: "#43b274"
  accent-confirm-hover: "#52c285"
  accent-info: "#9fb2c7"
  accent-selection: "#dde4ed"
  accent-warning: "#c89a56"
  accent-critical: "#d27070"
  accent-success: "#6ea987"
  hairline: "rgba(255, 255, 255, 0.06)"
  hairline-faint: "rgba(255, 255, 255, 0.035)"
  hairline-strong: "rgba(255, 255, 255, 0.1)"
  status-success-fg: "#b8f2d3"
  status-success-bg: "rgba(110, 169, 135, 0.14)"
  status-warning-fg: "#ffd7a1"
  status-warning-bg: "rgba(200, 154, 86, 0.14)"
  status-critical-fg: "#ffcccc"
  status-critical-bg: "rgba(210, 112, 112, 0.14)"
  status-info-fg: "#cadcff"
  status-info-bg: "rgba(115, 164, 255, 0.12)"
typography:
  display:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
  body-small:
    fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "0.03em"
  figure:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.04em"
    fontFeature: "tnum 1"
rounded:
  2xs: "6px"
  xs: "9px"
  sm: "11px"
  md: "14px"
  lg: "18px"
  xl: "22px"
  pill: "999px"
spacing:
  2xs: "4px"
  xs: "7px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "24px"
  2xl: "32px"
components:
  button-confirm:
    backgroundColor: "{colors.accent-confirm}"
    textColor: "{colors.text-on-accent}"
    rounded: "{rounded.2xs}"
    padding: "0 14px"
    height: "34px"
    typography: "{typography.body-small}"
  button-confirm-hover:
    backgroundColor: "{colors.accent-confirm-hover}"
    textColor: "{colors.text-on-accent}"
  button-action:
    backgroundColor: "{colors.accent-action}"
    textColor: "{colors.text-on-accent}"
    rounded: "{rounded.2xs}"
    padding: "0 9px"
    height: "24px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "28px"
  surface-card:
    backgroundColor: "{colors.bg-panel}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "14px 16px"
  well:
    backgroundColor: "rgba(255, 255, 255, 0.032)"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "12px"
  status-pill-success:
    backgroundColor: "{colors.status-success-bg}"
    textColor: "{colors.status-success-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    typography: "{typography.label}"
  status-pill-warning:
    backgroundColor: "{colors.status-warning-bg}"
    textColor: "{colors.status-warning-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  status-pill-critical:
    backgroundColor: "{colors.status-critical-bg}"
    textColor: "{colors.status-critical-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
---

# Design System: bukowskiOS

## Overview

**Creative North Star: "The Flight Case"**

Open a camera flight case and everything about it is a design decision made by
someone who has carried it. The shell is dark and matte so it does not show
wear. The foam is cut so each body, lens and cable has exactly one slot, and
nothing rattles in transit. The labels are stencilled: small, high-contrast,
unambiguous, readable under a work light by someone who is already holding
something in the other hand. There is no ornament anywhere, and the case still
looks like it was made rather than assembled.

That is the whole system. The interface is a dark, dense, matte field of panels
on a near-black ground. Within a panel, related facts sit in **wells** — flat,
faintly lighter surfaces that group without pretending to be separate objects.
Information is labelled in small caps-width type and valued in a confident
display grotesque. Colour appears only where it means something: green confirms,
amber warns, red stops, blue is the one action accent and the one answer to
"where am I". Everything else is the case.

The density is deliberate: this is an operations tool, read by someone standing
up, and a technician scanning a shelf wants more rows per screen, not fewer. The
one thing density never buys is illegibility. The anti-reference is the
dashboard that fills a dark screen with glowing cards, side accent bars, grid
backgrounds and sparklines — a look that signals "technical" without carrying a
single fact.

**Key Characteristics:**

- Near-black ground, five layered panel surfaces, no pure black and no pure
  white.
- Grouping by flat well, never by nested card.
- Archivo for titles and figures; the platform stack for everything read in
  sentences.
- Colour is semantic. A hue that does not mean something does not appear.
- Hairlines, not borders, do the dividing.
- Grain on the sidebar, titlebar and first screen — the only texture in the app.

## Colors

A cold, low-chroma dark field with four semantic accents and nothing decorative.

### Primary

- **Signal Blue** (`#5c99ff`): the single action accent. Primary buttons, the
  active navigation item, the active tab, focus-adjacent affordances. It answers
  two questions and only two: *what do I press* and *where am I*. It always
  carries `#1a1a1a` text, never white.
- **Case Green** (`#43b274`): confirmation, and only confirmation — create an
  asset, open an account, save a reviewed line. Dark text on it, 6.5:1.

### Secondary

- **Brass** (`#c89a56`): the warm identity tone, and the warning accent. Used
  for the "agregado el" band on a packing slip, for temporary-support documents,
  and for anything a technician should look at twice before acting.
- **Rust** (`#d27070`): critical and destructive. Never used for emphasis.

### Tertiary

- **Fog** (`#9fb2c7`): informational accent on eyebrows, counts and meta rails.
  The quietest voice that is still a colour.
- **Sea Glass** (`#6ea987`): the success *status* tone (pills, dots, badges), as
  opposed to Case Green, which is a *fill*. Keeping them apart is what stops a
  status badge from reading as a button.

### Neutral

- **Case Black** (`#0e1012`): the app ground. Nothing is drawn directly on it
  except panels and the shell.
- **Shell** (`#111316`) / **Sidebar** (`#121518`) / **Panel** (`#15181c`) /
  **Elevated** (`#1a1e23`) / **Hover** (`#1d2126`): the five-step surface ramp.
  A surface is told from its neighbour by one step of lightness, never by a
  shadow.
- **Label White** (`#f3f5f7`): primary text. Never `#ffffff`.
- **Spec Grey** (`#afb6c0`): secondary text and running copy inside a panel.
- **Stencil Grey** (`#909aa7`): muted text — internal codes, meta lines,
  placeholders. It measures 4.57:1 to 6.12:1 against all eight surfaces it sits
  on, and that floor is the reason it is this light and not darker.

### Named Rules

**The Semantic Hue Rule.** A hue appears only when it carries meaning. Green
confirms, amber warns, red stops, blue acts and locates, fog informs. There is
no sixth accent and no decorative gradient. A colour introduced for interest is
a bug.

**The No-White-On-Colour Rule.** Any fill lighter than roughly 35% luminance
takes `text-on-accent` (`#1a1a1a`), not white. White on a mid green or mid blue
measures between 3.1:1 and 4.3:1, which is how this app shipped an entire class
of unreadable buttons once already.

## Typography

**Display Font:** Archivo (variable, 400–700), embedded as a base64 WOFF2 data
URI in `src/shared/styles/fonts.css`, with `Helvetica Neue, Helvetica, Arial`
behind it.
**Body Font:** the platform stack — `Helvetica Neue, Helvetica, Arial,
sans-serif`.

**Character:** Archivo is a grotesque cut for headlines at small sizes, with
slightly narrow, engineered proportions — the register of equipment labelling,
which is exactly what this app is doing. It carries titles and figures. Running
text stays in the platform stack, because at 12 and 13px, which is most of this
interface, the system face is what the system renders best. The pairing is
deliberately close: this is a tool, not a magazine, and the two faces should
read as one voice with the titles cut sharper.

### Hierarchy

- **Display** (Archivo 600, 30px, 1.05, -0.03em, `text-wrap: balance`): the page
  title in the section header. One per screen.
- **Headline** (Archivo 600, 22px, -0.02em): dialog and detail-rail titles.
- **Title** (Archivo 600, 15px, -0.01em): every card title. The most common
  title in the app by an order of magnitude.
- **Figure** (Archivo 500, 24px, -0.04em, `tnum`): the headline number a title
  introduces. Tabular figures, always, so a column of them lines up.
- **Body** (platform 400, 13px, 1.4): the default. Running copy caps at 60–72ch.
- **Body Small** (platform 400, 12px, 1.4): card subtitles, hints, help text.
  **This is the floor for anything read in sentences.**
- **Label** (platform 500, 11px, 0.03em, often uppercase): field labels, chips,
  badges, table headers, meta lines. The floor for any functional text at all.

### Named Rules

**The 11/12 Rule.** 11px is the floor for a label and 12px is the floor for a
sentence. The ramp used to start at 10px and 68 rules used it; at arm's length
on a high-DPI panel it was not text, it was texture. Nothing goes below 11px
again, and nothing anyone reads as prose goes below 12px.

**The Own-Voice Rule.** Archivo is for titles and figures. Putting it on body
copy, table cells, chips or labels flattens the distinction that makes it worth
shipping at all.

## Layout

A CSS grid shell: titlebar row over a body of `sidebar | 10px handle | main`.
The sidebar width is an inline custom property set in JS (248px default, 220px
floor, 420px ceiling, drag-resizable), which means **no rule on `.app-shell` can
outvote it** — a narrow-window override has to be declared on `.app-shell-body`
below it.

Main content is a vertical stack (`.page-stack`, `gap: var(--space-md)`, or
`--space-sm` when dense) of `SurfaceCard` panels. Gutters are fluid:
`clamp(12px, 1.05vw, 24px)`, rising to 28px past 2560px.

Inside a card, the recurring spatial unit is the **well grid**:
`repeat(auto-fit, minmax(128px, 1fr))` with a 7px gap for dense figure tiles,
wider minimums for anything with a sentence in it.

**Breakpoints.** The real use scene is 1180–1440px. 1180px and 980px are the
working breakpoints where two-column grids collapse to one. 900px is the lower
bound of the designed range: below it the sidebar is capped at `22vw`, gutters
drop to 10px, the resize handle is withdrawn and the context bar stacks — the
shell degrades on purpose instead of clipping. Above 2560px the sidebar and
gutters step up. The page never scrolls horizontally anywhere in that range.

## Elevation & Depth

**Tonal first, shadows sparingly.** Depth is carried by the five-step surface
ramp and by hairlines; a panel is distinguished from the shell because it is one
step lighter, not because it floats. Shadows are reserved for things that are
genuinely above the page — popovers, dialogs, the sidebar — and every one has a
real offset and a soft blur. There are no zero-offset coloured halos anywhere,
and nothing lifts on hover unless it is clickable.

### Shadow Vocabulary

- **subtle** (`0 4px 14px rgba(0,0,0,0.12)`): a resting chip or popover tile.
- **soft** (`0 8px 24px rgba(0,0,0,0.14)`): the panel default, used rarely.
- **elevated** (`0 14px 40px rgba(0,0,0,0.28)`): the sidebar and detail rails.
- **modal** (`0 22px 64px rgba(0,0,0,0.38)`): dialogs and the command palette.

### Named Rules

**The Flat-Inside Rule.** Inside a card, nothing has a shadow and nothing has a
border. Grouping is done by a flat well (`rgba(255,255,255,0.032)`) or by a
hairline. A bordered, rounded, filled box inside another one is a nested card,
and a nested card is always wrong.

**The No-False-Lift Rule.** `transform: translateY(-1px)` and a border change on
hover promise a click. An element that cannot be clicked does not get them.

## Shapes

A soft-rectangular world on a seven-step radius scale (6 → 22px), plus a pill
for anything that states a status. Larger surfaces take larger radii: a dialog
20–22px, a panel 14px, a control 11px, a dense well 6–9px. Corners are never
square and never fully round except on pills.

Dividing is done with hairlines — `rgba(255,255,255,0.035)` inside a dense list,
`0.06` for an everyday divider, `0.1` for emphasis — not with 1px solid greys.
One hairline weight per level of nesting; two of equal weight in the same place
read as noise.

Texture exists in exactly three places: the SVG turbulence grain on the shell
sidebar, on the titlebar, and over the first screen. It is the app's one
material signature. There are no decorative grids, no dot fields, no blueprint
patterns.

## Components

### Buttons

- **Shape:** 6–11px radius (`rounded.2xs` for a filled action, `rounded.sm` for
  a ghost control), 24–34px tall.
- **Confirm:** `accent-confirm` fill, `text-on-accent` text, 1px border in
  `rgba(133,235,174,0.62)`, `0 14px` padding. Hover brightens the fill to
  `accent-confirm-hover`. Disabled drops to a neutral `rgba(255,255,255,0.05)`
  fill with muted text, so it reads as inactive rather than as a dimmed live
  button.
- **Action:** `accent-action` fill with `text-on-accent`, used for the single
  primary action on a surface.
- **Ghost:** transparent with a hairline and secondary text; the default. Hover
  raises the fill one step, never the element.
- **Focus:** `--focus-ring` (`rgba(115,164,255,0.6)`), never the browser
  default outline.

### Chips and Status Pills

- **Style:** pill radius, 11px label type, a 14%-alpha status fill, a
  32%-alpha status border, and the matching light status foreground.
- **State:** four semantic tones (success / warning / critical / info) plus
  neutral. They come from the `--status-*` tokens, which are the single source
  of truth for every pill, dot and badge in the app — so green means the same
  thing on Equipos, Packing and Incidentes.

### Cards / Containers

- **Corner Style:** 14px (`rounded.md`); dialogs 20–22px.
- **Background:** `bg-panel`, one step above the shell.
- **Shadow Strategy:** none at rest. See Elevation.
- **Border:** a single hairline.
- **Internal Padding:** 14–16px; 12px on a dense card.
- **Inside:** wells and hairline-separated rows. Never another card.

### Inputs / Fields

- **Style:** `bg-elevated` fill, hairline stroke, 11px radius, 11px uppercase
  label above.
- **Placeholder:** `text-muted`, inherited explicitly — the browser's default
  placeholder grey measured 2.8:1 and is never allowed through.
- **Focus:** the focus ring plus a hairline-strong border.
- **Disabled:** muted text on a flattened fill, no border change.

### Navigation

Vertical sidebar, 11px labels, icon plus text. The active item is marked by a
tinted fill and a brighter label — **not** by a bar down its edge. Hover raises
the fill one step. Tabs underline the active item; that underline is the one
sanctioned one-sided rule in the system, because a tab's indicator is a
convention and not a decoration.

### Signature Component: the well grid

A `repeat(auto-fit, minmax(128px, 1fr))` grid of flat wells, each holding an
11px uppercase label, a figure, and optionally a 12px note. It appears on
Resumen, Proyectos, Equipos, Packing, Tesorería and Ajustes, and it is the
app's most repeated unit. Its rules: flat fill only, no border, no shadow, no
hover, tabular figures, and the label always above the value.

## Do's and Don'ts

### Do:

- **Do** group inside a card with a flat well (`rgba(255,255,255,0.032)`) or a
  hairline, and let the card be the only object on the shelf.
- **Do** take every colour from a token. The `--status-*` set is the single
  source of truth for pills, dots and badges.
- **Do** put `text-on-accent` (`#1a1a1a`) on any light fill, and check the ratio
  against the surface the text actually sits on rather than a nominal one.
- **Do** keep labels at 11px and sentences at 12px or more, and cap running copy
  at 60–72ch.
- **Do** use Archivo for titles and figures, with `tnum` wherever figures stack
  in a column.
- **Do** name the state in words as well as in colour. A status pill with a
  label is why the colour can then be quiet.
- **Do** declare a narrow-window override on `.app-shell-body`, not on
  `.app-shell`, because the sidebar width is set inline by JS.

### Don't:

- **Don't** put a bar down one side of a rounded box — pseudo-element, one-sided
  border or inset shadow, any colour, any state. Use a full border, a tint, or a
  leading label. (The one exception is an active tab underline.)
- **Don't** nest a bordered, filled, rounded box inside another one.
- **Don't** draw a decorative grid, dot field or blueprint texture. The grain is
  the app's only texture and it lives on the sidebar, the titlebar and the first
  screen.
- **Don't** put white text on a mid-tone green, blue or red fill.
- **Don't** write a colour or a size by hand when a token exists. Every finding
  in the last audit that was not the two tokens themselves was a local override
  that had escaped the scale.
- **Don't** add a hover lift, a border change or a transition to something that
  cannot be clicked.
- **Don't** introduce a hue that does not mean something.
- **Don't** use Archivo for body copy, table cells, chips or labels.
