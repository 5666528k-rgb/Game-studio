# Builds the AK in Blender (pip bpy). Millimetres here, x to the muzzle, z up, the bore is z = 0, the right side is -y. 1 unit = 100 mm.
import bpy, bmesh, math
from mathutils import Vector, Matrix
from math import sin, cos, pi, radians, hypot
S = 0.01
LOD = 0            # 0 close-up, 1 shop model, 2 in the hands
PARTS = {}
def setlod(l):
    global LOD; LOD = l; PARTS.clear()
def n(a): return max(6, int(round(a * (1, .5, .28)[LOD])))
def smooth(a, b, x): t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def lerp(a, b, t): return a + (b - a) * t

def raw(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([Vector(v) * S for v in verts], [], faces); me.validate()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob
def prism(name, pts, a, b, axis='y'):
    """Outline pushed along an axis: 'y' takes (x,z), 'x' takes (y,z), 'z' takes (x,y)."""
    f = {'y': lambda p, d: (p[0], d, p[1]), 'x': lambda p, d: (d, p[0], p[1]), 'z': lambda p, d: (p[0], p[1], d)}[axis]; k = len(pts)
    return raw(name, [f(p, a) for p in pts] + [f(p, b) for p in pts], [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)])
def loft(name, rings, caps=True, closed=True):
    k = len(rings[0]); v = [p for r in rings for p in r]; f = []
    for j in range(len(rings) - 1):
        for i in range(k if closed else k - 1): f.append((j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i))
    if caps: f += [tuple(range(k)), tuple(range(len(v) - 1, len(v) - k - 1, -1))]
    return raw(name, v, f)
def turn(name, prof, axis='x', at=(0, 0, 0), seg=64):
    """Turned part: prof is a list of (along, radius)."""
    k = n(seg); R = []
    for a, r in prof:
        ring = []
        for i in range(k):
            t = 2 * pi * i / k; u, w = r * cos(t), r * sin(t)
            p = {'x': (a, u, w), 'y': (u, a, w), 'z': (u, w, a)}[axis]; ring.append((p[0] + at[0], p[1] + at[1], p[2] + at[2]))
        R.append(ring)
    return loft(name, R)
def cyl(name, a, b, r, axis='x', at=(0, 0, 0), seg=48, e=0): return turn(name, [(a, r - e), (a + e, r), (b - e, r), (b, r - e)] if e else [(a, r), (b, r)], axis, at, seg)
def sweep(name, path, w, t, up=None):
    """A strap: path of (x,z) points, w wide across y, t thick."""
    R = []
    for i, p in enumerate(path):
        q, r = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]; d = Vector((r[0] - q[0], r[1] - q[1])).normalized(); nn = (-d[1], d[0]); ww = w(i / (len(path) - 1)) if callable(w) else w
        R.append([(p[0] + nn[0] * s * t / 2, y * ww / 2, p[1] + nn[1] * s * t / 2) for s, y in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
    return loft(name, R)
def wire(name, path, r, seg=16):
    k = n(seg); R = []; P = [Vector(p) for p in path]; ref = Vector((0.13, 0.97, 0.2)).normalized()
    for i, p in enumerate(P):
        d = (P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)]).normalized(); a = d.cross(ref).normalized(); b = d.cross(a); ref = a.cross(d).normalized()
        R.append([tuple(p + a * r * cos(2 * pi * j / k) + b * r * sin(2 * pi * j / k)) for j in range(k)])
    return loft(name, R)
def arc(cx, cz, r, a0, a1, k=12): k = n(k); return [(cx + r * cos(radians(lerp(a0, a1, i / k))), cz + r * sin(radians(lerp(a0, a1, i / k)))) for i in range(k + 1)]
def rrect(w, h, r, k=6, cx=0, cy=0):
    k = max(1, (k, k // 2, 1)[LOD]); o = []; r = min(r, w / 2 - .01, h / 2 - .01)
    for x, y, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        o += [(cx + x + r * cos(radians(a + 90 * i / k)), cy + y + r * sin(radians(a + 90 * i / k))) for i in range(k + 1)]
    return o
def spline(pts, k=8):
    k = max(2, n(k * 2) // 2 if LOD < 2 else 2); o = []
    for i in range(len(pts) - 1):
        p = [Vector(pts[max(0, i - 1)]), Vector(pts[i]), Vector(pts[i + 1]), Vector(pts[min(len(pts) - 1, i + 2)])]
        for j in range(k): t = j / k; o.append(tuple(0.5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3)))
    return o + [tuple(pts[-1])]
def apply(ob):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); old = ob.data; ob.modifiers.clear(); ob.data = me; bpy.data.meshes.remove(old)
def boolean(ob, cutters, op='DIFFERENCE'):
    for c in cutters: m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.solver = 'EXACT'; m.object = c
    apply(ob)
    for c in cutters: me = c.data; bpy.data.objects.remove(c); bpy.data.meshes.remove(me)
    return ob
def join(obs, name=None):
    dst = obs[0]; bm = bmesh.new()
    for o in obs: bm.from_mesh(o.data)
    bm.to_mesh(dst.data); bm.free()
    for o in obs[1:]: me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return dst
def done(ob, mat, group, bevel=0.5, seg=3, sharp=38, lod=9):
    """Round the edges, keep the flats flat, file the part under its group. lod: drop the part above this level of detail."""
    if lod < LOD: bpy.data.objects.remove(ob); return None
    if bevel and LOD < 2 and not (LOD == 1 and bevel < 0.7):
        m = ob.modifiers.new('v', 'BEVEL'); m.width = bevel * S; m.segments = seg if LOD == 0 else 1; m.limit_method = 'ANGLE'; m.angle_limit = radians(32); m.use_clamp_overlap = True; m.miter_outer = 'MITER_ARC' if LOD == 0 else 'MITER_SHARP'; apply(ob)
    me = ob.data; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=radians(sharp if LOD == 0 else 50))
    w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
    me.materials.clear(); me.materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat)); PARTS.setdefault(group, []).append(ob); return ob
def rivet(x, z, r=3, side=0, h=1.1, y=16, group='receiver', mat='steel'):
    for s in ((1, -1) if not side else (side,)):
        done(turn('rivet', [(s * (y - .6), r), (s * (y + h * .35), r * .97), (s * (y + h * .75), r * .75), (s * (y + h), r * .35)], 'y', (x, 0, z), 28), mat, group, 0, lod=1)

def engrave(ob, text, size, x, z, side, y=16, deep=.3):
    """Letters cut into a side wall; x is where the line starts as the reader sees it."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.size = size * S * 1.35; cu.extrude = deep * S; cu.resolution_u = 3; t = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(t)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(t.evaluated_get(dg)); me.transform(Matrix.Translation(Vector((x, side * y, z)) * S) @ (Matrix.Rotation(pi, 4, 'Z') if side > 0 else Matrix()) @ Matrix.Rotation(pi / 2, 4, 'X'))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    c = bpy.data.objects.new('c', me); bpy.context.scene.collection.objects.link(c); bpy.data.objects.remove(t); boolean(ob, [c])
def receiver():
    r, bot, top = 4, -32, 3
    k = max(1, 6 >> LOD); out = [(16, top)] + [(16 - r + r * cos(radians(-90 * i / k)), bot + r - r * sin(radians(90 * i / k))) for i in range(k + 1)]; out += [(-y, z) for y, z in out[::-1]]
    sh = prism('receiver', out, 0, 262, 'x')
    cut = [prism('c', rrect(26.8, 59, 2.5, 4, 0, 1), 9, 208, 'x'),                                  # inside
           prism('c', [(129.5, -40), (129.5, -29), (203, -29), (203, -40)], -13.2, 13.2),               # magazine well
           prism('c', [(-5, 3.5), (-5, -8), (-.0, -8), (6, 3.5)], -20, 20)]
    # pressed ovals over the magazine
    for s in (1, -1): cut.append(prism('c', rrect(30, 9, 4.4, 8, 166, -19.5), s * 15.3, s * 20))
    boolean(sh, cut)
    if LOD == 0: engrave(sh, 'АК-47  7,62×39', 6.4, 226, -14.5, 1); engrave(sh, 'DA 0427   2026', 4.6, 118, -25.5, 1); engrave(sh, 'АВ', 4.4, 150, -8.6, -1); engrave(sh, 'ОД', 4.4, 150, -29, -1)
    done(sh, 'steel', 'receiver', 0.55)
    # raised lip along the top, and the trunnion plate that steps out at the front
    for s in (1, -1): done(prism('lip', rrect(200, 2.6, .8, 3, 104, 2.6), s * 15.6, s * 16.9), 'steel', 'receiver', 0.35, 2, lod=1)
    done(prism('trunnion', rrect(28.4, 31, 2, 3, 0, -14), 210, 266, 'x'), 'steel', 'receiver', 0.8, lod=1)
    done(prism('tail', [(-3, -31), (-3, 6), (1, 11), (7, 11), (7, -31)], -15.4, 15.4), 'steel', 'receiver', 1)
    for x, z in ((224, -4), (224, -23), (234, -13), (250, -6), (250, -24)): rivet(x, z, 3.1)
    for x, z in ((13, -10), (13, -23), (128, -23)): rivet(x, z, 3.1)
    rivet(136, -2, 2.4)
    # axis pins with a dimple
    for x, z, q in ((96, -10, 3.6), (76, -17, 3.4), (117, -5, 3.0)):
        for s in (1, -1): done(turn('pin', [(s * 15.5, q), (s * 16.9, q), (s * 17.2, q - .4), (s * 17.2, q * .55), (s * 16.7, q * .4)], 'y', (x, 0, z), 32), 'bright', 'receiver', 0, lod=1)
    if LOD < 2: done(wire('spring', spline([(76, 17, -14.5), (86, 17.5, -13.6), (97, 17.4, -13.7), (107, 17.5, -10), (117, 17.2, -8)]), .55, 10), 'bright', 'receiver', 0, lod=0)

def cover():
    nx, na = (150, 48, 16)[LOD], n(56); R = []; X = [3 + (201 - 3) * i / nx for i in range(nx + 1)]
    ribs = (34, 58, 82, 106, 130)
    for x in X:
        ring = []; e = 1 - .62 * (1 - min(1, (x - 3) / 9)) ** 2.2
        for i in range(na + 1):
            t = pi * i / na; y, z = 15.6 * cos(t), 5 + 21.5 * sin(t) ** .82
            top = smooth(.45, .8, sin(t)); b = sum(math.exp(-((x - q) / 2.6) ** 2) for q in ribs) * 1.1 * top
            b += (math.exp(-((x - 19) / 2.8) ** 2) + math.exp(-((x - 194) / 2.2) ** 2)) * .9 * smooth(.05, .35, sin(t))
            b += .9 * math.exp(-((t - pi / 2) / .1) ** 2) * smooth(146, 152, x) * (1 - smooth(184, 190, x))
            k = 1 + b / 21; ring.append((x, y * k * (.93 + .07 * e), 5 + (z - 5) * k * e))
        R.append([(x, 15.6 * (.93 + .07 * e), 1.5)] + ring + [(x, -15.6 * (.93 + .07 * e), 1.5)])
    c = loft('cover', R, caps=False, closed=False); c.data.polygons.foreach_set('use_smooth', [True] * len(c.data.polygons))
    # rear end closed
    m = c.modifiers.new('s', 'SOLIDIFY'); m.thickness = 2.2 * S; m.offset = -1; m.use_even_offset = True; apply(c)
    port = [(122, 0), (122, 13), (125, 17), (195, 17), (199, 13), (199, 0)]
    boolean(c, [prism('c', port, -8, -30), prism('c', [(40, 0), (40, 6.5), (43, 8.5), (125, 8.5), (125, 0)], -13, -30)])
    done(c, 'cover', 'cover', 0.3, 2, 45)
    done(cyl('button', -1.6, 6, 4.4, 'x', (0, 0, 16.5), 32, 1), 'bright', 'cover', 0)
    done(prism('coverback', rrect(25, 13, 4, 5, 0, 10), 2.6, 4.2, 'x'), 'cover', 'cover', .3)

def carrier():
    b = prism('carrier', rrect(26, 20, 6, 8, 0, 11), 96, 236, 'x')
    cut = [prism('c', [(150, -4), (150, 7), (156, 10), (186, 10), (192, 6), (192, -4)], -9, -20), prism('c', rrect(40, 3, 1.4, 4, 118, 14), -12.2, -20)]
    done(boolean(b, cut), 'bright', 'carrier', .7)
    done(cyl('bolt', 146, 215, 8, 'x', (0, -2, 3), 40, .8), 'bright', 'carrier', 0)
    done(prism('extractor', rrect(26, 5, 1.2, 3, 198, 5), -9.2, -10.8), 'steel', 'carrier', .4, 2, lod=1)
    # the charging handle, a hook that sweeps back
    H = [((199, -11, 6), 6.5, 6.5), ((199, -17, 6.2), 6, 6), ((199, -24, 6.6), 4.6, 5.2), ((198, -31, 7.4), 4.4, 5.2), ((196, -37, 8.4), 5, 5.8), ((194, -41, 9.2), 4.6, 5.4), ((193, -43, 9.5), 2.4, 3)]
    k = n(28); R = []
    P = spline([p + (a, c) for p, a, c in H], 5)
    for x, y, z, a, c in P: R.append([(x + a * cos(2 * pi * i / k), y, z + c * sin(2 * pi * i / k)) for i in range(k)])
    done(loft('handle', R), 'bright', 'carrier', 0)

def selector():
    a = radians(-8); px, pz = 44, -9
    pts = [(-9, -6), (-4, -9.5), (4, -9), (30, -5.5), (74, -3.2), (104, -2.6), (114, -3.6), (121, -3.4), (121, 3.6), (113, 6.2), (84, 5.6), (40, 6.6), (12, 9), (0, 10), (-8, 6)]
    rot = lambda p: (px + p[0] * cos(a) - p[1] * sin(a), pz + p[0] * sin(a) + p[1] * cos(a))
    s = prism('selector', [rot(p) for p in pts], -17.1, -18.9); done(s, 'steel', 'selector', .45)
    done(prism('selrib', [rot(p) for p in rrect(78, 3.2, 1.5, 6, 66, 1.4)], -18.5, -19.9), 'steel', 'selector', .6, lod=1)
    done(prism('seltab', [rot(p) for p in [(113, -3.2), (120.8, -3.2), (120.8, 3.4), (113, 5.6)]], -18, -24.5), 'steel', 'selector', .8)
    done(turn('selpivot', [(-17, 8.6), (-20, 8.6), (-20.8, 7.8), (-20.8, 4), (-20.2, 3.4)], 'y', (px, 0, pz), 44), 'steel', 'selector', 0)
    done(cyl('selaxis', 15, 18, 5.2, 'y', (px, 0, pz), 36, .5), 'steel', 'selector', 0, lod=1)

def sights():
    b = prism('rsb', [(202, 1), (202, 21), (207, 27.5), (216, 30), (262, 30), (270, 26), (274, 16), (274, -4), (262, -8), (262, 1)], -14.5, 14.5)
    cut = [prism('c', [(206, 26), (206, 45), (266, 45), (266, 27)], -6.2, 6.2)]
    for s in (1, -1): cut += [prism('c', rrect(30, 6, 2.9, 6, 238, 17), s * 13.4, s * 20)]
    done(boolean(b, cut), 'steel', 'body', .8)
    for s in (1, -1): done(prism('ears', [(222, 28), (226, 34.5), (238, 36), (262, 33), (267, 28)], s * 6.3, s * 9.5), 'steel', 'body', .8, lod=1)
    # tangent leaf: hinge in front, notch behind, a slider on it
    f = lambda x: 32.4 + (262 - x) * .03
    leaf = prism('leaf', [(204, f(204) - 1), (204, f(204) + 1.4), (262, f(262) + 1.4), (264, 33), (262, 31.5)], -5.6, 5.6)
    done(boolean(leaf, [prism('c', rrect(1.2, 1.2, .4, 2, x, f(x) + 1.7), -4.6, -1.5) for x in range(214, 256, 6)] if LOD == 0 else [prism('c', [(0, 0), (1, 0), (1, 1)], 40, 41)]), 'steel', 'body', .25, 2)
    v = prism('notch', [(-6.5, 0), (6.5, 0), (6.5, 5.6), (1.5, 5.6), (.9, 3.4), (-.9, 3.4), (-1.5, 5.6), (-6.5, 5.6)], 202.5, 206, 'x')
    v.data.transform(Matrix.Translation((0, 0, (f(204) - 1) * S))); done(v, 'steel', 'body', .4, 2)
    done(prism('slider', rrect(20, 7.5, 1.6, 4, 0, f(236) + .4), 231, 241, 'x'), 'steel', 'body', .6)
    if LOD == 0:
        for s in (1, -1):
            for i in range(7): done(prism('knurl', rrect(.7, 6, .2, 1, 232.4 + i * 1.2, f(236) + .4), s * 9.8, s * 10.5), 'steel', 'body', 0)
    done(turn('hinge', [(-8.6, 2.4), (8.6, 2.4)], 'y', (262, 0, 32), 24), 'bright', 'body', .4, lod=1)
    # lever that locks the gas tube
    done(turn('gtl', [(-14.2, 6), (-17.2, 6), (-17.8, 5.3)], 'y', (262, 0, 21), 36), 'steel', 'body', 0, lod=1)
    done(prism('gtlarm', [(262, 25), (238, 27.5), (233, 30.5), (231, 28), (236, 23.5), (262, 16.5)], -15, -17.2), 'steel', 'body', .7, lod=1)
    # front sight
    x0 = 578
    b = prism('fsb', [(x0, -7), (x0 - 2, 12), (x0 + 3, 29), (x0 + 4, 36), (x0 + 24, 36), (x0 + 25, 29), (x0 + 29, 12), (x0 + 31, 9), (x0 + 31, -9), (x0 + 4, -9)], -5.4, 5.4)
    done(boolean(b, [prism('c', rrect(9, 13, 4.4, 8, x0 + 13.5, 18.5), -9, 9)]), 'steel', 'body', 1.3)
    done(cyl('fsring', x0 - 2, x0 + 31, 11, 'x', (0, 0, 0), 56, 1.2), 'steel', 'body', 0)
    done(cyl('fsdrum', -9.8, 9.8, 5, 'y', (x0 + 14, 0, 34), 40, .6), 'steel', 'body', 0)
    # the ears: two horns, nearly a ring, seen from behind
    for s in (1, -1):
        o = [(10.5 * cos(radians(t)) * s, 47 + 11.5 * sin(radians(t))) for t in [lerp(-75, 62, i / n(20)) for i in range(n(20) + 1)]]; i_ = [(8 * cos(radians(t)) * s, 47 + 9 * sin(radians(t))) for t in [lerp(58, -78, i / n(20)) for i in range(n(20) + 1)]]
        done(prism('horn', o + i_, x0 + 5, x0 + 23, 'x'), 'steel', 'body', .6)
    done(prism('hornbase', rrect(18, 7, 1.5, 3, 0, 36), x0 + 5.6, x0 + 22.4, 'x'), 'steel', 'body', .7)
    done(turn('post', [(36, 2.6), (40, 2.6), (40.2, 1.3), (49, 1.1)], 'z', (x0 + 14, 0, 0), 20), 'steel', 'body', 0, lod=1)
    done(prism('rodhold', rrect(9, 9, 2.5, 4, 0, -12), x0 + 2, x0 + 27, 'x'), 'steel', 'body', .8)

def barrel():
    done(turn('barrel', [(255, 11.6), (300, 11.6), (300.5, 9.2), (398, 9.2), (398, 7.9), (578, 7.6), (612, 7.2)], 'x', seg=64), 'barrel', 'barrel', 0, sharp=30)
    # slant brake
    b = turn('brake', [(609, 9), (609.8, 10.3), (613, 10.6), (640, 10.6)], 'x', seg=64)
    done(boolean(b, [cyl('c', 606, 660, 7.3, 'x', seg=48), prism('c', [(620, 16), (643, -9.5), (660, -9.5), (660, 16)], -20, 20)]), 'steel', 'body', .5)
    done(turn('bore', [(560, 7), (611, 7), (611, 4.2), (600, 4), (598, .1)], 'x', seg=40), 'black', 'body', 0, lod=1)
    done(cyl('detent', 603, 611.5, 1.8, 'x', (0, 0, -12.2), 16, .5), 'bright', 'body', 0, lod=0)
    # gas block
    x0 = 446
    done(cyl('gbring', x0 - 4, x0 + 34, 12, 'x', seg=56, e=1.3), 'steel', 'body', 0)
    b = prism('gasblock', [(x0 - 2, 4), (x0 - 2, 14), (x0 - 7, 20), (x0 - 7, 32), (x0 + 14, 32), (x0 + 24, 24), (x0 + 33, 9), (x0 + 33, 0)], -7, 7); done(b, 'steel', 'body', 1.6)
    g = cyl('gasneck', x0 - 12, x0 + 17, 11.4, 'x', (0, 0, 24), 56, 1.4)
    done(boolean(g, [cyl('c', s * 7, s * 20, 3, 'y', (x0 - 6 + dx, 0, 27), 24) for s in (1, -1) for dx in (0,)]), 'steel', 'body', .3, 2)
    done(prism('lug', [(x0 + 4, -8), (x0 + 4, -20), (x0 + 24, -20), (x0 + 28, -16), (x0 + 28, -8)], -4.6, 4.6), 'steel', 'body', .9)
    done(turn('gaspin', [(-12.6, 1.8), (12.6, 1.8)], 'y', (x0 + 8, 0, -6.5), 16), 'bright', 'body', .3, lod=0)
    # gas tube with ribs
    done(turn('gastube', [(268, 10.5), (276, 10.5), (276.4, 8.7), (398, 8.7), (398.4, 9.6), (404, 9.6), (404.5, 8.7), (438, 8.7)], 'x', (0, 0, 24), 56), 'steel', 'gastube', 0, sharp=30)
    # cleaning rod
    done(cyl('rod', 300, 612, 2.6, 'x', (0, 0, -13.2), 20), 'bright', 'body', 0)
    done(turn('rodhead', [(612, 2.6), (614, 3.7), (621, 3.7), (622, 2.5), (625, 2.5), (626, 3.5), (631, 3.5), (633, 2.2)], 'x', (0, 0, -13.2), 24), 'bright', 'body', 0, sharp=25)

def swell_ring(x, w, zt, zb, r, k=10):
    return [(x, y, z) for y, z in rrect(w, zt - zb, r, k, 0, (zt + zb) / 2)]
def handguards():
    # lower: slab sides, a palm swell, a groove along it
    X = spline([(266, 34, -1, -33), (270, 36.5, 1.2, -35.4), (300, 38.5, 1.5, -38), (330, 40.5, 1.5, -39), (352, 43, 1.5, -39), (366, 42, 1.5, -37.6), (384, 37, 1.5, -34.5), (396, 34.5, 1.2, -32.4), (400, 32.5, -1, -30.5)], 7)
    m = loft('hglow', [swell_ring(x, w, t, b, min(11, 11)) for x, w, t, b in X])
    # the round channel for the barrel and two finger grooves
    cut = [cyl('c', 240, 420, 12.2, 'x', (0, 0, 0), 40)]
    for s in (1, -1): cut.append(loft('c', [[(x, s * (hw + yy + 2.6 * (1 - smooth(276, 286, x) * (1 - smooth(382, 392, x)))), zz) for yy, zz in rrect(3.4, 5.4, 1.69, 5, 0, -13.5)] for x, hw in [(lerp(276, 392, i / 20), [q[1] / 2 for q in X if q[0] <= lerp(276, 392, i / 20) + 1e-6][-1]) for i in range(21)]]))
    if LOD == 0:
        # follow the swell smoothly
        for c in cut[1:]: pass
    done(boolean(m, cut), 'wood', 'hglow', .7, 3, 45)
    X = spline([(278, 25, 38.5, 8), (281, 29.5, 41.5, 6.6), (300, 31.5, 43, 6.2), (336, 33, 44, 6.2), (372, 31.5, 43, 6.2), (391, 29.5, 41, 6.6), (394, 25, 38.5, 8)], 7)
    m = loft('hgup', [swell_ring(x, w, t, b, 13) for x, w, t, b in X]); cut = [cyl('c', 260, 420, 9.6, 'x', (0, 0, 24), 40), cyl('c', 260, 420, 11, 'x', (0, 0, 2), 40)]
    done(boolean(m, cut), 'wood', 'hgup', .7, 3, 45)
    # steel ferrules
    for a, b, w, t, z in ((274, 279.5, 28.5, 41, 7), (393, 398.5, 28.5, 40.5, 7)): done(boolean(prism('ferrule', rrect(w, t - z, 12, 9, 0, (t + z) / 2), a, b, 'x'), [cyl('c', a - 5, b + 5, 8.6, 'x', (0, 0, 24), 40)]), 'steel', 'gastube', .5, 2, lod=1)
    r = prism('retainer', rrect(36, 30, 9.5, 9, 0, -17.6), 397, 408, 'x'); done(boolean(r, [cyl('c', 390, 420, 7.8, 'x', seg=40)]), 'steel', 'body', 1)
    done(cyl('rring', 396.4, 409.6, 11.6, 'x', seg=48, e=.8), 'steel', 'body', 0)
    done(turn('rlever', [(-17.6, 4.6), (-20.4, 4.6), (-21, 4)], 'y', (402.5, 0, -12), 28), 'steel', 'body', 0, lod=1)
    done(prism('rleverarm', [(399, -12), (399.5, -29), (402, -32), (405.5, -29), (406, -12)], -18, -20), 'steel', 'body', .6, lod=1)
    # sling loop, left side
    done(wire('loop', [(402.5 + 10 * cos(t) * 1.0, 19.5 + 3 * abs(sin(t)), -26 + 10 * sin(t)) for t in [2 * pi * i / n(28) for i in range(n(28) + 1)]], 1.5, 12), 'steel', 'body', 0, lod=1)

def stock():
    # top line, bottom line and width of the butt from the receiver back
    X = spline([(5, 25, 1, -29.5), (-8, 29.5, 2.6, -32.5), (-28, 31, 2.4, -36), (-60, 31.5, -.5, -45), (-110, 33.5, -4.5, -62.5), (-170, 37, -9, -87), (-215, 39.5, -12.5, -107), (-236, 40, -14.2, -117)], 9)
    R = []; tilt = lambda x, z: x + smooth(-120, -236, x) * (z + 65) * .10
    for x, w, t, b in X: h = t - b; R.append([(tilt(x, z), y, z) for y, z in rrect(w, h, min(w * .48, h * .42), 14, 0, (t + b) / 2)])
    s = loft('stock', R); done(s, 'wood', 'stock', 0, sharp=45)
    x, w, t, b = X[-1]; ring = rrect(w - .6, t - b - .6, (w * .47), 14, 0, (t + b) / 2)
    P = []
    for d, k in ((0, .985), (-.6, 1), (-2.6, 1), (-3.4, .97), (-3.6, .9)):
        cz = (t + b) / 2; P.append([(tilt(x, cz + (z - cz) * k) + d, y * k, cz + (z - cz) * k) for y, z in ring])
    plate = loft('buttplate', P); done(plate, 'steel', 'stock', 0, sharp=45)
    # trap door and its screws
    if LOD == 0:
        for z in (-28, -102): xx = tilt(x, z) - 3.4; o = turn('bscrew', [(0, 4.4), (-.7, 4.2), (-1.1, 3)], 'x', (xx, 0, z), 28); boolean(o, [prism('c', [(xx - .5, -20), (xx - .5, 20), (xx - 3, 20), (xx - 3, -20)], z - .5, z + .5, 'z')] if 0 else [raw('c', [(xx + i * 3 - 3.6, j * 12 - 6, z + k * 1.2 - .6) for i in (0, 1) for j in (0, 1) for k in (0, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])]); done(o, 'bright', 'stock', 0)
        k = [(tilt(x, z) - 4.1, y, z) for y, z in rrect(19, 32, 9, 10, 0, -64)]; k2 = [(a + 1.5, y, z) for a, y, z in k]; done(loft('trap', [k2, k]), 'steel', 'stock', .4, 2)
    # sling swivel under the butt
    if LOD == 0: done(prism('swplate', [(-204, -101.4), (-168, -85.4), (-168, -88.2), (-204, -104.4)], -6.5, 6.5), 'steel', 'stock', .8)
    cx = -186; cz = -95
    done(wire('swivel', [(cx, 11 * cos(a), cz - 4 + 7 * sin(a)) for a in [2 * pi * i / n(32) for i in range(n(32) + 1)]], 1.6, 12), 'steel', 'stock', 0, lod=1)
    # tang on top of the wrist with two screws
    done(prism('tang', rrect(38, 15, 5, 6, -13, 0), .6, 3.6, 'z'), 'steel', 'stock', .6, 2, lod=1)
    for px in (-5, -24): done(turn('tscrew', [(3, 4), (4.1, 3.8), (4.5, 2.6)], 'z', (px, 0, 0), 28), 'bright', 'stock', 0, lod=0)

def grip():
    # sections go down along a leaning axis: centre x, front-back length, width, z
    X = spline([(33, 45, 24, -30.5), (31, 43, 26, -38), (26.5, 38, 28, -50), (22, 36, 29.5, -66), (16.5, 37, 30.5, -84), (10.5, 39.5, 31.5, -102), (5.5, 42, 32, -116), (3.8, 41.5, 31.5, -121), (3, 37, 27, -123.6)], 8)
    R = []
    for cx, l, w, z in X: R.append([(cx + a, b, z + a * .16) for a, b in rrect(l, w, w * .46, 9)])
    done(loft('grip', R), 'bakelite', 'grip', 0, sharp=50)
    # checkered panels
    if LOD == 0:
        for s in (1, -1):
            V, F = [], []; nx, nz = 60, 168
            for j in range(nz + 1):
                z = lerp(-52, -108, j / nz); i0 = min(range(len(X) - 1), key=lambda q: abs(X[q][3] - z)); i0 = max(0, min(len(X) - 2, i0 if X[i0][3] >= z else i0 - 1)); t = (z - X[i0][3]) / (X[i0 + 1][3] - X[i0][3]); cx, l, w = [lerp(X[i0][q], X[i0 + 1][q], t) for q in range(3)]
                for i in range(nx + 1):
                    a = lerp(-l * .3, l * .3, i / nx); r = w * .46; fx = max(0, abs(a) - (l / 2 - r)); y = w / 2 - r + math.sqrt(max(0, r * r - fx * fx))
                    u, v = (a + z) / 2.6, (a - z) / 2.6; d = min(abs(u - round(u)), abs(v - round(v))) * 2; edge = min(i, nx - i, (nz - j) * nx / nz * 1.6, j * nx / nz * 1.6) / 2.
                    h = -.35 + min(1, d * 1.9) * .95 * min(1, max(0, edge - .4)); V.append((cx + a, s * (y + h), z + a * .16))
            for j in range(nz):
                for i in range(nx): q = j * (nx + 1) + i; F.append((q, q + 1, q + nx + 2, q + nx + 1))
            done(raw('checker', V, F), 'bakelite', 'grip', 0, sharp=180)
    done(turn('gripscrew', [(-124.6, 3), (-125, 5), (-122, 5)], 'z', (4, 0, 0), 28), 'bright', 'grip', 0, lod=0)

MAG = dict(cx=166 + 238, cz=-34 - 18, r=238)   # centre of the curve, in front of the magazine
def magpoint(a, d): return (MAG['cx'] - (MAG['r'] - d) * cos(a), MAG['cz'] - (MAG['r'] - d) * sin(a))   # a: angle down the curve, d: toward the muzzle
def magazine():
    L = radians(43); na = (120, 40, 12)[LOD]; R = []; sec = []
    # half section, front to back: d along the depth, y the half width, ribs on the side
    D, W = 34, 12.6
    def side(d, a):
        y = W - .2; y += 1.9 * sum((1 - smooth(.35, 1, abs(d - q) / 3.3)) for q in (-17, -2, 13)) * smooth(.045, .075, a) * (1 - smooth(L - .055, L - .025, a)); return y
    ds = [lerp(-D + 3.5, D - 5, i / (64, 20, 3)[LOD]) for i in range((64, 20, 3)[LOD] + 1)]
    for j in range(na + 1):
        a = lerp(-.108, L, j / na); hw = lambda d: side(d, a); half = [(-D, 5.2), (-D + .5, 7.4), (-D + 1.8, W - 1.6)] + [(d, hw(d)) for d in ds] + [(D - 2.4, W - 2), (D - 1, W - 5), (D - .6, 3.4), (D + 1.3, 2.6)]
        ring = half + [(d, -y) for d, y in half[::-1]]; R.append([(lambda p: (p[0], y, p[1]))(magpoint(a, d)) for d, y in ring])
    done(loft('magazine', R), 'magsteel', 'magazine', 0, sharp=48)
    # floor plate and its catch
    F = []
    for a, k in ((L - .008, 1.0), (L - .005, 1.07), (L + .014, 1.07), (L + .018, 1.02)): F.append([(lambda p: (p[0], y, p[1]))(magpoint(a, d)) for d, y in rrect(2 * D * k, 2 * W * k + 1.4, 5, 6)])
    done(loft('floorplate', F), 'magsteel', 'magazine', .35, 2)
    p = magpoint(L + .017, 2); done(cyl('fpdot', p[1] - .4, p[1] + 3, 4, 'z', (p[0], 0, 0), 24, .4), 'bright', 'magazine', 0, lod=0)
    # front lug and rear catch
    q = magpoint(-.03, -D + 1); done(prism('magcatchlug', [(q[0] - 5, q[1] - 6), (q[0] - 5, q[1] + 3), (q[0] + 3, q[1] + 3), (q[0] + 3, q[1] - 9)], -6, 6), 'magsteel', 'magazine', .6, lod=1)
    # the top rounds, seen when the magazine is out
    if LOD == 0:
        for i, (s, dz) in enumerate(((1, 0), (-1, -7.5))):
            x0, z0 = 136, -29 + dz
            done(turn('case', [(0, 4.8), (.8, 5.6), (1.6, 5.6), (1.7, 4.9), (2.8, 4.9), (3, 5.6), (30, 5.1), (33, 4.3), (38, 4.25)], 'x', (x0, s * 3.4, z0), 40), 'brass', 'magazine', 0, sharp=25)
            done(turn('bullet', [(37, 3.95), (43, 3.9), (49, 3.1), (53, 2), (55.6, .8), (56, .1)], 'x', (x0, s * 3.4, z0), 32), 'copper', 'magazine', 0)
        for s in (1, -1): done(prism('lips', [(131, -36), (131, -25), (134, -22.5), (170, -24), (188, -28), (191, -36)], s * 10.6, s * 12), 'magsteel', 'magazine', .4, 2)

def trigger():
    g = spline([(122, -33.2), (112, -33.4), (106, -36), (104, -44), (102, -55), (94, -62.5), (80, -64), (68, -62), (61, -54), (58, -44), (55, -36), (48, -33.4), (40, -33.4)], 8)
    done(sweep('guard', g, 13.5, 2), 'steel', 'body', .5, 2)
    done(prism('guardplate', rrect(20, 20, 3, 4, 117, 0), -34.2, -31.6, 'z'), 'steel', 'body', .5, 2, lod=1)
    for x in (111, 123):
        for y in (-6, 6): done(turn('grivet', [(-33.8, 2.4), (-35, 2.2), (-35.5, 1)], 'z', (x, y, 0), 20), 'steel', 'body', 0, lod=0)
    t = spline([(77, -28), (80.5, -35), (81, -42), (82.5, -49), (88.5, -56)], 9); done(sweep('trigger', t, lambda q: 8 - 1.5 * q, 5), 'bright', 'trigger', 1.1)
    # magazine catch
    done(prism('magrelease', spline([(124, -32), (122.5, -44), (118, -56), (115.6, -62), (118, -63.4), (122.5, -58), (127, -46), (129.5, -32)], 4), -6.5, 6.5), 'steel', 'body', .9)
    done(cyl('mrpin', -8.6, 8.6, 1.9, 'y', (125, 0, -37.5), 16, .3), 'bright', 'body', 0, lod=0)

def build(lod=0):
    setlod(lod)
    for f in (receiver, cover, carrier, selector, sights, barrel, handguards, stock, grip, magazine, trigger): f()
    dg = bpy.context.evaluated_depsgraph_get(); tris = 0
    for g in PARTS.values():
        for o in g: o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
    print('LOD', lod, 'parts', sum(map(len, PARTS.values())), 'tris', tris); return PARTS
