# PROTOTYPE - NOT FOR PRODUCTION
# Paints the map's look, all in code: zone floors, walls, crate, and the mask that says which floor lies where.
# Usage: python3 tools/skin.py   (writes assets/skin.js; needs numpy and opencv)
import base64, json, math, os, re, struct
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.dirname(HERE)
rng = np.random.default_rng(11)
S = 6.0 / 157.3; DS = 1.344            # metres per picture pixel; the person's grid picture to the mask's pixels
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

def asphalt():   # Long: grey, dusty, a few cracks and patched squares; 6 m a tile
    n1, n2, n3 = noise(N, 4), noise(N, 16), noise(N, 64, 2)
    img = lerp(rgb('#7f7b76'), rgb('#928d86'), n1) * (0.9 + 0.1 * n2 + 0.1 * n3)[..., None]
    img = lerp(img, rgb('#a89a86'), np.clip((noise(N, 4) - 0.55) * 3, 0, 1) * 0.8)       # dust
    for x, y, w, h in [(130, 560, 210, 150), (640, 170, 150, 230)]:                        # repairs
        m = np.zeros((N, N), np.float32); cv2.rectangle(m, (x, y), (x + w, y + h), 1, -1); m = blur(m, 2)
        img = lerp(img, img * 0.9, m)
    return paint(relief(img, blur(cracks(N, 2, 24, 2), 0.8)))
def concrete():  # Site: pale slabs with joints; 6 m a tile, slabs 3 x 3 m
    n1, n2 = noise(N, 4), noise(N, 32, 3)
    img = lerp(rgb('#b5ac9d'), rgb('#c8bfae'), n1) * (0.95 + 0.09 * n2)[..., None]
    j = np.zeros((N, N), np.float32); h = N // 2
    for r in range(2):
        for c in range(2):
            t = rng.uniform(0.94, 1.03); img[r * h:(r + 1) * h, c * h:(c + 1) * h] *= t
    for k in (0, h): j[k:k + 5] = 1; j[:, k:k + 5] = 1
    img = lerp(img, img * 0.84, np.clip((noise(N, 8) - 0.68) * 5, 0, 1))                   # stains
    return paint(relief(img, np.maximum(blur(j, 1), 0.8 * blur(cracks(N, 3, 14, 2), 0.8))))
def wall():      # Walls: taupe plaster, stone blocks showing where it has fallen off; 6 m a tile
    n1, n2 = noise(N, 4), noise(N, 32, 3)
    plaster = lerp(rgb('#8f7561'), rgb('#a68a72'), n1) * (0.93 + 0.13 * n2)[..., None]
    stone = np.ones((N, N, 3), np.float32) * rgb('#86705e'); gap = np.zeros((N, N), np.float32); rows = 8; bh = N // rows
    for r in range(rows):
        xs = [int(v) for v in np.cumsum(np.r_[rng.integers(0, 90), rng.integers(150, 260, 8)]) if v < N - 60]
        gap[r * bh:r * bh + 6] = 1
        for a, b in zip(xs, xs[1:] + [xs[0] + N]):
            t = rng.uniform(0.86, 1.14); col = [c % N for c in range(a, b)]; stone[r * bh:(r + 1) * bh, col] *= t
            gap[r * bh:(r + 1) * bh, [c % N for c in range(a, a + 6)]] = 1
    stone = relief(stone * (0.92 + 0.15 * n2)[..., None], blur(gap, 1.2), 0.9)
    edge = np.clip((noise(N, 4) + 0.12 * noise(N, 64, 2) - 0.71) * 14, 0, 1)
    img = lerp(plaster, stone, edge)
    rim = np.clip(blur(edge, 3) - blur(np.roll(edge, (5, 4), (0, 1)), 3), 0, 1)            # shade under the plaster's lip
    return paint(img * (1 - 0.7 * rim)[..., None])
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

def zones():
    """R: asphalt, G: concrete, B: light left by walls and objects standing on the floor (255 = open floor). Same frame as the map's floor picture."""
    m = cv2.imread(os.path.join(HERE, 'mask.png'), 0); H, W = m.shape; k = 0.5
    z = np.zeros((H, W, 3), np.float32)
    def area(ch, *r):
        for x0, y0, x1, y1 in r: z[int(y0 * DS):int(y1 * DS), int(x0 * DS):int(x1 * DS), ch] = 1
    area(0, (812, 250, 1140, 1470), (790, 552, 812, 860), (452, 855, 812, 1098), (590, 1098, 812, 1470))
    area(1, (340, 180, 812, 412), (675, 30, 1070, 250), (812, 180, 815, 412))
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
    z[..., :2] = cv2.GaussianBlur(z[..., :2], (0, 0), 5); z[..., 2] = ao
    return cv2.resize((z * 255).astype(np.uint8), None, fx=k, fy=k, interpolation=cv2.INTER_AREA)

def uri(img, ext, *q):
    ok, b = cv2.imencode(ext, img[..., ::-1], list(q)); return f'data:image/{"png" if ext == ".png" else "jpeg"};base64,' + base64.b64encode(b).decode()
J = (cv2.IMWRITE_JPEG_QUALITY, 86)
parts = {'asphalt': asphalt(), 'concrete': concrete(), 'wall': wall(), 'crate': crate(), 'zones': zones(),
         'noise': (np.dstack([noise(256, 4), noise(256, 8), noise(256, 32, 3)]) * 255).astype(np.uint8)}
with open(os.path.join(GAME, 'assets/skin.js'), 'w') as f:
    f.write('// Made by tools/skin.py: the map\'s painted textures.\nwindow.SKIN=' + json.dumps({k: uri(v, '.png') if k in ('zones', 'noise') else uri(v, '.jpg', *J) for k, v in parts.items()}) + ';\n')
if os.environ.get('PREVIEW'):
    for k, v in parts.items(): cv2.imwrite(os.path.join(os.environ['PREVIEW'], k + '.jpg'), v[..., ::-1])
print({k: v.shape for k, v in parts.items()}, os.path.getsize(os.path.join(GAME, 'assets/skin.js')))
