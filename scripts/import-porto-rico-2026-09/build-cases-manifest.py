#!/usr/bin/env python3
"""Build the manifests for the VTR cases and the equipment inside them.

Source of truth is the `inv` section of vtr-final.json and nothing else. The
file carries a second `pack` section that repeats 142 of its rows; reading both
double-counts everything, and reading only `pack` sees 31 cases instead of the
107 that `inv` records.

Two outputs:

  * case-equipment-manifest.json — accessory rows that are really equipment:
    a branded device that carries a factory serial (a Blackmagic Videohub, a
    Wooden Camera cage, an SSD caddy they reuse). They enter with a provisional
    TMP- code and a pending serial, because that is exactly what they are:
    equipment waiting for the data it should have.

  * cases-manifest.json — one entry per case that actually holds something
    (58 of the 107; the other 49 are a single piece of equipment with no
    contents, where a kit would add nothing to the packing slip). Members are
    the coded equipment plus the equipment above; everything else — cables,
    thumbscrews, bags, sun hoods, antennas — is listed in the kit description,
    which is what the packing slip prints under the case header.

Run:  python3 scripts/import-porto-rico-2026-09/build-cases-manifest.py
"""

from __future__ import annotations

import collections
import json
import pathlib
import re

INTAKE = pathlib.Path.home() / "Dev/bukowskiOS/.intake/porto-rico-2026-08"
LIVE = INTAKE / "inventory-live.json"
SOURCE = INTAKE / "vtr-final.json"
OUT_EQUIPMENT = INTAKE / "case-equipment-manifest.json"
OUT_CASES = INTAKE / "cases-manifest.json"

WORKSPACE_ID = "6e52fcda-6dae-40af-9a80-0cf22035844c"
MAIN_WAREHOUSE = "2bd3225d-fae8-4636-a997-1c3b811de8e4"

CATEGORIES = {
    "ACC": "7cff4c00-0e4c-483e-9e83-e47fe100497d",
    "BATT": "9724e6aa-2938-4c39-bee3-f454b2571567",
    "CAR": "90e5b012-f4ec-4461-85fb-8847724995b7",
    "GRIP": "fbe79981-7c2b-48c9-81e3-8a84bcfeecb0",
    "RIG": "831a4faa-9035-4f84-8b0f-e8c4f717a6de",
    "VIDEO": "eaa31091-c048-4493-b182-324ad8e4c03a",
}

# Accessory rows that are equipment, with the category and whether it is certain.
# Ernesto's rule: it is equipment if it carries a factory serial. The caddies and
# the Convergent SSDs are in because they get reused, not consumed.
EQUIPMENT: dict[str, tuple[str, bool]] = {
    "BM VIDEOHUB 12X12": ("VIDEO", True),
    "BM DECKLINK": ("VIDEO", True),
    "CARRO PROAIM 32’": ("CAR", True),
    "ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER": ("BATT", True),
    "WOODEN CAMERA DIRECTORS MONITOR CAGE V3": ("RIG", False),
    "WOODEN CAMERA MONITOR MOUNT": ("RIG", False),
    "SMALLRIG ATOMX CAGE": ("RIG", False),
    "SMALLRIG ARTICULATING ARM": ("RIG", False),
    "MONITOR HANDLE VESA COMPILANT INOVATIV": ("RIG", False),
    'MATTHEWS MONITOR MOUNT FOR BABY (5/8") SPIGOT': ("GRIP", False),
    "SSD MASTER CADDY II": ("ACC", False),
    "CONVERGENT DESIGN 512GB SSD": ("ACC", False),
    "ANDYCINE LUNCHBOX M-SATA MASTER CADDY": ("ACC", False),
}


def txt(value) -> str:
    return str(value).strip() if value is not None else ""


def real(value) -> str:
    """The value, or empty when it is one of the sheet's placeholders."""
    raw = txt(value)
    return "" if raw.upper() in ("N/A", "NA", "-", "--", "*", "") else raw


def tidy(value) -> str:
    raw = re.sub(r"\s+", " ", txt(value).replace("”", '"').replace("“", '"')).strip()
    if re.search(r"[a-z]", raw) and re.search(r"[A-Z]", raw):
        raw = raw.upper()
    return raw


def quantity_of(row) -> int:
    raw = real(row.get("quantity"))
    try:
        return max(1, int(float(raw)))
    except ValueError:
        return 1


def build() -> tuple[list, list]:
    rows = json.loads(SOURCE.read_text())["inv"]
    inventory = json.loads(LIVE.read_text())
    live_codes = {asset["internal_code"] for asset in inventory}
    by_code = {asset["internal_code"]: asset for asset in inventory}

    # Match a sheet row to the asset it became by ROW POSITION, not by the code
    # printed in the sheet: codes moved during the import (the six that shared
    # 1265, the duplicated 20375 and every "DEFINIR" became TMP- codes), so
    # matching by code silently loses those cases. Every import manifest records
    # sourceKey as "<document>-<row index>", which does not move.
    row_to_code: dict[int, str] = {}
    for manifest_name in ("import-manifest.json", "missing-assets-manifest.json"):
        for asset in json.loads((INTAKE / manifest_name).read_text())["assets"]:
            key = asset.get("sourceKey", "")
            if not key.startswith("vtr-"):
                continue
            index = int(key.split("-")[1])
            code = asset["internalCode"]
            # A code may have been corrected after import (1891 was recovered
            # from a TMP-); keep only what the inventory still holds.
            if code in live_codes:
                row_to_code[index] = code
            for merged in asset.get("mergedFrom", []):
                if merged.startswith("VTR#") and code in live_codes:
                    row_to_code[int(merged.split("#")[1])] = code

    # Highest TMP- in use, so the new codes continue the series.
    next_provisional = 0
    for asset in inventory:
        match = re.match(r"TMP-VTR-(\d+)$", asset["internal_code"])
        if match:
            next_provisional = max(next_provisional, int(match.group(1)))

    by_case: dict[str, list[tuple[int, dict]]] = collections.OrderedDict()
    for index, row in enumerate(rows):
        case = real(row.get("case"))
        if case:
            by_case.setdefault(case, []).append((index, row))

    equipment: list[dict] = []
    cases: list[dict] = []

    def add_equipment(index: int, row: dict, name: str, case: str | None) -> list[str]:
        """Create one asset per unit and return their codes."""
        nonlocal next_provisional
        category, certain = EQUIPMENT[name.upper()]
        created: list[str] = []
        origin = (
            f"Cargado desde el contenido del case {case}: la hoja lo listaba como accesorio, "
            if case
            else "Cargado desde la hoja del VTR, donde figuraba como accesorio suelto, "
        )
        for _ in range(quantity_of(row)):
            next_provisional += 1
            new_code = f"TMP-VTR-{next_provisional:03d}"
            pending = ["codigo", "serial"] + ([] if certain else ["categoria"])
            notes = [
                origin + "pero es un equipo de marca que lleva serial de fabrica.",
                "PENDIENTE (codigo) - Asignar el codigo real.",
                "PENDIENTE (serial) - Leer el serial de fabrica y cargarlo.",
            ]
            if not certain:
                notes.append(f"PENDIENTE (categoria) - Se clasifico como {category} por inferencia. Confirmar.")
            equipment.append({
                "sourceKey": f"vtr-{index:04d}-{len(created)}",
                "case": case or "",
                "name": name,
                "internalCode": new_code,
                "categoryCode": category,
                "categoryId": CATEGORIES[category],
                "conditionStatus": "Review",
                "ownershipType": "owned",
                "totalQuantity": 1,
                "defaultLocationId": MAIN_WAREHOUSE,
                "pending": pending,
                "notes": " ".join(notes),
            })
            created.append(new_code)
        return created

    for case, entries in by_case.items():
        if len(entries) < 2:
            continue  # a single piece of equipment is not a case worth modelling

        members: list[str] = []
        contents: list[str] = []
        for index, row in entries:
            name = tidy(row.get("name"))
            code = real(row.get("code")).upper()
            quantity = quantity_of(row)

            # Equipment the inventory already holds, found by row position.
            existing = row_to_code.get(index)
            if existing:
                members.append(existing)
                continue

            spec = EQUIPMENT.get(name.upper())
            if spec and not code:
                members.extend(add_equipment(index, row, name, case))
                continue

            # Everything else is consumable content: it goes in the description.
            contents.append(f"{quantity} {name}" if quantity > 1 else name)

        if not members:
            continue

        lead = next((by_code[code]["name"] for code in members if code in by_code), f"Case {case}")
        cases.append({
            "code": f"CASE-{case}",
            "name": f"CASE {case} · {lead}",
            "sourceCase": case,
            "memberCodes": members,
            "description": ("Contiene: " + ", ".join(contents) + ".") if contents else "",
            "contentCount": len(contents),
        })

    # Equipment-grade accessories that sit in no multi-row case — two Blackmagic
    # Videohubs, two Decklinks, a Proaim cart. They are equipment regardless of
    # whether the sheet filed them under a case.
    claimed = {int(a["sourceKey"].split("-")[1]) for a in equipment}
    for index, row in enumerate(rows):
        if txt(row.get("category")) or real(row.get("code")) or real(row.get("serial")):
            continue
        name = tidy(row.get("name"))
        if name.upper() in EQUIPMENT and index not in claimed:
            add_equipment(index, row, name, None)

    OUT_EQUIPMENT.write_text(json.dumps({"workspaceId": WORKSPACE_ID, "assets": equipment}, ensure_ascii=False, indent=1))
    OUT_CASES.write_text(json.dumps({"workspaceId": WORKSPACE_ID, "cases": cases}, ensure_ascii=False, indent=1))
    return equipment, cases


if __name__ == "__main__":
    equipment, cases = build()
    print(f"cases a crear       : {len(cases)}")
    print(f"equipos nuevos TMP- : {len(equipment)}")
    print(f"  sin categoria segura: {sum(1 for a in equipment if 'categoria' in a['pending'])}")
    print(f"miembros por case   : min {min(len(c['memberCodes']) for c in cases)} · max {max(len(c['memberCodes']) for c in cases)}")
    print(f"cases sin contenido en la descripcion: {sum(1 for c in cases if not c['description'])}")
    print(f"\n-> {OUT_EQUIPMENT}")
    print(f"-> {OUT_CASES}")
    print("\nprimeros cases:")
    for case in cases[:6]:
        print(f"  {case['code']:12} {case['name'][:44]:44} {len(case['memberCodes'])} equipo(s) · {case['contentCount']} accesorios")
