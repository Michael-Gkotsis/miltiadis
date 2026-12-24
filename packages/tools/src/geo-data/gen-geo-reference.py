#!/usr/bin/env python3
"""Writes the reference files of `@miltiadis/domain` geodesy from PROJ, GeographicLib and GEOTRANS.

Usage: python3 packages/tools/src/geo-data/gen-geo-reference.py <folder of GeoConvert> packages/domain/fixtures/geo

The procedure, the format and the choice of rows are in gen-geo-reference.md beside this file. The same
versions of the tools give the same bytes. No check runs this script.
"""
import random
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

import geographiclib
import mgrs
import pyproj
from geographiclib.geodesic import Geodesic

SEED = 20261223
COMMAND = 'packages/tools/src/geo-data/gen-geo-reference.py (procedure: gen-geo-reference.md)'
PROJ = f'PROJ {pyproj.proj_version_str} (pyproj {pyproj.__version__})'
GEOTRANS = 'the GEOTRANS code of the Python package mgrs 1.7.1'


def run(tool, flags, lines):
    """The answers of a GeographicLib tool, one for each input line."""
    done = subprocess.run([str(tool), *flags], input='\n'.join(lines) + '\n', capture_output=True, text=True, check=True)
    answers = done.stdout.splitlines()
    if len(answers) != len(lines) or any(a.startswith('ERROR') for a in answers):
        raise SystemExit(f'{tool} {flags}: {done.stdout[:300]}')
    return answers


def e8(value):
    """A number of degrees with 8 decimals, 1.1 mm, as text."""
    text = f'{value:.8f}'
    return '0.00000000' if float(text) == 0 else text


def zone_of(lat, lon):
    """The strip of 6 degrees, without the exceptions: it only names a zone near the point."""
    return int((lon + 180) // 6) % 60 + 1


def write(path, head, rows):
    """Writes the file: comment lines, then the rows, each line ended by a line feed."""
    lines = [f'# {line}' for line in head] + rows
    path.write_text('\n'.join(lines) + '\n', encoding='ascii', newline='\n')
    print(path, len(rows), 'rows', path.stat().st_size, 'bytes')


def utm_rows(project, rng):
    points = []
    for i in range(17):
        for j in range(23):
            points += [(34 + i / 2, 19 + j / 2, zone) for zone in (34, 35) if abs(19 + j / 2 - (zone * 6 - 183)) <= 6]
    for _ in range(1800):
        lat, lon = rng.uniform(34, 42), rng.uniform(19, 30)
        points.append((lat, lon, zone_of(lat, lon)))
    for _ in range(2600):
        zone = rng.randint(1, 60)
        lon = zone * 6 - 183 + rng.uniform(-6, 6)
        points.append((rng.uniform(-80, 84), (lon + 180) % 360 - 180, zone))
    by_zone = defaultdict(list)
    for index, (lat, lon, zone) in enumerate(points):
        by_zone[zone].append((index, e8(lat), e8(lon)))
    rows = [''] * len(points)
    for zone, members in by_zone.items():
        lines = [f'{lat} {lon}' for _, lat, lon in members]
        answers = run(project, ['-l', str(zone * 6 - 183), '-k', '0.9996', '-p', '6'], lines)
        for (index, lat, lon), answer in zip(members, answers):
            south = float(lat) < 0
            proj = pyproj.Proj(proj='utm', zone=zone, ellps='WGS84', south=south)
            east, north = proj(float(lon), float(lat))
            east2, north2, convergence, scale = answer.split()
            north2 = float(north2) + (1e7 if south else 0)
            if max(abs(east - float(east2) - 5e5), abs(north - north2)) > 2e-6:
                raise SystemExit(f'PROJ and GeographicLib differ at {lat} {lon} zone {zone}')
            rows[index] = f'{lat},{lon},{zone},{east:.5f},{north:.5f},{convergence},{scale}'
    return rows


def mgrs_points(rng):
    # The random points come first: the test counts the differences of GEOTRANS among these 20,000 apart.
    points = []
    for _ in range(12000):
        points.append((rng.uniform(34, 42), rng.uniform(19, 30)))
    for _ in range(8000):
        points.append((rng.uniform(-80, 84), rng.uniform(-180, 180)))
    step = 1e-8
    # Both sides of every zone and band edge, and of the edges of Norway and Svalbard.
    for zone in range(60):
        for lat in (rng.uniform(-70, 55), rng.uniform(0, 55)):
            points += [(lat, zone * 6 - 180 + side * step) for side in (-1, 0, 1) if zone or side >= 0]
    for band in range(20):
        for _ in range(4):
            lon = rng.uniform(-180, 180)
            points += [(band * 8 - 80 + side * step, lon) for side in (-1, 0, 1) if band or side >= 0]
    for lat in (56, 60, 64 - step, 64):
        points += [(lat, lon + side * step) for lon in (0, 3, 6, 12) for side in (-1, 0, 1)]
    for lat in (72 - step, 72, 78, 84 - step):
        points += [(lat, lon + side * step) for lon in (0, 6, 9, 12, 18, 21, 24, 30, 33, 36, 42) for side in (-1, 0, 1)]
    # The corners of 100 km squares, within about 2 mm on each side.
    for _ in range(300):
        zone, south = rng.randint(1, 60), rng.random() < 0.3
        proj = pyproj.Proj(proj='utm', zone=zone, ellps='WGS84', south=south)
        east, north = rng.randint(3, 7) * 1e5, rng.randint(15, 95) * 1e5 if south else rng.randint(1, 60) * 1e5
        lon, lat = proj(east, north, inverse=True)
        points += [(lat + rng.randint(-2, 2) * step, lon + rng.randint(-2, 2) * step) for _ in range(3)]
    return [(e8(lat), e8(lon)) for lat, lon in points if -80 <= lat < 84]


def mgrs_rows(convert, rng):
    points = mgrs_points(rng)
    names = run(convert, ['-m', '-p', '0'], [f'{lat} {lon}' for lat, lon in points])
    geotrans = mgrs.MGRS()
    rows, different = [], 0
    for (lat, lon), name in zip(points, names):
        other = geotrans.toMGRS(float(lat), float(lon), MGRSPrecision=5)
        different += other != name
        rows.append(f'{lat},{lon},{name},{"" if other == name else other}')
    print('GEOTRANS differs in', different, 'rows')
    return rows


def geodesic_rows(rng):
    wgs84 = Geodesic.WGS84
    rows = []
    for i in range(2000):
        lat, lon = (rng.uniform(34, 42), rng.uniform(19, 30)) if i % 2 else (rng.uniform(-85, 85), rng.uniform(-180, 180))
        # Lengths from 10 m to 200 km, evenly over their logarithm.
        end = wgs84.Direct(lat, lon, rng.uniform(0, 360), 10 ** rng.uniform(1, 5.3))
        a, b = (e8(lat), e8(lon)), (e8(end['lat2']), e8(end['lon2']))
        line = wgs84.Inverse(*map(float, (*a, *b)))
        rows.append(f'inverse,{",".join(a)},{",".join(b)},{line["s12"]:.6f},{line["azi1"] % 360:.9f},{line["azi2"] % 360:.9f}')
    for _ in range(500):
        lat, lon = e8(rng.uniform(-85, 85)), e8(rng.uniform(-180, 180))
        units, metres = rng.getrandbits(32), round(10 ** rng.uniform(1, 5.3), 3)
        end = wgs84.Direct(float(lat), float(lon), units * 360 / 2**32, metres)
        rows.append(f'direct,{lat},{lon},{units},{metres},{end["lat2"]:.11f},{(end["lon2"] + 180) % 360 - 180:.11f}')
    for i in range(100):
        # Corners in order around a centre, 100 m to 12 km away from it.
        lat, lon, corners = rng.uniform(34, 42), rng.uniform(19, 30), rng.randint(3, 12)
        reach = 10 ** rng.uniform(2.5, 4.08)
        polygon, vertices = wgs84.Polygon(), []
        for k in range(corners):
            p = wgs84.Direct(lat, lon, 360 * (k + rng.uniform(0, 0.8)) / corners, reach * rng.uniform(0.3, 1))
            vertices += [e8(p['lat2']), e8(p['lon2'])]
            polygon.AddPoint(float(vertices[-2]), float(vertices[-1]))
        _, perimeter, area = polygon.Compute(True, True)
        rows.append(f'polygon,{area:.4f},{perimeter:.6f},{",".join(vertices)}')
    return rows


def main():
    convert, folder = Path(sys.argv[1]) / 'GeoConvert', Path(sys.argv[2])
    folder.mkdir(parents=True, exist_ok=True)
    version = subprocess.run([str(convert), '--version'], capture_output=True, text=True, check=True).stdout.split()[-1]
    write(folder / 'utm-reference.v1.csv', [
        f'UTM coordinates on WGS 84. Written by {COMMAND}.',
        f'Easting and northing: {PROJ}, +proj=utm +zone=<zone> +ellps=WGS84 [+south].',
        f'Convergence and scale: TransverseMercatorProj of GeographicLib {version}, -l <central meridian> -k 0.9996 -p 6.',
        'The zone is not always the true one. South of the equator the false northing is 10,000,000 m.',
        'latitude (degrees), longitude (degrees), zone, easting (m), northing (m), convergence (degrees), scale',
    ], utm_rows(convert.with_name('TransverseMercatorProj'), random.Random(SEED)))
    write(folder / 'mgrs-reference.v1.csv', [
        f'MGRS references at 1 m. Written by {COMMAND}.',
        f'Reference: GeoConvert of GeographicLib {version}, -m -p 0.',
        f'Last column: {GEOTRANS}, only where it says something else.',
        'latitude (degrees), longitude (degrees), reference, reference of GEOTRANS if different',
    ], mgrs_rows(convert, random.Random(SEED + 1)))
    write(folder / 'geodesic-reference.v1.csv', [
        f'Geodesics and polygons on WGS 84. Written by {COMMAND}.',
        f'All values: the Python package geographiclib {".".join(map(str, geographiclib.__version_info__))} (Karney 2013).',
        'inverse, latitude 1, longitude 1, latitude 2, longitude 2 (degrees), distance (m), bearing at 1, bearing at 2 (degrees)',
        'direct, latitude 1, longitude 1 (degrees), bearing at 1 (2^-32 turns), distance (m), latitude 2, longitude 2 (degrees)',
        'polygon, area (m^2), perimeter (m), latitude and longitude of each corner (degrees)',
    ], geodesic_rows(random.Random(SEED + 2)))


main()
