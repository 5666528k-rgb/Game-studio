# The game's AK: medium-detail parts joined into one mesh, one texture set baked from the same materials, exported muzzle to -x.
import bpy, sys, math, time; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); OUT = __import__('os').environ.get('OUT', '/tmp/gun')
import model, mats, numpy as np
from mathutils import Matrix
bpy.ops.wm.read_factory_settings(use_empty=True); RES = int(sys.argv[1]); sc = bpy.context.scene
P = model.build(1); mats.all_mats(); obs = [o for g in P.values() for o in g]
for o in obs: model.apply(o)
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); ob = bpy.context.object; ob.name = 'gun'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=.0025, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
b = np.array([ob.matrix_world @ v.co for v in ob.data.vertices]); print('BOUNDS', b.min(0), b.max(0))
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False
def run(kind, sock=None, non=True):
    im = bpy.data.images.new(kind, RES, RES, float_buffer=False, alpha=False); im.colorspace_settings.name = 'sRGB' if kind == 'col' else 'Non-Color'; undo = []
    for s in ob.material_slots:
        t = s.material.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n
        if sock:
            p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); out = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL'); e = t.nodes.new('ShaderNodeEmission'); i = p.inputs[sock]
            if i.links: t.links.new(i.links[0].from_socket, e.inputs[0])
            else: v = i.default_value; e.inputs[0].default_value = tuple(v) if hasattr(v, '__len__') else (v, v, v, 1)
            t.links.new(e.outputs[0], out.inputs[0]); undo.append((t, p, out, e))
    t0 = time.time(); bpy.ops.object.bake(type='EMIT' if sock else kind.upper(), margin=6); print('BAKED', kind, round(time.time() - t0))
    for t, p, out, e in undo: t.links.new(p.outputs[0], out.inputs[0]); t.nodes.remove(e)
    a = np.empty(RES * RES * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(RES, RES, 4)
col = run('col', 'Base Color'); ro = run('rough', 'Roughness'); me = run('metal', 'Metallic'); nr = run('normal')
sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .5; sc.cycles.samples = 48; pl = bpy.data.materials.new('plain'); pl.use_nodes = True
for sl in ob.material_slots: sl.material = pl
ao = run('ao')
def image(name, a, srgb):
    im = bpy.data.images.new(name, RES, RES, alpha=False); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; im.pixels.foreach_set(a.astype(np.float32).ravel()); im.filepath_raw = f'{OUT}/{name}.png'; im.file_format = 'PNG'; im.save(); return im
orm = np.ones_like(col); orm[..., 0] = ao[..., 0]; orm[..., 1] = ro[..., 0]; orm[..., 2] = me[..., 0]
sh = .45 + .55 * np.clip(ao[..., :1] * 1.15, 0, 1); col[..., :3] *= sh        # a little of the shade goes into the colour: the game has no fine shadows
I = [image('ak_col', col, True), image('ak_orm', orm, False), image('ak_nrm', nr, False)]
m = bpy.data.materials.new('ak'); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; T = []
for im in I: n = t.nodes.new('ShaderNodeTexImage'); n.image = im; T.append(n)
t.links.new(T[0].outputs[0], p.inputs['Base Color']); sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(T[1].outputs[0], sp.inputs[0]); t.links.new(sp.outputs[1], p.inputs['Roughness']); t.links.new(sp.outputs[2], p.inputs['Metallic'])
nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(T[2].outputs[0], nm.inputs[1]); t.links.new(nm.outputs[0], p.inputs['Normal'])
ob.data.materials.clear(); ob.data.materials.append(m)
for q in ob.data.polygons: q.material_index = 0
c = (b.min(0) + b.max(0)) / 2; k = 1.904 / (b.max(0) - b.min(0))[0]; ob.data.transform(Matrix.Scale(k, 4) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation(-model.Vector(c)))
for n, (x, z) in dict(grip=(25, -62), fore=(325, -30)).items(): print('HOLD', n, round((x * .01 - c[0]) * k, 3), round((z * .01 - c[2]) * k, 3))
bpy.ops.export_scene.gltf(filepath=OUT + '/ak_mid.glb', export_format='GLB', export_yup=True, export_tangents=False)
