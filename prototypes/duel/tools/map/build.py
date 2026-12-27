# PROTOTYPE - NOT FOR PRODUCTION
# Builds the map's 3D model from layout.py. Names matter: the game finds floor, walls, doors, crates and cars by them.
# Usage: python3 build.py <out.glb>   (needs bpy, shapely)
import bpy, bmesh, math, os, sys, json
import shapely
from shapely.geometry import box
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
OUT = sys.argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene

def col_mat(name, rgb, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; return m
# the game puts its own textures on by these names (mapLook in index.html)
MAP, WALL = col_mat('map_paint', (.6, .5, .36)), col_mat('sandstone', (.62, .5, .36))
M = {'painted': col_mat('crate_green', (.25, .4, .25)), 'wood': col_mat('crate', (.5, .36, .2)), 'fruit': col_mat('crate_ply', (.6, .45, .28)), 'barrel': col_mat('barrel_rust', (.33, .17, .08)),
     'skip': col_mat('container_blue', (.1, .22, .4)), 'car': col_mat('car_paint_faded', (.2, .33, .36)), 'car2': col_mat('car_paint_ochre', (.62, .4, .1)), 'dark': col_mat('car_trim', (.08, .08, .08)), 'door': col_mat('door_planks', (.45, .32, .18)), 'frame': col_mat('door_frame', (.62, .5, .36))}
UV = lambda x, z: (x / L.W, 1 - z / L.H_)
def tris(g): return [list(t.exterior.coords)[:3] for t in shapely.constrained_delaunay_triangles(g).geoms if t.geom_type == 'Polygon'] if not g.is_empty else []
def rings(g):
    for p in getattr(g, 'geoms', [g]):
        if p.geom_type != 'Polygon': continue
        yield p.exterior; yield from p.interiors
def surface(name, items, mats, up=True):   # items: corners (x, height, z), uv, material index
    me = bpy.data.meshes.new(name); ob = bpy.data.objects.new(name, me); scn.collection.objects.link(ob)
    for m in mats: me.materials.append(m)
    bm = bmesh.new(); lay = bm.loops.layers.uv.new()
    for vs, uvs, mi in items:
        try: f = bm.faces.new([bm.verts.new((x, -z, y)) for x, y, z in vs])
        except ValueError: continue
        f.material_index = mi
        for lp, uv in zip(f.loops, uvs): lp[lay].uv = uv
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.normal_update()
    for f in bm.faces:
        if up and f.normal.z < -0.5: f.normal_flip()
    bm.to_mesh(me); bm.free(); return ob

LOW = min(L.DN, -4.6) - 0.2
floor, rest = [], L.inner
pieces = []
for name, poly, f, _ in L.AREAS:
    g = L.G(poly); pc = rest.intersection(g); rest = rest.difference(g.buffer(1e-6))
    if name in ('stairs', 'ledge'):     # steps: one flat strip each
        x0, z0, x1, z1 = g.bounds; n = 8 if name == 'stairs' else 5; a, d = (z0, 3.4 / 8) if n == 8 else (L.OZ - 19.6, 0.4)
        cuts = [z0 - .01] + [a + d * k for k in range(0 if n == 8 else 0, n + 1)] + [z1 + .01]
        for p, q in zip(cuts, cuts[1:]):
            s = pc.intersection(box(x0 - 1, p, x1 + 1, q))
            if not s.is_empty and s.area > .01: h = f(0, (p + q) / 2 - L.OZ); pieces.append((s, lambda x, z, h=h: h))
    else: pieces.append((shapely.segmentize(pc, 0.6), lambda x, z, f=f: f(x - L.OX, z - L.OZ)))
def floor_at(x, z):
    p = shapely.Point(x, z); return next((f(x, z) for g, f in pieces if g.buffer(1e-4).covers(p)), None)
for g, f in pieces:
    # points inside the slopes, so that a rise bends where its profile bends
    x0, z0, x1, z1 = g.bounds; flat = abs(f(x0, z0) - f(x1, z1)) < 1e-6 and abs(f(x0, z1) - f(x1, z0)) < 1e-6 and abs(f((x0 + x1) / 2, (z0 + z1) / 2) - f(x0, z0)) < 1e-6
    parts = [g] if flat else [g.intersection(box(x0 + i, z0 + k, x0 + i + 1, z0 + k + 1)) for i in range(math.ceil(x1 - x0)) for k in range(math.ceil(z1 - z0))]
    for pt in parts:
        for t in tris(pt): floor.append(([(x, f(x, z), z) for x, z in t], [UV(x, z) for x, z in t], 0))
    for r in rings(g):                   # upright faces where this floor stands over a lower one
        c = list(r.coords)
        for (xa, za), (xb, zb) in zip(c[:-1], c[1:]):
            n = math.hypot(xb - xa, zb - za)
            if n < 1e-5: continue
            nx, nz = (zb - za) / n, -(xb - xa) / n; mx, mz = (xa + xb) / 2, (za + zb) / 2
            if g.contains(shapely.Point(mx + .05 * nx, mz + .05 * nz)): nx, nz = -nx, -nz
            o = floor_at(mx + .06 * nx, mz + .06 * nz); h = f(mx, mz)
            if o is None or h - o < 0.04: continue
            ha, hb = f(xa, za), f(xb, zb)
            floor.append(([(xa, LOW, za), (xb, LOW, zb), (xb, hb, zb), (xa, ha, za)], [(0, LOW / 3), (n / 3, LOW / 3), (n / 3, hb / 3), (0, ha / 3)], 1))
surface('Floor', floor, [MAP, WALL])

wall = L.inner.buffer(L.WALL_T, join_style=2, mitre_limit=2).difference(L.inner)
def near_floor(x, z, r=1.6): return max([L.height(x + r * math.cos(a), z + r * math.sin(a), -9) for a in [k * math.pi / 8 for k in range(16)]] + [L.height(x + .3 * math.cos(a), z + .3 * math.sin(a), -9) for a in [k * math.pi / 4 for k in range(8)]] + [0])
topc = {}
def top(x, z):
    k = (round(x, 2), round(z, 2))
    if k not in topc:
        m, sm = near_floor(x, z), L.G(box(L.BRIDGE[0] - 1, L.BRIDGE[1] - 1, L.BRIDGE[2] + 1, L.BRIDGE[3] + 1)).contains(shapely.Point(x, z))
        topc[k] = (L.UP if sm else m) + L.WALL_H
    return topc[k]
W, parts, rest = [], [], wall             # the low stretches (WALL_TOPS) are cut out and built to their own height
for b, y in L.WALL_TOPS: g = L.G(box(*b)); parts.append((rest.intersection(g), lambda x, z, y=y: y)); rest = rest.difference(g)
for g, top_at in parts + [(rest, top)]:
    assert not g.is_empty; seg = shapely.segmentize(g, 3.0)
    for t in tris(seg): W.append(([(x, top_at(x, z), z) for x, z in t], [UV(x, z) for x, z in t], 0))
    for r in rings(seg):
        c, acc = list(r.coords), 0.0
        for (xa, za), (xb, zb) in zip(c[:-1], c[1:]):
            n = math.hypot(xb - xa, zb - za); ta, tb = top_at(xa, za), top_at(xb, zb); u, v = acc / 3, (acc + n) / 3; acc += n
            W.append(([(xa, LOW, za), (xb, LOW, zb), (xb, tb, zb), (xa, ta, za)], [(u, LOW / 3), (v, LOW / 3), (v, tb / 3), (u, ta / 3)], 1))
ob = surface('Walls', W, [MAP, WALL]); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')

# the catwalk's deck over the passage
deck, T, D = L.inner.intersection(box(*L.bridge)), 0.3, []
for t in tris(deck):
    D.append(([(x, L.UP, z) for x, z in t], [UV(x, z) for x, z in t], 0)); D.append(([(x, L.UP - T, z) for x, z in t[::-1]], [(x / 3, z / 3) for x, z in t[::-1]], 1))
for r in rings(deck):
    c = list(r.coords)
    for (xa, za), (xb, zb) in zip(c[:-1], c[1:]):
        n = math.hypot(xb - xa, zb - za) / 3; D.append(([(xa, L.UP - T, za), (xb, L.UP - T, zb), (xb, L.UP, zb), (xa, L.UP, za)], [(0, 0), (n, 0), (n, .1), (0, .1)], 1))
surface('Bridge_Short', D, [MAP, WALL], up=False)

def cube(name, x, z, w, d, y0, y1, mat, turn=0.0, bevel=0.0, frame=True):   # x, z in the measuring frame; turn: degrees, x towards z
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x + L.OX, -(z + L.OZ), (y0 + y1) / 2), rotation=(0, 0, -math.radians(turn)))
    o = bpy.context.object; o.scale = (w, d, y1 - y0); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.name = name; o.data.materials.append(mat)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=3.0 if mat is WALL else 1.2); bpy.ops.object.mode_set(mode='OBJECT')
    if bevel: b = o.modifiers.new('bev', 'BEVEL'); b.width = bevel; b.segments = 2
    return o
x0, z0, x1, z1 = L.BRIDGE; TOP = L.UP + L.WALL_H
cube('BridgeWall_West', x0 + .2, (z0 + z1) / 2, .5, z1 - z0 + .3, L.UP - .3, TOP, WALL)       # the catwalk is closed off from the middle's side
for n, a, b, c, d, y0, y1 in L.LOW: cube(n, (a + c) / 2, (b + d) / 2, c - a, d - b, y0, y1, WALL)
for i, (k, x, z, w, d, turn, y0, y1) in enumerate(L.CRATES):
    f = L.h_m(x, z); tier = y0 > f + .45; cube(f'Crate{k.title()}{"Top" if tier else ""}_{i:02d}', x, z, w, d, y0, y1, M[k], turn, .03)
for i, (x, z) in enumerate(L.BARRELS):
    bpy.ops.mesh.primitive_cylinder_add(radius=.39, depth=1.15, vertices=16, location=(x + L.OX, -(z + L.OZ), .575)); o = bpy.context.object; o.name = f'Barrel_{i:02d}'; o.data.materials.append(M['barrel'])
x, z, w, d, h = L.SKIP; cube('Container_Blue', x, z, w, d, 0, h, M['skip'], 0, .05)
for (n, x, z, turn), m in zip(L.CARS, (M['car'], M['car2'])):                      # plain shapes: the game stands Meshy models in their place
    parts = [cube('p', x, z, 2.1, 5.2, 0.2, .95, m), cube('p', x, z + .2, 1.9, 2.4, .95, 1.5, m)]
    for dx in (-.95, .95):
        for dz in (-1.6, 1.6): parts.append(cube('p', x + dx, z + dz, .25, .7, 0, .7, M['dark']))
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in parts]; bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
    o = bpy.context.object; o.name = n; bpy.context.scene.cursor.location = (x + L.OX, -(z + L.OZ), 0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR'); o.rotation_euler = (0, 0, math.radians(turn))
for k, (n, a, b, z, y, h) in enumerate(L.DOORS):
    w = (b - a) / 2 - .05
    for hx, s in ((a, 1), (b, -1)):
        o = cube('MidDoor', hx, z, w, .12, y, y + h, M['door'])
        for v in o.data.vertices: v.co.x += s * w / 2; v.co.z += h / 2
        o.location.z = y; o.name = f'MidDoor_{n}_{"W" if s > 0 else "E"}'
    cube(f'MidDoorLintel_{n}', (a + b) / 2, z, b - a + .5, .5, y + h + .1, y + h + .5, M['frame'])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True)
print('built', OUT, os.path.getsize(OUT) >> 10, 'KB')
