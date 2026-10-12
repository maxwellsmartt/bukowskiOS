#!/usr/bin/env python3
"""Build the pending-review checklist from the live inventory.

Reads inventory-live.json (produced by export-inventory.ts) and writes:

  * docs/import/pendientes-inventario.md  — the walkable checklist
  * .intake/.../pendientes-inventario.csv — the same, to print or open in Numbers

Organised by action rather than by category, because each action is a different
activity in the warehouse: reading serials off the chassis is one pass, checking
which unit carries a disputed label is another, counting a lot is another.
Within each action the items are sorted by category so the list can be walked.

Run:  python3 scripts/import-porto-rico-2026-09/build-checklist.py
"""

from __future__ import annotations

import collections
import csv
import itertools
import json
import pathlib
import re

INTAKE = pathlib.Path.home() / "Dev/bukowskiOS/.intake/porto-rico-2026-08"
DOCS = pathlib.Path.home() / "Dev/bukowskiOS/docs/import"
LIVE = INTAKE / "inventory-live.json"

CATEGORY_NAMES = {
    "ABA": "Abanicos", "ACC": "Accesorios", "AP": "Access points", "AUDIO": "Audio",
    "BATT": "Baterías", "BNC": "Cables BNC", "CAR": "Carros", "COLOR": "Color",
    "COM": "Cómputo", "DOCK": "Docks", "ENC": "Encoders", "ETHER": "Ethernet",
    "GRIP": "Grip", "HUB": "Hubs", "IPAD": "iPads", "LITE": "Iluminación",
    "LUT": "LUT", "MANT": "Mantenimiento", "MON": "Monitores", "REC": "Grabadores",
    "RIG": "Rigs", "RX": "Receptores", "SIG": "Señal", "STR": "Streaming",
    "SWITCH": "Switches", "TX": "Transmisores", "VIDEO": "Video", "VTR": "VTR",
}

# Categories whose equipment carries a manufacturer serial. A unit here without
# one is incomplete even if nothing flagged it during the import.
SERIALISED = {"MON", "REC", "TX", "RX", "COM", "ENC", "AP", "VIDEO", "IPAD", "AUDIO", "COLOR", "LUT"}


def txt(value) -> str:
    return (value or "").strip()


def load():
    return json.loads(LIVE.read_text())


def pending_kinds(asset) -> list[str]:
    return re.findall(r"PENDIENTE \((\w+)\)", txt(asset["notes"]))


def question_for(asset, kind: str) -> str:
    """The single question the warehouse has to answer for this asset."""
    notes = txt(asset["notes"])
    if kind == "serial":
        if "13DS222570029" in notes:
            return "Leer el serial físico. La hoja traía un serial repetido en 12 equipos."
        if "tapados" in notes:
            return "Leer el serial completo. La hoja lo traía con caracteres tapados (#####)."
        if "nombre del equipo" in notes:
            return "Leer el serial físico. La hoja traía el nombre del equipo en esa columna."
        if "Las hojas traen" in notes:
            variants = re.search(r"Las hojas traen ([^.]+)\.", notes)
            return f"Confirmar cuál serial es el correcto: {variants.group(1) if variants else 'ver nota'}."
        return "Leer el serial físico."
    if kind == "codigo":
        disputed = re.search(r"Compartia el codigo (\S+)", notes)
        if disputed:
            return f"¿Este equipo tiene pegada la etiqueta {disputed.group(1)}? Si no, asignarle código nuevo."
        other = re.search(r"otro codigo \(([^)]+)\)", notes)
        if other:
            return f"Confirmar cuál etiqueta está pegada. {other.group(1)}."
        origin = re.search(r'traia el campo ("[^"]*"|vacio)', notes)
        marca = origin.group(1) if origin else "sin código"
        return f"Asignar el código real. En la hoja venía {marca}."
    if kind == "categoria":
        return "La hoja de empaque no traia categoria; la asignamos por inferencia. Confirmar que esta bien clasificado."
    if kind == "modelo":
        return "Identificar la máquina y cargar su modelo. Ninguna hoja lo trae."
    if kind == "nombre":
        return "Las hojas discrepan en el nombre. Confirmar cual es el correcto."
    if kind == "cantidad":
        detail = re.search(r"varias hojas \(([^)]+)\)", notes)
        total = re.search(r"Se cargo el total (\d+)", notes)
        return (
            f"Contar el lote. Reportado como {detail.group(1) if detail else 'cantidades distintas'}; "
            f"cargado como {total.group(1) if total else '?'}. ¿Es un lote o son lotes separados?"
        )
    return "Revisar."


# Equipment found in the sheets that is NOT in the system, because loading it
# would risk a duplicate. The warehouse decides, not us.
NOT_LOADED = [
    {
        "code": "20077",
        "name": "TANGENT COLOR BALLS",
        "document": "DIT",
        "question": (
            "¿Es el mismo aparato que el 20046 TANGENT RIPPLE ELEMENTS ya cargado? "
            "La hoja del DIT dice serial 209900449 y el cargado tiene 20900449 — un dígito de diferencia. "
            "Si son dos aparatos distintos, lo cargamos; si es uno solo, hay que corregir el serial."
        ),
    },
    {
        "code": "3302-1",
        "name": "ECOFLOW BATTERY",
        "document": "DIT",
        "question": (
            "¿Es una tercera EcoFlow o es la 20152 ya cargada? "
            "El serial de la 20152 termina en 3302, que es de donde parece salir este código. "
            "Si es una tercera, la cargamos con su serial."
        ),
    },
]

ACTIONS = [
    ("serial", "Leer seriales", "Equipos cuyo serial no se pudo usar. Es lo más urgente: sin serial no se puede reclamar a un seguro ni distinguir de un equipo ajeno."),
    ("codigo", "Asignar o confirmar códigos", "Equipos sin código real (aparecen como TMP-) o con un código en disputa. Mientras tengan TMP- no se les puede imprimir etiqueta."),
    ("cantidad", "Contar lotes", "Accesorios sin serial reportados con cantidades distintas en dos hojas."),
    ("categoria", "Confirmar categorias", "Equipos que venian solo en la hoja de empaque, sin categoria. Se les asigno una por inferencia y hay que confirmarla."),
    ("nombre", "Confirmar nombres", "Equipos que las hojas nombran de dos maneras distintas."),
    ("modelo", "Identificar modelos", "Equipos cuyo modelo no aparece en ninguna hoja: el VTR puso el nombre del equipo en esa columna. Hay que mirar la máquina."),
]


def build():
    inv = load()
    by_action: dict[str, list] = collections.defaultdict(list)
    for asset in inv:
        for kind in set(pending_kinds(asset)):
            by_action[kind].append(asset)

    # Detected in this audit, not flagged in the app yet.
    extra_serial = [
        a
        for a in inv
        if a["category"] in SERIALISED
        and not txt(a["serial_number"])
        and a["total_quantity"] == 1
        and "serial" not in pending_kinds(a)
    ]

    lines: list[str] = []
    w = lines.append
    total_flagged = len({a["internal_code"] for kinds in by_action.values() for a in kinds})

    w("# Pendientes del inventario — lista de revisión")
    w("")
    w("Generado desde el inventario cargado en el sistema. Complementa el")
    w("[correo al equipo técnico](correo-equipo-tecnico.md).")
    w("")
    w(f"**{total_flagged} equipos** tienen algo pendiente, de {len(inv)} cargados.")
    w("")
    w("## Cómo usar esta lista")
    w("")
    w("Está ordenada por **tipo de trabajo**, no por categoría, porque cada bloque es una")
    w("actividad distinta: leer seriales es una pasada por el almacén, confirmar etiquetas")
    w("es otra, contar lotes es otra. Dentro de cada bloque van ordenados por categoría")
    w("para poder recorrerlos sin brincar de un estante a otro.")
    w("")
    w("En el sistema los mismos equipos se encuentran así:")
    w("")
    w("- Buscando `TMP` en el inventario → los que no tienen código real")
    w("- Filtrando condición `Review` → todos los que tienen algo pendiente")
    w("- Cada equipo trae una nota que dice exactamente qué le falta")
    w("")
    w("**No imprimir etiquetas de códigos que empiecen con `TMP-`.**")
    w("")
    w("| Trabajo | Equipos |")
    w("|---|---|")
    for kind, title, _ in ACTIONS:
        w(f"| {title} | {len(by_action.get(kind, []))} |")
    w(f"| Seriales faltantes detectados en la auditoría (aún sin marcar) | {len(extra_serial)} |")
    w("")

    for kind, title, intro in ACTIONS:
        items = by_action.get(kind, [])
        if not items:
            continue
        w("---")
        w("")
        w(f"## {title} ({len(items)})")
        w("")
        w(intro)
        w("")
        ordered = sorted(items, key=lambda a: (a["category"], a["name"]))
        for category, group in itertools.groupby(ordered, key=lambda a: a["category"]):
            group = list(group)
            w(f"### {CATEGORY_NAMES.get(category, category)} ({category}) — {len(group)}")
            w("")
            for asset in group:
                serial = txt(asset["serial_number"]) or "—"
                w(f"- [ ] **{asset['internal_code']}** · {asset['name']}")
                w(f"      Serial actual: {serial} · Cantidad: {asset['total_quantity']}")
                w(f"      {question_for(asset, kind)}")
            w("")

    if extra_serial:
        w("---")
        w("")
        w(f"## Detectado en la auditoría, todavía sin marcar ({len(extra_serial)})")
        w("")
        w("Equipos de categorías que sí llevan serial de fábrica y entraron sin ninguno.")
        w("No los marcó la importación porque la hoja simplemente venía vacía en ese campo,")
        w("no porque hubiera un dato malo. Para un inventario profesional igual hacen falta.")
        w("")
        ordered_extra = sorted(extra_serial, key=lambda a: (a["category"], a["name"]))
        for category, group in itertools.groupby(ordered_extra, key=lambda a: a["category"]):
            group = list(group)
            w(f"### {CATEGORY_NAMES.get(category, category)} ({category}) — {len(group)}")
            w("")
            for asset in group:
                w(f"- [ ] **{asset['internal_code']}** · {asset['name']} — leer y cargar el serial")
            w("")

    w("---")
    w("")
    w(f"## Equipos NO cargados, a confirmar antes ({len(NOT_LOADED)})")
    w("")
    w("Aparecen en las hojas pero **no están en el sistema**: cargarlos podría duplicar un")
    w("equipo que ya existe. Hace falta confirmarlo mirando el aparato físico.")
    w("")
    for item in NOT_LOADED:
        w(f"- [ ] **{item['code']}** · {item['name']} · hoja {item['document']}")
        w(f"      {item['question']}")
    w("")

    (DOCS / "pendientes-inventario.md").write_text("\n".join(lines))

    # CSV twin, for printing or opening in Numbers.
    csv_path = INTAKE / "pendientes-inventario.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["Trabajo", "Categoria", "Codigo", "Equipo", "Serial actual", "Cantidad", "Que hay que confirmar", "Resuelto"])
        for kind, title, _ in ACTIONS:
            for asset in sorted(by_action.get(kind, []), key=lambda a: (a["category"], a["name"])):
                writer.writerow([
                    title, asset["category"], asset["internal_code"], asset["name"],
                    txt(asset["serial_number"]) or "", asset["total_quantity"],
                    question_for(asset, kind), "",
                ])
        for item in NOT_LOADED:
            writer.writerow([
                "NO cargado - confirmar antes", item["document"], item["code"], item["name"],
                "", "", item["question"], "",
            ])
        for asset in sorted(extra_serial, key=lambda a: (a["category"], a["name"])):
            writer.writerow([
                "Serial faltante (sin marcar)", asset["category"], asset["internal_code"], asset["name"],
                "", asset["total_quantity"], "Leer y cargar el serial de fabrica", "",
            ])

    print(f"equipos con pendientes marcados : {total_flagged}")
    for kind, title, _ in ACTIONS:
        print(f"  {title:36} {len(by_action.get(kind, []))}")
    print(f"  seriales faltantes sin marcar        {len(extra_serial)}")
    print(f"-> {DOCS / 'pendientes-inventario.md'}")
    print(f"-> {csv_path}")


if __name__ == "__main__":
    build()
