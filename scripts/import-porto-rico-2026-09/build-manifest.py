#!/usr/bin/env python3
"""Build the import manifest for the Porto Rico inventory intake.

Turns the three technician documents (VTR, DATA, DIT) into one reviewable
manifest that import.ts feeds to the app's own createAsset command.

The parsing lives here and the database write lives in import.ts on purpose:
the manifest is a diffable artefact that can be reviewed before anything is
written, and re-running the import against the same manifest is absorbed by the
command receipts rather than creating duplicates.

Decisions applied (see docs/import/porto-rico-2026-09-decisiones.md and
docs/import/porto-rico-2026-09-duplicados.md):

  * serial 13DS222570029 is contaminated (12 units, 5 models) -> dropped, pending
  * duplicated codes proven identical by serial          -> merged into one asset
  * duplicated codes proven distinct by serial           -> split, all provisional
  * unserialised accessories sharing a code              -> one asset, summed qty
  * units with no usable code                            -> provisional TMP- code
  * anything with an open question                       -> condition Review + note

Run:  python3 scripts/import-porto-rico-2026-09/build-manifest.py
"""

from __future__ import annotations

import collections
import json
import pathlib
import re

INTAKE = pathlib.Path.home() / "Dev/bukowskiOS/.intake/porto-rico-2026-08"
OUT = INTAKE / "import-manifest.json"

WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c"
MAIN_WAREHOUSE = "2bd3225d-fae8-4636-a997-1c3b811de8e4"
BAD_SERIAL = "13DS222570029"

# Values the technicians use for "does not exist" / "does not apply". They are
# not data; an empty field is more honest than the string "N/A".
PLACEHOLDER = {"", "N/A", "NA", "-", "--", "*", "COMPLETAR", "POR DEFINIR", "DEFINIR", "NONE", "NULL", "?"}

# Category code -> id in workspace 6e52fcda. SOUND folded into AUDIO, the
# consolidation already decided when the taxonomy was closed.
CATEGORIES = {
    "ABA": "eef4dac6-c328-4dd0-9814-1ce8d4f6b53b",
    "ACC": "7cff4c00-0e4c-483e-9e83-e47fe100497d",
    "AP": "328103e0-fb29-4234-82db-ad930a47fcef",
    "AUDIO": "04dbad5f-ae4e-4ade-8cd3-8c4fa44037e6",
    "BATT": "9724e6aa-2938-4c39-bee3-f454b2571567",
    "BNC": "a286cecc-af68-47b0-96ec-217057e0bae6",
    "CAR": "90e5b012-f4ec-4461-85fb-8847724995b7",
    "COLOR": "328c9b43-a563-4ae1-8a92-2e07c6ad92d3",
    "COM": "37a5bc69-909b-4fd7-b7ac-f316a6fc5f83",
    "DOCK": "3502d2cf-2ec4-45a0-ae07-eaa8416a0651",
    "ENC": "4a7ae972-9174-4739-ae2c-4ffa3827cb98",
    "ETHER": "2ff79dba-2c26-4237-aea0-d29ea2a7a1e1",
    "GRIP": "fbe79981-7c2b-48c9-81e3-8a84bcfeecb0",
    "HUB": "9510bd39-d87b-4274-bc3e-66b445bd2a58",
    "IPAD": "891797a9-5288-473f-82d8-307d5d25441d",
    "LITE": "6328c64e-dc9a-4624-9fd8-97f0ce5f724b",
    "LUT": "8eee6f12-2230-4188-8e31-e55bcc710d0b",
    "MANT": "d5f2a42f-7f62-4d6d-9f9b-d73e32ddabe8",
    "MON": "cf2de5b0-fda0-48bb-83e5-9ae1e8c49c32",
    "REC": "35a897d1-7b59-4ffb-9922-e873bec6ca03",
    "RIG": "831a4faa-9035-4f84-8b0f-e8c4f717a6de",
    "RX": "f24b9ba6-9ee9-4473-aa57-112fad82eee6",
    "SIG": "2179446d-696b-498b-878e-dbf1f11dea98",
    "STR": "09937112-fe62-4dea-be5d-dcdcc701e7d5",
    "SWITCH": "67113b73-0b7c-43b3-ace1-22951bb92b31",
    "TX": "cf0f2d38-dc61-40c8-b30e-312a268ab258",
    "VIDEO": "eaa31091-c048-4493-b182-324ad8e4c03a",
    "VTR": "434befd4-dc16-4cde-b7b3-ef780b98ddc0",
}
CATEGORIES["SOUND"] = CATEGORIES["AUDIO"]

# Codes the automatic rule reads wrong, decided by hand with the reason recorded.
FORCED_VERDICTS = {
    # Two identical APOLLO 7" rows whose only serial is the contaminated one.
    # The rule sees "same name, no serial" and wants to sum them into a single
    # line of quantity 2 — but a recorder is serialised equipment, and the
    # missing serial is a symptom of the bad data, not evidence that these are
    # one asset. Splitting keeps both units visible; merging could silently
    # erase a recorder that exists.
    "20375": "split",
}


def txt(value) -> str:
    return str(value).strip() if value is not None else ""


def clean(value) -> str:
    """Empty string for every placeholder the technicians use."""
    raw = txt(value)
    return "" if raw.upper() in PLACEHOLDER else raw


def tidy(value) -> str:
    """Collapse whitespace and straighten typographic quotes, nothing else.

    Equipment names are the technicians' own and are respected verbatim; the
    curly quotes are a spreadsheet artefact, not part of the name.
    """
    raw = txt(value).replace("”", '"').replace("“", '"').replace("’", "'")
    return re.sub(r"\s+", " ", raw).strip()


def bad_serial_reason(row) -> str:
    """Why this serial cannot be trusted, or empty when it is usable.

    Beyond the placeholders, three things show up in the sheets: the shared
    contaminated serial, a cell where the equipment name was pasted into the
    serial column, and a serial someone masked out with '#'.
    """
    value = clean(row.get("serial"))
    if not value:
        return ""
    if value == BAD_SERIAL:
        return (
            f"PENDIENTE (serial) - El inventario traia {BAD_SERIAL}, repetido en 12 equipos "
            "de 5 modelos distintos. Hay que leer el serial fisico de este equipo."
        )
    if re.search(r"[#*?]{2,}", value):
        return (
            f"PENDIENTE (serial) - El inventario traia '{value}', con caracteres tapados. "
            "Hay que leer el serial fisico completo."
        )
    squashed = re.sub(r"[^A-Z0-9]", "", value.upper())
    name = re.sub(r"[^A-Z0-9]", "", tidy(row.get("name")).upper())
    if squashed and name and (squashed in name or name in squashed):
        return (
            f"PENDIENTE (serial) - La columna de serial traia el nombre del equipo ('{value}') "
            "en vez de un serial. Hay que leer el serial fisico."
        )
    return ""


def serial_of(row) -> str:
    """The usable serial, or empty when it cannot be trusted."""
    return "" if bad_serial_reason(row) else clean(row.get("serial"))


def quantity_of(row) -> int:
    raw = clean(row.get("quantity"))
    try:
        return max(1, int(float(raw)))
    except ValueError:
        return 1


def load_units() -> list[dict]:
    """Every real unit across the three documents.

    A row with no category is an accessory line listed inside a case (SUN HOOD,
    POWER CABLE, Small bag...), not a unit of its own; 474 of the 771 VTR rows
    are those and they are not imported as assets.
    """
    documents = (
        ("VTR", json.loads((INTAKE / "vtr-final.json").read_text())["inv"]),
        ("DATA", json.loads((INTAKE / "data-rows.json").read_text())),
        ("DIT", json.loads((INTAKE / "dit-rows.json").read_text())),
    )
    units = []
    for doc, rows in documents:
        for index, row in enumerate(rows):
            if txt(row.get("category")):
                units.append({"doc": doc, "idx": index, "row": row})
    return units


def normalized_name(row) -> str:
    return tidy(row.get("name")).upper().replace("-", "").replace(" ", "")


def classify_duplicates(units: list[dict]) -> dict[str, str]:
    """Decide, per duplicated code, whether it merges, splits or sums quantity.

    The serial is the arbiter: same serial means one physical unit recorded
    twice; different serials mean different units that collided on a code.
    """
    coded = collections.defaultdict(list)
    for unit in units:
        code = clean(unit["row"].get("code")).upper()
        if code:
            coded[code].append(unit)

    verdicts = {}
    for code, group in coded.items():
        if len(group) < 2:
            continue
        if code in FORCED_VERDICTS:
            verdicts[code] = FORCED_VERDICTS[code]
            continue
        serials = [serial_of(unit["row"]) for unit in group]
        names = {normalized_name(unit["row"]) for unit in group}
        if all(serials) and len(set(serials)) == 1:
            verdicts[code] = "merge"
        elif all(serials) and len({s.rstrip("H") for s in serials}) == 1:
            # One transcription carries a trailing character the other lacks.
            verdicts[code] = "merge-serial-pending"
        elif not any(serials) and len(names) == 1:
            verdicts[code] = "sum-quantity"
        else:
            verdicts[code] = "split"
    return verdicts


def merge_by_serial(units: list[dict]) -> tuple[list[dict], dict[tuple[str, int], list[str]]]:
    """Collapse rows that carry the same real serial into one unit.

    A serial identifies a physical object, so two rows sharing one are the same
    equipment written down twice — whatever their codes say. This catches
    duplicates the code-based pass cannot see: the same unit listed once with a
    real code and once as "POR DEFINIR", or a sheet that copied the wrong code.

    VTR is the master inventory (771 rows against 21 and 65), so its record and
    its code win; any different code the other sheets used is carried into the
    notes as something to confirm, never silently dropped.
    """
    by_serial = collections.defaultdict(list)
    for unit in units:
        serial = serial_of(unit["row"])
        if serial:
            by_serial[serial].append(unit)

    kept: list[dict] = []
    dropped: set[tuple[str, int]] = set()
    alternates: dict[tuple[str, int], list[str]] = {}

    for serial, group in by_serial.items():
        if len(group) < 2:
            continue
        winner = max(
            group,
            key=lambda u: (u["doc"] == "VTR", bool(clean(u["row"].get("code"))), len(tidy(u["row"].get("name")))),
        )
        codes = []
        for member in group:
            if member is winner:
                continue
            dropped.add((member["doc"], member["idx"]))
            code = clean(member["row"].get("code")).upper()
            if code and code != clean(winner["row"].get("code")).upper():
                codes.append(f"{member['doc']} lo registro como {code}")
        alternates[(winner["doc"], winner["idx"])] = codes

    for unit in units:
        if (unit["doc"], unit["idx"]) not in dropped:
            kept.append(unit)
    return kept, alternates


def build() -> dict:
    all_units = load_units()
    units, serial_alternates = merge_by_serial(all_units)
    verdicts = classify_duplicates(units)

    by_code = collections.defaultdict(list)
    for unit in units:
        code = clean(unit["row"].get("code")).upper()
        if code:
            by_code[code].append(unit)

    entries: list[dict] = []
    consumed: set[tuple[str, int]] = set()
    provisional_counter: collections.Counter = collections.Counter()

    def provisional_code(doc: str) -> str:
        provisional_counter[doc] += 1
        return f"TMP-{doc}-{provisional_counter[doc]:03d}"

    def make_entry(unit, *, code, pending, notes, quantity=None, merged_from=None):
        row = unit["row"]
        category = txt(row.get("category")).upper()
        return {
            "sourceKey": f"{unit['doc'].lower()}-{unit['idx']:04d}",
            "document": unit["doc"],
            "sourceRow": unit["idx"],
            "name": tidy(row.get("name")) or "SIN NOMBRE",
            "internalCode": code,
            "isProvisionalCode": code.startswith("TMP-"),
            "categoryCode": category,
            "categoryId": CATEGORIES[category],
            "brand": tidy(clean(row.get("brand"))),
            "model": tidy(clean(row.get("model"))),
            "serialNumber": serial_of(row),
            "conditionStatus": "Review" if pending else "Good",
            "ownershipType": "owned",
            "totalQuantity": quantity if quantity is not None else quantity_of(row),
            "defaultLocationId": MAIN_WAREHOUSE,
            "pending": pending,
            "notes": " ".join(notes),
            "mergedFrom": merged_from or [],
        }

    for unit in units:
        key = (unit["doc"], unit["idx"])
        if key in consumed:
            continue
        row = unit["row"]
        raw_code = clean(row.get("code")).upper()
        verdict = verdicts.get(raw_code)
        pending: list[str] = []
        notes: list[str] = []

        # A serial that had to be dropped is a question for the warehouse.
        serial_problem = bad_serial_reason(row)
        if serial_problem:
            pending.append("serial")
            notes.append(serial_problem)

        # Another sheet recorded this same physical unit under a different code.
        other_codes = serial_alternates.get(key) or []
        if other_codes:
            pending.append("identity")
            notes.append(
                f"PENDIENTE (codigo) - El mismo serial aparece en otra hoja con otro codigo "
                f"({'; '.join(other_codes)}). Confirmar cual etiqueta esta pegada al equipo."
            )
        elif key in serial_alternates:
            notes.append(
                "Equipo unico que aparecia repetido en las hojas con el mismo serial; "
                "se unifico en un solo registro."
            )

        if verdict in ("merge", "merge-serial-pending"):
            group = by_code[raw_code]
            # Keep the most descriptive record: the longest name wins, which is
            # how "EPSON LW-PX300" beats the generic "LABEL PRINTER".
            best = max(group, key=lambda u: (len(tidy(u["row"].get("name"))), u["doc"] == "VTR"))
            if unit is not best:
                continue
            for member in group:
                consumed.add((member["doc"], member["idx"]))
            sources = sorted({member["doc"] for member in group})
            notes.append(
                f"Equipo unico registrado en {len(group)} hojas ({', '.join(sources)}); "
                "se unificaron en un solo registro por tener el mismo serial."
            )
            if verdict == "merge-serial-pending":
                pending.append("serial")
                variants = sorted({serial_of(m["row"]) for m in group})
                notes.append(
                    f"PENDIENTE (serial) - Las hojas traen {' y '.join(variants)}. "
                    "Confirmar cual es el serial correcto."
                )
            entries.append(
                make_entry(
                    best,
                    code=raw_code,
                    pending=pending,
                    notes=notes,
                    merged_from=[f"{m['doc']}#{m['idx']}" for m in group],
                )
            )
            continue

        if verdict == "sum-quantity":
            group = by_code[raw_code]
            best = max(group, key=lambda u: (len(tidy(u["row"].get("brand"))), u["doc"] == "VTR"))
            if unit is not best:
                continue
            for member in group:
                consumed.add((member["doc"], member["idx"]))
            detail = " + ".join(f"{m['doc']} {quantity_of(m['row'])}" for m in group)
            total = sum(quantity_of(m["row"]) for m in group)
            pending.append("quantity")
            notes.append(
                f"PENDIENTE (cantidad) - Accesorio sin serial reportado en varias hojas ({detail}). "
                f"Se cargo el total {total}. Confirmar si es un solo lote contado dos veces "
                "o lotes separados por equipo de trabajo."
            )
            entries.append(
                make_entry(
                    best,
                    code=raw_code,
                    pending=pending,
                    notes=notes,
                    quantity=total,
                    merged_from=[f"{m['doc']}#{m['idx']}" for m in group],
                )
            )
            continue

        if verdict == "split":
            # Nobody keeps the disputed code: we cannot tell which physical unit
            # carries the printed label, and guessing would bless the wrong one.
            group = by_code[raw_code]
            pending.append("code")
            pending.append("identity")
            notes.append(
                f"PENDIENTE (codigo) - Compartia el codigo {raw_code} con "
                f"{len(group) - 1} equipo(s) distinto(s). El codigo {raw_code} quedo libre "
                "hasta que el almacen confirme cual equipo lo tiene."
            )
            entries.append(
                make_entry(unit, code=provisional_code(unit["doc"]), pending=pending, notes=notes)
            )
            continue

        if not raw_code:
            original = txt(row.get("code"))
            marker = f'"{original}"' if original else "vacio"
            pending.append("code")
            notes.append(
                f"PENDIENTE (codigo) - El inventario original traia el campo {marker}. "
                "Asignar el codigo real y editar este equipo."
            )
            entries.append(
                make_entry(unit, code=provisional_code(unit["doc"]), pending=pending, notes=notes)
            )
            continue

        entries.append(make_entry(unit, code=raw_code, pending=pending, notes=notes))

    manifest = {
        "workspaceId": WORKSPACE_ID,
        "generatedFrom": "VTR + DATA + DIT (agosto 2026)",
        "sourceUnits": len(all_units),
        "unitsAfterSerialMerge": len(units),
        "assets": entries,
    }
    OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    return manifest


if __name__ == "__main__":
    result = build()
    assets = result["assets"]
    pending = [a for a in assets if a["pending"]]
    print(f"unidades fuente : {result['sourceUnits']}")
    print(f"activos a crear : {len(assets)}")
    print(f"  con codigo provisional : {sum(1 for a in assets if a['isProvisionalCode'])}")
    print(f"  en condicion Review    : {sum(1 for a in assets if a['conditionStatus'] == 'Review')}")
    print(f"  limpios                : {len(assets) - len(pending)}")
    reasons = collections.Counter(reason for a in assets for reason in a["pending"])
    for reason, count in reasons.most_common():
        print(f"  pendiente {reason:9} : {count}")
    codes = collections.Counter(a["internalCode"] for a in assets)
    clashes = {c: n for c, n in codes.items() if n > 1}
    print(f"codigos duplicados en el manifiesto: {len(clashes)} {clashes if clashes else ''}")
    print(f"-> {OUT}")
