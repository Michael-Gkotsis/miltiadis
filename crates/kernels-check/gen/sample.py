#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/sample.json: known answers for heights at points and along a line.

The rules are written here a third time from the text of M2 plan 4.13, with exact fractions. Nothing is
shared with the Rust kernel or its TypeScript twin.

Usage: python3 crates/kernels-check/gen/sample.py > crates/kernels-check/vectors/sample.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import math
import random
from fractions import Fraction

draw = random.Random(20261230)
NO_GROUND, NO_OBJECT = 1, 2


def sample(case, x, y):
    """[ground, object, flags, rank] at a point, in millimetres."""
    cols, rows, cell = case["cols"], case["rows"], case["cellMm"]

    def value(layer, col, row):
        return case[layer]["cells"][row * cols + col]

    def sides(at, count):
        """The cells beside a coordinate with their weights, those without weight left out."""
        place = Fraction(at, cell) - Fraction(1, 2)
        first = math.floor(place)
        pairs = [(first, 1 - (place - first)), (first + 1, place - first)]
        return [(min(max(n, 0), count - 1), weight) for n, weight in pairs if weight > 0]

    ground = Fraction(0)
    for col, across in sides(x, cols):
        for row, up in sides(y, rows):
            height = value("ground", col, row)
            ground = None if ground is None or height is None else ground + 10 * height * across * up
    col, row = min(x // cell, cols - 1), min(y // cell, rows - 1)
    above = 0 if case["surface"] is None else value("surface", col, row)
    trees = 0 if case["surface"] is None or case["canopy"] is None else value("canopy", col, row)
    is_known = None not in (value("ground", col, row), above, trees)
    layers = [name for name in ("ground", "surface", "canopy") if case[name] is not None]
    return [
        0 if ground is None else math.floor(ground + Fraction(1, 2)),
        250 * above if is_known and trees == 0 else 0,
        (NO_GROUND if ground is None else 0) + (0 if is_known else NO_OBJECT),
        max(case["ranks"][("ground", "surface", "canopy").index(name)] for name in layers),
    ]


def case(name, cols, rows, cell, ground, surface=None, canopy=None, points=(), line=None, count=2):
    def layer(cells):
        return None if cells is None else {"cols": cols, "cells": cells}

    made = {
        "name": name,
        "cols": cols,
        "rows": rows,
        "cellMm": cell,
        "ground": layer(ground),
        "surface": layer(surface),
        "canopy": layer(canopy),
        "ranks": [3, 5, 4],
        "points": [list(point) for point in points],
        "line": line,
        "count": count,
    }
    made["want"] = [sample(made, *point) for point in points]
    ends = [] if line is None else [(line[0], line[1]), (line[2], line[3])]
    at = lambda i, k: ends[0][k] + (ends[1][k] - ends[0][k]) * i // (count - 1)
    made["wantLine"] = [sample(made, at(i, 0), at(i, 1)) for i in range(count)] if ends else []
    return made


def anywhere(cols, rows, cell, count):
    inside = [(draw.randrange(cols * cell + 1), draw.randrange(rows * cell + 1)) for _ in range(count)]
    corners = [(x, y) for x in (0, cols * cell) for y in (0, rows * cell)]
    centres = [((2 * c + 1) * cell // 2, (2 * r + 1) * cell // 2) for c, r in ((0, 0), (cols // 2, rows // 2))]
    return inside + corners + centres


def cells(cols, rows, most, holes=0):
    draws = [None if holes and draw.randrange(holes) == 0 else draw.randrange(most) for _ in range(cols * rows)]
    return draws


tilted = [10_000 + 10 * x for _ in range(4) for x in range(24)]
cases = [
    # 1 in 10: from the centre of the first cell on, every station is 100 mm a metre higher.
    case("a line along a slope of 1 in 10", 24, 4, 1000, tilted, line=[500, 1700, 23_500, 1700], count=47),
    case("the same line backwards", 24, 4, 1000, tilted, line=[23_500, 1700, 500, 1700], count=47),
    case(
        "rough ground with things on it and trees",
        *(9, 7, 1000, cells(9, 7, 35_000), [draw.choice((0, 0, 8, 40)) for _ in range(63)]),
        canopy=[draw.choice((0, 0, 1)) for _ in range(63)],
        points=anywhere(9, 7, 1000, 40),
        line=[8999, 6500, 3, 77],
        count=60,
    ),
    case(
        "holes in every layer",
        *(9, 7, 2500, cells(9, 7, 900, 9), cells(9, 7, 30, 9), cells(9, 7, 2, 9)),
        points=anywhere(9, 7, 2500, 60),
        line=[0, 0, 22_500, 17_500],
        count=33,
    ),
    case("cells of an odd size", 6, 6, 1237, cells(6, 6, 35_000), points=anywhere(6, 6, 1237, 30)),
    case("cells of 1,024 m", 5, 5, 1_024_000, cells(5, 5, 35_000), points=anywhere(5, 5, 1_024_000, 30)),
    case("a single cell", 1, 1, 1000, [4321], points=[(0, 0), (500, 500), (1000, 999)]),
    case("a line of no length", 4, 4, 1000, cells(4, 4, 900), line=[1300, 2700, 1300, 2700], count=2),
]
assert cases[0]["wantLine"][:3] == [[100_000, 0, 0, 3], [100_050, 0, 0, 3], [100_100, 0, 0, 3]]
print(json.dumps({"cases": cases}))
