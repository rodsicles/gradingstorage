"""Reads page layouts (sizes, borders, fixed labels) from the Grade 5 summary workbook.
Only whitelisted static labels are copied: no learner names, grades or staff names.
Usage: python3 -I tools/extract_templates.py <workbook.xlsx> src/pdf/templates.json"""
import json, sys, warnings
import openpyxl
warnings.filterwarnings("ignore")

PRIVATE = {  # cells whose value belongs to a class or a learner
    "summary": set(), "final": {"P10"}, "report": {"C17", "F39", "G6", "B8", "B9", "B12", "B15"},
}
SPECS = {
    "summary": ("TERM 1 SUMMARY", 1, 14, 1, 22),
    "final": ("FINAL GRADES", 1, 14, 1, 20),
    "report": ("SF9 - GRADE 4-10", 2, 52, 1, 30),
}
WEIGHT = {"hair": .5, "thin": .75, "medium": 1.5, "thick": 2.25, "double": 1.5, "dotted": .5, "dashed": .75}

def rgb(c):
    if c is None: return None
    if c.type == "rgb" and isinstance(c.rgb, str): return c.rgb[-6:]
    return None

def sheet(ws, private, r1, r2, c1, c2):
    widths = {}
    for d in ws.column_dimensions.values():
        for c in range(d.min, min(d.max, 60) + 1): widths[c] = d.width
    # Excel px = chars * 7 + 5 is already folded into the stored width
    cols = [round(widths.get(c, 12.66) * 7 * .75, 3) for c in range(c1, c2 + 1)]
    rows = [ws.row_dimensions[r].height or 15.75 for r in range(r1, r2 + 1)]
    merged = {(m.min_row, m.min_col): m for m in ws.merged_cells.ranges}
    covered = {(r, c) for m in ws.merged_cells.ranges for r in range(m.min_row, m.max_row + 1)
               for c in range(m.min_col, m.max_col + 1)} - set(merged)
    inside = set()  # lines hidden by a merged cell
    for m in ws.merged_cells.ranges:
        for r in range(m.min_row, m.max_row + 1):
            for c in range(m.min_col, m.max_col + 1):
                if r > m.min_row: inside.add(("h", r - r1, c - c1))
                if c > m.min_col: inside.add(("v", r - r1, c - c1))
    cells, edges = [], {}
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            x = ws.cell(r, c); b = x.border
            for side, key in (("top", ("h", r - r1, c - c1)), ("bottom", ("h", r - r1 + 1, c - c1)),
                              ("left", ("v", r - r1, c - c1)), ("right", ("v", r - r1, c - c1 + 1))):
                s = getattr(b, side)
                if s and s.style and key not in inside: edges[key] = max(edges.get(key, 0), WEIGHT.get(s.style, .75))
            if (r, c) in covered: continue
            m = merged.get((r, c))
            fill = rgb(x.fill.fgColor) if x.fill.patternType == "solid" else None
            v = x.value
            if x.coordinate in private or (isinstance(v, str) and v.startswith("=")) or not isinstance(v, str): v = None
            has_font = v or x.value is not None or m
            if not (has_font or (fill and fill != "FFFFFF")): continue
            f, a = x.font, x.alignment
            cells.append({k: q for k, q in {
                "at": x.coordinate, "r": r - r1, "c": c - c1,
                "r2": min(m.max_row, r2) - r1 if m else r - r1, "c2": min(m.max_col, c2) - c1 if m else c - c1,
                "text": v, "size": f.sz, "font": "bookman" if "Bookman" in (f.name or "") else "arial",
                "bold": f.b or None, "italic": f.i or None, "color": rgb(f.color), "fill": fill if fill != "FFFFFF" else None,
                "h": a.horizontal, "v": a.vertical, "wrap": a.wrap_text or None}.items() if q is not None})
    return {"cols": cols, "rows": rows, "cells": cells, "edges": [[*k, w] for k, w in sorted(edges.items())]}

wb = openpyxl.load_workbook(sys.argv[1])
out = {k: sheet(wb[n], PRIVATE[k], a, b, c, d) for k, (n, a, b, c, d) in SPECS.items()}
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
for k, s in out.items():
    print(k, sum(s["cols"]), sum(s["rows"]), len(s["cells"]), len(s["edges"]))
    print([(c["at"], c.get("text")) for c in s["cells"] if c.get("text")])
