#!/usr/bin/env python3
"""Build the manifest for equipment the first import missed.

The first pass treated every row without a category as an accessory line inside
a case. That held for the dominant VTR pattern (SUN HOOD x24, POWER CABLE x24)
but not for the sheets as a whole: a row nested under a case can just as easily
be a real device that travels in it — a Teradek receiver, a Flanders LUT box.
The discriminator is whether the row carries a code or a serial of its own, not
whether it has a category.

Two candidates are deliberately excluded and go to the pending list instead,
because importing them risks a duplicate:

  * TANGENT COLOR BALLS (20077, serial 209900449) against the loaded
    TANGENT RIPPLE ELEMENTS (20046, serial 20900449) — one digit apart.
  * ECOFLOW BATTERY (3302-1) against the loaded ECOFLOW CLASSIC 20152, whose
    serial ends in 3302 — which is very likely where that code came from.

Run:  python3 scripts/import-porto-rico-2026-09/build-missing-manifest.py
"""

from __future__ import annotations

import collections
import json
import pathlib
import re

INTAKE = pathlib.Path.home() / "Dev/bukowskiOS/.intake/porto-rico-2026-08"
LIVE = INTAKE / "inventory-live.json"
OUT = INTAKE / "missing-assets-manifest.json"

WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c"
MAIN_WAREHOUSE = "2bd3225d-fae8-4636-a997-1c3b811de8e4"

CATEGORIES = {
    "ACC": "7cff4c00-0e4c-483e-9e83-e47fe100497d",
    "BATT": "9724e6aa-2938-4c39-bee3-f454b2571567",
    "BNC": "a286cecc-af68-47b0-96ec-217057e0bae6",
    "DOCK": "3502d2cf-2ec4-45a0-ae07-eaa8416a0651",
    "LUT": "8eee6f12-2230-4188-8e31-e55bcc710d0b",
    "MON": "cf2de5b0-fda0-48bb-83e5-9ae1e8c49c32",
    "RX": "f24b9ba6-9ee9-4473-aa57-112fad82eee6",
    "SWITCH": "67113b73-0b7c-43b3-ace1-22951bb92b31",
    "TX": "cf0f2d38-dc61-40c8-b30e-312a268ab258",
    "VIDEO": "eaa31091-c048-4493-b182-324ad8e4c03a",
}

# name pattern -> (category, certain?)
# "certain" means the equipment itself says what it is. Where the sheet's name is
# ambiguous — "TERADEK 1500" could be the transmitter or the receiver — the
# category is a guess and the asset is flagged for the warehouse to confirm.
RULES: list[tuple[str, str, bool]] = [
    (r"BOLT 6 XT MAX.*TRANSMITTER", "TX", True),
    (r"BOLT 6 XT MAX.*RECEIVER", "RX", True),
    (r"ANTENNA ARRAY", "RX", True),
    (r"^TERADEK 1500$", "RX", False),
    (r"TERADEK 750 MODULE", "RX", False),
    (r"VIEWSONIC", "MON", True),
    (r"FLANDERS BOX IO|LUTBOX", "LUT", True),
    (r"SWITCH TP-LINK", "SWITCH", True),
    (r"BLACKMAGIC VIDEO HUB", "VIDEO", True),
    (r"DOCK THUNDER", "DOCK", True),
    (r"SDI CABLE", "BNC", True),
    (r"CARGADOR WATSON", "BATT", True),
    (r"^UPS ", "BATT", True),
    (r"BATTERY PLATE", "BATT", True),
    (r"SAMSUNG .*SSD|MASTER CADDY|ATOMX SDI", "ACC", False),
]

# Excluded on purpose; they end up in the pending list, not in the inventory.
DOUBTFUL = {"20077", "3302-1"}
# Carries the parent case's code, not its own: the case is the monitor now coded
# 20058, so this row is content, not equipment.
CASE_CONTENT_CODES = {"1042"}


def txt(value) -> str:
    return (str(value).strip() if value is not None else "")


def classify(name: str) -> tuple[str, bool]:
    upper = name.upper()
    for pattern, category, certain in RULES:
        if re.search(pattern, upper):
            return category, certain
    return "ACC", False


def build() -> dict:
    inventory = json.loads(LIVE.read_text())
    taken_codes = {asset["internal_code"] for asset in inventory}
    taken_serials = {txt(asset["serial_number"]) for asset in inventory if txt(asset["serial_number"])}

    documents = (
        ("VTR", json.loads((INTAKE / "vtr-final.json").read_text())["inv"]),
        ("DATA", json.loads((INTAKE / "data-rows.json").read_text())),
        ("DIT", json.loads((INTAKE / "dit-rows.json").read_text())),
    )

    # Continue the existing TMP- numbering instead of inventing a second scheme:
    # the manual, the checklist and the warehouse instruction all say "TMP-".
    next_provisional = collections.Counter()
    for asset in inventory:
        match = re.match(r"TMP-([A-Z]+)-(\d+)$", asset["internal_code"])
        if match:
            next_provisional[match.group(1)] = max(next_provisional[match.group(1)], int(match.group(2)))

    candidates = []
    for document, rows in documents:
        for index, row in enumerate(rows):
            if txt(row.get("category")) or not txt(row.get("name")):
                continue
            code = txt(row.get("code"))
            code = "" if code.upper() in ("N/A", "", "-") else code
            serial = txt(row.get("serial"))
            serial = "" if serial.upper() in ("N/A", "", "-") else serial
            if not code and not serial:
                continue
            if (code and code in taken_codes) or (serial and serial in taken_serials):
                continue
            if code in DOUBTFUL or code in CASE_CONTENT_CODES:
                continue
            candidates.append({"document": document, "row": index, "raw": row, "code": code, "serial": serial})

    # A code repeated across rows belongs to the case, and only its first row is
    # the equipment; the rest are its contents.
    seen_codes = collections.Counter(item["code"] for item in candidates if item["code"])
    used: set[str] = set()
    assets = []
    for item in candidates:
        code = item["code"]
        if code and seen_codes[code] > 1:
            if code in used:
                continue
            used.add(code)

        raw = item["raw"]
        name = re.sub(r"\s+", " ", txt(raw.get("name")).replace("”", '"').replace("“", '"')).strip()
        if re.search(r"[a-z]", name) and re.search(r"[A-Z]", name):
            name = name.upper()
        category, certain = classify(name)
        pending: list[str] = []
        notes = [
            "Cargado en la segunda revision: aparecia en la hoja como linea dentro de un case, "
            "pero tiene codigo o serial propio, asi que es un equipo y no un accesorio."
        ]

        if not code:
            next_provisional[item["document"]] += 1
            code = f"TMP-{item['document']}-{next_provisional[item['document']]:03d}"
            pending.append("codigo")
            notes.append("PENDIENTE (codigo) - La hoja no traia codigo para este equipo. Asignar el real.")

        if not certain:
            pending.append("categoria")
            notes.append(
                f"PENDIENTE (categoria) - El nombre no dice de que tipo es; se clasifico como {category}. Confirmar."
            )

        quantity = txt(raw.get("quantity"))
        try:
            quantity = max(1, int(float(quantity)))
        except ValueError:
            quantity = 1

        def clean(value: str) -> str:
            raw_value = txt(value)
            return "" if raw_value.upper() in ("N/A", "NA", "-", "*", "") else raw_value

        assets.append({
            "sourceKey": f"{item['document'].lower()}-{item['row']:04d}",
            "document": item["document"],
            "name": name,
            "internalCode": code,
            "isProvisionalCode": code.startswith("TMP-"),
            "categoryCode": category,
            "categoryId": CATEGORIES[category],
            "brand": clean(raw.get("brand")),
            "model": clean(raw.get("model")),
            "serialNumber": item["serial"],
            "conditionStatus": "Review" if pending else "Good",
            "ownershipType": "owned",
            "totalQuantity": quantity,
            "defaultLocationId": MAIN_WAREHOUSE,
            "pending": pending,
            "notes": " ".join(notes),
        })

    manifest = {"workspaceId": WORKSPACE_ID, "assets": assets}
    OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    return manifest


if __name__ == "__main__":
    result = build()
    assets = result["assets"]
    print(f"equipos a cargar : {len(assets)}")
    print(f"  con serial          : {sum(1 for a in assets if a['serialNumber'])}")
    print(f"  codigo provisional  : {sum(1 for a in assets if a['isProvisionalCode'])}")
    print(f"  en Review           : {sum(1 for a in assets if a['conditionStatus'] == 'Review')}")
    for document, count in collections.Counter(a["document"] for a in assets).most_common():
        print(f"  {document}: {count}")
    duplicated = {c: n for c, n in collections.Counter(a["internalCode"] for a in assets).items() if n > 1}
    print(f"codigos repetidos en el manifiesto: {duplicated or 0}")
    print(f"-> {OUT}")
