#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/slope.json: known answers for slope bands.

The rule is written here a third time from the text of M2 plan 4.11, with a dictionary of cells and whole
numbers of any size. Nothing is shared with the Rust kernel or its TypeScript twin.

Usage: python3 crates/kernels-check/gen/slope.py > crates/kernels-check/vectors/slope.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import random

draw = random.Random(20261229)
EDGES = [35, 70, 105, 141, 176, 231, 287, 364, 445, 532, 625, 727, 839, 1000, 1732]


def bands(cols, rows, cell_mm, cells):
    shift = 0
    while (8 * cell_mm * EDGES[-1] // 10_000) >> shift > 32_767:
        shift += 1
    # Eight times the rise of each edge over a cell, in centimetres, squared.
    squares = [((8 * cell_mm * edge) ** 2 // 10**8) >> (2 * shift) for edge in EDGES]

    def at(col, row):
        return cells[min(max(row, 0), rows - 1) * cols + min(max(col, 0), cols - 1)]

    out = []
    for row in range(rows):
        for col in range(cols):
            around = {(x, y): at(col + x, row + y) for x in (-1, 0, 1) for y in (-1, 0, 1)}
            if None in around.values():
                out.append(255)
                continue
            weigh = {-1: 1, 0: 2, 1: 1}
            east = sum(x * weigh[y] * z for (x, y), z in around.items())
            north = sum(y * weigh[x] * z for (x, y), z in around.items())
            both = sum(min(abs(part) >> shift, 32_767) ** 2 for part in (east, north))
            out.append(sum(both >= square for square in squares))
    return out


def case(name, cols, rows, cell_mm, height):
    cells = [height(col, row) for row in range(rows) for col in range(cols)]
    return {
        "name": name,
        "cols": cols,
        "rows": rows,
        "cellMm": cell_mm,
        "ground": {"cols": cols, "cells": cells},
        "ranks": [0, 0, 0],
        "want": bands(cols, rows, cell_mm, cells),
    }


rough = [draw.randrange(0, 900) for _ in range(12 * 9)]
steep = [draw.choice((0, 40_000, 400_000)) for _ in range(9 * 9)]
holes = [None if draw.randrange(12) == 0 else draw.randrange(0, 300) for _ in range(12 * 12)]
wide = [draw.randrange(0, 35_000) for _ in range(10 * 10)]
cases = [
    # Inside: 8 x 10 cm = 80, squared 6,400, between 3,136 and 7,056. At the edge half of it.
    case("a slope of 1 in 10 to the east", 8, 5, 1000, lambda x, y: 1000 + 10 * x),
    case("a slope of exactly 45 degrees belongs to the band above", 6, 6, 1000, lambda x, y: 100 * y),
    case("one centimetre less over four cells does not", 6, 6, 1000, lambda x, y: 100 * y - y // 4),
    case("level ground", 4, 4, 1000, lambda x, y: 5000),
    case("rough ground", 12, 9, 1000, lambda x, y: rough[y * 12 + x]),
    case("rises far beyond the last edge", 9, 9, 1000, lambda x, y: steep[y * 9 + x]),
    case("unknown heights", 12, 12, 2000, lambda x, y: holes[y * 12 + x]),
    case("cells of 64 m, whose rises are divided", 10, 10, 64_000, lambda x, y: wide[y * 10 + x]),
    case("cells of an odd size", 10, 10, 1237, lambda x, y: wide[y * 10 + x] // 40),
    case("a single cell", 1, 1, 1000, lambda x, y: 700),
]
assert cases[0]["want"][8:16] == [1] + [2] * 6 + [1]
assert cases[1]["want"][6:30] == [14] * 24
print(json.dumps({"cases": cases}))
