# PROTOTYPE - NOT FOR PRODUCTION
# Writes assets/nav.js: a 0.5 m grid of where a fighter can stand, what can be seen through, and floor heights, from layout.py.
# Usage: python3 nav.py <out nav.js>
import json, math, os, sys
import numpy as np, shapely
from shapely.geometry import box
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
R = 0.5; nx, nz = math.ceil(L.W / R), math.ceil(L.H_ / R); CELL = 157.3; S = 6 / CELL
move = L.inner.buffer(-0.38, join_style=2, mitre_limit=3)                        # keeps a fighter's body off the walls
stop = [L.crate_poly(x, z, w, d, t, .25) for _, x, z, w, d, t, y0, _ in L.CRATES if y0 < L.h_m(x, z) + .45]
stop += [L.G(shapely.Point(x, z).buffer(.62)) for x, z in L.BARRELS] + [L.crate_poly(x, z, 2.1, 5.2, -t, .25) for _, x, z, t in L.CARS] + [L.crate_poly(L.SKIP[0], L.SKIP[1], L.SKIP[2], L.SKIP[3], 0, .25)]
stop += [L.G(box(a, b, c, d)).buffer(.25, join_style=2) for n, a, b, c, d, _, _ in L.LOW if n != 'SiteCurb_Catwalk']   # that one hangs over the passage: a man walks under it
stop = shapely.unary_union(stop); X, Z = np.meshgrid((np.arange(nx) + .5) * R, (np.arange(nz) + .5) * R)
P = shapely.points(X.ravel(), Z.ravel()); see = shapely.contains(L.inner, P); walk = shapely.contains(move, P) & ~shapely.contains(stop, P)
h = [round(L.height(p.x, p.y, 0) * 10) for p in P]
b = L.bridge
nav = dict(res=R, nx=nx, nz=nz, cellPx=CELL, metresPerPx=S, walk=''.join('01'[int(v)] for v in walk), sight=''.join('01'[int(v)] for v in see), h=h,
           bridge=[*[round(v, 3) for v in b], L.DN, L.UP], bridgeWallX=round(b[0] + .85, 2), cellM=6, levelY=[L.DN, 0, L.UP], slots=[])
open(sys.argv[1], 'w').write('// PROTOTYPE - NOT FOR PRODUCTION\n// Made by tools/map/nav.py from tools/map/layout.py\nwindow.NAV=' + json.dumps(nav, separators=(',', ':')) + ';\n')
print(nx, nz, int(walk.sum()), 'cells to stand on')
