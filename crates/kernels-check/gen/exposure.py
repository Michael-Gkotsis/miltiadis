#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/exposure.json: known answers for the count of the observers that see
each cell of an area.

The rules are written here a third time, cell by cell, from the text of M5 plan 4.8 and of
docs/formats/viewshed-texel.md. Nothing is shared with the Rust kernel or its TypeScript twin.

Usage: python3 crates/kernels-check/gen/exposure.py > crates/kernels-check/vectors/exposure.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import random
from fractions import Fraction
from math import floor

draw = random.Random(20261225)
UNKNOWN, LOWEST, HIGHEST, NOT_COMPUTED = -32768, -32767, 32766, 32767
MARGINS = [100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 0]


def texel():
    """One of the marks now and then, else a height near that of the targets below."""
    required = draw.choice([UNKNOWN, LOWEST, HIGHEST, NOT_COMPUTED] + 8 * [draw.randint(-300, 700)])
    crit = draw.choice([0, 1, 128, 255, draw.randint(0, 255)])
    return (required & 0xFFFF) | crit << 16 | draw.randint(0, 15) << 24


def place_in_word(word, target):
    """Which byte the cell counts in: 0 seen, 1 uncertain, 2 hidden, 3 unknown; None when it was not asked for."""
    required = ((word & 0xFFFF) ^ 0x8000) - 0x8000
    crit, rank = word >> 16 & 255, word >> 24 & 15
    if required == NOT_COMPUTED:
        return None
    if required == UNKNOWN:
        return 3
    if required == LOWEST and crit == 0:
        return 0
    spare = target - 10 * required
    if rank != 15 and abs(floor(Fraction(spare * crit, 255))) <= MARGINS[rank]:
        return 1
    return 0 if spare >= 0 else 2


def case(name, cols, rows, target, places):
    views = [
        {"cols": wide, "rows": high, "col": col, "row": row, "texels": [texel() for _ in range(wide * high)]}
        for wide, high, col, row in places
    ]
    want, read = [], 0
    for row in range(rows):
        for col in range(cols):
            counts = [0, 0, 0, 0]
            for view in views:
                x, y = col - view["col"], row - view["row"]
                if 0 <= x < view["cols"] and 0 <= y < view["rows"]:
                    read += 1
                    place = place_in_word(view["texels"][y * view["cols"] + x], target)
                    if place is not None:
                        counts[place] += 1
            want.append(sum(n << 8 * at for at, n in enumerate(counts)))
    return {"name": name, "cols": cols, "rows": rows, "targetMm": target, "margins": MARGINS, "views": views, "want": want, "read": read}


cases = [
    case("no observer", 4, 3, 1000, []),
    case("one that fills the area", 7, 6, 1700, [(7, 6, 0, 0)]),
    case("three that overlap", 17, 15, 1000, [(9, 9, 0, 0), (9, 9, 4, 3), (9, 9, 8, 6)]),
    case("over each edge and beside the area", 9, 8, 1700, [(7, 7, -3, -2), (7, 7, 5, 4), (11, 10, -1, -1), (3, 3, 9, 0), (3, 3, -3, 5), (3, 3, 2, 8)]),
    case("as many as may be", 5, 4, 0, [(5, 4, 0, 0)] * 64),
]
print(json.dumps({"kind": "kat-exposure", "schemaVersion": 1, "cases": cases}))
