"""Fetches the inputs of the public sample pack `sample-public-01` (M1 plan 14, task M01-T25).

The procedure that runs this file, the sources, their licences and the hashes of what comes out are in
`sample-public-01.md` beside it. It is not part of the application, of a check or of a build.

    <venv>/bin/python -I packs/sample-public-01.fetch.py out/sample-public-01-inputs

Needs Python 3.13 and pyarrow 26.0.1 in a virtual environment outside the repository. It reads two
public S3 buckets over HTTPS, without an account, and sends nothing but the requests for their objects.

It writes into the folder given:
  the two Copernicus GLO-30 tiles, as published;
  features.geojson, the OpenStreetMap features of the area, from the Overture Maps release;
  objects.json, the Overture objects that rows were taken from, with size and ETag.

What it leaves out: every feature whose source is not OpenStreetMap, every feature with a military class
or tag, rail and ferry segments, and roads under construction or abandoned.

The features depend on the release and on nothing else: the order is fixed, so the same release gives
the same bytes.
"""

import concurrent.futures
import hashlib
import http.client
import io
import json
import math
import os
import struct
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

import pyarrow as pa
import pyarrow.parquet as pq

RELEASE = '2026-12-16.0'
OVERTURE = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com'
DEM = 'https://copernicus-dem-30m.s3.amazonaws.com'
DEM_TILES = {
    'Copernicus_DSM_COG_10_N38_00_E023_00_DEM': 'c289c4a9b2c5c8b5b07e475129134bbb6b64b3ccb86d23eca3428b8e7f5bce28',
    'Copernicus_DSM_COG_10_N38_00_E024_00_DEM': 'bb70e5a17af9a114700b3d642ddd2ca589fb9c7f6b60e512d2225c9339ed0231',
}
# West, south, east, north: the extent of the pack and about 2 km around it.
BOX = (23.92, 38.465, 24.08, 38.595)

TYPES = {
    'land': 'theme=base/type=land',
    'land_use': 'theme=base/type=land_use',
    'water': 'theme=base/type=water',
    'segment': 'theme=transportation/type=segment',
    'building': 'theme=buildings/type=building',
    'division': 'theme=divisions/type=division',
}
COLUMNS = [
    'id', 'geometry', 'bbox', 'sources', 'names', 'subtype', 'class', 'subclass', 'source_tags',
    'elevation', 'road_flags', 'routes', 'is_intermittent',
]


def get(url, headers=None):
    for attempt in range(5):
        try:
            request = urllib.request.Request(url, headers=headers or {})
            with urllib.request.urlopen(request, timeout=120) as answer:
                return answer.read()
        except (OSError, http.client.HTTPException):
            if attempt == 4:
                raise
            time.sleep(2 ** attempt)


def objects(prefix):
    """The objects under a prefix of the Overture bucket: key, size, ETag."""
    s3 = '{http://s3.amazonaws.com/doc/2006-03-01/}'
    listing = get(f'{OVERTURE}/?list-type=2&prefix={urllib.parse.quote(prefix, safe="/=")}')
    root = ET.fromstring(listing)
    if root.find(s3 + 'IsTruncated').text != 'false':
        raise SystemExit(f'{prefix}: more objects than one listing holds')
    return [
        (c.find(s3 + 'Key').text, int(c.find(s3 + 'Size').text), c.find(s3 + 'ETag').text.strip('"'))
        for c in root.findall(s3 + 'Contents')
    ]


class Ranged(io.RawIOBase):
    """An object read by HTTP ranges."""

    def __init__(self, url, size):
        self.url, self.size, self.pos = url, size, 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def seek(self, offset, whence=0):
        self.pos = (0, self.pos, self.size)[whence] + offset
        return self.pos

    def tell(self):
        return self.pos

    def read(self, length=-1):
        if length < 0:
            length = self.size - self.pos
        if length == 0:
            return b''
        data = get(self.url, {'Range': f'bytes={self.pos}-{self.pos + length - 1}'})
        self.pos += len(data)
        return data


def meets(box):
    west, south, east, north = BOX
    return box[0] <= east and box[2] >= west and box[1] <= north and box[3] >= south


def rows_of(entry):
    """The rows of one object whose box meets BOX; row groups are chosen by their statistics."""
    key, size, _ = entry
    file = pq.ParquetFile(pa.PythonFile(Ranged(f'{OVERTURE}/{key}', size), 'r'), pre_buffer=False)
    meta = file.metadata
    first = meta.row_group(0)
    column = {first.column(i).path_in_schema: i for i in range(meta.num_columns)}
    groups = []
    for g in range(meta.num_row_groups):
        low_high = {
            k: meta.row_group(g).column(column['bbox.' + k]).statistics
            for k in ('xmin', 'ymin', 'xmax', 'ymax')
        }
        outer = (low_high['xmin'].min, low_high['ymin'].min, low_high['xmax'].max, low_high['ymax'].max)
        if meets(outer):
            groups.append(g)
    if not groups:
        return []
    wanted = [c for c in COLUMNS if c in file.schema_arrow.names]
    table = file.read_row_groups(groups, columns=wanted, use_threads=False)
    return [
        r for r in table.to_pylist()
        if meets((r['bbox']['xmin'], r['bbox']['ymin'], r['bbox']['xmax'], r['bbox']['ymax']))
    ]


def wkb(data):
    """A WKB geometry, two dimensions, as GeoJSON with 7 decimals (the precision of OpenStreetMap)."""
    at = 0

    def take(fmt):
        nonlocal at
        values = struct.unpack_from(fmt, data, at)
        at += struct.calcsize(fmt)
        return values

    def geometry():
        order = '<' if take('B')[0] == 1 else '>'
        kind = take(order + 'I')[0]

        def count():
            return take(order + 'I')[0]

        def point():
            x, y = take(order + 'dd')
            return [round(x, 7), round(y, 7)]

        def line():
            return [point() for _ in range(count())]

        if kind == 1:
            return {'type': 'Point', 'coordinates': point()}
        if kind == 2:
            return {'type': 'LineString', 'coordinates': line()}
        if kind == 3:
            return {'type': 'Polygon', 'coordinates': [line() for _ in range(count())]}
        names = {4: 'MultiPoint', 5: 'MultiLineString', 6: 'MultiPolygon'}
        if kind in names:
            return {'type': names[kind], 'coordinates': [geometry()['coordinates'] for _ in range(count())]}
        raise SystemExit(f'geometry type {kind} is not expected')

    return geometry()


def from_osm(row):
    whole = [s['dataset'] for s in row['sources'] if s['property'] == '']
    return bool(whole) and all(dataset == 'OpenStreetMap' for dataset in whole)


def is_military(row):
    words = [str(row.get('subtype')), str(row.get('class')), str(row.get('subclass'))]
    for key, value in row.get('source_tags') or []:
        words += [key, value]
    return any('military' in w or w in ('barracks', 'bunker') for w in words)


def pieces(line, flags):
    """A road cut where a flag starts or ends: (coordinates, the flags of that piece)."""
    scale = math.cos(math.radians(line[0][1]))
    along = [0.0]
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        along.append(along[-1] + math.hypot((bx - ax) * scale, by - ay))
    total = along[-1] or 1.0
    spans = [(f['between'] or [0.0, 1.0], f['values']) for f in flags or []]
    cuts = sorted({0.0, 1.0} | {min(1.0, max(0.0, v)) for between, _ in spans for v in between})

    def at(fraction):
        distance = fraction * total
        for i in range(1, len(line)):
            if along[i] >= distance:
                step = along[i] - along[i - 1]
                t = (distance - along[i - 1]) / step if step else 0.0
                return [round(a + (b - a) * t, 7) for a, b in zip(line[i - 1], line[i])]
        return line[-1]

    for start, end in zip(cuts, cuts[1:]):
        inner = [p for p, d in zip(line, along) if start * total < d < end * total]
        values = set()
        for (low, high), names in spans:
            if low <= (start + end) / 2 <= high:
                values.update(names)
        yield [at(start), *inner, at(end)], values


def area(geometry):
    """The area of the outer rings in square degrees: large areas are written, and so drawn, first."""
    polygons = {'Polygon': [geometry['coordinates']], 'MultiPolygon': geometry['coordinates']}
    total = 0.0
    for polygon in polygons.get(geometry['type'], []):
        ring = polygon[0]
        total += abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:]))) / 2
    return total


def latin_name(names):
    """The first other name in Latin letters that carries no language: OpenStreetMap's int_name or
    alt_name, which is where most villages here have their name in Latin letters."""
    for rule in names.get('rules') or []:
        if rule['variant'] != 'alternate' or rule['language'] is not None:
            continue
        letters = [c for c in rule['value'] if c.isalpha()]
        if letters and all(unicodedata.name(c, '').startswith('LATIN') for c in letters):
            return rule['value']
    return None


def features_of(kind, row):
    names = row.get('names') or {}
    common = dict(names.get('common') or [])
    refs = [r['ref'] for r in row.get('routes') or [] if r['ref']]
    geometry = wkb(row['geometry'])
    ends = geometry['type'].removeprefix('Multi')
    properties = {
        'kind': kind,
        'shape': {'Point': 'point', 'LineString': 'line', 'Polygon': 'area'}[ends],
        'subtype': row.get('subtype'),
        'class': row.get('class'),
        'name': names.get('primary'),
        'name_el': common.get('el'),
        'name_en': common.get('en'),
        'name_latin': latin_name(names),
        'ref': ';'.join(dict.fromkeys(refs)) or None,
        'bridge': 0,
        'tunnel': 0,
        'intermittent': 1 if row.get('is_intermittent') else 0,
        'ele': row.get('elevation'),
        'id': row['id'],
    }
    if kind != 'segment':
        yield {'type': 'Feature', 'properties': properties, 'geometry': geometry}
        return
    if row.get('subtype') != 'road':
        return
    for coordinates, flags in pieces(geometry['coordinates'], row.get('road_flags')):
        if flags & {'is_under_construction', 'is_abandoned'}:
            continue
        part = dict(properties, bridge=int('is_bridge' in flags), tunnel=int('is_tunnel' in flags))
        yield {'type': 'Feature', 'properties': part, 'geometry': {'type': 'LineString', 'coordinates': coordinates}}


def sha256(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as file:
        for block in iter(lambda: file.read(1 << 20), b''):
            digest.update(block)
    return digest.hexdigest()


def main(folder):
    os.makedirs(folder, exist_ok=True)
    for tile, expected in DEM_TILES.items():
        path = os.path.join(folder, f'{tile}.tif')
        if not os.path.exists(path):
            with open(path, 'wb') as file:
                file.write(get(f'{DEM}/{tile}/{tile}.tif'))
        if sha256(path) != expected:
            raise SystemExit(f'{tile}: the tile is not the one of the data card')

    features, used, left_out = [], [], {'not OpenStreetMap': {}, 'military': {}}
    for order, (kind, prefix) in enumerate(TYPES.items()):
        entries = objects(f'release/{RELEASE}/{prefix}/')
        with concurrent.futures.ThreadPoolExecutor(12) as pool:
            results = list(pool.map(rows_of, entries))
        for (key, size, etag), rows in zip(entries, results):
            if not rows:
                continue
            used.append({'url': f'{OVERTURE}/{key}', 'bytes': size, 'etag': etag, 'rows': len(rows)})
            for row in rows:
                reason = None if from_osm(row) else 'not OpenStreetMap'
                reason = 'military' if reason is None and is_military(row) else reason
                if reason:
                    left_out[reason][kind] = left_out[reason].get(kind, 0) + 1
                    continue
                for part, feature in enumerate(features_of(kind, row)):
                    features.append(((order, -area(feature['geometry']), row['id'], part), feature))
        print(f'{kind}: {sum(map(len, results))} rows in the box', flush=True)

    features.sort(key=lambda pair: pair[0])
    out = os.path.join(folder, 'features.geojson')
    with open(out, 'w', encoding='utf-8', newline='\n') as file:
        # The name makes the layer `osm`, which the SQL of the build configuration selects from.
        file.write('{"type":"FeatureCollection","name":"osm","features":[\n')
        lines = (json.dumps(f, ensure_ascii=False, separators=(',', ':')) for _, f in features)
        file.write(',\n'.join(lines))
        file.write('\n]}\n')
    with open(os.path.join(folder, 'objects.json'), 'w', encoding='utf-8', newline='\n') as file:
        json.dump(used, file, indent=2)
        file.write('\n')
    print(f'left out: {left_out}')
    print(f'features.geojson: {len(features)} features, {os.path.getsize(out)} bytes, sha256 {sha256(out)}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('usage: sample-public-01.fetch.py <folder for the inputs>')
    main(sys.argv[1])
