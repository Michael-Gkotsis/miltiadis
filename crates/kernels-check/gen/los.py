#!/usr/bin/env python3
"""Writes crates/kernels-check/vectors/los.json: known answers for sight lines between two cells.

The rules are written here a third time, with exact fractions and without carrying anything from step to
step, from the text of M2 plan 4.3 to 4.6; nothing is shared with the Rust kernel or its TypeScript twin.

Usage: python3 crates/kernels-check/gen/los.py > crates/kernels-check/vectors/los.json
Then format the file with Prettier and bring tests/fixtures.lock.json up to date.
"""
import json
import math
import random
from fractions import Fraction

draw = random.Random(20261226)
VISIBLE, MARGINAL, UNKNOWN, STOPPED, NOT_STATED = 1, 2, 4, 8, 16
# (6/7) d^2 / 2R with R = 6,378,137 m.
RADIUS_MM = 6_378_137_000
NO_HEIGHT = -(2**31)


def layer_at(layer, col, row):
    """A layer is one value, with rectangles of others over it, or cells row by row."""
    if "cells" in layer:
        return layer["cells"][row * layer["cols"] + col]
    value = layer["fill"]
    for west, south, east, north, other in layer.get("spots", []):
        if west <= col <= east and south <= row <= north:
            value = other
    return value


def ground_mm(case, col, row):
    cm = layer_at(case["ground"], col, row)
    return None if cm is None else 10 * cm


def blocking_mm(case, col, row):
    ground = ground_mm(case, col, row)
    if ground is None or case["surface"] is None:
        return ground
    above = layer_at(case["surface"], col, row)
    trees = 0 if case["canopy"] is None else layer_at(case["canopy"], col, row)
    if above is None or trees is None:
        return None
    return ground + 250 * above if trees == 0 else ground


def bulge_mm(case, dx, dy, k, n):
    if not case["curved"]:
        return 0
    square = (dx * dx + dy * dy) * case["cellMm"] ** 2
    drop_um = math.floor(Fraction(6 * square * 1000, 7 * 2 * RADIUS_MM))
    return math.floor(Fraction(drop_um * k * (n - k), 1000 * n * n) + Fraction(1, 2))


def sample(case, a, b, k, n):
    """Height of what blocks where the ray crosses line k of its longer axis, with the earth's bulge."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    x, y = a[0] + Fraction(dx * k, n), a[1] + Fraction(dy * k, n)
    # The cell towards B and the one before it along the shorter axis.
    along_x = abs(dx) >= abs(dy)
    exact = y if along_x else x
    low, part = math.floor(exact), exact - math.floor(exact)
    total = Fraction(0)
    for cell, weight in ((low, 1 - part), (low + 1, part)):
        if weight == 0:
            continue
        height = blocking_mm(case, int(x), cell) if along_x else blocking_mm(case, cell, int(y))
        if height is None:
            return None
        total += height * weight
    return total + bulge_mm(case, dx, dy, k, n)


def seen(eye, top, ground, gaps, n, rank, margins, stopped):
    """`gaps` holds (step from the eye, height) of every sample that was taken, nearest first."""
    line = lambda k: eye + Fraction((top - eye) * k, n)
    clear = [(line(k) - z, k) for k, z in gaps]
    least = min(gap for gap, _ in clear)
    required = max(eye + math.ceil(Fraction((z - eye) * n, k)) for k, z in gaps) - ground
    flags = VISIBLE if least >= 0 else 0
    if rank == 15:
        flags |= NOT_STATED
    elif abs(math.floor(least)) <= margins[rank]:
        flags |= MARGINAL
    if stopped:
        flags |= STOPPED
    return [
        math.floor(least),
        required,
        min(k for gap, k in clear if gap == least),
        min((k for gap, k in clear if gap < 0), default=0),
        flags,
        rank,
    ]


def walk(case, pair):
    ax, ay, bx, by, eye_a, tgt_b, eye_b, tgt_a = pair
    n = max(abs(bx - ax), abs(by - ay))
    none = lambda at: [[0, 0, 0, 0, UNKNOWN, 0, at], None if eye_b < 0 else [0, 0, 0, 0, UNKNOWN, 0, at]]
    ground_a, ground_b = ground_mm(case, ax, ay), ground_mm(case, bx, by)
    if ground_a is None or ground_b is None:
        return none(0)
    ends = (ground_a + eye_a, ground_b + tgt_b), (ground_b + eye_b, ground_a + tgt_a)
    widest = max(case["margins"])
    taken, stop = [], None
    for k in range(1, n):
        z = sample(case, (ax, ay), (bx, by), k, n)
        if z is None:
            return none(k)
        taken.append((k, z))
        if case["stopsEarly"]:
            gap_a = ends[0][0] + Fraction((ends[0][1] - ends[0][0]) * k, n) - z
            gap_b = ends[1][0] + Fraction((ends[1][1] - ends[1][0]) * (n - k), n) - z
            state = (min(gap_a, state[0]), min(gap_b, state[1])) if k > 1 else (gap_a, gap_b)
            if state[0] < -widest and (eye_b < 0 or state[1] < -widest):
                stop = k
                break
    steps = n if stop is None else stop
    ranks = [case["ranks"][i] for i, name in enumerate(("ground", "surface", "canopy")) if case[name] is not None]
    rest = (n, max(ranks), case["margins"], stop is not None)
    from_a = seen(*ends[0], ground_b, taken, *rest) + [steps]
    back = sorted((n - k, z) for k, z in taken)
    return [from_a, None if eye_b < 0 else seen(*ends[1], ground_a, back, *rest) + [steps]]


def profile(case, pair):
    """For each step what blocks and the line, whose difference is the gap rounded down."""
    ax, ay, bx, by, eye_a, tgt_b = pair[:6]
    n = max(abs(bx - ax), abs(by - ay))
    ground_a, ground_b = ground_mm(case, ax, ay), ground_mm(case, bx, by)
    has_line = ground_a is not None and ground_b is not None
    out = []
    for k in range(n + 1):
        z = ground_a if k == 0 else ground_b if k == n else sample(case, (ax, ay), (bx, by), k, n)
        if not has_line:
            out += [NO_HEIGHT if z is None else math.floor(z), NO_HEIGHT]
            continue
        line = ground_a + eye_a + Fraction((ground_b + tgt_b - ground_a - eye_a) * k, n)
        shown = math.floor(line)
        out += [NO_HEIGHT if z is None else shown - math.floor(line - z), shown]
    return out


# 1 m margins that differ by rank, the last one unused.
MARGINS = [100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 0]


def case(name, cols, rows, pairs, ground, surface=None, canopy=None, cell_mm=1000, curved=False, stops=False, ranks=(0, 0, 0), margins=MARGINS, has_profile=False):
    made = {
        "name": name, "cols": cols, "rows": rows, "cellMm": cell_mm, "curved": curved, "stopsEarly": stops,
        "margins": margins, "ranks": list(ranks), "ground": ground, "surface": surface, "canopy": canopy,
        "pairs": pairs,
    }
    made["want"] = [walk(made, pair) for pair in pairs]
    made["profile"] = profile(made, pairs[0]) if has_profile else None
    return made


def plane(cm, *spots):
    return {"fill": cm, "spots": [list(spot) for spot in spots]}


def rough(cols, rows, least, most, holes=0.0):
    return {"cols": cols, "cells": [None if draw.random() < holes else draw.randint(least, most) for _ in range(cols * rows)]}


def some_pairs(cols, rows, count, above):
    pairs = []
    while len(pairs) < count:
        a, b = [(draw.randrange(cols), draw.randrange(rows)) for _ in range(2)]
        if max(abs(a[0] - b[0]), abs(a[1] - b[1])) < 2:
            continue
        eye_b = -1 if draw.random() < 0.3 else draw.randint(0, above)
        pairs.append([*a, *b, draw.randint(0, above), draw.randint(0, above), eye_b, draw.randint(0, above)])
    return pairs


# Eye 2 m and target 1 m from both ends, along the row 1 of a frame.
east = lambda n: [[0, 1, n, 1, 2000, 1000, 2000, 1000]]
wall = plane(5000, (500, 0, 500, 2, 6000))
ridge = plane(5000, *[(col, 0, col, 2, 5000 + 40 * (50 - abs(col - 500))) for col in range(451, 550)])
cases = [
    case("flat, without curvature", 1001, 3, east(1000), plane(5000)),
    case("a wall hides the target", 1001, 3, east(1000), wall),
    case("the same wall on the curved earth", 1001, 3, east(1000), wall, curved=True),
    case("the same wall, stopped when hidden for certain", 1001, 3, east(1000), wall, stops=True, margins=[*MARGINS[:14], 500, 0]),
    case("a ridge", 1001, 3, east(1000), ridge),
    case("the ridge on the curved earth", 1001, 3, east(1000), ridge, curved=True),
    case("the horizon at 5 km", 5001, 1, [[0, 0, 5000, 0, 2000, 0, -1, 0]], plane(5000), curved=True),
    case("the horizon at 10 km", 10001, 1, [[0, 0, 10000, 0, 2000, 0, -1, 0]], plane(5000), curved=True),
    case("the horizon at 20 km", 20001, 1, [[0, 0, 20000, 0, 2000, 0, -1, 0]], plane(5000), curved=True),
    case("a hole on the way", 1001, 3, east(1000), plane(5000, (300, 1, 300, 1, None))),
    case("a hole beside the way", 1001, 3, east(1000), plane(5000, (300, 0, 300, 0, None), (300, 2, 300, 2, None))),
    case("no height at the target", 41, 3, [[0, 1, 40, 1, 2000, 1000, 2000, 1000]], plane(5000, (40, 0, 40, 2, None)), has_profile=True),
    case("a hole in a profile", 41, 9, [[1, 1, 40, 8, 2000, 1000, 0, 0]], plane(5000, (20, 0, 20, 8, None)), has_profile=True),
    case("a house, seen over by a higher eye", 41, 3, [[0, 1, 40, 1, 2000, 1000, -1, 0], [0, 1, 40, 1, 9000, 9000, 1000, 1000]], plane(5000), surface=plane(0, (20, 1, 20, 1, 24)), ranks=(1, 4, 0)),
    case("trees that hide", 41, 3, east(40), plane(5000), surface=plane(0, (10, 0, 30, 2, 48)), ranks=(1, 4, 9)),
    case("the same trees, looked through", 41, 3, east(40), plane(5000), surface=plane(0, (10, 0, 30, 2, 48)), canopy=plane(0, (10, 0, 30, 2, 48)), ranks=(1, 4, 9)),
    case("a source without a stated error", 41, 3, east(40), plane(5000), ranks=(15, 0, 0)),
    case("the lowest and the highest land with the highest eyes", 41, 41, [[0, 0, 40, 40, 1000000, 1000000, 1000000, 1000000], [40, 0, 0, 40, 0, 0, 0, 0]], plane(-50000, (20, 0, 40, 40, 900000)), cell_mm=750000 // 2, curved=True),
]
for number, (cols, rows, cell_mm, relief, holes) in enumerate([(24, 18, 1000, 60, 0), (24, 18, 1000, 400, 0), (30, 9, 30000, 9000, 0), (9, 30, 10000, 900, 0.004), (24, 24, 2000, 300, 0)]):
    has_surface = number >= 2
    cases.append(case(
        f"rough ground {number + 1}", cols, rows, some_pairs(cols, rows, 24, 6000), rough(cols, rows, -50, relief),
        surface=rough(cols, rows, 0, 12) if has_surface else None,
        canopy=plane(0, (3, 3, 7, 7, 9)) if number == 4 else None,
        cell_mm=cell_mm, curved=number % 2 == 0, stops=number % 2 == 1, ranks=(number, 2, 3), has_profile=True,
    ))
print(json.dumps({"kind": "kat-los", "schemaVersion": 1, "cases": cases}))
