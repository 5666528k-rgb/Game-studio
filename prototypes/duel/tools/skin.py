# PROTOTYPE - NOT FOR PRODUCTION
# Paints the map's look, all in code: walls, crate, and the soft shade round walls and objects.
# Usage: python3 tools/skin.py   (writes assets/skin.js; needs numpy and opencv)
import base64, json, math, os, re, struct
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.dirname(HERE)
rng = np.random.default_rng(11)
S = 6.0 / 157.3           # metres per picture pixel
N = 1024

def noise(n, cells, octaves=4):
    """Seamless value noise, 0..1; cells is a power of two."""
    out = np.zeros((n, n), np.float32); amp = 1.0
    for o in range(octaves):
        c = cells * 2 ** o; g = np.pad(rng.random((c, c)).astype(np.float32), 2, 'wrap'); k = n // c
        out += amp * cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)[2 * k:2 * k + n, 2 * k:2 * k + n]; amp *= 0.5
    return (out - out.min()) / (out.max() - out.min())
def blur(a, s):
    p = int(s * 3) + 1; return cv2.GaussianBlur(np.pad(a, [(p, p), (p, p)] + [(0, 0)] * (a.ndim - 2), 'wrap'), (0, 0), s)[p:-p, p:-p]
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
def lerp(a, b, t): return a + (b - a) * t[..., None]
def paint(img):
    """Flatten small grain into brush-like patches, as in the fighters' hand-painted style."""
    a = np.pad(np.clip(img, 0, 255).astype(np.uint8), [(32, 32), (32, 32), (0, 0)], 'wrap')
    for _ in range(2): a = cv2.bilateralFilter(a, 9, 28, 7)
    return a[32:-32, 32:-32]
def cracks(n, count, length, width):
    """Dark wandering lines that wrap around the edges."""
    m = np.zeros((n, n), np.uint8)
    for _ in range(count):
        p = rng.random(2) * n; a = rng.random() * 6.28
        for _ in range(length):
            a += rng.normal(0, 0.24); q = p + 14 * np.array([math.cos(a), math.sin(a)])
            for dx in (-n, 0, n):
                for dy in (-n, 0, n): cv2.line(m, tuple(int(v) for v in p + (dx, dy)), tuple(int(v) for v in q + (dx, dy)), 255, width, cv2.LINE_AA)
            p = q
    return m.astype(np.float32) / 255
def relief(img, dark, light=0.5):
    """A dark line with a lit lower-right lip: painted depth."""
    lip = np.clip(np.roll(dark, (3, 3), (0, 1)) - dark, 0, 1)
    return img * (1 - 0.5 * dark[..., None]) + 34 * light * lip[..., None]

def plaster():   # Even plaster with trowel marks, hairline cracks and a few chips; 6 m a tile, tinted by the game
    n1, n2 = noise(N, 4), noise(N, 32, 3); st = cv2.resize(noise(N, 16, 3)[:, ::4].copy(), (N, N), interpolation=cv2.INTER_CUBIC)
    img = np.ones((N, N, 3), np.float32) * 205 * (0.86 + 0.16 * n1 + 0.08 * n2 + 0.07 * st)[..., None]
    chip = np.clip((noise(N, 8) + 0.15 * noise(N, 64, 2) - 0.88) * 14, 0, 1); img = lerp(img, rgb('#8d7a68') * (0.85 + 0.3 * n2)[..., None], chip)
    rim = np.clip(blur(chip, 3) - blur(np.roll(chip, (5, 4), (0, 1)), 3), 0, 1)
    return paint(relief(img * (1 - 0.8 * rim)[..., None], blur(cracks(N, 4, 22, 2), 0.8)))
def blocks(rows, lo, hi, base, spread, seed):   # Masonry: courses of uneven stones, each with its own tone, lit edge and soft corners
    r0 = np.random.default_rng(seed); img = np.zeros((N, N, 3), np.float32); hgt = np.zeros((N, N), np.float32); ys = np.linspace(0, N, rows + 1).astype(int)
    if rows < 10: ys[1:-1] += r0.integers(-14, 15, rows - 1)
    for y0, y1 in zip(ys, ys[1:]):
        x = o = int(r0.integers(0, lo))
        while x < o + N:
            w = int(r0.integers(lo, hi)); w = w if o + N - x - w > lo else o + N - x; g = 3 if rows > 10 else 5
            t = np.zeros((y1 - y0, w), np.float32); cv2.rectangle(t, (g, g), (w - g - 1, y1 - y0 - g - 1), 1, -1); t = cv2.GaussianBlur(t, (0, 0), g * 0.8)
            c = rgb(base) * r0.uniform(1 - spread, 1 + spread) * (1 + r0.uniform(-0.05, 0.05) * np.array([1, 0, -1.4], np.float32)); col = [v % N for v in range(x, x + w)]
            img[np.ix_(range(y0, y1), col)] = c; hgt[np.ix_(range(y0, y1), col)] = t; x += w
    hgt = np.clip(hgt * 1.5 - 0.35 * noise(N, 16, 4), 0, 1); lit = np.clip(hgt - blur(np.roll(hgt, (4, 3), (0, 1)), 2), -1, 1)
    return paint(img * (0.42 + 0.58 * hgt)[..., None] * (0.9 + 0.2 * noise(N, 32, 3))[..., None] + 46 * lit[..., None])
def crate():     # One pale crate; the game tints it green, red or ochre
    n = 512; g = cv2.resize(noise(512, 8, 5)[:, ::8].copy(), (n, n), interpolation=cv2.INTER_CUBIC)
    img = np.ones((n, n, 3), np.float32) * 196 * (0.86 + 0.22 * g)[..., None]; d = np.zeros((n, n), np.float32)
    for k in range(1, 5): y = 40 + k * 86; img[y - 86:y] *= rng.uniform(0.86, 1.0); d[y - 4:y + 3, 44:-44] = 1
    fr = np.zeros((n, n), np.float32); cv2.line(fr, (40, 40), (n - 40, n - 40), 1, 58); b = 56
    fr[:b] = fr[-b:] = 1; fr[:, :b] = fr[:, -b:] = 1
    img = lerp(img, np.ones_like(img) * 236 * (0.9 + 0.14 * g.T)[..., None], fr)
    sh = np.clip(cv2.GaussianBlur(np.roll(fr, (9, 7), (0, 1)), (0, 0), 4) - fr, 0, 1); img *= (1 - 0.55 * sh)[..., None]
    ed = cv2.morphologyEx(fr, cv2.MORPH_GRADIENT, np.ones((3, 3))); img *= (1 - 0.35 * np.maximum(d * (1 - fr), ed))[..., None]
    for x in (28, n - 28):
        for y in (28, n - 28, n // 2): cv2.circle(img, (x, y), 8, (110, 110, 110), -1, cv2.LINE_AA); cv2.circle(img, (x - 2, y - 2), 4, (205, 205, 205), -1, cv2.LINE_AA)
    img[:7] *= 0.62; img[-7:] *= 0.62; img[:, :7] *= 0.62; img[:, -7:] *= 0.62
    return cv2.bilateralFilter(np.clip(img, 0, 255).astype(np.uint8), 9, 26, 7)

def shade():
    """The light left by walls and objects standing on the floor (255 = open floor), as grey. Same frame as the map's floor picture."""
    m = cv2.imread(os.path.join(HERE, 'mask.png'), 0); H, W = m.shape; k = 0.5
    z = np.zeros((H, W, 3), np.float32)
    walls = (cv2.erode((m > 127).astype(np.uint8), np.ones((29, 29))) == 0).astype(np.uint8)
    d = cv2.distanceTransform(1 - walls, cv2.DIST_L2, 5) * S
    ao = 1 - 0.42 * np.exp(-d / 0.55)
    glb = base64.b64decode(re.search(r'"(Z2x[A-Za-z0-9+/=]+)"', open(os.path.join(GAME, 'assets/map.glb.js')).read()).group(1))
    j = json.loads(glb[20:20 + struct.unpack('<I', glb[12:16])[0]]); sh = np.zeros((H, W), np.float32)
    for n in j['nodes']:
        nm = n.get('name', '')
        if 'mesh' not in n or not re.match('Crate|Barrel|Car|Container|Sack', nm) or nm in ('Barrel', 'Barrel.001'): continue
        a = [j['accessors'][p['attributes']['POSITION']] for p in j['meshes'][n['mesh']]['primitives']]; s = n.get('scale', [1, 1, 1]); t = n['translation']; q = n.get('rotation', [0, 0, 0, 1])
        x0, x1 = min(b['min'][0] for b in a) * s[0], max(b['max'][0] for b in a) * s[0]; z0, z1 = min(b['min'][2] for b in a) * s[2], max(b['max'][2] for b in a) * s[2]
        w = 2 * math.atan2(q[1], q[3]); c, si = math.cos(w), math.sin(w)
        cv2.fillPoly(sh, [np.array([((t[0] + x * c + y * si) / S, (t[2] - x * si + y * c) / S) for x, y in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))], np.int32)], 1)
    for x0, z0, x1, z1 in [(31.1, 54.2, 32.7, 55.8), (26.7, 10.6, 30.1, 14.1)]: sh[int(z0 / S):int(z1 / S), int(x0 / S):int(x1 / S)] = 1   # MAPDATA.props
    ao *= 1 - 0.62 * np.clip(cv2.GaussianBlur(sh, (0, 0), 0.22 / S) * 1.7, 0, 1)
    z[:] = ao[..., None]
    return cv2.resize((z * 255).astype(np.uint8), None, fx=k, fy=k, interpolation=cv2.INTER_AREA)

def uri(img, ext, *q):
    ok, b = cv2.imencode(ext, img[..., ::-1], list(q)); return f'data:image/{"png" if ext == ".png" else "jpeg"};base64,' + base64.b64encode(b).decode()
J = (cv2.IMWRITE_JPEG_QUALITY, 86)
parts = {'plaster': plaster(), 'stone': blocks(7, 150, 330, '#b09b84', 0.16, 5), 'brick': blocks(22, 88, 128, '#a5876c', 0.17, 9), 'crate': crate(), 'shade': shade(),
         'noise': (np.dstack([noise(256, 4), noise(256, 8), noise(256, 32, 3)]) * 255).astype(np.uint8)}
with open(os.path.join(GAME, 'assets/skin.js'), 'w') as f:
    f.write('// Made by tools/skin.py: the map\'s painted textures.\nwindow.SKIN=' + json.dumps({k: uri(v, '.png') if k in ('shade', 'noise') else uri(v, '.jpg', *J) for k, v in parts.items()}) + ';\n')
if os.environ.get('PREVIEW'):
    for k, v in parts.items(): cv2.imwrite(os.path.join(os.environ['PREVIEW'], k + '.jpg'), v[..., ::-1])
print({k: v.shape for k, v in parts.items()}, os.path.getsize(os.path.join(GAME, 'assets/skin.js')))
