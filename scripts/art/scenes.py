"""Draws the site's pictures for ROUNDS and Geo-Political Simulator 5:
python scripts/art/scenes.py [--earth DIR] [--only ID]

They are our own, so the site shows neither game's artwork. The subject sits right of the middle, which leaves
room for a page's title on the left and fits the tall panels on the home page.

The globe is drawn from three public domain pictures in DIR: earth.jpg (Blue Marble Next Generation, NASA
Earth Observatory, Reto Stoeckli), night.jpg (Black Marble 2016, NASA Earth Observatory, Joshua Stevens) and
clouds.jpg (Blue Marble 2002, NASA Goddard Space Flight Center).
"""
import argparse
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2400, 1350
OUT = Path(__file__).resolve().parents[2] / 'src/assets/games'
CENTRE = 0.66


def rgb(value):
    return np.array([int(value[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32) / 255


def blur(layer, radius):
    small = max(1, int(radius // 6))
    image = Image.fromarray((np.clip(layer, 0, 1) * 255).astype(np.uint8))
    if small > 1:
        image = image.resize((W // small, H // small), Image.BILINEAR)
    image = image.filter(ImageFilter.GaussianBlur(radius / small)).resize((W, H), Image.BICUBIC)
    return np.asarray(image, dtype=np.float32) / 255


def mask(draw):
    """What draw() paints on a canvas twice the size, as smooth coverage."""
    image = Image.new('L', (W * 2, H * 2))
    draw(ImageDraw.Draw(image))
    return np.asarray(image.resize((W, H), Image.LANCZOS), dtype=np.float32) / 255


def noise(rng, cells, octaves=5):
    total = np.zeros((H, W), np.float32)
    for octave in range(octaves):
        n = cells * 2 ** octave
        grid = Image.fromarray((rng.random((max(2, n * H // W), n)) * 255).astype(np.uint8))
        total += np.asarray(grid.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255 / 2 ** octave
    return (total - total.min()) / (total.max() - total.min())


def save(name, picture, rng):
    # A little grain keeps the dark gradients from banding.
    picture = np.clip(picture + rng.normal(0, 0.006, (H, W, 1)), 0, 1)
    image = Image.fromarray((picture * 255).astype(np.uint8))
    for width in (2400, 1200):
        image.resize((width, width * H // W), Image.LANCZOS).save(OUT / f'{name}-{width}.webp', quality=80, method=6)
    image.resize((1200, 1200 * H // W), Image.LANCZOS).save(OUT / f'{name}-1200.jpg', quality=80, optimize=True, progressive=True)


def rounds():
    rng, dice = np.random.default_rng(7), random.Random(5)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    centre = (W * CENTRE, H * 0.5)
    far = np.hypot(x - centre[0], y - centre[1]) / H
    # Two corners in the players' colours, dark in between, so the shots carry the light.
    warm = np.hypot(x - centre[0] + 620, (y - centre[1] - 420) * 1.2) / H
    cold = np.hypot(x - centre[0] - 600, (y - centre[1] + 420) * 1.2) / H
    smoke = 0.55 + 0.9 * noise(rng, 5)
    picture = rgb('#090a10') + rgb('#ff9d00') * (np.exp(-warm * 2.5) * 0.36 * smoke)[..., None] + rgb('#1f6dff') * (np.exp(-cold * 2.4) * 0.42 * smoke)[..., None]
    picture = picture + rgb('#ffb52e') * (np.exp(-far * 6.5) * 0.4)[..., None]

    yellow, blue = '#ffd21f', '#57a8ff'

    def glow(picture, cover, colour, spread, strength):
        light = blur(cover, spread) * strength + blur(cover, spread * 3.2) * strength * 0.8
        return picture + rgb(colour) * light[..., None]

    def paint(picture, cover, colour):
        return picture * (1 - cover[..., None]) + rgb(colour) * cover[..., None]

    # Rings behind the fight, open like the emblem's.
    for radius, width, start, sweep in ((330, 8, -75, 82), (330, 8, 20, 110), (330, 8, 165, 70), (520, 4, -130, 150), (520, 4, 45, 95), (720, 3, -60, 120), (720, 3, 100, 140)):
        cover = mask(lambda d: d.arc([(centre[0] - radius) * 2, (centre[1] - radius) * 2, (centre[0] + radius) * 2, (centre[1] + radius) * 2], start, start + sweep, fill=255, width=width * 2))
        picture = glow(picture, cover, yellow, 14, 0.45 if radius == 330 else 0.2)
        picture = paint(picture, cover * (0.95 if radius == 330 else 0.5 if radius == 520 else 0.28), yellow)

    def slab(cx, top, width, height):
        return lambda d: d.rounded_rectangle([(cx - width / 2) * 2, top * 2, (cx + width / 2) * 2, (top + height) * 2], 14, fill=255)

    one, two = (centre[0] - 395, centre[1] + 118), (centre[0] + 330, centre[1] - 128)
    slabs = [(one[0], one[1] + 47, 330, 54), (two[0] + 10, two[1] + 47, 290, 54), (centre[0] - 20, centre[1] + 300, 420, 60),
             (centre[0] - 560, centre[1] - 220, 210, 40), (centre[0] + 640, centre[1] + 190, 260, 48), (centre[0] - 900, centre[1] + 330, 300, 52), (centre[0] - 40, centre[1] - 395, 190, 36)]
    for cx, top, width, height in slabs:
        body = mask(slab(cx, top, width, height))
        edge = mask(slab(cx, top, width, 5))
        lit = np.exp(-np.hypot(x - centre[0], y - centre[1]) / 520)
        picture = paint(picture, body, '#14161f')
        picture = picture + rgb('#8a6a20') * (body * lit * 0.6)[..., None]
        picture = paint(picture, edge * np.clip(0.4 + lit * 0.9, 0, 1), '#ffe58a')

    def shot(start, angle, speed, colour, steps, floor=None, gravity=0.62):
        px, py = start
        vx, vy = math.cos(angle) * speed, math.sin(angle) * speed
        points = []
        for _ in range(steps):
            points.append((px, py))
            px, py, vy = px + vx, py + vy, vy + gravity
            if floor and py > floor and vy > 0:
                vy *= -0.72
        nonlocal picture
        fade = [(i + 1) / len(points) for i in range(len(points))]
        def trail(d):
            for i in range(1, len(points)):
                ax, ay = points[i - 1]
                bx, by = points[i]
                r = 2 + 7 * fade[i] ** 2
                d.line([ax * 2, ay * 2, bx * 2, by * 2], fill=int(255 * fade[i] ** 1.7), width=int(r * 2))
        cover = mask(trail)
        ex, ey = points[-1]
        head = mask(lambda d: d.ellipse([(ex - 13) * 2, (ey - 13) * 2, (ex + 13) * 2, (ey + 13) * 2], fill=255))
        picture = glow(picture, cover, colour, 11, 1.1)
        picture = paint(picture, cover, colour)
        picture = glow(picture, head, colour, 16, 1.6)
        picture = paint(picture, head, '#ffffff')

    aim = math.atan2(two[1] - one[1], two[0] - one[0])
    for spread, steps in ((-0.38, 21), (-0.26, 24), (-0.15, 19)):
        shot((one[0] + 48, one[1] - 14), aim + spread, 25, yellow, steps)
    shot((two[0] - 46, two[1] - 6), math.pi + 0.05, 17, blue, 25, floor=centre[1] + 292)
    shot((two[0] - 46, two[1] - 10), math.pi + 0.42, 19, blue, 17)

    for (px, py), colour in ((one, yellow), (two, blue)):
        body = mask(lambda d: d.ellipse([(px - 46) * 2, (py - 46) * 2, (px + 46) * 2, (py + 46) * 2], fill=255))
        picture = glow(picture, body, colour, 34, 0.55)
        picture = paint(picture, body, colour)
        shade = np.clip(np.hypot(x - px + 16, y - py + 18) / 78, 0, 1) ** 2
        picture = picture * (1 - (body * shade * 0.42)[..., None])
        ring = mask(lambda d: d.arc([(px - 66) * 2, (py - 66) * 2, (px + 66) * 2, (py + 66) * 2], 205, 335, fill=255, width=10))
        picture = glow(picture, ring, colour, 8, 0.5)
        picture = paint(picture, ring, colour)

    hit = (centre[0] - 14, centre[1] + 6)
    def burst(d):
        for _ in range(64):
            angle, near, reach = dice.uniform(0, math.tau), dice.uniform(12, 60), dice.uniform(30, 190)
            d.line([(hit[0] + math.cos(angle) * near) * 2, (hit[1] + math.sin(angle) * near) * 2,
                    (hit[0] + math.cos(angle) * (near + reach)) * 2, (hit[1] + math.sin(angle) * (near + reach)) * 2],
                   fill=dice.randint(70, 255), width=dice.choice([2, 3, 4, 6]))
    cover = mask(burst) * np.clip(1.25 - np.hypot(x - hit[0], y - hit[1]) / 210, 0, 1)
    core = np.exp(-(np.hypot(x - hit[0], y - hit[1]) / 58) ** 2)
    picture = glow(picture, cover, '#ff9a3d', 12, 0.9)
    picture = paint(picture, cover, '#fff1b8')
    picture = picture + rgb('#ffcf6b') * (core * 1.1 + np.exp(-np.hypot(x - hit[0], y - hit[1]) / 120) * 0.35)[..., None]

    dust = mask(lambda d: [d.ellipse([px * 2, py * 2, px * 2 + s, py * 2 + s], fill=dice.randint(40, 190)) for px, py, s in ((dice.uniform(0, W), dice.uniform(0, H), dice.uniform(2, 9)) for _ in range(260))])
    picture = picture + rgb(yellow) * (dust * np.exp(-far * 1.4) * 0.8)[..., None]
    save('rounds', picture, rng)


def gps5(folder):
    rng = np.random.default_rng(3)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    radius, cx, cy = H * 0.62, W * CENTRE + 40, H * 0.64
    look_lat, look_lon = math.radians(33), math.radians(14)
    maps = {name: np.asarray(Image.open(folder / f'{name}.jpg').convert('RGB'), dtype=np.float32) / 255 for name in ('earth', 'night', 'clouds')}

    u, v = (x - cx) / radius, (cy - y) / radius
    rr = u * u + v * v
    inside = np.clip((1 - np.sqrt(rr)) * radius, 0, 1)
    z = np.sqrt(np.clip(1 - rr, 0, 1))
    up = v * math.cos(look_lat) + z * math.sin(look_lat)
    out = z * math.cos(look_lat) - v * math.sin(look_lat)
    lat, lon = np.arcsin(np.clip(up, -1, 1)), look_lon + np.arctan2(u, out)

    def sample(image):
        h, w = image.shape[:2]
        px = ((lon / math.tau + 0.5) % 1) * w - 0.5
        py = np.clip((0.5 - lat / math.pi) * h - 0.5, 0, h - 1.001)
        x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
        fx, fy = (px - x0)[..., None], (py - y0)[..., None]
        get = lambda yy, xx: image[np.clip(yy, 0, h - 1), xx % w]
        return (get(y0, x0) * (1 - fx) + get(y0, x0 + 1) * fx) * (1 - fy) + (get(y0 + 1, x0) * (1 - fx) + get(y0 + 1, x0 + 1) * fx) * fy

    light = np.array([-0.72, 0.52, 0.18])
    light /= np.linalg.norm(light)
    sun = u * light[0] + v * light[1] + z * light[2]
    day = np.clip(sun * 2.4 + 0.28, 0, 1)[..., None]
    ground = sample(maps['earth'])
    grey = ground.mean(axis=2, keepdims=True)
    ground = (grey * 0.45 + ground * 0.55) * np.array([0.74, 0.95, 1.22])
    lights = np.clip(sample(maps['night']) - 0.1, 0, 1)
    lights = lights.max(axis=2, keepdims=True) ** 1.15 * np.array([1.9, 1.42, 0.85])
    veil = sample(maps['clouds']).mean(axis=2, keepdims=True)
    globe = ground * (0.07 + 1.0 * day) + lights * (1 - day) * 1.35 + veil * day * 0.34 + rgb('#0d2036') * 0.6
    globe = globe * (0.45 + 0.55 * z[..., None] ** 0.5)
    rim = np.clip(1 - z, 0, 1) ** 3.2
    globe = globe + rgb('#6cc4ff') * (rim * np.clip(sun + 0.62, 0.05, 1.3) * 0.85)[..., None]

    distance = np.sqrt(rr)
    air = np.exp(-np.clip(distance - 1, 0, None) * 15) * np.clip((u * light[0] + v * light[1]) / np.maximum(distance, 1e-3) + 0.75, 0.05, 1.6)
    stars = (rng.random((H, W)) > 0.99965).astype(np.float32) * rng.random((H, W))
    stars = np.maximum(stars * 0.8, blur(stars, 1.3) * 5)
    space = rgb('#080b11') + rgb('#10304a') * (np.exp(-distance * 1.05) * 0.75)[..., None] + (stars * 0.75)[..., None]
    space = space + rgb('#6cc4ff') * (air * 0.42)[..., None]
    picture = space * (1 - inside[..., None]) + globe * inside[..., None]

    def place(la, lo, lift=1.0):
        la, lo = math.radians(la), math.radians(lo) - look_lon
        a, b, c = math.cos(la) * math.sin(lo), math.sin(la), math.cos(la) * math.cos(lo)
        return (a * lift, (b * math.cos(look_lat) - c * math.sin(look_lat)) * lift, (b * math.sin(look_lat) + c * math.cos(look_lat)) * lift)

    def route(a, b):
        pa, pb = np.array(place(*a)), np.array(place(*b))
        angle = math.acos(float(np.clip(pa @ pb, -1, 1)))
        points = []
        for t in np.linspace(0, 1, 90):
            p = (math.sin((1 - t) * angle) * pa + math.sin(t * angle) * pb) / math.sin(angle)
            p = p * (1 + math.sin(math.pi * t) * angle * 0.17)
            if p[2] > 0 or p[0] ** 2 + p[1] ** 2 > 1:
                points.append((cx + p[0] * radius, cy - p[1] * radius))
        return points

    cities = {'Paris': (48.9, 2.4), 'Washington': (38.9, -77), 'Moscow': (55.8, 37.6), 'Delhi': (28.6, 77.2), 'Cairo': (30, 31.2), 'Nairobi': (-1.3, 36.8),
              'Lagos': (6.5, 3.4), 'London': (51.5, -0.1), 'Riyadh': (24.7, 46.7), 'Berlin': (52.5, 13.4), 'Ankara': (39.9, 32.9), 'Brasilia': (-15.8, -47.9)}
    pairs = [('Washington', 'London'), ('Paris', 'Moscow'), ('Paris', 'Lagos'), ('Berlin', 'Ankara'), ('Ankara', 'Delhi'), ('Cairo', 'Riyadh'), ('Cairo', 'Nairobi'), ('Moscow', 'Delhi'), ('London', 'Cairo'), ('Lagos', 'Brasilia'), ('Washington', 'Paris')]
    routes = mask(lambda d: [d.line([c * 2 for p in route(cities[a], cities[b]) for c in p], fill=255, width=5, joint='curve') for a, b in pairs])
    picture = picture + rgb('#6cc4ff') * (blur(routes, 9) * 0.9)[..., None]
    picture = picture * (1 - routes[..., None] * 0.85) + rgb('#bfe6ff') * routes[..., None] * 0.85
    seen = [(cx + p[0] * radius, cy - p[1] * radius) for p in map(lambda c: place(*c), cities.values()) if p[2] > 0.05]
    dots = mask(lambda d: [d.ellipse([(a - 6) * 2, (b - 6) * 2, (a + 6) * 2, (b + 6) * 2], fill=255) for a, b in seen])
    rings = mask(lambda d: [d.ellipse([(a - 15) * 2, (b - 15) * 2, (a + 15) * 2, (b + 15) * 2], outline=255, width=4) for a, b in seen])
    picture = picture + rgb('#6cc4ff') * (blur(dots, 12) * 2.2)[..., None]
    picture = picture * (1 - rings[..., None] * 0.7) + rgb('#6cc4ff') * rings[..., None] * 0.7
    picture = picture * (1 - dots[..., None]) + dots[..., None]
    save('gps5', picture, rng)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--earth', type=Path)
    parser.add_argument('--only')
    options = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    if options.only in (None, 'rounds'):
        rounds()
    if options.only == 'gps5' or options.only is None and options.earth:
        gps5(options.earth)
