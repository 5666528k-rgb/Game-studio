import bpy, sys, math; sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); OUT = __import__('os').environ.get('OUT', '/tmp/gun')
import model, mats, json
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
name, W, H, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
P = model.build(0); mats.all_mats(); sc = bpy.context.scene
if '-clay' in name:
    for m in bpy.data.materials: n = mats.N(m); mats.put(n, (.42, .43, .45, 1), 0.0, .5, n.bump(0.0, 0, .001))
SH = dict(  # camera, target, focal length, f-stop, focus point
    hero=((9.0, -12.6, 4.2), (2.35, 0, -.5), 63, 5.6, (2.6, -.2, 0)), rec=((3.4, -8.6, 3.1), (1.28, 0, -.22), 70, 5, (1.3, -.17, 0)),
    side=((1.98, -34, 1.2), (1.98, 0, -.62), 118, 16, (2, -.2, 0)), front=((10.4, -5.4, 2.3), (4.7, 0, .05), 74, 5, (5.2, -.1, .1)), left=((-4.2, 10.4, 3.4), (1.1, 0, -.4), 58, 5.6, (1.2, .2, 0)),
    explode=((7.0, -19.0, 6.4), (2.0, 0, -.45), 55, 16, (2, 0, 0)))
key = name.split('-')[0]; p, t, f, fs, foc = SH[key]
if key == 'explode':
    mv = dict(cover=(-.2, 0, 1.75), carrier=(.1, 0, .92), selector=(-.1, -1.0, .1), magazine=(.45, 0, -1.35), stock=(-1.35, 0, 0), grip=(-.35, 0, -.95), hglow=(1.0, 0, -1.1), hgup=(1.0, 0, 1.35), gastube=(1.0, 0, .7), barrel=(1.0, 0, 0), body=(1.0, 0, 0), trigger=(0, 0, -.45))
    for g, d in mv.items():
        for o in P[g]:
            low = max(v.co.x for v in o.data.vertices) < 2.0
            o.location = (0, 0, -.45) if g == 'body' and low else Vector(d)
rx = lambda o, e: setattr(o, 'rotation_euler', (Vector(e) - o.location).to_track_quat('-Z', 'Y').to_euler())
def area(loc, at, w, h, e, col): d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = w, h; d.energy = e; d.color = col; o = bpy.data.objects.new('a', d); o.location = loc; sc.collection.objects.link(o); rx(o, at); return o
s = -1 if key != 'left' else 1
area((2, s * 5, 11), (2, 0, 0), 12, 3.5, 900, (1, .95, .88)); area((9, s * 9, 3), (3, 0, 0), 2.2, 7, 520, (1, .9, .78)); area((-8, s * 7, 2.5), (0, 0, -.5), 2.5, 7, 420, (.72, .84, 1)); area((3, -s * 8, 5), (2, 0, 0), 11, 1.6, 1100, (1, .62, .32)); area((2, s * 9, -6), (2, 0, 0), 10, 2, 160, (.8, .85, 1)); area((-1, s * 13, 6), (2, 0, -.4), 9, 5, 1500, (.93, .96, 1))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.2, .22, .26, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
# backdrop: a far wall with a warm glow behind the gun
m = bpy.data.materials.new('wall'); n = mats.N(m); g = n.new('ShaderNodeTexGradient', gradient_type='SPHERICAL'); mp = n.new('ShaderNodeMapping'); n.link(n.new('ShaderNodeTexCoord').outputs['Generated'], mp.inputs[0]); mp.inputs['Location'].default_value = (-.7, -.75, 0); mp.inputs['Scale'].default_value = (1.4, 1.5, 1); n.link(mp.outputs[0], g.inputs[0])
em = n.new('ShaderNodeEmission'); n.link(n.ramp(g.outputs[1], [(0, mats.c('23272b')), (.35, mats.c('3d444a')), (.7, mats.c('6d757a')), (1, mats.c('a8aca9'))]), em.inputs[0]); o = n.new('ShaderNodeOutputMaterial'); n.t.links.new(em.outputs[0], o.inputs[0])
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.location = p; sc.collection.objects.link(cam); rx(cam, t); sc.camera = cam; cam.data.lens = f; cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = fs * .012 * 8; cam.data.dof.focus_distance = (Vector(foc) - Vector(p)).length; cam.data.clip_end = 500
d = (Vector(t) - Vector(p)).normalized(); bpy.ops.mesh.primitive_plane_add(size=1); wl = bpy.context.object; wl.location = Vector(t) + d * 26; wl.rotation_euler = cam.rotation_euler; k = ((Vector(t) - Vector(p)).length + 26) * 36 / f * 1.15; wl.scale = (k, k * H / W * 1.1, 1); wl.data.materials.append(m)
for a in ('visible_diffuse', 'visible_glossy', 'visible_shadow'): setattr(wl, a, False)
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 6; cy.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.filepath = f'{OUT}/{name}.png'
if '--save' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=OUT + '/ak.blend', compress=True)
bpy.ops.render.render(write_still=True)
