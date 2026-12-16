# PROTOTYPE - NOT FOR PRODUCTION
# Builds assets/nav.js: a 0.5 m walk grid with floor heights for the A-approach map.
# Mirrors the zones and wall offsets of art/map3d/src/build.py (the map's own build script).
# Usage: python3 build_nav.py <mask.png> <map.glb> <out nav.js> [slots.json]   (the map's spot names and codes)
import sys, json, struct, math
import cv2, numpy as np, shapely
from shapely.geometry import Polygon, MultiPolygon, box
from shapely.ops import unary_union
mask_path, glb_path, out = sys.argv[1:4]
CELL = 157.3; S = 6.0 / CELL; DS = 1.344; WALL_T = 14; LVL = 2.7; LVL_DN = 3.0  # map of 2026-12-16: 1 cell = 6 m, site +2.7 m, tunnel/pit -3 m
m = cv2.imread(mask_path, 0)
cnts, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
polys = []
for i, c in enumerate(cnts):
    if hier[0][i][3] != -1: continue
    shell = c[:, 0, :].astype(float); holes = []; ch = hier[0][i][2]
    while ch != -1:
        hc = cnts[ch][:, 0, :].astype(float)
        if len(hc) > 3 and cv2.contourArea(cnts[ch]) > 3000: holes.append(hc)
        ch = hier[0][ch][0]
    if len(shell) > 3: polys.append(Polygon(shell, holes))
walk = unary_union(polys).buffer(0).simplify(2.5)
walk = max(walk.geoms, key=lambda g: g.area) if isinstance(walk, MultiPolygon) else walk
inner = walk.buffer(-WALL_T, join_style=2, mitre_limit=3)
move = inner.buffer(-10, join_style=2, mitre_limit=3)   # keeps a fighter's body off the walls
def drect(x0, y0, x1, y1): return box(x0 * DS, y0 * DS, x1 * DS, y1 * DS)
def lin(y0, h0, y1, h1):
    return lambda x, y: h0 + (h1 - h0) * min(1, max(0, (y / DS - y0) / (y1 - y0)))
def linx(x0, h0, x1, h1):
    return lambda x, y: h0 + (h1 - h0) * min(1, max(0, (x / DS - x0) / (x1 - x0)))
const = lambda h: (lambda x, y: h)
ZONES = [
    (drect(640, 412, 812, 545), linx(640, -LVL_DN, 812, 0)),
    (unary_union([drect(0, 170, 160, 700), drect(130, 412, 640, 545), drect(245, 290, 345, 420)]), const(-LVL_DN)),
    (unary_union([drect(340, 180, 812, 412), drect(675, 40, 818, 200), drect(340, 180, 474, 590), drect(812, 40, 1070, 250)]), const(LVL)),
    (drect(340, 590, 474, 708), lin(590, LVL, 708, 0)),
    (drect(812, 250, 1070, 410), lin(250, LVL, 410, 0)),
    (drect(0, 700, 130, 1100), lin(700, -LVL_DN, 1100, 0)),
    (drect(803, 1090, 954, 1180), lin(1090, 0, 1180, -LVL_DN)),
    (drect(800, 1180, 952, 1460), const(-LVL_DN)),
]
def H(x, y):
    p = shapely.Point(x, y)
    for poly, f in ZONES:
        if poly.contains(p): return f(x, y)
    return 0.0
BR = drect(340, 412, 474, 545).bounds  # catwalk over the tunnel, px
R = 0.5
nx = math.ceil(1532 * S / R); nz = math.ceil(2688 * S / R)
# props from the map file block movement
b = open(glb_path, 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + l])
props = []
for n in j['nodes']:
    nm = n.get('name', '')
    if 'mesh' in n and nm.startswith(('Crate', 'Barrel', 'Car', 'Container', 'Sack')):
        acc = j['accessors'][j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']]
        sc = n.get('scale', [1, 1, 1]); t = n['translation']
        hx = max(abs(acc['min'][0]), abs(acc['max'][0])) * sc[0]; hz = max(abs(acc['min'][2]), abs(acc['max'][2])) * sc[2]
        props.append((t[0] - hx - .3, t[2] - hz - .3, t[0] + hx + .3, t[2] + hz + .3))
# Walls modelled as their own objects (bounds in world metres, glTF: x, y up, z): full-height ones block
# sight and movement; low ones (fence, parapet, curb) only movement; the game makes them low cover.
def bounds(nm):
    for n in j['nodes']:
        if n.get('name') == nm and 'mesh' in n:
            acc = j['accessors'][j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']]
            t = n.get('translation', [0, 0, 0]); sc = n.get('scale', [1, 1, 1])
            return (t[0] + acc['min'][0] * sc[0], t[2] + acc['min'][2] * sc[2], t[0] + acc['max'][0] * sc[0], t[2] + acc['max'][2] * sc[2])
    return None
walls_extra = [b for b in map(bounds, ['ShortWall_C3', 'MidDoorJamb_W', 'MidDoorJamb_E', 'LongDoorJamb_W', 'LongDoorJamb_E']) if b]
walls_extra = [(a - .3, b, c + .3, d) if nm == 0 else (a - .2, b - .2, c + .2, d + .2) for nm, (a, b, c, d) in enumerate(walls_extra)]
low_walls = [(a - .3, b - .3, c + .3, d + .3) for a, b, c, d in (bounds(nm) for nm in ['MidFence', 'PitParapet', 'SiteCurb_South']) if a is not None]
bw = bounds('BridgeWall_West')
walk_s, sight_s, hs = [], [], []
for iz in range(nz):
    for ix in range(nx):
        x = (ix + .5) * R; z = (iz + .5) * R; px, py = x / S, z / S
        pt = shapely.Point(px, py)
        ok = move.contains(pt); see = inner.contains(pt)
        if any(a <= x <= c and bb <= z <= d for a, bb, c, d in props + low_walls): ok = False
        if any(a <= x <= c and bb <= z <= d for a, bb, c, d in walls_extra): ok = False; see = False
        walk_s.append('1' if ok else '0'); sight_s.append('1' if see else '0')
        hs.append(round(H(px, py) * 10))
slots = []
for n in j['nodes']:
    if n.get('name', '').startswith('Slot_'):
        t = n['translation']; slots.append([n['name'], round(t[0], 2), round(t[1], 2), round(t[2], 2)])
slots.sort()
if len(sys.argv) > 4:  # the map's own names for the spots ("Гусь", "Двойной"...), codes and defence marks
    meta = {e['id']: e for e in json.load(open(sys.argv[4]))}
    slots = [sl + [meta.get(sl[0], {}).get('name', ''), meta.get(sl[0], {}).get('code', ''), bool(meta.get(sl[0], {}).get('defense_spot'))] for sl in slots]
nav = dict(res=R, nx=nx, nz=nz, cellPx=CELL, metresPerPx=S, walk=''.join(walk_s), sight=''.join(sight_s), h=hs,
           bridge=[BR[0] * S, BR[1] * S, BR[2] * S, BR[3] * S, -LVL_DN, LVL], bridgeWallX=round(bw[2] + .4, 2) if bw else None,
           cellM=round(CELL * S, 3), levelY=[-LVL_DN, 0, LVL], slots=slots)
open(out, 'w').write('// PROTOTYPE - NOT FOR PRODUCTION\n// Made by tools/build_nav.py from the map mask and map.glb\nwindow.NAV=' + json.dumps(nav, separators=(',', ':')) + ';\n')
print(nx, nz, sum(c == '1' for c in walk_s), BR)
