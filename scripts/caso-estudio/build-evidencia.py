#!/usr/bin/env python3
"""Count the errors in the technicians' ORIGINAL sheets.

This has to read the sheets, not the database. The database shows 0 duplicate
serials — not because the technicians got them right, but because the import
cleared them: the 12 units sharing 13DS222570029 came in with the serial empty.
The database records the inventory we repaired; the sheets record what actually
happened. Only the second one justifies a guard.

Writes .intake/caso-estudio-porto-rico/evidencia-hojas.json

Run:  python3 scripts/caso-estudio/build-evidencia.py
"""

from __future__ import annotations

import collections
import json
import pathlib

INTAKE = pathlib.Path.home() / "Dev/bukowskiOS/.intake/porto-rico-2026-08"
OUT = pathlib.Path.home() / "Dev/bukowskiOS/.intake/caso-estudio-porto-rico/evidencia-hojas.json"

# Three ways of writing "this field has no value", all meaning the same thing.
PLACEHOLDERS = {"N/A", "NA", "-", "--", "*", "", "PORDEFINIR", "DEFINIR"}


def clean(value) -> str:
    raw = str(value).strip() if value is not None else ""
    return "" if raw.upper().replace(" ", "") in PLACEHOLDERS else raw


def load_sheets() -> dict[str, list]:
    return {
        # vtr-final.json carries two sections; `inv` is the inventory and `pack`
        # repeats 142 of its rows. Reading both double-counts everything.
        "VTR": json.loads((INTAKE / "vtr-final.json").read_text())["inv"],
        "DATA": json.loads((INTAKE / "data-rows.json").read_text()),
        "DIT": json.loads((INTAKE / "dit-rows.json").read_text()),
    }


def build() -> dict:
    codes: collections.Counter = collections.Counter()
    serials: collections.Counter = collections.Counter()
    code_where: dict[str, list[str]] = collections.defaultdict(list)
    serial_where: dict[str, list[str]] = collections.defaultdict(list)
    rows_total = missing_code = missing_category = missing_serial = 0
    por_definir = dash_or_star = 0

    for sheet, rows in load_sheets().items():
        for row in rows:
            if not isinstance(row, dict):
                continue
            rows_total += 1
            name = str(row.get("name") or "").strip()[:34]
            raw_code = str(row.get("code") or "").strip()
            code, serial = clean(raw_code), clean(row.get("serial"))

            if raw_code.upper().replace(" ", "") in ("PORDEFINIR", "DEFINIR"):
                por_definir += 1
            elif raw_code in ("-", "--", "*"):
                dash_or_star += 1

            if code:
                codes[code] += 1
                code_where[code].append(f"{sheet} · {name}")
            else:
                missing_code += 1

            if serial:
                serials[serial] += 1
                serial_where[serial].append(f"{sheet} · {name}")
            else:
                missing_serial += 1

            if not str(row.get("category") or "").strip():
                missing_category += 1

    def repeated(counter: collections.Counter, where: dict[str, list[str]]) -> dict:
        dupes = {key: count for key, count in counter.items() if count > 1}
        ranked = sorted(dupes.items(), key=lambda item: -item[1])
        return {
            "distintos": len(dupes),
            "filasAfectadas": sum(dupes.values()),
            "peor": ranked[0][1] if ranked else 0,
            "detalle": [{"valor": key, "veces": count, "donde": where[key]} for key, count in ranked],
        }

    return {
        "fuente": "hojas originales de VTR, DATA y DIT (agosto 2026)",
        "filasEnLasHojas": rows_total,
        "sinCodigo": missing_code,
        "sinSerial": missing_serial,
        "sinCategoria": missing_category,
        "codigoPorDefinir": por_definir,
        "codigoGuionOAsterisco": dash_or_star,
        "codigosRepetidos": repeated(codes, code_where),
        "serialesRepetidos": repeated(serials, serial_where),
    }


if __name__ == "__main__":
    evidence = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(evidence, ensure_ascii=False, indent=1))

    print(f"filas en las tres hojas       {evidence['filasEnLasHojas']}")
    print(f"sin codigo                    {evidence['sinCodigo']}")
    print(f"  de esos, 'POR DEFINIR'      {evidence['codigoPorDefinir']}")
    print(f"  de esos, guion o asterisco  {evidence['codigoGuionOAsterisco']}")
    print(f"sin serial                    {evidence['sinSerial']}")
    print(f"sin categoria                 {evidence['sinCategoria']}")
    for label, key in (("codigos", "codigosRepetidos"), ("seriales", "serialesRepetidos")):
        block = evidence[key]
        print(f"{label} repetidos{'':<{18 - len(label)}}{block['distintos']} distintos · "
              f"{block['filasAfectadas']} filas · el peor en {block['peor']}")
        for item in block["detalle"][:4]:
            print(f"    {item['valor']:<18} {item['veces']:>2}x")
    print(f"\n-> {OUT}")
