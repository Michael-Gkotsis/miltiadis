#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/pyramid.json: known answers for tiles made from the four below.

The rules are written here a third time, with exact fractions, from the text of M2 plan 3.1; nothing is
shared with the Rust kernel or its TypeScript twin.

Usage: python3 crates/kernels-check/gen/pyramid.py > crates/kernels-check/vectors/pyramid.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import math
import random
from fractions import Fraction

draw = random.Random(20261224)


def reduce(children, cols, rule, cell_bytes):
    none = 0xFFFF if cell_bytes == 2 else 0xFF
    cells = [None] * (cols * cols)
    for c, child in enumerate(children):
        for y in range(cols // 2):
            for x in range(cols // 2):
                found = []
                for dy in (0, 1):
                    for dx in (0, 1):
                        q = none if child is None else child["cells"][(2 * y + dy) * cols + 2 * x + dx]
                        if q != none:
                            found.append(child["base"] + q * 2 ** child["shift"])
                if found:
                    exact = Fraction(sum(found), len(found)) if rule == "mean" else max(found)
                    at = (c // 2 * cols // 2 + y) * cols + c % 2 * cols // 2 + x
                    cells[at] = math.floor(exact + Fraction(1, 2))
    heights = [cm for cm in cells if cm is not None]
    if not heights:
        return {"base": 0, "shift": 0, "minQ": none, "maxQ": none, "valid": 0, "cells": [none] * len(cells)}
    base = min(heights) if cell_bytes == 2 else 0
    shift = 0
    while math.ceil(Fraction(max(heights) - base, 2**shift)) > none - 1:
        shift += 1

    def stored(cm):
        exact = Fraction(cm - base, 2**shift)
        return math.floor(exact + Fraction(1, 2)) if rule == "mean" else math.ceil(exact)

    made = [none if cm is None else stored(cm) for cm in cells]
    valid = [q for q in made if q != none]
    return {"base": base, "shift": shift, "minQ": min(valid), "maxQ": max(valid), "valid": len(valid), "cells": made}


def tile(cols, base, shift, most, holes=0.0, none=0xFFFF):
    cells = [none if draw.random() < holes else draw.randint(0, most) for _ in range(cols * cols)]
    return {"base": base, "shift": shift, "cells": cells}


def flat(cols, base, q):
    return {"base": base, "shift": 0, "cells": [q] * (cols * cols)}


inputs = {
    "one height everywhere": (2, 4, [flat(4, 100, 0)] * 4),
    "four bases": (2, 4, [flat(4, 100, 0), flat(4, 250, 7), flat(4, -300, 1), flat(4, 0, 0)]),
    "below the sea, halves up": (2, 4, [tile(4, -1000, 0, 3) for _ in range(4)]),
    "holes and a missing tile": (2, 8, [tile(8, 5000, 0, 900, 0.5), None, tile(8, 4000, 1, 60, 0.7), tile(8, 1, 0, 9)]),
    "no height at all": (2, 4, [None, tile(4, 9, 0, 9, 1.1), None, None]),
    "relief that just fits a shift of 0": (2, 2, [flat(2, 0, 0), flat(2, 65534, 0), None, None]),
    "relief that needs a shift of 1": (2, 2, [flat(2, 0, 0), flat(2, 65535, 0), flat(2, 3, 0), None]),
    "the whole range of heights": (2, 4, [tile(4, -100000, 4, 65534), tile(4, 800000, 0, 65534), None, flat(4, 900000, 0)]),
    "steps of a quarter metre": (1, 8, [tile(8, 0, 0, 254, h, 0xFF) for h in (0, 0.3, 0.8, 1.1)]),
}
cases = []
for name, (cell_bytes, cols, children) in inputs.items():
    for rule in ("mean", "max") if cell_bytes == 2 else ("max",):
        want = reduce(children, cols, rule, cell_bytes)
        cases.append({"name": f"{name}, {rule}", "cellBytes": cell_bytes, "cols": cols, "rule": rule, "children": children, "want": want})
print(json.dumps({"kind": "kat-pyramid", "schemaVersion": 1, "cases": cases}))
