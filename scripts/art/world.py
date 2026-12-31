"""Makes the map of what Real Places adds to GPS5: src/assets/world/gps5.json for the page, and its picture.

  python world.py <gps5_mods/real_places/data> <world.db> <ne_10m_admin_1 shapes, zipped>

The places are the released mod's own (GeoNames CC BY 4.0, Wikidata, OurAirports, Natural Earth). The land is
Natural Earth's, public domain, without borders. Run it again for each release of the mod.
"""
import csv
import io
import json
import pathlib
import sqlite3
import struct
import sys
import zipfile

import cv2
import numpy as np

OUT = pathlib.Path(__file__).resolve().parents[2] / 'src/assets/world'
CELL = 0.05  # degrees, for tracing the coast
SOUTH = -57
# Lines of roads.tsv under codes the game doesn't have, or without a line of their own (its STATUS.md).
NO_ROADS = {'RS', 'TL', 'XK', 'SG', 'PS'}
# The game's codes, where they aren't the usual ones. The list of regions has the usual ones.
GAME_CODES = {'RS': 'YU', 'XK': 'KO', 'TL': 'TP', 'IM': 'XM', 'GG': 'XJ', 'JE': 'XJ'}


def shapes(path):
    """The rings of every polygon in a zipped shapefile, one list per record."""
    with zipfile.ZipFile(path) as archive:
        raw = archive.read(next(name for name in archive.namelist() if name.endswith('.shp')))
    at = 100
    while at < len(raw):
        length, = struct.unpack_from('>i', raw, at + 4)
        if struct.unpack_from('<i', raw, at + 8)[0] == 5:
            parts, points = struct.unpack_from('<2i', raw, at + 44)
            starts = [*struct.unpack_from(f'<{parts}i', raw, at + 52), points]
            line = np.frombuffer(raw, '<f8', points * 2, at + 52 + 4 * parts).reshape(-1, 2)
            yield [line[a:b] for a, b in zip(starts, starts[1:])]
        at += 8 + 2 * length


def coast(path):
    size = int(180 / CELL), int(360 / CELL)
    land = np.zeros(size, np.uint8)
    for rings in shapes(path):
        cv2.fillPoly(land, [np.round((ring * (1, -1) + (180, 90)) / CELL).astype(np.int32) for ring in rings], 1)
    # Neighbours leave hairlines between them.
    land = cv2.morphologyEx(land, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    land[int((90 - SOUTH) / CELL):] = 0
    lines, _ = cv2.findContours(land, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    for line in lines:
        if cv2.contourArea(line) < 25:
            continue
        line = cv2.approxPolyDP(line, 1.5, True)[:, 0]
        if len(line) > 3:
            yield line * (CELL, -CELL) + (-180, 90)


def packed(line, scale):
    """Whole numbers, each point after the first as the step from the one before."""
    points = np.round(np.asarray(line) * scale).astype(int)
    steps = np.vstack([points[:1], np.diff(points, axis=0)])
    keep = np.any(steps != 0, axis=1)
    keep[0] = True
    return steps[keep].ravel().tolist()


def roads(path):
    head, *lines = path.read_text(encoding='utf-8').splitlines()
    out = []
    for line in lines:
        points = np.array([[float(v) for v in point.split(',')[:2]] for point in line.split('\t')[1].split()])
        out.append(cv2.approxPolyDP((points * 1000).astype(np.int32).reshape(-1, 1, 2), 40, False)[:, 0] / 1000)
    return sorted(set(head.split(',')) - NO_ROADS), out


def equal_earth(points):
    a1, a2, a3, a4 = 1.340264, -0.081106, 0.000893, 0.003796
    lon, lat = np.radians(np.asarray(points, float)).T
    t = np.arcsin(np.sqrt(3) / 2 * np.sin(lat))
    x = 2 * np.sqrt(3) * lon * np.cos(t) / (3 * (9 * a4 * t**8 + 7 * a3 * t**6 + 3 * a2 * t**2 + a1))
    return np.column_stack([x, -(a4 * t**9 + a3 * t**7 + a2 * t**3 + a1 * t)])


def picture(land, ways, cities, bases, width=1600, height=900, more=2):
    canvas = np.zeros((height * more, width * more, 3), np.float32)
    scale = width * more / 5.05
    place = lambda points: np.round(equal_earth(points) * scale + (width * more * 0.487, height * more * 0.565)).astype(np.int32)
    canvas[:] = (0x12, 0x0d, 0x0a)
    cv2.fillPoly(canvas, [place(line) for line in land], (0x35, 0x27, 0x1d), cv2.LINE_AA)
    glow = np.zeros_like(canvas)
    for line in ways:
        cv2.polylines(glow, [place(line)], False, (0x9c, 0x72, 0x45), 2, cv2.LINE_AA)
    for spot in place([base[:2] for base in bases]):
        cv2.circle(glow, spot.tolist(), 3, (0x50, 0xa0, 0xe0), -1, cv2.LINE_AA)
    for spot, people in zip(place([city[:2] for city in cities]), [city[2] for city in cities]):
        cv2.circle(glow, spot.tolist(), int(3 + min(people, 5000) ** 0.5 / 10), (0xff, 0xdc, 0xb4), -1, cv2.LINE_AA)
    canvas = np.clip(canvas + glow + 1.1 * cv2.GaussianBlur(glow, (0, 0), 9), 0, 255)
    return cv2.resize(canvas, (width, height), interpolation=cv2.INTER_AREA).astype(np.uint8)


def main():
    data, world, zipped = map(pathlib.Path, sys.argv[1:])
    database = sqlite3.connect(f'file:{world.as_posix()}?mode=ro', uri=True)
    names = dict(database.execute('select id, name from city'))
    rows = lambda name: csv.DictReader(io.StringIO((data / name).read_text(encoding='utf-8')))

    countries = {}
    of = lambda code: countries.setdefault(code, {'cities': [], 'bases': [], 'regions': 0})
    for row in rows('cities.csv'):
        of(row['country'])['cities'].append([round(float(row['longitude']) * 100), round(float(row['latitude']) * 100), round(int(row['people']) / 1000), names[int(row['geonames'])]])
    kinds = ['air', 'land', 'naval', 'airport']
    for row in rows('bases.csv'):
        base = [round(float(row['longitude']) * 100), round(float(row['latitude']) * 100), kinds.index(row['kind'])]
        of(row['country'])['bases'].append(base if row['owner'] == row['country'] else [*base, row['owner']])
    for line in (data / 'regions.tsv').read_text(encoding='utf-8').splitlines()[1:]:
        code = line.split('\t')[1]
        of(GAME_CODES.get(code, code))['regions'] += 1
    for country in countries.values():
        country['cities'].sort(key=lambda city: -city[2])
    real, ways = roads(data / 'roads.tsv')
    land = list(coast(zipped))
    page = {
        'land': [packed(line, 20) for line in land],
        'roads': [packed(line, 50) for line in ways],
        'realRoads': real,
        'countries': {code: country for code, country in sorted(countries.items()) if country['cities'] or country['bases']},
    }
    OUT.mkdir(exist_ok=True)
    (OUT / 'gps5.json').write_text(json.dumps(page, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')

    every = lambda key: [[x / 100, y / 100, *rest] for country in countries.values() for x, y, *rest in country[key]]
    image = picture(land, ways, every('cities'), every('bases'))
    cv2.imwrite(str(OUT / 'gps5-1600.webp'), image, [cv2.IMWRITE_WEBP_QUALITY, 82])
    cv2.imwrite(str(OUT / 'gps5-1600.jpg'), image, [cv2.IMWRITE_JPEG_QUALITY, 86])
    cv2.imwrite(str(OUT / 'gps5-800.webp'), cv2.resize(image, (800, 450), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])


if __name__ == '__main__':
    main()
