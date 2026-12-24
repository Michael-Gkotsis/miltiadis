#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/viewshed-r3.json: known answers for viewsheds with a sight line to every
cell, and for the classes of their texels.

The rules are written here a third time, cell by cell and with exact fractions, from the text of M2 plan 4.3
to 4.8. Nothing is shared with the Rust kernels or their TypeScript twins.

Usage: python3 crates/kernels-check/gen/viewshed-r3.py > crates/kernels-check/vectors/viewshed-r3.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import math
import random
from fractions import Fraction

draw = random.Random(20261228)
RADIUS_MM = 6_378_137_000
UNKNOWN, LOWEST, HIGHEST, NOT_COMPUTED = -32768, -32767, 32766, 32767
SEEN, MARGINAL_SEEN, MARGINAL_HIDDEN, HIDDEN, NOT_KNOWN = 1, 2, 3, 4, 15
LAYERS = ("ground", "surface", "canopy")
MARGINS = [100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 0]


def layer_at(layer, col, row):
    if "cells" in layer:
        return layer["cells"][row * layer["cols"] + col]
    value = layer["fill"]
    for west, south, east, north, other in layer["spots"]:
        if west <= col <= east and south <= row <= north:
            value = other
    return value


def heights(case, col, row):
    """What blocks and the ground under it; both unknown when a part is."""
    parts = [0 if case[name] is None else layer_at(case[name], col, row) for name in LAYERS]
    if None in parts:
        return None, None
    ground, above, trees = parts
    return 10 * ground + (250 * above if trees == 0 else 0), 10 * ground


def bearing(x, y):
    return math.degrees(math.atan2(x, y)) % 360


def is_asked(case, x, y):
    if not case["inner"] ** 2 <= x * x + y * y <= case["radius"] ** 2:
        return False
    if case["limits"] is None or (x, y) == (0, 0):
        return True
    left, right = bearing(*case["limits"][0]), bearing(*case["limits"][1])
    return (bearing(x, y) - left) % 360 <= (right - left) % 360


def class_for(is_seen, is_marginal):
    if is_marginal:
        return MARGINAL_SEEN if is_seen else MARGINAL_HIDDEN
    return SEEN if is_seen else HIDDEN


def bulge_mm(case, x, y, k, n):
    if not case["curved"]:
        return 0
    drop_um = math.floor(Fraction(6 * (x * x + y * y) * case["cellMm"] ** 2 * 1000, 7 * 2 * RADIUS_MM))
    return math.floor(Fraction(drop_um * k * (n - k), 1000 * n * n) + Fraction(1, 2))


def answer(case, x, y):
    """The texel of the cell `x` east and `y` north of the observer, and the samples taken; -1 for no line."""
    x0, y0 = case["observer"]
    unknown = (UNKNOWN & 0xFFFF) | (0 if case["targetMm"] is None else NOT_KNOWN << 28)
    of = lambda number: 0 if case["targetMm"] is None else number << 28
    rank = max(case["ranks"][i] for i, name in enumerate(LAYERS) if case[name] is not None)
    n = max(abs(x), abs(y))
    ground, there = heights(case, x0, y0)[1], heights(case, x0 + x, y0 + y)[1]
    if ground is None or there is None:
        return unknown, 0 if n > 1 else -1
    if n < 2:
        return (LOWEST & 0xFFFF) | rank << 24 | of(SEEN), -1
    eye, top = ground + case["eyeMm"], there + (case["targetMm"] or 0)
    samples = []
    for k in range(1, n):
        # One of the two is whole: the line crosses the grid lines of its longer axis.
        east, north = Fraction(x * k, n), Fraction(y * k, n)
        height = Fraction(0)
        for col, weight_x in ((math.floor(east), 1 - east % 1), (math.floor(east) + 1, east % 1)):
            for row, weight_y in ((math.floor(north), 1 - north % 1), (math.floor(north) + 1, north % 1)):
                if weight_x * weight_y == 0:
                    continue
                here = heights(case, x0 + col, y0 + row)[0]
                if here is None:
                    return unknown, k
                height += here * weight_x * weight_y
        samples.append((k, height + bulge_mm(case, x, y, k, n)))
    steepest = max((z - eye) / k for k, z in samples)
    step = min(k for k, z in samples if (z - eye) / k == steepest)
    required = math.ceil(Fraction(eye + math.ceil(steepest * n) - there, 10))
    crit = min(255, (step * (65536 // n) * 255 + 65535) >> 16)
    # A height that is cut to the limits leaves its share of the gap to `crit`.
    kept = min(max(required, LOWEST), HIGHEST)
    if kept != required:
        crit = min(255, math.ceil(Fraction(crit * required, kept)))
    least = min(eye + Fraction((top - eye) * k, n) - z for k, z in samples)
    is_marginal = rank != 15 and abs(math.floor(least)) <= case["margins"][rank]
    texel = (kept & 0xFFFF) | crit << 16 | rank << 24
    return texel | of(class_for(least >= 0, is_marginal)), n - 1


def class_of(texel, target_mm, margins):
    """From the texel alone: the gap at the critical sample is that part of what the target has to spare."""
    required, crit, rank = (texel & 0xFFFF ^ 0x8000) - 0x8000, texel >> 16 & 255, texel >> 24 & 15
    if required in (NOT_COMPUTED, UNKNOWN):
        return 0 if required == NOT_COMPUTED else NOT_KNOWN
    if (required, crit) == (LOWEST, 0):
        return SEEN
    spare = target_mm - 10 * required
    gap = math.floor(Fraction(spare * crit, 255))
    return class_for(spare >= 0, rank != 15 and abs(gap) <= margins[rank])


def case(name, size, observer, radius, ground, surface=None, canopy=None, eye=2000, target=None, inner=0, limits=None, curved=False, cell_mm=1000, ranks=(0, 0, 0), then=(0, 1500, 6000)):
    cols, rows = size
    west, south = max(0, observer[0] - radius), max(0, observer[1] - radius)
    east, north = min(cols, observer[0] + radius + 1), min(rows, observer[1] + radius + 1)
    made = {
        "name": name, "cols": cols, "rows": rows, "cellMm": cell_mm, "curved": curved, "ranks": list(ranks),
        "ground": ground, "surface": surface, "canopy": canopy, "mean": None,
        "observer": list(observer), "eyeMm": eye, "radius": radius, "inner": inner, "limits": limits,
        "window": [west, south, east - west, north - south], "targetMm": target, "margins": MARGINS,
    }
    texels, rays, steps = [], 0, 0
    for row in range(south, north):
        for col in range(west, east):
            x, y = col - observer[0], row - observer[1]
            if not is_asked(made, x, y):
                texels.append(NOT_COMPUTED)
                continue
            texel, taken = answer(made, x, y)
            texels.append(texel)
            rays, steps = rays + (taken >= 0), steps + max(taken, 0)
    made["want"] = {"texels": texels, "rays": rays, "steps": steps}
    made["classes"] = [
        {"targetMm": mm, "want": [class_of(texel, mm, MARGINS) for texel in texels]} for mm in then
    ]
    return made


def plane(value, *spots):
    return {"fill": value, "spots": [list(spot) for spot in spots]}


def rough(cols, rows, least, most, holes=0.0):
    return {"cols": cols, "cells": [None if draw.random() < holes else draw.randint(least, most) for _ in range(cols * rows)]}


cases = [
    case("a wall east of the observer", (25, 25), (12, 12), 12, plane(5000, (17, 0, 17, 24, 5300)), target=1700),
    case("rough ground", (23, 23), (11, 11), 11, rough(23, 23, -300, 500), target=2500, ranks=(5, 9, 9)),
    case("rough ground with holes, no classes", (23, 23), (11, 11), 11, rough(23, 23, 0, 400, 0.03)),
    case("no height at the observer", (7, 7), (3, 3), 3, plane(5000, (3, 3, 3, 3, None)), target=0),
    case("the south-west corner of the frame", (19, 16), (2, 1), 14, rough(19, 16, 0, 900), target=0),
    case("things that stand, one of them unknown", (21, 21), (10, 10), 10, rough(21, 21, 0, 60), surface=plane(0, (13, 8, 14, 12, 24), (4, 4, 5, 5, 40), (7, 14, 7, 14, None)), target=1700, ranks=(1, 5, 9)),
    case("trees that are looked through", (21, 21), (10, 10), 10, rough(21, 21, 0, 60), surface=plane(0, (13, 8, 14, 12, 24), (4, 4, 5, 5, 40)), canopy=plane(0, (13, 8, 14, 12, 24)), target=1700, ranks=(1, 5, 7)),
    case("the curved earth, 300 m cells", (31, 31), (14, 16), 15, rough(31, 31, 0, 3000), curved=True, cell_mm=300_000, target=8000, ranks=(9, 0, 0)),
    case("a part of a ring", (21, 21), (10, 10), 10, rough(21, 21, 0, 300), limits=[[101, 100], [1, -1000]], inner=4, target=900),
    case("a source without a stated error", (13, 13), (6, 6), 6, rough(13, 13, 0, 300), target=900, ranks=(15, 0, 0)),
    case("higher than a texel can say", (9, 9), (4, 4), 4, plane(0, (5, 0, 5, 8, 900000), (3, 0, 3, 8, -30000)), eye=0, target=1_000_000, then=(0, 1_000_000)),
]
print(json.dumps({"kind": "kat-viewshed-r3", "schemaVersion": 1, "cases": cases}))
