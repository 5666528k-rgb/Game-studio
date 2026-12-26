# PROTOTYPE - NOT FOR PRODUCTION
"""Paints the round map's materials: our own pictures with the sun's light and shadows already in them.

Run: python3 map/paint.py <folder of the addon's content>
CS2 bakes light only on a graphics card with ray tracing. The materials are therefore unlit, and the light is painted here.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageFilter
from make_map import WALLS, CRATES, SITE, X, Y, EDGE, SUN, GROUND

rng = np.random.default_rng(7)


def noise(n, steps):
    """Soft patches that repeat without a seam, about -1..1."""
    out = np.zeros((n, n), np.float32)
    for cells, amount in steps:
        g = rng.random((cells, cells), np.float32) * 2 - 1
        big = np.tile(g, (3, 3))
        img = Image.fromarray(big).resize((n * 3, n * 3) if n <= 1024 else (n * 3 // 4, n * 3 // 4), Image.BICUBIC)
        a = np.asarray(img); k = a.shape[0] // 3
        a = a[k:2 * k, k:2 * k]
        if k != n: a = np.asarray(Image.fromarray(a).resize((n, n), Image.BILINEAR))
        out += a * amount
    return out


def save(folder, name, rgb):
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(folder, f'{name}_color.png'))
    with open(os.path.join(folder, f'{name}.vmat'), 'w') as f:
        f.write('// Written by map/paint.py\n"Layer0"\n{\n\tshader "csgo_unlitgeneric.vfx"\n\n\tg_vColorTint "[1.000000 1.000000 1.000000 0.000000]"\n'
                f'\tTextureColor "materials/site_call/{name}_color.png"\n}}\n')


def shadow_mask(n):
    """1 where the sun reaches the floor, and the closeness of walls. Row and column 0 stand for y = top, x = left of the picture."""
    unit = n / GROUND
    sun = np.ones((n, n), np.float32); near = np.zeros((n, n), np.float32)
    boxes = list(WALLS) + [(x - r, x + r, y - r, y + r, h) for x, y, r, h in CRATES]
    px = lambda v: int(round((v + GROUND / 2) * unit))
    for x0, x1, y0, y1, h in boxes:
        near[px(-y1):px(-y0), px(x0):px(x1)] = 1
        steps = int(h * unit) + 1
        for i in range(steps + 1):  # the box slides away from the sun as it goes down
            t = h * i / steps / SUN[2]
            sx, sy = -SUN[0] * t, -SUN[1] * t
            sun[max(0, px(-(y1 + sy))):max(0, px(-(y0 + sy))), max(0, px(x0 + sx)):max(0, px(x1 + sx))] = 0
    soft = lambda a, r: np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    return soft(sun, 1.6), soft(near, 22 * unit)


def main(content):
    folder = os.path.join(content, 'materials', 'site_call'); os.makedirs(folder, exist_ok=True)
    n = 4096
    sun, near = shadow_mask(n)
    grain = noise(n, [(16, .5), (64, .35), (256, .3), (1024, .35)])
    base = np.array([206, 178, 132], np.float32)
    light = (0.50 + 0.50 * sun) * (1 - 0.35 * near) * (1 + 0.10 * grain)
    unit = n / GROUND
    at = ((np.arange(n) + .5) / unit - GROUND / 2)
    xs, ys = at[None, :], -at[:, None]
    # The site: paving, a red edge and a letter-free cross, so that it reads from above
    inside = (xs > SITE[0]) & (xs < SITE[1]) & (ys > SITE[2]) & (ys < SITE[3])
    edge = inside & ~((xs > SITE[0] + 10) & (xs < SITE[1] - 10) & (ys > SITE[2] + 10) & (ys < SITE[3] - 10))
    joint = inside & (((xs - SITE[0]) % 64 < 3) | ((ys - SITE[2]) % 64 < 3))
    tint = np.zeros((n, n), np.uint8); tint[inside] = 1; tint[joint] = 2; tint[edge] = 3
    colours = np.array([base, [188, 150, 122], [140, 108, 86], [196, 66, 44]], np.float32)
    out = np.empty((n, n, 3), np.uint8)
    cool = np.array([.88, .95, 1.12], np.float32)  # shade is lit by the sky
    for c in range(3):
        out[..., c] = np.clip(colours[tint, c] * light * (1 + (cool[c] - 1) * (1 - sun)), 0, 255)
    # The mapping puts the middle of the map at the picture's corner
    save(folder, 'floor', np.roll(out, (n // 2, n // 2), (0, 1)))

    m = 512
    z = (1 - (np.arange(m) + .5) / m) * 256                      # height above the floor for the row, 0 at the bottom
    foot = (1 - .32 * np.exp(-z / 22))[:, None, None]
    plaster = noise(m, [(4, .5), (16, .4), (64, .3), (256, .2)])[..., None]
    band = np.where((z < 40)[:, None, None], .86, 1.0)
    wall = np.array([214, 188, 146], np.float32) * (1 + .07 * plaster) * foot * band
    for kind, k in (('sun', np.array([1.05, 1.03, 1.0])), ('side', np.array([.80, .80, .82])), ('shade', np.array([.52, .55, .62]))):
        save(folder, f'wall_{kind}', wall * k)
    roof = np.array([170, 158, 142], np.float32) * (1 + .10 * noise(m, [(8, .5), (32, .4), (128, .4)])[..., None])
    save(folder, 'roof', roof)

    c = 256
    i = np.arange(c)
    plank = (i % 43 < 2)
    wood = np.array([158, 112, 66], np.float32) * (1 + .12 * noise(c, [(4, .3), (32, .4), (128, .5)])[..., None])
    wood = np.where(plank[:, None, None], wood * .55, wood)
    frame = (i < 22) | (i >= c - 22)
    rim = frame[:, None] | frame[None, :] | (np.abs(i[:, None] - i[None, :]) < 14)
    wood = np.where(rim[..., None], wood * 1.16, wood)
    line = np.zeros((c, c), bool)
    for q in (0, 1, 22, 23, c - 24, c - 23, c - 2, c - 1): line[q] = line[:, q] = True
    wood = np.where(line[..., None], wood * .6, wood)
    for kind, k in (('top', np.array([1.12, 1.1, 1.05])), ('sun', np.array([1.0, .98, .95])), ('side', np.array([.76, .77, .8])), ('shade', np.array([.5, .54, .62]))):
        save(folder, f'crate_{kind}', wood * k)


if __name__ == '__main__': main(sys.argv[1])
