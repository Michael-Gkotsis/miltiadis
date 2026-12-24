#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/viewshed-r2.json: known answers for windows and viewsheds by rays.

The rules are written here a third time from the text of M2 plan 4.7, 4.9 and 4.10, cell by cell and with
exact fractions: for each cell the one ray that owns it is walked from the observer. Nothing is shared with
the Rust kernels or their TypeScript twins.

Usage: python3 crates/kernels-check/gen/viewshed-r2.py > crates/kernels-check/vectors/viewshed-r2.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import math
import random
from fractions import Fraction

draw = random.Random(20261227)
RADIUS_MM = 6_378_137_000
NO_HEIGHT = -(2**31)
UNKNOWN, LOWEST, HIGHEST, NOT_COMPUTED = -32768, -32767, 32766, 32767
# East and north of a step along and across, by octant from the east against the clock.
OCTANTS = [((1, 0), (0, 1)), ((0, 1), (1, 0)), ((0, 1), (-1, 0)), ((-1, 0), (0, 1)),
           ((-1, 0), (0, -1)), ((0, -1), (-1, 0)), ((0, -1), (1, 0)), ((1, 0), (0, -1))]


def layer_at(layer, col, row):
    if "cells" in layer:
        return layer["cells"][row * layer["cols"] + col]
    value = layer["fill"]
    for west, south, east, north, other in layer["spots"]:
        if west <= col <= east and south <= row <= north:
            value = other
    return value


def drop_mm(case, col, row):
    if not case["curved"]:
        return 0
    square = ((col - case["observer"][0]) ** 2 + (row - case["observer"][1]) ** 2) * case["cellMm"] ** 2
    return math.floor(Fraction(6 * square, 7 * 2 * RADIUS_MM) + Fraction(1, 2))


def heights(case, col, row):
    """What blocks, the ground under it and the object between them, for one cell of the window."""
    cm = layer_at(case["ground"], col, row)
    above = 0 if case["surface"] is None else layer_at(case["surface"], col, row)
    trees = 0 if case["surface"] is None or case["canopy"] is None else layer_at(case["canopy"], col, row)
    is_known = cm is not None and above is not None and trees is not None
    thing = above if is_known and trees == 0 else 0
    lowered = drop_mm(case, col, row)
    blocking = 10 * cm + 250 * thing - lowered if is_known else None
    if case["mean"] is None:
        return blocking, 10 * cm - lowered if is_known else None, thing
    mean = layer_at(case["mean"], col, row)
    return blocking, None if mean is None else 10 * mean - lowered, thing


def bearing(x, y):
    return math.degrees(math.atan2(x, y)) % 360


def is_inside(case, x, y):
    """Clockwise from the left limit to the right one, by angles; no cell of a case lies on a limit."""
    if case["limits"] is None or (x, y) == (0, 0):
        return True
    left, right = bearing(*case["limits"][0]), bearing(*case["limits"][1])
    return (bearing(x, y) - left) % 360 <= (right - left) % 360


def answer(case, cells, octant, k, j):
    """The texel of the cell `k` along and `j` across in its octant."""
    radius = case["radius"]
    (ax, ay), (bx, by) = OCTANTS[octant]
    west, south, cols, rows = case["window"]
    rank = max(case["ranks"][i] for i, key in enumerate(("ground", "surface", "canopy")) if case[key] is not None)
    x0, y0 = case["observer"]
    place = lambda along, side: (x0 + along * ax + side * bx, y0 + along * ay + side * by)
    is_in = lambda at: west <= at[0] < west + cols and south <= at[1] < south + rows
    observer, target = cells[x0, y0][1], cells[place(k, j)][1]
    blocked_at = cells[place(k, j)][0]
    # The ground of a cell is known only with what stands on it, unless it comes from a layer of its own.
    if observer is None or target is None or (case["mean"] is None and blocked_at is None):
        return UNKNOWN & 0xFFFF
    eye = observer + case["eyeMm"]
    ray = math.floor(Fraction(j * radius, k) + Fraction(1, 2))
    steepest = None
    for step in range(1, k):
        exact = Fraction(ray * step, radius)
        low, part = math.floor(exact), exact - math.floor(exact)
        near = cells[place(step, low)][0]
        far = cells[place(step, low + 1)][0] if part > 0 and is_in(place(step, low + 1)) else near
        if near is None or far is None:
            return UNKNOWN & 0xFFFF
        height = max(near, far) if case["mean"] is not None else near * (1 - part) + far * part
        slope = (height - eye) / step
        if steepest is None or slope > steepest[0]:
            steepest = (slope, step)
    if steepest is None:
        return (LOWEST & 0xFFFF) | rank << 24
    required = math.ceil((eye + steepest[0] * k - target) / 10)
    crit = min(255, (steepest[1] * (65536 // k) * 255 + 65535) >> 16)
    # A height that is cut to the limits leaves its share of the gap to `crit`.
    kept = min(max(required, LOWEST), HIGHEST)
    if kept != required:
        crit = min(255, math.ceil(Fraction(crit * required, kept)))
    return (kept & 0xFFFF) | crit << 16 | rank << 24


def octant_of(x, y):
    """The octant of a cell; an axis belongs to the even one beside it, a diagonal to the odd one."""
    for octant, ((ax, ay), (bx, by)) in enumerate(OCTANTS):
        k, j = x * ax + y * ay, x * bx + y * by
        if (0 <= j < k) if octant % 2 == 0 else (0 < j <= k):
            return octant, k, j
    raise ValueError((x, y))


def view(case):
    west, south, cols, rows = case["window"]
    x0, y0 = case["observer"]
    at = [(col, row) for row in range(south, south + rows) for col in range(west, west + cols)]
    cells = {cell: heights(case, *cell) for cell in at}
    texels, answered = [], 0
    for col, row in at:
        x, y = col - x0, row - y0
        square = x * x + y * y
        if not case["inner"] ** 2 <= square <= case["radius"] ** 2 or not is_inside(case, x, y):
            texels.append(NOT_COMPUTED)
            continue
        answered += 1
        if square == 0:
            known = cells[x0, y0][1] is not None and (case["mean"] is not None or cells[x0, y0][0] is not None)
            rank = max(case["ranks"][i] for i, key in enumerate(("ground", "surface", "canopy")) if case[key] is not None)
            texels.append((LOWEST & 0xFFFF) | rank << 24 if known else UNKNOWN & 0xFFFF)
            continue
        texels.append(answer(case, cells, *octant_of(x, y)))
    return {
        "blocking": [NO_HEIGHT if cells[c][0] is None else cells[c][0] for c in at],
        "under": [cells[c][2] if case["mean"] is None else NO_HEIGHT if cells[c][1] is None else cells[c][1] for c in at],
        "texels": texels,
        "cells": answered,
    }


def case(name, size, observer, radius, ground, surface=None, canopy=None, mean=None, eye=2000, inner=0, limits=None, curved=False, cell_mm=1000, ranks=(0, 0, 0)):
    cols, rows = size
    west, south = max(0, observer[0] - radius), max(0, observer[1] - radius)
    east, north = min(cols, observer[0] + radius + 1), min(rows, observer[1] + radius + 1)
    made = {
        "name": name, "cols": cols, "rows": rows, "cellMm": cell_mm, "curved": curved, "ranks": list(ranks),
        "ground": ground, "surface": surface, "canopy": canopy, "mean": mean,
        "observer": list(observer), "eyeMm": eye, "radius": radius, "inner": inner, "limits": limits,
        "window": [west, south, east - west, north - south],
    }
    made["want"] = view(made)
    return made


def plane(value, *spots):
    return {"fill": value, "spots": [list(spot) for spot in spots]}


def rough(cols, rows, least, most, holes=0.0):
    return {"cols": cols, "cells": [None if draw.random() < holes else draw.randint(least, most) for _ in range(cols * rows)]}


low, high = rough(23, 23, -300, 200), None
high = {"cols": 23, "cells": [cm + draw.randint(0, 300) for cm in low["cells"]]}
cases = [
    case("flat", (17, 17), (8, 8), 8, plane(5000)),
    case("a wall east of the observer", (25, 25), (12, 12), 12, plane(5000, (17, 0, 17, 24, 6000))),
    case("rough ground", (23, 23), (11, 11), 11, rough(23, 23, -300, 500), ranks=(3, 9, 9)),
    case("rough ground with holes", (23, 23), (11, 11), 11, rough(23, 23, 0, 400, 0.03)),
    case("no height at the observer", (7, 7), (3, 3), 3, plane(5000, (3, 3, 3, 3, None))),
    case("the south-west corner of the frame", (19, 16), (2, 1), 14, rough(19, 16, 0, 900)),
    case("things that stand, one of them unknown", (21, 21), (10, 10), 10, rough(21, 21, 0, 60), surface=plane(0, (13, 8, 14, 12, 24), (4, 4, 5, 5, 40), (7, 14, 7, 14, None)), ranks=(1, 5, 9)),
    case("trees that are looked through", (21, 21), (10, 10), 10, rough(21, 21, 0, 60), surface=plane(0, (13, 8, 14, 12, 24), (4, 4, 5, 5, 40)), canopy=plane(0, (13, 8, 14, 12, 24)), ranks=(1, 5, 7)),
    case("the curved earth, 300 m cells", (31, 31), (14, 16), 15, rough(31, 31, 0, 3000), curved=True, cell_mm=300_000),
    case("a part clockwise from north-east to south", (21, 21), (10, 10), 10, rough(21, 21, 0, 300), limits=[[101, 100], [1, -1000]]),
    case("all but a part in the west", (21, 21), (10, 10), 10, rough(21, 21, 0, 300), limits=[[-1000, 301], [-1000, -299]]),
    case("a ring of a coarser window", (23, 23), (11, 11), 11, high, mean=low, inner=6, curved=True, cell_mm=64_000),
    case("a ring with things that stand", (23, 23), (11, 11), 11, high, surface=rough(23, 23, 0, 20), mean=low, inner=5, ranks=(2, 4, 0)),
    case("higher than a texel can say", (9, 9), (4, 4), 4, plane(0, (5, 0, 5, 8, 900000), (3, 0, 3, 8, -30000)), eye=0),
]
print(json.dumps({"kind": "kat-viewshed-r2", "schemaVersion": 1, "cases": cases}))
