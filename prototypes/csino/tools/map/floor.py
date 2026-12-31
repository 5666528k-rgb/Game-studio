# PROTOTYPE - NOT FOR PRODUCTION
# The floor's picture for the plan in layout.py, laid anew from the old painted floor: sand, cobbles and the site's tiles are cut
# out of the cleaned paint (tools/floor.py with CLEAN=) and quilted, so no piece is stretched; then redrawn finer.
# Usage: python3 floor.py <clean.png> <realesr-general-x4v3.pth> <out floor.js>    (PLAIN=x.jpg: only the picture before the slow part)
import base64, json, os, sys
import cv2, numpy as np, shapely
from shapely.geometry import box
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import layout as L
src, weights, out = sys.argv[1:4]; im = cv2.imread(src); rng = np.random.default_rng(5)
WPX, HPX = round(L.W * L.PPM), round(L.H_ * L.PPM)
FROM = {'cobble': (30, 640, 146, 1390), 'sand': (1415, 500, 1527, 950), 'tile': (610, 300, 1080, 545)}   # places on the old floor
def quilt(ex, need, B, O):
    """Fill `need` with squares of the sample whose edges agree, cut along the best seam."""
    o = np.zeros((HPX + B, WPX + B, 3), np.uint8); S = B - O; g = ex.astype(np.float32); hh, ww = ex.shape[:2]
    for y in range(0, HPX, S):
        for x in range(0, WPX, S):
            if not need[y:y + B, x:x + B].any(): continue
            old = o[y:y + B, x:x + B].copy(); m = np.zeros((B, B), np.float32)
            if y and need[max(0, y - S):y, x:x + B].any(): m[:O] = 1
            if x and need[y:y + B, max(0, x - S):x].any(): m[:, :O] = 1
            m *= (old.sum(2) > 0)
            if m.any():
                r = cv2.matchTemplate(g, old.astype(np.float32), cv2.TM_SQDIFF, mask=np.dstack([m] * 3)); lim = np.sort(r.ravel())[12]; c = np.argwhere(r <= lim); a, b = c[rng.integers(len(c))]
            else: a, b = rng.integers(hh - B + 1), rng.integers(ww - B + 1)
            new = ex[a:a + B, b:b + B]; keep = np.zeros((B, B), np.float32); e = ((new.astype(np.float32) - old) ** 2).sum(2)
            for t in (0, 1):
                mm = m.T if t else m
                if not mm[:O].any(): continue
                q = (e.T if t else e)[:O]; cost = q.copy()                     # the cheapest way across the overlap
                for k in range(1, B): cost[:, k] += np.minimum(np.minimum(np.r_[1e18, cost[:-1, k - 1]], cost[:, k - 1]), np.r_[cost[1:, k - 1], 1e18])
                i = int(cost[:, -1].argmin()); s = np.zeros((B, B), np.float32)
                for k in range(B - 1, -1, -1):
                    s[:i, k] = 1
                    if k: lo = max(0, i - 1); i = lo + int(cost[lo:i + 2, k - 1].argmin())
                keep = np.maximum(keep, s.T if t else s)
            keep = cv2.GaussianBlur(keep * (old.sum(2) > 0), (0, 0), 1)[..., None]; o[y:y + B, x:x + B] = (old * keep + new * (1 - keep)).astype(np.uint8)
    return o[:HPX, :WPX]
def fill(g):
    m = np.zeros((HPX, WPX), np.uint8)
    for p in getattr(g, 'geoms', [g]):
        cv2.fillPoly(m, [np.round(np.array(p.exterior.coords) * L.PPM).astype(np.int32)], 255); [cv2.fillPoly(m, [np.round(np.array(i.coords) * L.PPM).astype(np.int32)], 0) for i in p.interiors]
    return m > 0
seen = fill(L.inner.buffer(1.0)); paint = {k: np.zeros((HPX, WPX), np.float32) for k in FROM}; left = seen.copy()
for _, g, _, k in L.AREAS: m = fill(L.G(g).buffer(.6)) & left; paint[k][m] = 1; left &= ~m
paint['sand'][left] = 1
# cobbled ways across the sand, as on the old floor
ways = fill(L.G(shapely.unary_union([box(33.4, -58.8, 39.2, -19.7), box(26, -57.5, 34, -52.5), box(13, -26.5, 34, -21), box(14, -21, 18.4, -4), box(12, -4, 17.6, 10.6), box(-13, 12.4, 9.8, 15.6), box(-12, -20, -7.2, -13), box(-5, -39, 13, -36.6)])))
paint['cobble'][ways & (paint['sand'] > 0)] = 1; paint['sand'][paint['cobble'] > 0] = 0
wob = cv2.resize(rng.random((HPX // 14, WPX // 14)).astype(np.float32), (WPX, HPX), interpolation=cv2.INTER_CUBIC) - .5
hard = fill(L.G(shapely.unary_union([g for n, g, _, _ in L.AREAS if n in ('site', 'stairs', 'ledge')])).buffer(.2))   # built floors end straight
total = np.zeros((HPX, WPX, 3), np.float32); wsum = np.zeros((HPX, WPX), np.float32)
for k, (x0, y0, x1, y1) in FROM.items():
    soft = np.clip((cv2.GaussianBlur(paint[k], (0, 0), 9) - .5 + wob * .55) * 7 + .5, 0, 1); w = np.where(hard | (cv2.GaussianBlur(paint['tile'], (0, 0), 4) > .01), paint[k], soft) if k != 'tile' else paint[k]
    B, O = (56, 18) if k == 'cobble' else (72, 22); q = quilt(im[y0:y1, x0:x1], cv2.dilate((w > 0).astype(np.uint8), np.ones((9, 9))) > 0, B, O); total += q * (w[..., None] + 1e-4 * (q.sum(2, keepdims=True) > 0)); wsum += w + 1e-4 * (q.sum(2) > 0)
f = np.clip(total / np.maximum(wsum, 1e-6)[..., None], 0, 255).astype(np.uint8); f[~seen] = 0
if os.environ.get('PLAIN'): cv2.imwrite(os.environ['PLAIN'], f)
if weights == '-': sys.exit()
upscale = __import__('upscale').make(weights)
def finer(k, a, b, c, e):
    big = upscale(f[b:e, a:c, ::-1].copy())[..., ::-1]; soft = cv2.resize(f[b:e, a:c], (big.shape[1], big.shape[0]), interpolation=cv2.INTER_CUBIC)
    return cv2.resize(cv2.addWeighted(big, .88, soft, .12, 0), (round((c - a) * k), round((e - b) * k)), interpolation=cv2.INTER_AREA)
s0 = L.G(box(5.5, -79, 42, -50)).bounds; X0, Y0, X1, Y1 = [round(v * L.PPM) for v in s0]; Y0 = max(0, Y0)
whole, site = finer(1.68, 0, 0, WPX, HPX), finer(3, X0, Y0, X1, Y1)       # 1.68: the packer takes 12.58 million pixels at most
uri = lambda i, q: 'data:image/jpeg;base64,' + base64.b64encode(cv2.imencode('.jpg', i, [cv2.IMWRITE_JPEG_QUALITY, q])[1]).decode()
open(out, 'w').write("// Made by tools/map/floor.py: the painted floor laid out anew, redrawn finer; the site finer still.\nwindow.FLOOR=" + json.dumps({'base': uri(whole, 88), 'site': uri(site, 88), 'box': [X0 / WPX, Y0 / HPX, X1 / WPX, Y1 / HPX]}) + ';\n')
print(whole.shape, site.shape, os.path.getsize(out))
