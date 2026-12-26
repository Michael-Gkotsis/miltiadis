"""Checks a picture of the map that the application saved: do places, grid and scale stand where they should?

It shares no code with the application. The places of the drawings come from the GeoJSON file of the same
project, positions and lengths from PROJ. How to run it: README.md beside this file.
"""

import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

import numpy as np
from pyproj import Geod, Transformer

SVG = "{http://www.w3.org/2000/svg}"
GEOD = Geod(ellps="WGS84")


def places_of(path):
    """The points of the lines, in the order in which they were drawn. An area may go round the other way."""
    found = {}
    for feature in json.load(open(path, encoding="utf-8"))["features"]:
        drawing = feature["properties"].get("md", {})
        points = drawing.get("points")
        if points and drawing["kind"] == "line":
            found[str(drawing["id"])] = [
                (points[i + 1] / 1e8, points[i] / 1e8) for i in range(0, len(points), 2)
            ]
    return found


def fitted(world, dots):
    """The turn, size and shift that bring `world` onto `dots`, by least squares."""
    middle, centre = world.mean(axis=0), dots.mean(axis=0)
    a = (world - middle) @ np.array([1, 1j])
    b = (dots - centre) @ np.array([1, 1j])
    # North is up on the ground and down in a picture.
    factor = np.vdot(a.conj(), b) / np.vdot(a, a).real
    to_dots = lambda xy: (((xy - middle) @ np.array([1, 1j])).conj() * factor) + centre @ np.array([1, 1j])
    to_world = lambda z: ((z - centre @ np.array([1, 1j])) / factor).conj() + middle @ np.array([1, 1j])
    return to_dots, to_world


def group(root, name):
    return next(each for each in root.iter(SVG + "g") if each.get("id") == name)


def main(svg_path, geojson_path, png_path=None):
    root = ET.parse(svg_path).getroot()
    lonlat = places_of(geojson_path)
    corners = {}
    for path in group(root, "map-measure-solid").iter(SVG + "path"):
        numbers = [float(n) for n in re.findall(r"-?[\d.]+", path.get("d"))]
        corners[path.get("data-thing")] = list(zip(numbers[0::2], numbers[1::2]))
    # A curve, and a line that leaves the picture, have other points than were drawn.
    names = [name for name in corners if len(corners[name]) == len(lonlat.get(name, []))]
    assert names, "no drawing with all its points in the picture"
    places = np.array([p for name in names for p in lonlat[name]])
    dots = np.array([p for name in names for p in corners[name]])

    mercator = Transformer.from_crs(4326, 3857, always_xy=True)
    world = np.column_stack(mercator.transform(places[:, 0], places[:, 1]))
    to_dots, to_world = fitted(world, dots)
    off = np.abs(to_dots(world) - dots @ np.array([1, 1j]))
    print(f"{len(dots)} points of drawings: worst {off.max():.3f} CSS pixels off")

    def ground(z):
        w = np.atleast_1d(to_world(np.asarray(z)))
        return mercator.transform(w.real, w.imag, direction="INVERSE")

    lon, _ = ground(dots[0] @ np.array([1, 1j]))
    zone = int((lon[0] + 180) // 6) + 1
    utm = Transformer.from_crs(4326, 32600 + zone, always_xy=True)
    width, height = map(float, root.get("viewBox").split()[2:])
    metres_per_dot = GEOD.line_length(*ground([complex(width / 2 - 50, height / 2), complex(width / 2 + 50, height / 2)])) / 100

    lines = []
    errors = []
    for path in group(root, "map-mgrs-grid-line").iter(SVG + "path"):
        numbers = [float(n) for n in re.findall(r"-?[\d.]+", path.get("d"))]
        spots = np.array(numbers[0::2]) + 1j * np.array(numbers[1::2])
        inside = (abs(spots.real - width / 2) < width) & (abs(spots.imag - height / 2) < height)
        if inside.sum() < 2:
            continue
        east, north = utm.transform(*ground(spots[inside]))
        is_easting = np.ptp(east) < np.ptp(north)
        values = np.asarray(east if is_easting else north)
        lines.append((spots, is_easting, values.mean()))
    steps = sorted({round(value) for _, is_easting, value in lines if is_easting})
    spacing = min(10 ** round(np.log10(b - a)) for a, b in zip(steps, steps[1:]) if b - a > 1)
    for spots, is_easting, value in lines:
        errors.append(abs(value - round(value / spacing) * spacing))
    print(f"{len(lines)} grid lines every {spacing} m: worst {max(errors):.1f} m = {max(errors) / metres_per_dot:.3f} CSS pixels off")

    wrong = checked = 0
    for each in group(root, "map-mgrs-grid-label").iter(SVG + "g"):
        moved = re.match(r"translate\(([-\d.]+) ([-\d.]+)\)", each.get("transform", ""))
        words = "".join(each.itertext())
        if not moved or not words.isdigit():
            continue
        at = complex(float(moved[1]), float(moved[2]))
        east, north = (v[0] for v in utm.transform(*ground(at)))
        rests = [abs(v - round(v / spacing) * spacing) for v in (east, north)]
        value = (east, north)[int(np.argmin(rests))]
        # The digit of the spacing within its 100 km square.
        digit = str(round(value / spacing) * spacing % 100_000 // spacing).zfill(len(words))
        checked += 1
        wrong += digit != words
    print(f"{checked} values of grid lines: {wrong} wrong")

    marks = group(root, "marks")
    scale = float(re.match(r"scale\(([\d.]+)\)", marks.get("transform"))[1])
    bar = [float(p.split(",")[0]) * scale for p in marks.find(SVG + "polyline").get("points").split()]
    words = next(t for t in marks.iter(SVG + "text") if re.fullmatch(r"[\d.,]+ k?m", "".join(t.itertext())))
    number, unit = "".join(words.itertext()).split()
    said = float(number.replace(",", "")) * (1000 if unit == "km" else 1)
    # As a planner uses it: laid across the middle of the picture.
    half = (max(bar) - min(bar)) / 2
    middle = complex(width / 2, height / 2)
    real = GEOD.line_length(*ground([middle - half, middle + half]))
    print(f"scale bar says {said:.0f} m, is {real:.0f} m: {100 * (real / said - 1):+.2f} %")

    arrow = marks.find(SVG + "polygon").get("points").split()
    (tip_x, tip_y), (tail_x, tail_y) = ([float(v) for v in arrow[i].split(",")] for i in (0, 2))
    shown = np.degrees(np.arctan2(tip_x - tail_x, tail_y - tip_y))
    lon, lat = ground([middle])
    up = to_dots(np.column_stack(mercator.transform(lon, np.asarray(lat) + 0.01)))[0] - middle
    print(f"north arrow {shown - np.degrees(np.arctan2(up.real, -up.imag)):+.2f} degrees off true north")

    if png_path:
        against_png(png_path, lines, width)


def against_png(path, lines, width):
    """Whether the grid lines of a clear picture with the same view lie where those of the SVG do."""
    size = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
        capture_output=True, text=True, check=True,
    ).stdout.strip().split(",")
    w, h = map(int, size)
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
        capture_output=True, check=True,
    ).stdout
    alpha = np.frombuffer(raw, np.uint8).reshape(h, w, 4)[:, :, 3].astype(float)
    ratio = w / width
    reach = 5
    found = []
    for spots, is_easting, _ in lines:
        z = spots * ratio
        along, across = (z.imag, z.real) if is_easting else (z.real, z.imag)
        order = np.argsort(along)
        for at in range(100, (h if is_easting else w) - 100, 37):
            expected = np.interp(at + 0.5, along[order], across[order], left=-1, right=-1)
            centre = int(expected)
            if not 60 < centre < (w if is_easting else h) - 90:
                continue
            cut = (alpha[at] if is_easting else alpha[:, at])[centre - reach : centre + reach + 1]
            # Only where nothing else is drawn: a thin, faint line alone.
            if cut.max() > 180 or cut.max() < 40 or cut[[0, 1, -2, -1]].max() > 2:
                continue
            middle = (cut * (np.arange(centre - reach, centre + reach + 1) + 0.5)).sum() / cut.sum()
            found.append(abs(middle - expected))
    found = np.array(found)
    print(f"PNG: {len(found)} places on grid lines, typical {np.sqrt((found**2).mean()):.3f}, worst {found.max():.3f} dots off")


if __name__ == "__main__":
    main(*sys.argv[1:])
