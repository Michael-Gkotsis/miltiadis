#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/upsample.json: known answers for tiles made from coarser ones.

The rules are written here a third time, with exact fractions, from the text of M2 plan 4.12; nothing is
shared with the Rust kernel or its TypeScript twin.

Usage: python3 crates/kernels-check/gen/upsample.py > crates/kernels-check/vectors/upsample.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import math
import random
from fractions import Fraction

draw = random.Random(20261225)


def value(sources, cols, col, row, none):
    source = sources[row // cols * 2 + col // cols]
    if source is None:
        return None
    if "constant" in source:
        return source["constant"]
    q = source["cells"][row % cols * cols + col % cols]
    return None if q == none else source["base"] + q * 2 ** source["shift"]


def between(c, f, last):
    """The centre of fine cell c in coarse cells, as the two cells beside it and the way between them."""
    centre = Fraction(2 * c + 1, 2 * f) - Fraction(1, 2)
    low = math.floor(centre)
    return min(max(low, 0), last), min(max(low + 1, 0), last), centre - low


def make(sources, cols, steps, col0, row0, last_col, last_row, cell_bytes):
    none = 0xFFFF if cell_bytes == 2 else 0xFF
    f = 2**steps
    made = []
    for y in range(cols):
        for x in range(cols):
            if cell_bytes == 1:
                made.append(value(sources, cols, min((col0 + x) // f, last_col), min((row0 + y) // f, last_row), none))
                continue
            west, east, right = between(col0 + x, f, last_col)
            south, north, up = between(row0 + y, f, last_row)
            corners = [value(sources, cols, c, r, none) for r in (south, north) for c in (west, east)]
            if None in corners:
                made.append(None)
                continue
            sw, se, nw, ne = corners
            low = sw * (1 - right) + se * right
            high = nw * (1 - right) + ne * right
            made.append(math.floor(low * (1 - up) + high * up + Fraction(1, 2)))
    heights = [cm for cm in made if cm is not None]
    if not heights:
        return {"base": 0, "shift": 0, "minQ": none, "maxQ": none, "valid": 0, "cells": [none] * len(made)}
    base = min(heights) if cell_bytes == 2 else 0
    shift = 0
    while math.ceil(Fraction(max(heights) - base, 2**shift)) > none - 1:
        shift += 1
    cells = [none if cm is None else math.floor(Fraction(cm - base, 2**shift) + Fraction(1, 2)) for cm in made]
    valid = [q for q in cells if q != none]
    return {"base": base, "shift": shift, "minQ": min(valid), "maxQ": max(valid), "valid": len(valid), "cells": cells}


def tile(cols, base, shift, most, holes=0.0, none=0xFFFF):
    cells = [none if draw.random() < holes else draw.randint(0, most) for _ in range(cols * cols)]
    return {"base": base, "shift": shift, "cells": cells}


def even(constant):
    return {"constant": constant}


ramp = [{"base": 1000 + 400 * i, "shift": 0, "cells": [100 * (c % 4) + 7 * (c // 4) for c in range(16)]} for i in range(4)]
# name: (cell bytes, cols, steps, col0, row0, last col, last row, sources)
inputs = {
    "one step in the south-west corner of the frame": (2, 4, 1, 0, 0, 7, 7, ramp),
    "one step over the middle of the four": (2, 4, 1, 6, 6, 7, 7, ramp),
    "the north-east corner of the frame": (2, 4, 1, 8, 8, 5, 5, ramp),
    "five steps inside one coarse cell": (2, 8, 5, 40, 72, 15, 15, [tile(8, -300, 0, 9000) for _ in range(4)]),
    "eight steps": (2, 8, 8, 2040, 100, 15, 15, [tile(8, 0, 0, 60000), tile(8, 20000, 0, 60000), None, None]),
    "below the sea, halves up": (2, 4, 1, 3, 3, 7, 7, [tile(4, -50, 0, 3) for _ in range(4)]),
    "beside holes": (2, 8, 2, 16, 20, 15, 15, [tile(8, 5000, 1, 900, 0.1) for _ in range(4)]),
    "the sea beside a coast, and nothing": (2, 4, 1, 5, 4, 7, 7, [tile(4, 0, 0, 500), even(0), tile(4, 0, 2, 500), None]),
    "no height at all": (2, 4, 1, 0, 0, 7, 7, [None] * 4),
    "relief that needs a shift": (2, 4, 1, 4, 4, 7, 7, [even(-100000), even(900000), even(900000), even(-100000)]),
    "values of 8 bits": (1, 8, 2, 28, 30, 15, 15, [tile(8, 0, 0, 254, 0.2, 0xFF), even(9), tile(8, 0, 0, 4, 0, 0xFF), None]),
}
cases = []
for name, (cell_bytes, cols, steps, col0, row0, last_col, last_row, sources) in inputs.items():
    want = make(sources, cols, steps, col0, row0, last_col, last_row, cell_bytes)
    place = {"cols": cols, "steps": steps, "col0": col0, "row0": row0, "lastCol": last_col, "lastRow": last_row}
    cases.append({"name": name, "cellBytes": cell_bytes, "place": place, "sources": sources, "want": want})
print(json.dumps({"kind": "kat-upsample", "schemaVersion": 1, "cases": cases}))
