# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

<!-- Electron 35 desktop app for macOS. The renderer is a web app (React 18 +
Vite + React Router), loaded from file:// in the packaged build, so it has web
design language and no native platform affordances. -->

## Users

**The warehouse technician** is the primary user, and everything is priced
against them. They are in the Metadata Cine warehouse in Santo Domingo, standing
in front of a shelf (*un tramo*) with a laptop on a cart, often with gear in one
hand. They are not technical, they did not choose this software, and the measure
of the product is whether they can use it **alone**, without an administrator
sitting next to them. Text is read at arm's length on a high-DPI screen; density
is wanted, illegibility is not.

**The partners and the office** are the second audience: Iván, Carlos and
Jeannette. They review what the warehouse recorded, approve expenses, read the
fiscal and insurance figures, and answer the questions the warehouse cannot
decide on its own. They use the same app, mostly on the Resumen, Proyectos,
Tesorería and Ajustes surfaces.

## Product Purpose

bukowskiOS is the operational record of a film and video equipment rental house:
what gear exists, where each unit is, what shape it is in, which project it left
on, what happened to it, and what it cost. It exists because the habits it
replaces — a spreadsheet, a WhatsApp thread and the memory of whoever was on
shift — lose equipment and lose money, and because the previous system
(Rentman) was abandoned without its data being trustworthy.

Success is a single sentence: **the technicians run the day in the app without
help.** That is the bar the pilot day measures, and no feature outranks it.

## Positioning

A general asset tracker records that an object exists. This one records the
things that a rental house loses money on and that a generic tool has no field
for:

- **An asset can work and still be incomplete.** Condition has three values and
  none of them is "runs fine, but the power supply is gone". `asset_missing_parts`
  closes when someone *buys the part*, not when someone types a value.
- **A record can be incomplete on purpose.** `asset_pending_fields` lets a
  technician register gear now, from the floor, and leave what they do not know
  blank — instead of inventing a serial number so the form will submit.
- **Gear that joins mid-project is not the project's packing.** A packing slip
  carries a `purpose`, so temporary support sent out to solve a problem is not
  confused with what the project was quoted.
- **Dominican fiscal reality is in the schema**, not bolted on: NCF, DGII expense
  types, withholdings, and the reconciliation of a bank movement against the
  invoice that justifies it.

## Operating Context

- **Surfaces** (React Router): `/overview` Resumen · `/assets` Equipos with
  `/assets/kits` and `/assets/licenses` · `/catalog` Catálogo · `/projects` and
  `/projects/schedule` · `/packing-slips` · `/incidents` · `/rma` · `/finance`
  with `/finance/treasury`, `/finance/invoices`, `/finance/quotes`,
  `/finance/entries`, `/finance/cost-links`, `/finance/collaborators` ·
  `/inbox` · `/compare` · `/agents` · `/settings`.
- **Offline first, by necessity.** The record of truth is an encrypted local
  SQLite database (SQLCipher, key held in the macOS keychain); Supabase is a
  mirror reached through a sync outbox. The warehouse is not always online and
  the app must not care.
- **Paper is part of the product.** The poster on the wall, the intake sheet and
  the technician's manual are *generated from the same scripts as the app*
  (`scripts/guias/`), because the hand-written versions had drifted on 6 of 11
  labels. A rule changed in the app changes on the wall.
- **The documents leave the building.** Packing slips and insurance lists are
  printed as PDFs and handed to clients and insurers, so their typography and
  wording are product surface, not internal UI.
- **Language.** The interface and every document are Spanish (neutral Latin
  American, `es.json`); an English locale exists (`en.json`). Code, commits and
  identifiers are English.

## Capabilities and Constraints

- **28 → 30 closed equipment categories** with fixed vocabularies for condition,
  operational state and custody. Closed on purpose: a free-text category is how
  the old spreadsheet became unsearchable.
- **Equipment names are respected literally.** Normalisation is allowed only
  when it is the same name written two ways. "Sun Tech" is not "Satechi".
- **"N/A" or blank is a real answer** from a technician, and the app must not
  treat it as an error.
- **One code per unit, or one code per article** — never "no code". A thing
  without a code does not exist in the system.
- Kits, packing slips (with `purpose`), incidents, repairs, RMA, damage reports,
  a treasury with payment instruments and expense-invoice reconciliation,
  quotes, invoices, licences, and an agent/automation layer.
- **Stack constraints:** pnpm 10.8.1 exactly; native modules need
  `corepack pnpm rebuild:electron` after an install; `supabase db push` is
  unusable because the local and remote migration histories diverged (71 local,
  8 remote, 1 shared), so cloud migrations are applied statement-by-statement
  and every one must carry its own `IF EXISTS` / `IF NOT EXISTS` guard.
- **Undecided, and not to be invented** (tracked in
  `docs/import/auditoria-observaciones-socios.md`): how consumables and spare
  parts are counted; the threshold above which a unit gets its own individual
  code; whether replacement value is held in USD and who may see it; who loads
  the real warehouse locations; and whether MÓDULO VTR 01/02 and KIT
  MANTENIMIENTO are kits or cases.

## Brand Commitments

- The product is **bukowskiOS**, internal to **Metadata Cine**. The only brand
  asset in the repository is `apps/desktop/public/brand/bukowskiOS_logo_white@2x.png`.
- Voice: plain, declarative, warehouse Spanish. A control names its action; an
  error names the problem and the way out. No marketing register anywhere — the
  reader is holding a camera case.

## Evidence on Hand

- `docs/import/auditoria-observaciones-socios.md` — the partners' own
  observations from the meeting, set against what the system actually does.
- `docs/import/auditoria-impeccable.md` — the design audit this record follows.
- `docs/import/hallazgos-sistema-inventario.md`, `pendientes-inventario.md`,
  `auditoria-documentos-tecnicos.md` — findings from the real data load.
- `docs/import/porto-rico-2026-09-*.md` — the Porto Rico load. **This data is a
  disposable case study**: it exists to have been wrong, so the system could be
  designed against the errors. It is not a reference dataset.
- `scripts/guias/` — the generated poster, intake sheet and manual.
- No testimonials, no benchmarks, no pricing, no customer logos. None exist;
  none are to be written.

## Product Principles

1. **The technician alone is the test.** If a flow needs someone to explain it,
   the flow is wrong, not the technician.
2. **Let the record be honestly incomplete.** Every field that forces a value a
   technician does not have produces a lie in the database.
3. **The paper and the app say the same thing.** Anything on the wall is
   generated from the same source as the screen.
4. **Density is a decision; illegibility is a defect.** This is an operations
   tool and it is meant to be dense. That never licenses text below the
   legibility floor.
5. **Local first.** The local database is the truth and the network is a
   convenience.

## Accessibility & Inclusion

- **WCAG AA contrast is a floor, not a goal**, because of where the screen is:
  a laptop on a cart under warehouse light. Body and placeholder text ≥ 4.5:1,
  large text ≥ 3:1, verified against the surfaces a token actually sits on
  rather than against one nominal background.
- **No functional text below 11px**, and no running text below 12px. The type
  ramp starts at 11px for a reason: 10px failed at arm's length on a high-DPI
  panel.
- A declared keyboard focus ring (`--focus-ring`), never the browser default.
- The usable window range is 900px and up; below that the shell degrades
  deliberately rather than clipping.
