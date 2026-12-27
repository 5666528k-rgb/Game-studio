# Procedural materials: worn blued steel, lacquered wood, bakelite, brass. Everything is computed from the object's own coordinates, so it renders and bakes alike.
import bpy
class N:
    def __init__(s, m): m.use_nodes = True; s.t = m.node_tree; s.t.nodes.clear(); s.pos = s.new('ShaderNodeTexCoord').outputs['Object']
    def new(s, k, **a):
        n = s.t.nodes.new(k)
        for q, v in a.items(): setattr(n, q, v)
        return n
    def link(s, a, b): (s.t.links.new(a, b) if hasattr(a, 'links') else setattr(b, 'default_value', a))
    def math(s, op, a, b=0.0, clamp=False): n = s.new('ShaderNodeMath', operation=op, use_clamp=clamp); s.link(a, n.inputs[0]); s.link(b, n.inputs[1]); return n.outputs[0]
    def mul(s, a, b): return s.math('MULTIPLY', a, b)
    def scale(s, v, rot=(0, 0, 0)): n = s.new('ShaderNodeMapping'); n.inputs['Rotation'].default_value = rot; s.link(s.pos, n.inputs['Vector']); n.inputs['Scale'].default_value = v; return n.outputs[0]
    def noise(s, sc, det=4, rough=.55, vec=None, dist=0): n = s.new('ShaderNodeTexNoise'); s.link(vec or s.pos, n.inputs['Vector']); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist; return n.outputs[0]
    def step(s, v, a, b, lo=0, hi=1): n = s.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.link(v, n.inputs[0]); [setattr(n.inputs[i + 1], 'default_value', q) for i, q in enumerate((a, b, lo, hi))]; return n.outputs[0]
    def mix(s, f, a, b): n = s.new('ShaderNodeMix', data_type='RGBA'); s.link(f, n.inputs[0]); s.link(a, n.inputs[6]); s.link(b, n.inputs[7]); return n.outputs[2]
    def fmix(s, f, a, b): n = s.new('ShaderNodeMix', data_type='FLOAT'); s.link(f, n.inputs[0]); s.link(a, n.inputs[2]); s.link(b, n.inputs[3]); return n.outputs[0]
    def ramp(s, v, stops): n = s.new('ShaderNodeValToRGB'); s.link(v, n.inputs[0]); e = n.color_ramp.elements; [e.new(.5) for _ in stops[2:]]; setattr(n.color_ramp, 'interpolation', 'B_SPLINE' if len(stops) == 4 and stops[-1][0] == 1 else 'LINEAR'); [(setattr(e[i], 'position', p), setattr(e[i], 'color', c)) for i, (p, c) in enumerate(stops)]; return n.outputs[0]
    def ao(s, d, inside): n = s.new('ShaderNodeAmbientOcclusion', samples=8, inside=inside, only_local=inside); n.inputs['Distance'].default_value = d; return s.math('SUBTRACT', 1.0, n.outputs['AO'])
    def bump(s, h, k, d, nrm=None): n = s.new('ShaderNodeBump'); n.inputs['Strength'].default_value = k; n.inputs['Distance'].default_value = d; s.link(h, n.inputs['Height']); nrm and s.link(nrm, n.inputs['Normal']); return n.outputs[0]
    def scratches(s, seed):
        o = 0.0
        for k, (v, rot) in enumerate((((.9, 2, 26), (0, .5, 0)), ((14, 2, 1.1), (0, .25, .2)), ((1.1, 3, 19), (.2, -.9, 0)))):
            q = s.noise(1.0 + .13 * k, 2, .45, s.scale(v, rot), .4); l = s.math('SUBTRACT', 1.0, s.step(s.math('ABSOLUTE', s.math('SUBTRACT', q, .5)), 0.0, .009)); o = s.math('MAXIMUM', o, s.mul(l, s.step(s.noise(2.3 + seed * .3 + k * .7, 3), .57, .66)))
        return o
def c(h, a=1): f = lambda v: (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4); return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (a,)
def put(n, col, metal, rough, normal, coat=0, coat_r=.1, spec=.5):
    b = n.new('ShaderNodeBsdfPrincipled'); o = n.new('ShaderNodeOutputMaterial'); n.t.links.new(b.outputs[0], o.inputs[0])
    for k, v in (('Base Color', col), ('Metallic', metal), ('Roughness', rough), ('Normal', normal), ('Coat Weight', coat), ('Coat Roughness', coat_r), ('Specular IOR Level', spec)): n.link(v, b.inputs[k])
    n.t['col'] = 1; b.name = 'P'
def metal(name, dark, light, edge, rough, wear, grain=.12, dust=.5, seed=0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); n = N(m)
    big, fine = n.noise(.9, 5, .6), n.noise(38, 3, .6); e = n.ao(.018, True); brk = n.noise(6.5, 6, .7)
    ed = n.step(n.math('ADD', n.mul(e, 1.15), n.mul(n.math('SUBTRACT', brk, .5), 1.1)), .46 - wear * .24, .64 - wear * .24)
    sc = n.mul(n.scratches(seed), .3 + wear * .35); rub = n.mul(n.step(n.noise(1.25, 7, .72), .54, .72), .34 * wear); bare = n.math('MAXIMUM', n.math('MAXIMUM', ed, sc), rub)
    col = n.mix(n.step(big, .3, .7), dark, light); col = n.mix(n.mul(bare, .9), col, edge)
    cav = n.ao(.05, False); du = n.mul(n.step(n.math('ADD', cav, n.mul(n.math('SUBTRACT', n.noise(5, 5, .7), .5), .5)), .42, .85), dust); col = n.mix(du, col, c('8a6f4c'))
    ro = n.fmix(bare, n.math('ADD', rough - .1, n.mul(n.noise(3.2, 6, .7), .26)), .27); ro = n.fmix(du, ro, .9)
    rnd = n.new('ShaderNodeBevel', samples=4); rnd.inputs['Radius'].default_value = .004
    put(n, col, n.fmix(du, 1.0, 0.0), ro, n.bump(n.math('SUBTRACT', fine, n.mul(sc, .6)), grain, .004, rnd.outputs[0]))
def wood(name='wood'):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); n = N(m)
    warp = n.scale((.35, 1.3, 1.3)); w = n.noise(1.6, 3, .5, warp, .5)
    comb = n.new('ShaderNodeSeparateXYZ'); n.link(n.pos, comb.inputs[0]); y = n.math('ADD', n.math('ADD', comb.outputs[2], n.mul(comb.outputs[1], .55)), n.mul(comb.outputs[0], .06))
    rings = n.math('SINE', n.mul(n.math('ADD', y, n.mul(w, .5)), 92.0)); rings = n.step(rings, -1.0, 1.0)
    fib = n.noise(9, 6, .7, n.scale((.18, 3.2, 3.2))); pore = n.noise(24, 3, .6, n.scale((.09, 3, 3)))
    v = n.math('ADD', n.math('ADD', n.mul(rings, .17), n.mul(fib, .72)), n.mul(n.noise(.8, 4), .42))
    col = n.ramp(v, [(.40, c('3f190b')), (.52, c('743415')), (.66, c('96491d')), (.84, c('b56c33'))])
    col = n.mix(n.mul(n.step(pore, .6, .7), .55), col, c('2c0f06'))
    e = n.ao(.03, True); brk = n.noise(5, 6, .7); ed = n.step(n.math('ADD', e, n.mul(n.math('SUBTRACT', brk, .5), 1.2)), .5, .78)
    dent = n.mul(n.scratches(1.7), .75); worn = n.math('MAXIMUM', ed, n.mul(n.step(n.noise(1.1, 6, .7), .6, .74), .45))
    col = n.mix(n.mul(worn, .55), col, c('b98a58')); col = n.mix(n.mul(dent, .6), col, c('2a1208'))
    cav = n.ao(.06, False); col = n.mix(n.mul(n.step(cav, .4, .9), .55), col, c('24130a'))
    rnd = n.new('ShaderNodeBevel', samples=4); rnd.inputs['Radius'].default_value = .006
    h = n.math('SUBTRACT', n.math('SUBTRACT', n.mul(fib, .35), n.mul(n.step(pore, .6, .7), .35)), dent)
    put(n, col, 0.0, n.fmix(worn, n.math('ADD', .3, n.mul(n.noise(2.5, 5), .2)), .62), n.bump(h, .22, .006, rnd.outputs[0]), n.fmix(worn, .55, .05), .13)
def bakelite(name='bakelite'):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); n = N(m)
    sw = n.noise(2.2, 7, .72, None, 2.2); col = n.ramp(sw, [(.3, c('240c08')), (.47, c('451a10')), (.6, c('5c2716')), (.74, c('7a3c22'))])
    e = n.ao(.02, True); ed = n.step(n.math('ADD', e, n.mul(n.math('SUBTRACT', n.noise(7, 6, .7), .5), 1.1)), .6, .9); col = n.mix(n.mul(ed, .4), col, c('b0714d'))
    cav = n.ao(.03, False); col = n.mix(n.mul(n.step(cav, .45, .9), .5), col, c('6b4c33'))
    put(n, col, 0.0, n.fmix(ed, n.math('ADD', .24, n.mul(n.noise(4, 5), .2)), .55), n.bump(n.noise(30, 3), .05, .004), .35, .12)
def all_mats():
    metal('steel', c('3a3e44'), c('50555c'), c('a9a7a2'), .40, .55)
    metal('cover', c('3d4147'), c('555a61'), c('aeaca6'), .38, .75, .10, .4, 1)
    metal('barrel', c('33373d'), c('484d54'), c('9d9b97'), .36, .35, .08, .35, 2)
    metal('magsteel', c('393d42'), c('52565b'), c('b2aca2'), .42, .85, .14, .55, 3)
    metal('bright', c('7d7f82'), c('a3a4a5'), c('d8d6d1'), .30, .5, .06, .4, 4)
    metal('brass', c('a87a35'), c('c79a4c'), c('ecc981'), .24, .3, .04, .1, 5)
    metal('copper', c('8f4f2e'), c('b06a40'), c('e0a176'), .28, .3, .04, .1, 6)
    wood(); bakelite()
    m = bpy.data.materials.get('black') or bpy.data.materials.new('black'); n = N(m); put(n, (.004, .004, .004, 1), 0.0, .9, None or n.bump(0.0, 0, .001))
