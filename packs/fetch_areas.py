"""Fetches the inputs of terrain packs for any areas, in one pass over the public sources.

    <venv>/bin/python -I packs/fetch_areas.py <areas.json> <data folder> <area>...

`packs/make.sh` runs it; the areas file is described in `packs/README.md`. It is not part of the
application, of a check or of a build. It needs the Python and the pyarrow that `make.sh` pins.

It takes the sources, the reading of rows and the rules of `sample-public-01.fetch.py`, so the same
things are left out: features that are not OpenStreetMap's, military features, rail and ferries, and
roads that are being built. Buildings also come from Microsoft, with the height and the floors that the
source gives; those under the ground are left out. So is what no layer of a pack draws.

It writes into the data folder:
  dem/<tile>.tif              the Copernicus GLO-30 tiles, as published; a tile is fetched once
  dem90/<tile>.tif            the same in cells of 90 m, for an overview
  cover/<tile>.tif            the ESA WorldCover 2021 tiles, likewise
  canopy/<quadkey>.tif        the tiles of the canopy height map of Meta and WRI, likewise
  <area>/osm.geojsonl         the features of the area, one a line, in a fixed order
  <area>/inputs.json          the box, the release, the rules and the tiles: written last, so it marks a
                              whole fetch

An area that is there already is kept, whatever Overture publishes by now; it is fetched again when its
box or these two scripts changed. The release to fetch is the one the sample pins while Overture still
publishes it (60 days at most), and the newest one after that. OVERTURE_RELEASE names another one, and
then an area of any other release is fetched again.
"""

import collections
import concurrent.futures as futures
import hashlib
import importlib.util
import json
import math
import os
import pickle
import shutil
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sample', os.path.join(HERE, 'sample-public-01.fetch.py'))
sample = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sample)

# Land cover of 2021 in cells of 10 m, CC BY 4.0: https://esa-worldcover.org/en/data-access
COVER = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map'
COVER_DEGREES = 3
# An overview is drawn with 230 m of ground for a pixel, so cells of 90 m are fine enough.
DEM_90 = 'https://copernicus-dem-90m.s3.amazonaws.com'
# Heights of trees above ground in whole metres and cells of 1.2 m or less, version 2 of 2026, CC BY 4.0:
# https://registry.opendata.aws/dataforgood-fb-forestsv2/. A tile is one of the web map at this zoom.
CANOPY = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm'
CANOPY_ZOOM = 10
# What a building has beside the properties of every feature, and the column of Overture it comes from.
HEIGHTS = {'height': 'height', 'floors': 'num_floors'}
# Outlines that a program found in pictures; for most small towns there are hardly others.
OUTLINES = {'OpenStreetMap', 'Microsoft ML Buildings'}
# Degrees fetched around the box: the frame of a pack is rounded outward and is turned against the box.
MARGIN = 0.02
# The subtypes that the layers of `sample-public-01.json` select. None takes every one.
DRAWN = {
    'land': {'forest', 'shrub', 'rock', 'sand', 'wetland', 'grass'},
    'land_use': {'agriculture', 'horticulture', 'residential', 'developed', 'managed', 'resource_extraction'},
    'water': {'ocean', 'river', 'lake', 'pond', 'reservoir', 'water', 'stream', 'canal'},
    'segment': {'road'},
    'building': None,
    'division': {'locality'},
}
ORDER = list(sample.TYPES)
# What an overview shows: classes of roads and places, and water at least this many degrees across.
OVERVIEW_ROADS = {'motorway', 'trunk', 'primary'}
OVERVIEW_PLACES = {'city', 'town'}
OVERVIEW_WATER = {'ocean', 'river', 'lake', 'reservoir', 'water'}
OVERVIEW_DEGREES = 0.005


def rules():
    """What decides which features an area gets: the bytes of the two scripts."""
    digest = hashlib.sha256()
    for script in (os.path.abspath(__file__), spec.origin):
        with open(script, 'rb') as file:
            digest.update(file.read())
    return digest.hexdigest()


def is_here(folder, name, box, with_rules):
    """Whether the area was fetched whole, by these rules, and of the release that is asked for, if any."""
    try:
        with open(os.path.join(folder, name, 'inputs.json'), encoding='utf-8') as file:
            have = json.load(file)
    except (FileNotFoundError, ValueError):
        return False
    asked = os.environ.get('OVERTURE_RELEASE') or have.get('release')
    return (have.get('box'), have.get('rules'), have.get('release')) == (box, with_rules, asked)


def release():
    """The release to read: the one asked for, the sample's while it exists, else the newest."""
    s3 = '{http://s3.amazonaws.com/doc/2006-03-01/}'
    listing = ET.fromstring(sample.get(f'{sample.OVERTURE}/?list-type=2&prefix=release/&delimiter=/'))
    found = sorted(p.find(s3 + 'Prefix').text.split('/')[1] for p in listing.findall(s3 + 'CommonPrefixes'))
    asked = os.environ.get('OVERTURE_RELEASE')
    if asked and asked not in found:
        raise SystemExit(f'Overture release {asked} is not published; there are {", ".join(found)}')
    return asked or (sample.RELEASE if sample.RELEASE in found else found[-1])


def overlap(a, b):
    return a[0] <= b[2] and a[2] >= b[0] and a[1] <= b[3] and a[3] >= b[1]


def parquet(key, size):
    return pq.ParquetFile(pa.PythonFile(sample.Ranged(f'{sample.OVERTURE}/{key}', size), 'r'), pre_buffer=False)


def groups_of(job):
    """The row groups of one object that can hold rows of an area, by their statistics."""
    kind, (key, size, _), boxes = job
    meta = parquet(key, size).metadata
    column = {meta.row_group(0).column(i).path_in_schema: i for i in range(meta.num_columns)}

    def bounds(group):
        of = {k: meta.row_group(group).column(column['bbox.' + k]).statistics for k in ('xmin', 'ymin', 'xmax', 'ymax')}
        return of['xmin'].min, of['ymin'].min, of['xmax'].max, of['ymax'].max

    return [
        (kind, key, size, group, boxes)
        for group in range(meta.num_row_groups)
        if any(overlap(bounds(group), box) for box in boxes.values())
    ]


def is_taken(kind, row):
    """Whether a feature comes from a source that packs take."""
    if kind != 'building':
        return sample.from_osm(row)
    whole = {s['dataset'] for s in row['sources'] if s['property'] == ''}
    return bool(whole) and whole <= OUTLINES


def is_drawn(kind, row):
    if kind == 'land' and row['class'] in ('peak', 'volcano'):
        return True
    return DRAWN[kind] is None or row['subtype'] in DRAWN[kind]


def is_in_overview(kind, row):
    if kind == 'segment':
        return row['class'] in OVERVIEW_ROADS
    if kind == 'division':
        return row['class'] in OVERVIEW_PLACES
    box = row['bbox']
    across = max(box['xmax'] - box['xmin'], box['ymax'] - box['ymin'])
    return row['subtype'] in OVERVIEW_WATER and across >= OVERVIEW_DEGREES


def read_group(job, folder, overviews):
    """Writes the features of one row group, by area, and counts what was left out."""
    kind, key, size, group, boxes = job
    file = parquet(key, size)
    columns = [*sample.COLUMNS, *HEIGHTS.values(), 'is_underground']
    wanted = [c for c in columns if c in file.schema_arrow.names]
    table = file.read_row_group(group, columns=wanted, use_threads=False)
    box_column = table['bbox'].combine_chunks()
    west, south, east, north = (box_column.field(k) for k in ('xmin', 'ymin', 'xmax', 'ymax'))
    left_out = collections.Counter()
    for area, box in boxes.items():
        inside = pc.and_(
            pc.and_(pc.less_equal(west, box[2]), pc.greater_equal(east, box[0])),
            pc.and_(pc.less_equal(south, box[3]), pc.greater_equal(north, box[1])),
        )
        features = []
        for batch in table.filter(inside).to_batches(max_chunksize=5000):
            for row in batch.to_pylist():
                if not is_taken(kind, row):
                    left_out[f'another source: {kind}'] += 1
                elif sample.is_military(row):
                    left_out[f'military: {kind}'] += 1
                elif row.get('is_underground'):
                    left_out[f'under the ground: {kind}'] += 1
                elif is_drawn(kind, row) and (area not in overviews or is_in_overview(kind, row)):
                    for part, feature in enumerate(sample.features_of(kind, row)):
                        feature['properties'].update({to: row.get(of) for to, of in HEIGHTS.items()})
                        order = (ORDER.index(kind), -sample.area(feature['geometry']), row['id'], part)
                        features.append((order, json.dumps(feature, ensure_ascii=False, separators=(',', ':'))))
        if features:
            name = f'{kind}-{os.path.basename(key)[:14]}-{group}.pkl'
            with open(os.path.join(folder, area, 'parts', name), 'wb') as out:
                pickle.dump(features, out)
    return left_out


def tile_names(box, cells=10):
    """The elevation tiles, whose names say the size of the cells: 10 for 30 m, 30 for 90 m."""
    for lat in range(math.floor(box[1]), math.floor(box[3]) + 1):
        for lon in range(math.floor(box[0]), math.floor(box[2]) + 1):
            north, east = 'N' if lat >= 0 else 'S', 'E' if lon >= 0 else 'W'
            yield f'Copernicus_DSM_COG_{cells}_{north}{abs(lat):02d}_00_{east}{abs(lon):03d}_00_DEM'


def cover_names(box):
    """The land cover tiles, which are named by their south-western corner."""
    def corners(low, high):
        return range(math.floor(low / COVER_DEGREES) * COVER_DEGREES, math.floor(high) + 1, COVER_DEGREES)

    for lat in corners(box[1], box[3]):
        for lon in corners(box[0], box[2]):
            north, east = 'N' if lat >= 0 else 'S', 'E' if lon >= 0 else 'W'
            yield f'ESA_WorldCover_10m_2021_v200_{north}{abs(lat):02d}{east}{abs(lon):03d}_Map'


def canopy_names(box):
    """The canopy height tiles, which are named by the quadkey of the web map."""
    side = 2 ** CANOPY_ZOOM

    def column(lon):
        return math.floor((lon + 180) / 360 * side)

    def row(lat):
        return math.floor((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * side)

    for y in range(row(box[3]), row(box[1]) + 1):
        for x in range(column(box[0]), column(box[2]) + 1):
            bits = range(CANOPY_ZOOM - 1, -1, -1)
            yield ''.join(str((x >> bit & 1) + 2 * (y >> bit & 1)) for bit in bits)


def fetch_tile(url, path):
    """Whether the tile exists: one that is all sea is not published."""
    if os.path.exists(path):
        return True
    try:
        urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60).close()
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return False
        raise
    with open(path + '.part', 'wb') as out:
        out.write(sample.get(url))
    os.rename(path + '.part', path)
    return True


def fetch_tiles(kind, folder, names, url_of):
    """Which of the tiles exist; those are in `<folder>/<kind>` afterwards."""
    os.makedirs(os.path.join(folder, kind), exist_ok=True)
    with futures.ThreadPoolExecutor(6) as pool:
        found = pool.map(lambda name: fetch_tile(url_of(name), os.path.join(folder, kind, f'{name}.tif')), names)
        exists = dict(zip(names, found))
    print(f'fetch: {kind}: {sum(exists.values())} of {len(names)} tiles exist', flush=True)
    return exists


def main(areas_file, folder, *names):
    with open(areas_file, encoding='utf-8') as file:
        areas = json.load(file)
    with_rules = rules()
    todo = {}
    for name in names:
        if is_here(folder, name, areas[name]['box'], with_rules):
            print(f'fetch: {name}: already here', flush=True)
        else:
            west, south, east, north = areas[name]['box']
            todo[name] = (west - MARGIN, south - MARGIN, east + MARGIN, north + MARGIN)
    if not todo:
        return
    which = release()
    overviews = {name for name in todo if areas[name].get('isOverview')}

    def dem_names(name):
        return list(tile_names(todo[name], 30 if name in overviews else 10))

    def named(names_of, of):
        return sorted({tile for name in of for tile in names_of(name)})

    packs = [name for name in todo if name not in overviews]
    exists = fetch_tiles('dem', folder, named(dem_names, packs), lambda name: f'{sample.DEM}/{name}/{name}.tif')
    exists |= fetch_tiles('dem90', folder, named(dem_names, overviews), lambda name: f'{DEM_90}/{name}/{name}.tif')
    covered = fetch_tiles('cover', folder, named(lambda name: cover_names(todo[name]), packs), lambda name: f'{COVER}/{name}.tif')
    treed = fetch_tiles('canopy', folder, named(lambda name: canopy_names(todo[name]), packs), lambda name: f'{CANOPY}/{name}.tif')
    for name in todo:
        if not any(exists[tile] for tile in dem_names(name)):
            raise SystemExit(f'{name}: no elevation tile: the area is all sea')
        marker = os.path.join(folder, name, 'inputs.json')
        if os.path.exists(marker):
            os.remove(marker)
        parts = os.path.join(folder, name, 'parts')
        # Parts of a fetch that was cut off may be of another box.
        if os.path.isdir(parts):
            shutil.rmtree(parts)
        os.makedirs(parts)

    # Nothing else is read for an overview.
    boxes = {
        kind: {name: box for name, box in todo.items() if name not in overviews or kind in ('water', 'segment', 'division')}
        for kind in sample.TYPES
    }
    objects = [
        (k, o, boxes[k]) for k, p in sample.TYPES.items() if boxes[k] for o in sample.objects(f'release/{which}/{p}/')
    ]
    with futures.ThreadPoolExecutor(16) as pool:
        jobs = [job for found in pool.map(groups_of, objects) for job in found]
    print(f'fetch: map features of {which}: {len(jobs)} blocks to read', flush=True)
    left_out = collections.Counter()
    # The network is what takes the time. Each process holds a block in memory: WORKERS lowers their number.
    with futures.ProcessPoolExecutor(int(os.environ.get('WORKERS', '8'))) as pool:
        for i, done in enumerate(futures.as_completed([pool.submit(read_group, job, folder, overviews) for job in jobs]), 1):
            left_out += done.result()
            if i % 25 == 0:
                print(f'fetch: {i} of {len(jobs)} blocks', flush=True)

    for name in todo:
        parts, features = os.path.join(folder, name, 'parts'), []
        for part in sorted(os.listdir(parts)):
            with open(os.path.join(parts, part), 'rb') as file:
                features += pickle.load(file)
        shutil.rmtree(parts)
        features.sort(key=lambda pair: pair[0])
        with open(os.path.join(folder, name, 'osm.geojsonl'), 'w', encoding='utf-8', newline='\n') as out:
            out.writelines(line + '\n' for _, line in features)
        held = {
            'dem': [tile for tile in dem_names(name) if exists[tile]],
            'cover': [] if name in overviews else [tile for tile in cover_names(todo[name]) if covered[tile]],
            'canopy': [] if name in overviews else [tile for tile in canopy_names(todo[name]) if treed[tile]],
        }
        marker = os.path.join(folder, name, 'inputs.json')
        with open(marker + '.part', 'w', encoding='utf-8') as out:
            json.dump({'box': areas[name]['box'], 'release': which, 'rules': with_rules, **held}, out, indent=2)
        os.rename(marker + '.part', marker)
        print(f'fetch: {name}: {len(features)} features', flush=True)
    print(f'fetch: left out: {dict(left_out)}')


if __name__ == '__main__':
    if len(sys.argv) < 4:
        raise SystemExit('usage: fetch_areas.py <areas.json> <data folder> <area>...')
    main(*sys.argv[1:])
