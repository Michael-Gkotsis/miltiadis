"""Checks a printed map that the application saved: is the PDF true to its scale, and in the right place?

It shares no code with the application. It reads the lines of the page from the PDF, and works out with PROJ
where a line that was brought in as GeoJSON belongs. How to run it: README.md beside this file.
"""

import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

import numpy as np
from pyproj import CRS, Proj, Transformer

MM_PER_POINT = 25.4 / 72
NUMBER = r"-?[\d.]+"
# The grids by the name of their system, and the transformation to WGS 84 that Greece uses.
GRIDS = {"ed50": (lambda zone: 23000 + zone, "EPSG:1133"), "tm87": (lambda _: 2100, "EPSG:1272")}


def matrix_of(text):
    """The matrix of an SVG `transform`."""
    whole = np.eye(3)
    for kind, inner in re.findall(r"(matrix|translate|scale)\(([^)]*)\)", text or ""):
        v = [float(x) for x in re.split(r"[ ,]+", inner.strip())]
        one = np.eye(3)
        if kind == "matrix":
            one[:2] = [[v[0], v[2], v[4]], [v[1], v[3], v[5]]]
        elif kind == "translate":
            one[:2, 2] = [v[0], v[1] if len(v) > 1 else 0]
        else:
            one[0, 0], one[1, 1] = v[0], v[-1]
        whole = whole @ one
    return whole


def strokes_of(pdf, page):
    """Every line that page `page` draws, as points in millimetres from its left upper corner."""
    pages = ["-f", page, "-l", page]
    svg = subprocess.check_output(["pdftocairo", "-svg", *pages, pdf, "-"], stderr=subprocess.DEVNULL)
    found = []

    def walk(node, above):
        here = above @ matrix_of(node.get("transform"))
        if node.tag.endswith("path") and node.get("stroke") not in (None, "none"):
            points = re.findall(rf"[ML]\s*({NUMBER})[ ,]+({NUMBER})", node.get("d"))
            if points:
                flat = np.c_[np.array(points, dtype=float), np.ones(len(points))]
                found.append((here @ flat.T).T[:, :2] * MM_PER_POINT)
        if not node.tag.endswith(("defs", "clipPath", "mask")):
            for child in node:
                walk(child, here)

    walk(ET.fromstring(svg), np.eye(3))
    return found


def on_grid(lon, lat, system, zone):
    if system == "wgs84":
        return Proj(CRS.from_epsg(32600 + zone))(lon, lat)
    code, shift = GRIDS[system]
    other_lat, other_lon = Transformer.from_pipeline(shift).transform(lat, lon, direction="INVERSE")[:2]
    return Proj(CRS.from_epsg(code(zone)))(other_lon, other_lat)


def positions(strokes, axis):
    """Where the grid lines stand that keep one value of `axis` across the whole map."""
    along = 1 - axis
    lines = [s for s in strokes if len(s) == 2 and abs(s[0, axis] - s[1, axis]) < 1e-3]
    longest = max(abs(s[0, along] - s[1, along]) for s in lines)
    return np.unique(
        [round(s[0, axis], 3) for s in lines if abs(s[0, along] - s[1, along]) > 0.98 * longest]
    )


def off_grid(lines, values, places, sign, step, per_mm):
    """How far, in metres, each place is from where the grid line nearest to it says it is."""
    nearest = lines[np.abs(places[:, None] - lines).argmin(axis=1)]
    beside = sign * (places - nearest) * per_mm
    # A grid line has a whole number of steps; a place far off would show as most of a step.
    return np.round((values - beside) / step) * step + beside - values


def main(pdf, geojson, system, zone, page="1"):
    lon, lat = np.array(json.load(open(geojson))["features"][0]["geometry"]["coordinates"]).T
    east, north = on_grid(lon, lat, system, int(zone))
    strokes = strokes_of(pdf, page)
    drawn = [s for s in strokes if len(s) == len(lon)]
    assert drawn, "the line of the GeoJSON file is not on this page as a whole"
    line = drawn[-1]
    pages = ["-f", page, "-l", page]
    words = subprocess.check_output(["pdftotext", "-layout", *pages, pdf, "-"], text=True)
    scale = int(re.sub(r"\D", "", re.search(r"1:([\d\u00a0 ]+)", words).group(1)))
    per_mm = scale / 1000

    # The frame of the map is a rectangle, so every long line is one of the grid.
    x, y = positions(strokes, 0), positions(strokes, 1)
    step = round(np.median(np.diff(x)) * per_mm / 1000) * 1000
    gaps = np.r_[np.diff(x), np.diff(y)]
    print(f"{pdf}: 1:{scale}, {len(x)} and {len(y)} grid lines, one each {step} m")
    print(f"  between grid lines: {gaps.min():.3f} to {gaps.max():.3f} mm, right is {step / per_mm:.3f}")

    off = np.hypot(
        off_grid(x, east, line[:, 0], 1, step, per_mm),
        off_grid(y, north, line[:, 1], -1, step, per_mm),
    )
    typical = np.sqrt((off**2).mean())
    print(f"  {len(off)} places: typical {typical / per_mm:.3f} mm ({typical:.1f} m) off,", end=" ")
    print(f"worst {off.max() / per_mm:.3f} mm ({off.max():.1f} m)")
    paper = np.hypot(*np.diff(line, axis=0).T).sum() * per_mm
    grid = np.hypot(np.diff(east), np.diff(north)).sum()
    print(f"  length of the line: {paper:.1f} m on paper, {grid:.1f} m in the grid")

    # The scale bar is a row of boxes 1.6 mm high; the ruler is the one line of about 100 mm in the foot.
    boxes = [s for s in strokes if len(s) in (4, 5) and abs(np.ptp(s[:, 1]) - 1.6) < 0.05]
    bar = max(b[:, 0].max() for b in boxes) - min(b[:, 0].min() for b in boxes)
    widest = max(np.ptp(b[:, 0]) for b in boxes)
    print(f"  scale bar: {bar:.3f} mm = {bar * per_mm:.1f} m; its longest box {widest * per_mm:.1f} m")
    foot = max(s[:, 1].max() for s in boxes)
    ruler = [np.ptp(s[:, 0]) for s in strokes if len(s) == 2 and s[0, 1] > foot]
    print(f"  line to check with a ruler: {max(r for r in ruler if r < 110):.3f} mm")


if __name__ == "__main__":
    main(*sys.argv[1:])
