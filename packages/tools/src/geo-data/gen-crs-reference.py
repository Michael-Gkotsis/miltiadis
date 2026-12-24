#!/usr/bin/env python3
"""Writes the reference file of the ED50 and Greek Grid coordinates of `@miltiadis/domain` from PROJ.

Usage: python3 packages/tools/src/geo-data/gen-crs-reference.py <folder of GeoConvert> packages/domain/fixtures/geo

The procedure is in gen-geo-reference.md beside this file. The parameters of the transformations and of the
projections are read from the EPSG registry inside PROJ, not written here. No check runs this script.
"""
import random
import subprocess
import sys
from pathlib import Path

import pyproj
from pyproj import CRS
from pyproj.crs import CoordinateOperation
from pyproj.database import get_database_metadata

SEED = 20261228
COMMAND = 'packages/tools/src/geo-data/gen-crs-reference.py (procedure: gen-geo-reference.md)'
PROJ = f'PROJ {pyproj.proj_version_str} (pyproj {pyproj.__version__}, EPSG {get_database_metadata("EPSG.VERSION")})'


def e8(value):
    """A number of degrees with 8 decimals, 1.1 mm, as text."""
    return f'{value:.8f}'


def pipeline(transformation, crs):
    """WGS 84 longitude and latitude to the coordinates of a projected system, by one named transformation."""
    shift = CoordinateOperation.from_epsg(transformation)
    if shift.method_name != 'Geocentric translations (geog2D domain)':
        raise SystemExit(f'EPSG:{transformation} is {shift.method_name}')
    x, y, z = (p.value for p in shift.params)
    system = CRS.from_epsg(crs)
    ball = system.ellipsoid
    ellps = f'+a={ball.semi_major_metre} +rf={ball.inverse_flattening}'
    lat0, lon0, scale, east, north = (p.value for p in system.coordinate_operation.params)
    # PROJ writes EPSG's own pipeline in this way: the height is put aside (push, pop), so it counts as 0.
    return pyproj.Transformer.from_pipeline(
        '+proj=pipeline +step +proj=unitconvert +xy_in=deg +xy_out=rad +step +proj=push +v_3 '
        f'+step +proj=cart +ellps=WGS84 +step +proj=helmert +x={-x} +y={-y} +z={-z} '
        f'+step +inv +proj=cart {ellps} +step +proj=pop +v_3 '
        f'+step +proj=tmerc +lat_0={lat0} +lon_0={lon0} +k={scale} +x_0={east} +y_0={north} {ellps}')


def there_and_back(system, lat, lon):
    """Easting and northing to 0.01 mm, and the position that PROJ finds for the written numbers."""
    east, north = (f'{value:.5f}' for value in system.transform(float(lon), float(lat)))
    back_lon, back_lat = system.transform(float(east), float(north), direction='INVERSE')
    return f'{east},{north},{back_lat:.11f},{back_lon:.11f}'


def main():
    convert, folder = Path(sys.argv[1]) / 'GeoConvert', Path(sys.argv[2])
    ed50 = {zone: pipeline(1133, 23000 + zone) for zone in (34, 35)}
    greek = pipeline(1272, 2100)
    utm34 = pyproj.Proj(CRS.from_epsg(23034))
    rng = random.Random(SEED)
    # Named points of M1 plan 10.7, the corners of the country, the edge of the zones and random points.
    points = [(37.9715, 23.7267), (38.4, 24.05), (34.8, 24.12), (36.15, 29.6), (41.7, 26.6), (39.6, 19.4)]
    points += [(35 + i, 23.9993 + j * 0.0001) for i in range(7) for j in range(9)]
    points += [(rng.uniform(34.1, 41.9), rng.uniform(19.1, 29.8)) for _ in range(400)]
    rows, utm = [], []
    for lat, lon in ((e8(a), e8(b)) for a, b in points):
        # The zone follows from the longitude on ED50: the metres of zone 34, back to degrees of ED50.
        lon_ed50, _ = utm34(*ed50[34].transform(float(lon), float(lat)), inverse=True)
        zone = 34 if lon_ed50 < 24 else 35
        east_north = there_and_back(ed50[zone], lat, lon)
        rows.append((lat, lon, zone, east_north, there_and_back(greek, lat, lon)))
        utm.append(' '.join([f'{zone}n', *east_north.split(',')[:2]]))
    done = subprocess.run([str(convert), '-m', '-p', '0'], input='\n'.join(utm) + '\n', capture_output=True, text=True, check=True)
    names = done.stdout.split()
    if len(names) != len(rows) or 'ERROR' in done.stdout:
        raise SystemExit(done.stdout[:300])
    version = subprocess.run([str(convert), '--version'], capture_output=True, text=True, check=True).stdout.split()[-1]
    head = [
        f'ED50 and Greek Grid coordinates of WGS 84 positions. Written by {COMMAND}.',
        f'All coordinates: {PROJ}. ED50 by EPSG:1133 (stated accuracy 10 m) into EPSG:23034 or EPSG:23035;',
        'GGRS87 by EPSG:1272 (stated accuracy 1 m) into EPSG:2100. The positions back are those of the written metres.',
        f'Reference: the letters and digits that GeoConvert of GeographicLib {version} gives the ED50 metres (-m -p 0). It',
        'takes them for WGS 84 metres, so it proves the letters of the squares and the digits, not that ED50 maps use them.',
        'latitude, longitude (degrees, WGS 84), zone on ED50, easting, northing (m), latitude, longitude back (degrees, WGS 84),',
        'reference, Greek Grid easting, northing (m), latitude, longitude back (degrees, WGS 84)',
    ]
    lines = [f'# {line}' for line in head]
    lines += [f'{lat},{lon},{zone},{ed},{name},{gr}' for (lat, lon, zone, ed, gr), name in zip(rows, names)]
    path = folder / 'crs-reference.v1.csv'
    path.write_text('\n'.join(lines) + '\n', encoding='ascii', newline='\n')
    print(path, len(rows), 'rows', path.stat().st_size, 'bytes')


main()
