"""Draws the picture of Country AI: lines between countries over the same land as the map of Real Places.

  python country_ai.py <ne_10m_admin_1 shapes, zipped>

Which countries are joined means nothing. The places are those of data/assembly.json.
"""
import json
import pathlib
import random
import sys

import cv2
import numpy as np

from world import coast, equal_earth

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'src/assets/mods/gps5.country-ai'
WIDTH, HEIGHT, MORE = 1600, 900, 2
BLUE, ORANGE, LAND = (0xff, 0xc4, 0x6c), (0x4b, 0x90, 0xf2), (0x35, 0x27, 0x1d)


def main():
    scale = WIDTH * MORE / 3.35
    place = lambda points: equal_earth(points) * scale + (WIDTH * MORE * 0.40, HEIGHT * MORE * 0.80)
    canvas = np.full((HEIGHT * MORE, WIDTH * MORE, 3), (0x12, 0x0d, 0x0a), np.float32)
    cv2.fillPoly(canvas, [np.round(place(line)).astype(np.int32) for line in coast(sys.argv[1])], LAND, cv2.LINE_AA)

    seats = json.loads((ROOT / 'data/assembly.json').read_text(encoding='utf-8'))['seats']
    spots = place([(lon, lat) for lat, lon in seats.values()])
    chance = random.Random(5)
    glow = np.zeros_like(canvas)
    for start in spots:
        for _ in range(chance.choice([0, 1, 1, 2])):
            end = spots[chance.randrange(len(spots))]
            far = np.hypot(*(end - start))
            if not 120 * MORE < far < 760 * MORE:
                continue
            bend = (start + end) / 2 - (0, far * 0.2)
            t = np.linspace(0, 1, 60)[:, None]
            line = np.round((1 - t) ** 2 * start + 2 * t * (1 - t) * bend + t ** 2 * end).astype(np.int32)
            colour = ORANGE if chance.random() < 0.24 else BLUE
            cv2.polylines(glow, [line], False, [part * 0.55 for part in colour], 2, cv2.LINE_AA)
    for spot in np.round(spots).astype(int):
        cv2.circle(glow, spot.tolist(), 5, (0xff, 0xf0, 0xe0), -1, cv2.LINE_AA)
    canvas = np.clip(canvas + glow + 1.2 * cv2.GaussianBlur(glow, (0, 0), 10), 0, 255)
    image = cv2.resize(canvas, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA).astype(np.uint8)

    OUT.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(OUT / 'countries-1600.webp'), image, [cv2.IMWRITE_WEBP_QUALITY, 84])
    cv2.imwrite(str(OUT / 'countries-1600.jpg'), image, [cv2.IMWRITE_JPEG_QUALITY, 88])
    cv2.imwrite(str(OUT / 'countries-800.webp'), cv2.resize(image, (WIDTH // 2, HEIGHT // 2), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])


if __name__ == '__main__':
    main()
