"""Holds the answers of `pnpm tools accuracy:answers` against programs and files that share no code with
the application (M2 plan, T65). `README.md` beside this file says how to run it and what it needs.

Heights, profiles, slopes, sight lines and viewsheds are worked out again from the original height file, in
floating point and without the pack; coordinates, lengths, bearings and areas come from PROJ and GeographicLib.
"""
import json
import subprocess
import sys

import numpy as np
from geographiclib.geodesic import Geodesic
from pyproj import CRS, Proj, Transformer

EARTH_M = 6_378_137.0
BENT = 6 / 7
SLOPE_EDGES = [35, 70, 105, 141, 176, 231, 287, 364, 445, 532, 625, 727, 839, 1000, 1732]


class Heights:
    """An original height file, read between its cells by straight lines; NaN where it has no height."""

    def __init__(self, path, work):
        info = json.loads(subprocess.check_output(["gdalinfo", "-json", path]))
        crs = CRS.from_wkt(info["coordinateSystem"]["wkt"])
        # A file in metres, such as a drone survey, is read at its own places and not turned into degrees.
        self.project = Proj(crs) if crs.is_projected else lambda lon, lat: (np.asarray(lon), np.asarray(lat))
        nothing = info["bands"][0].get("noDataValue")
        self.west, self.dx, _, self.north, _, self.dy = info["geoTransform"]
        size = info["size"]
        subprocess.check_call(["gdal_translate", "-q", "-of", "ENVI", "-ot", "Float32", path, work])
        self.cells = np.memmap(work, "<f4", "r", shape=(size[1], size[0]))
        if nothing is not None:
            self.cells = np.where(self.cells == nothing, np.nan, self.cells)

    def at(self, lat, lon):
        east, north = self.project(np.asarray(lon), np.asarray(lat))
        x = (np.asarray(east) - self.west) / self.dx - 0.5
        y = (np.asarray(north) - self.north) / self.dy - 0.5
        i, j = np.floor(y).astype(int), np.floor(x).astype(int)
        rows, cols = self.cells.shape
        is_off = (i < 0) | (j < 0) | (i > rows - 2) | (j > cols - 2)
        i, j = np.where(is_off, 0, i), np.where(is_off, 0, j)
        fy, fx = y - i, x - j
        c = self.cells
        top = c[i, j] * (1 - fx) + c[i, j + 1] * fx
        found = (top * (1 - fy) + (c[i + 1, j] * (1 - fx) + c[i + 1, j + 1] * fx) * fy).astype(float)
        return np.where(is_off, np.nan, found)


def said(name, off, unit, digits=2):
    off = np.abs(np.asarray(off, float))
    off = off[np.isfinite(off)]
    if len(off) == 0:
        return
    rms = np.sqrt((off**2).mean())
    p95, most = np.percentile(off, 95), off.max()
    print(f"{name:<44}{len(off):>7}  {rms:>9.{digits}f}  {p95:>9.{digits}f}  {most:>9.{digits}f} {unit}")


def geometry(d, zone):
    geod = Geodesic.WGS84
    points = d["points"]
    lat, lon = (np.array([p[k] for p in points]) for k in ("latDeg", "lonDeg"))
    for name, key, epsg, shift in (
        ("UTM coordinates", "utm", 32600 + zone, None),
        ("ED50 coordinates", "ed50", 23000 + zone, "EPSG:1133"),
        ("Greek Grid coordinates", "greek", 2100, "EPSG:1272"),
    ):
        if points[0][key] is None:
            continue
        if shift is None:
            x, y = Proj(CRS.from_epsg(epsg))(lon, lat)
        else:
            step = Transformer.from_pipeline(shift).transform(lat, lon, direction="INVERSE")
            x, y = Proj(CRS.from_epsg(epsg))(step[1], step[0])
        ours = np.array([p[key] for p in points])
        said(name, np.hypot(ours[:, 0] - x, ours[:, 1] - y) * 1000, "mm")
    legs = d["legs"]
    ref = [geod.Inverse(l["a"]["latDeg"], l["a"]["lonDeg"], l["b"]["latDeg"], l["b"]["lonDeg"]) for l in legs]
    said("Lengths of legs, up to 30 km", [(l["distanceM"] - r["s12"]) * 1000 for l, r in zip(legs, ref)], "mm")
    around = lambda deg: (deg + 180) % 360 - 180
    said("True bearings", [around(l["trueMils"] * 360 / 6400 - r["azi1"]) for l, r in zip(legs, ref)], "deg", 3)
    grid = Proj(CRS.from_epsg(32600 + zone))
    off = []
    for l in legs:
        (ax, ay), (bx, by) = (grid(l[k]["lonDeg"], l[k]["latDeg"]) for k in "ab")
        off.append(around(l["gridMils"] * 360 / 6400 - np.degrees(np.arctan2(bx - ax, by - ay))))
    said("Grid bearings", off, "deg", 3)
    area, round_ = [], []
    for a in d["areas"]:
        polygon = geod.Polygon()
        for c in a["corners"]:
            polygon.AddPoint(c["latDeg"], c["lonDeg"])
        _, perimeter, size = polygon.Compute(False, True)
        area.append((a["measures"]["areaM2"] / abs(size) - 1) * 1e6)
        round_.append((a["measures"]["perimeterM"] - perimeter) * 1000)
    said("Areas, up to 10 km wide", area, "millionths", 3)
    said("Their outlines", round_, "mm")


def sight_gaps(ground, cover, a, b, eye, target, cell):
    """The least gap between each line and what stands on the way, in metres. Both ends stand on the
    `ground`, `cover` is the ground with what is on it, and the cells at both ends do not count. NaN where
    a height on the way is missing."""
    long = np.hypot(b[0] - a[0], b[1] - a[1])
    count = int(np.ceil(long.max() / (cell / 2)))
    part = (np.arange(1, count) / count)[:, None]
    e = ground(a[0], a[1])
    far = ground(b[0], b[1])
    h = cover(a[0] + part * (b[0] - a[0]), a[1] + part * (b[1] - a[1]))
    bulge = BENT * part * (1 - part) * long**2 / (2 * EARTH_M)
    line = (e + eye) + part * (far + target - e - eye)
    gap = line - h - bulge
    ends = (part * long < 0.75 * cell) | ((1 - part) * long < 0.75 * cell)
    return np.where(ends, np.inf, gap).min(0)


def main(answers, dem, work, surface=None):
    d = json.load(open(answers))
    frame, cell = d["frame"], d["cellMm"] / 1000
    grid = Proj(CRS.from_epsg(32600 + frame["utmZone"]))
    heights = Heights(dem, work)
    covered = heights if surface is None else Heights(surface, work + ".surface")

    def reader(of):
        def at(x, y):
            lon, lat = grid(np.asarray(x) + frame["originEastingM"], np.asarray(y) + frame["originNorthingM"], inverse=True)
            return of.at(lat, lon)

        return at

    ground, cover = reader(heights), reader(covered)

    metres = lambda places: np.array([[p["xMm"], p["yMm"]] for p in places]).T / 1000
    print(f"{'':<44}{'checks':>7}  {'typical':>9}  {'95 % in':>9}  {'worst':>9}")
    geometry(d, frame["utmZone"])

    places = [p for p in d["heights"] if p["mm"] is not None]
    ours = np.array([p["mm"] for p in places]) / 1000
    said("Heights at places", ours - heights.at([p["latDeg"] for p in places], [p["lonDeg"] for p in places]), "m")

    off, up, stated, geodesic = [], [], [], []
    for l in d["lines"]:
        (ax, ay), (bx, by) = metres([l["a"], l["b"]]).T
        part = np.linspace(0, 1, len(l["groundMm"]))
        mine = np.array([np.nan if h is None else h for h in l["groundMm"]], float) / 1000
        ref = ground(ax + part * (bx - ax), ay + part * (by - ay))
        known = np.isfinite(mine)
        off.extend((mine - ref)[known])
        rise = lambda h: np.clip(np.diff(h), 0, None).sum()
        if known.all() and np.isfinite(ref).all() and rise(ref) > 20:
            up.append((rise(mine) / rise(ref) - 1) * 100)
        (alon, blon), (alat, blat) = grid(
            [ax + frame["originEastingM"], bx + frame["originEastingM"]],
            [ay + frame["originNorthingM"], by + frame["originNorthingM"]], inverse=True)
        geodesic.append((l["lengthMm"] / 1000 / Geodesic.WGS84.Inverse(alat, alon, blat, blon)["s12"] - 1) * 100)
    said("Heights along profiles", off, "m")
    said("Metres climbed along them", up, "%")
    said("Lengths on the grid, against the ground", geodesic, "%", 3)

    slopes = [s for s in d["slopes"] if s["band"] is not None and s["band"] < 255]
    x, y = metres(slopes)
    at = lambda i, j: ground(x + i * cell, y + j * cell)
    east = (at(1, 1) + 2 * at(1, 0) + at(1, -1) - at(-1, 1) - 2 * at(-1, 0) - at(-1, -1)) / (8 * cell)
    north = (at(1, 1) + 2 * at(0, 1) + at(-1, 1) - at(1, -1) - 2 * at(0, -1) - at(-1, -1)) / (8 * cell)
    ref = np.hypot(east, north) * 1000
    bands = np.array([s["band"] for s in slopes])
    edges = np.array([0, *SLOPE_EDGES, 1e9])
    outside = np.maximum(edges[bands] - ref, ref - edges[bands + 1]).clip(0)
    said("Slopes, outside the band that is shown", np.degrees(np.arctan(ref / 1000)) - np.degrees(np.arctan(np.clip(ref, edges[bands], edges[bands + 1]) / 1000)), "deg")
    print(f"  the same band: {np.mean(outside == 0):.1%}, one beside it or the same: "
          f"{np.mean(np.abs(np.searchsorted(SLOPE_EDGES, ref, 'right') - bands) <= 1):.1%}")

    eye, target, margin = d["observerHeightMm"] / 1000, d["targetHeightMm"] / 1000, d["errorMm"] / 2000
    sights = [s for s in d["sights"] if s["class"] != "unknown" and s["lengthMm"] > 3000 * cell]
    a, b = metres([s["from"] for s in sights]), metres([s["to"] for s in sights])
    ref = np.concatenate([sight_gaps(ground, cover, a[:, i:i + 200], b[:, i:i + 200], eye, target, cell) for i in range(0, len(sights), 200)])
    names = np.array([s["class"] for s in sights])
    shown, line, look = [], [], []
    for s in (s for s in d["sights"] if s["shown"] is not None and s["lengthMm"] > 0):
        (ax, ay), (bx, by) = metres([s["from"], s["to"]]).T
        block, ray = (np.array(s["shown"][k], float) / 1000 for k in ("blockMm", "lineMm"))
        if block.min() < -1e6:
            continue
        part, long = np.linspace(0, 1, len(block)), s["lengthMm"] / 1000
        shown.extend(block - cover(ax + part * (bx - ax), ay + part * (by - ay)))
        # Both ends stand on the ground, also where something is drawn over it.
        e, t = ray[0], ray[-1]
        # A straight line in space, with the bent light of the air, over a sphere.
        line.extend(ray - (e + part * (t - e) - BENT * part * (1 - part) * long**2 / (2 * EARTH_M)))
        look.append(s["dropMm"] / 1000 - BENT * long**2 / (2 * EARTH_M))
    said("Heights shown along sight lines", shown, "m")
    said("Height of the sight line itself", line, "m", 3)
    said("How much lower the far end looks", look, "m", 3)
    said("Sight lines: least gap to the ground", np.array([s["minClearMm"] for s in sights]) / 1000 - ref, "m")
    agree("Sight lines", np.isin(names, ["visible"]), np.isin(names, ["hidden"]), ref)

    seen, hidden, gaps = [], [], []
    for v in d["views"]:
        reach = 0.998 * v["radiusMm"]
        cells = [c for c in v["cells"] if np.hypot(c["xMm"] - v["observer"]["xMm"], c["yMm"] - v["observer"]["yMm"]) < reach]
        b = metres(cells)
        far = np.array([np.int16(c["word"] & 0xFFFF) if c["word"] & 0xFFFF < 0x8000 else (c["word"] & 0xFFFF) - 65536 for c in cells])
        eye_at = (np.floor(metres([v["observer"]]) / cell) + 0.5) * cell
        ok = (np.hypot(*(b - eye_at)) > 3 * cell) & (np.abs(far) < 32766)
        if not ok.any():
            continue  # The place that is seen from has no height.
        gaps.append(sight_gaps(ground, cover, np.repeat(eye_at, ok.sum(), 1), b[:, ok], eye, target, cell))
        seen.append(far[ok] / 100 <= target)
        hidden.append(far[ok] / 100 > target)
    agree("Cells of viewsheds", np.concatenate(seen), np.concatenate(hidden), np.concatenate(gaps), margin)


def agree(name, seen, hidden, gap, margin=0.0):
    known = np.isfinite(gap)
    seen, hidden, gap = seen[known], hidden[known], gap[known]
    print(f"{name}: said seen {seen.sum()}, of them really {np.mean(gap[seen] >= 0):.2%}; "
          f"said hidden {hidden.sum()}, of them really {np.mean(gap[hidden] < 0):.2%}")
    wrong = (seen & (gap < 0)) | (hidden & (gap >= 0))
    if wrong.any():
        print(f"  the wrong ones miss by {np.median(np.abs(gap[wrong])):.2f} m in the middle, {np.abs(gap[wrong]).max():.2f} m at most")


if __name__ == "__main__":
    main(*sys.argv[1:])
