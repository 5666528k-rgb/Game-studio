# PROTOTYPE - NOT FOR PRODUCTION
"""Builds the round's map (three lanes, one bomb site, no roofs) out of Valve's empty addon template.

Run: python3 map/make_map.py <addon_template.vmap> <out.vmap> [plan.svg]
It also writes map/round-map.json, the same walls and markers for the tests.
The template comes with CS2 Workshop Tools (content/csgo_addons/addon_template/maps/xxx_mapname_xxx.vmap) and is not kept here.
It gives the sky, the sun, the fog and the post-processing; the walls, the spawns and the script's entities are written by this file.
x grows from the attackers' start to the bomb site (up on the screen), y grows to the left of the screen.
"""
import json, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dmx

X, Y, EDGE = 1280, 2048, 64            # half sizes of the yard, thickness of the outer wall; whole 64s keep the visibility pass short
SITE = (560, 1000, 380, 860)           # x0, x1, y0, y1
# Our own unlit materials, painted by map/paint.py with the sun's light and shadows in them: baking light needs a card with ray tracing
OWN = lambda name: f'materials/site_call/{name}.vmat'
FLOOR, ROOF = OWN('floor'), OWN('roof')
TILE = 256                             # game units one picture covers
GROUND = 4352                          # game units the one picture of the floor covers, the outer walls included
SUN = (-0.45, 0.5, 0.74)               # towards the sun
# Houses and walls: x0, x1, y0, y1, height
WALLS = [
    (-X - EDGE, -X, -Y - EDGE, Y + EDGE, 192), (X, X + EDGE, -Y - EDGE, Y + EDGE, 192),
    (-X, X, -Y - EDGE, -Y, 192), (-X, X, Y, Y + EDGE, 192),
    (-860, -140, 340, 1120, 176), (-860, -60, -1240, -300, 176),   # between the lanes
    (-560, -160, 1540, Y, 176), (-320, 160, -Y, -1700, 176),       # narrow places of the long lanes
    (200, 860, -760, -260, 176),                                   # the house between the middle and the right connector
    (180, 260, 940, 1540, 160), (180, 260, 300, 640, 160),         # the site's front wall with a door between its parts
    (840, X, -Y, -1340, 176), (760, X, 1500, Y, 176),              # corners behind
    (1080, X, -260, -60, 160), (300, 380, -1500, -1100, 144),
]
CRATES = [  # x, y, half size, height
    (620, 440, 48, 96), (900, 800, 64, 112), (940, 420, 40, 80), (1130, 620, 64, 112), (520, 1160, 56, 104), (420, 40, 56, 104),
    (60, 1360, 56, 104), (-60, -40, 48, 96), (600, -980, 64, 112), (1000, -640, 56, 104), (20, -1480, 48, 96), (-940, 1700, 56, 104),
    (-980, -1660, 56, 104), (640, 1740, 56, 104), (1040, 1220, 56, 104), (1010, 150, 48, 96),
]
ATTACK = [(-1180, y) for y in (-320, -160, 0, 160, 320)]
# Places the defence may hold: behind crates and corners, all shown to the attack in the plan
HOLDS = [(1220, 620), (1005, 800), (1020, 420), (1200, 1300), (735, 1740), (310, 1060), (310, 420), (1096, -640), (705, -980), (1190, 20), (515, 40)]
LANES = {'left': (-400, 1330), 'middle': (-400, 20), 'right': (-400, -1450)}


class Builder:
    def __init__(self, template):
        self.head, self.pre, els, _ = dmx.read(open(template, 'rb').read())
        self.root = els[0]
        self.rng = random.Random(1)
        self.node = 1000
        self.world = next(e for e in els if e.type == 'CMapWorld')
        self.mesh = next(e for e in els if e.type == 'CMapMesh' and self.materials(e) == ['materials/dev/dev_measuregeneric01.vmat'])
        self.children = self.world.attrs['children'][1]
        self.find = lambda name: [c for c in self.children if c.type == 'CMapEntity' and self.props(c)['classname'][1] == name]

    @staticmethod
    def props(entity): return entity.attrs['entity_properties'][1].attrs
    @staticmethod
    def materials(mesh): return mesh.attrs['meshData'][1].attrs['materials'][1]

    def clone(self, el):
        """A copy of an element with everything under it, under new ids."""
        def go(v):
            if isinstance(v, dmx.El):
                new = dmx.El(v.type, v.name, self.rng.randbytes(16))
                new.attrs = {k: (t, go(x)) for k, (t, x) in v.attrs.items()}
                return new
            return [go(x) for x in v] if isinstance(v, list) else v
        new = go(el)
        self.node += 1
        new.attrs['nodeID'] = (2, self.node)
        new.attrs['referenceID'] = (15, self.rng.getrandbits(63))
        return new

    def entity(self, like, name, origin, yaw=0.0, **keys):
        new = self.clone(like)
        kept = {k: v for k, v in self.props(new).items() if name == self.props(like)['classname'][1]}
        kept.update({k: (5, str(v)) for k, v in {'classname': name, **keys}.items()})
        new.attrs['entity_properties'][1].attrs = kept
        new.attrs['origin'] = (10, tuple(map(float, origin)))
        new.attrs['angles'] = (12, (0.0, float(yaw), 0.0))
        self.children.append(new)
        return new

    def box(self, x0, x1, y0, y1, z0, z1, side, top=None, tile=TILE, blocks_view=False):
        """A closed box; `side` is one material or a function that gives one for a face's normal. Faces run counter-clockwise when looked at from outside."""
        o = ((x0 + x1) / 2, (y0 + y1) / 2, float(z0))
        v = [(x - o[0], y - o[1], z - o[2]) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        faces = [((4, 5, 6, 7), (0, 0, 1)), ((3, 2, 1, 0), (0, 0, -1)), ((0, 1, 5, 4), (0, -1, 0)),
                 ((1, 2, 6, 5), (1, 0, 0)), ((2, 3, 7, 6), (0, 1, 0)), ((3, 0, 4, 7), (-1, 0, 0))]
        axes = {2: ((1, 0, 0), (0, -1, 0)), 1: ((1, 0, 0), (0, 0, -1)), 0: ((0, 1, 0), (0, 0, -1))}
        half = {}
        for corners, _ in faces:  # number the two halves of an edge 2k and 2k+1
            for a, b in zip(corners, corners[1:] + corners[:1]):
                half[a, b] = half[b, a] ^ 1 if (b, a) in half else len(half) // 2 * 2 if len(half) % 2 == 0 else None
                if half[a, b] is None: raise ValueError
                if (b, a) not in half: half[b, a] = half[a, b] ^ 1
        n = len(half)
        end, nxt, owner = [0] * n, [0] * n, [0] * n
        uv, normal, tangent = [None] * n, [None] * n, [None] * n
        out = [0] * 8
        axis_u, axis_v = [], []
        for f, (corners, nrm) in enumerate(faces):
            u, w = axes[next(i for i in range(3) if nrm[i])]
            axis_u.append((*map(float, u), 0.0)); axis_v.append((*map(float, w), 0.0))
            ring = [half[a, b] for a, b in zip(corners, corners[1:] + corners[:1])]
            for k, h in enumerate(ring):
                to = corners[(k + 1) % 4]
                end[h], nxt[h], owner[h] = to, ring[(k + 1) % 4], f
                out[corners[k]] = h
                at = [v[to][i] + o[i] for i in range(3)]
                uv[h] = (sum(a * b for a, b in zip(at, u)) / tile, sum(a * b for a, b in zip(at, w)) / tile)
                normal[h], tangent[h] = tuple(map(float, nrm)), (*map(float, u), -1.0)
        look = [top if top and f == 0 else side(nrm) if callable(side) else side for f, (_, nrm) in enumerate(faces)]
        used = sorted(set(look))
        mesh = self.clone(self.mesh)
        mesh.attrs['origin'] = (10, tuple(map(float, o)))
        mesh.attrs['visexclude'] = (4, not blocks_view)
        a = mesh.attrs['meshData'][1].attrs
        ints = {'vertexEdgeIndices': out, 'vertexDataIndices': range(8), 'edgeVertexIndices': end, 'edgeOppositeIndices': [i ^ 1 for i in range(n)],
                'edgeNextIndices': nxt, 'edgeFaceIndices': owner, 'edgeDataIndices': [i // 2 for i in range(n)], 'edgeVertexDataIndices': range(n),
                'faceEdgeIndices': [half[c[0], c[1]] for c, _ in faces], 'faceDataIndices': range(6)}
        for k, x in ints.items(): a[k] = (34, list(x))
        a['materials'] = (37, used)
        data = {'position:0': v, 'texcoord:0': uv, 'normal:0': normal, 'tangent:0': tangent, 'PerVertexLighting:0': [(1.0, 1.0, 1.0, 0.0)] * n,
                'textureScale:0': [(tile / 1024,) * 2] * 6, 'textureAxisU:0': axis_u, 'textureAxisV:0': axis_v,
                'materialindex:0': [used.index(m) for m in look], 'lightmapScaleBias:0': [0] * 6}
        for group, size in (('vertexData', 8), ('faceVertexData', n), ('edgeData', n // 2), ('faceData', 6)):
            g = a[group][1].attrs
            g['size'] = (2, size)
            for s in g['streams'][1]:
                t = s.attrs['data'][0]
                s.attrs['data'] = (t, list(data.get(s.name, [0] * size)))
        a['subdivisionData'][1].attrs['subdivisionLevels'] = (34, [0] * n)
        self.children.append(mesh)
        return mesh

    def save(self, path):
        els, seen, todo = [], set(), [self.root]
        while todo:  # depth first, in the order of the attributes
            e = todo.pop()
            if id(e) in seen: continue
            seen.add(id(e)); els.append(e)
            below = [x for _, v in e.attrs.values() for x in (v if isinstance(v, list) else [v]) if isinstance(x, dmx.El)]
            todo.extend(reversed(below))
        refs = sorted({m for e in els if e.type == 'CDmePolygonMesh' for m in e.attrs['materials'][1]})
        self.pre[0]['map_asset_references'] = (37, refs + [r for r in self.pre[0]['map_asset_references'][1] if 'post' in r or 'sky' in r])
        blob = dmx.write(self.head, self.pre, els)
        assert dmx.read(blob)[3] == len(blob)
        open(path, 'wb').write(blob)
        return len(els)


def main(template, out, svg=None):
    b = Builder(template)
    spawn, target = b.find('info_player_counterterrorist')[0], b.find('info_player_start')[0]
    minimap, light, lightmap = b.find('cs_minimap_boundary')[0], b.find('env_combined_light_probe_volume')[0], None
    lightmap = next(c for c in b.children if c.type == 'CMapMesh' and 'lightmapres' in b.materials(c)[0])
    gone = {'info_player_counterterrorist', 'info_player_terrorist', 'point_worldtext', 'func_bomb_target', 'func_buyzone', 'cs_minimap_boundary',
            'env_combined_light_probe_volume', 'env_soundscape'}
    b.children[:] = [c for c in b.children if (c.type == 'CMapEntity' and b.props(c)['classname'][1] not in gone)]
    for e in b.root.attrs.values():  # the editor's list of hidden things names what is gone
        if isinstance(e[1], dmx.El) and e[1].type == 'CVisibilityMgr': e[1].attrs['nodes'], e[1].attrs['hiddenFlags'] = (33, []), (34, [])
    # Everything the template stands somewhere in its own yard moves to the middle of ours
    for c in b.children: c.attrs['origin'] = (10, (0.0, 0.0, c.attrs['origin'][1][2]))
    for c in b.find('info_player_start') + b.find('team_select') + b.find('end_of_match') + b.find('counterterrorist_team_intro') + b.find('terrorist_team_intro'):
        c.attrs['origin'] = (10, (-1100.0, 0.0, 8.0))

    # A face towards the sun is bright, one along it half, one away from it dark
    lit = lambda kind: lambda n: OWN(f"{kind}_{'sun' if (d := sum(p * q for p, q in zip(n, SUN))) > 0.47 else 'side' if d > 0 else 'shade'}")
    b.box(-X - EDGE, X + EDGE, -Y - EDGE, Y + EDGE, -64, 0, FLOOR, tile=GROUND, blocks_view=True)
    for i, (x0, x1, y0, y1, h) in enumerate(WALLS): b.box(x0, x1, y0, y1, 0, h, lit('wall'), ROOF, blocks_view=i < 4)
    for x, y, r, h in CRATES: b.box(x - r, x + r, y - r, y + r, 0, h, lit('crate'), OWN('crate_top'), tile=r * 2)

    # Counter-terrorists attack here, so the game's own names of the sides are the other way round from Valve's maps
    for x, y in ATTACK + [(x + 90, y) for x, y in ATTACK]: b.entity(spawn, 'info_player_counterterrorist', (x, y, 8))
    for x, y in HOLDS[:5] + [(x, y) for x, y in ((1240, 1000), (1240, 900), (1240, -400), (1240, -500), (1240, -900))]: b.entity(spawn, 'info_player_terrorist', (x, y, 8), 180)
    site = ((SITE[0] + SITE[1]) / 2 - 80, (SITE[2] + SITE[3]) / 2)
    b.entity(target, 'info_target', (*site, 8), targetname='bomb_site')
    for i, (x, y) in enumerate(HOLDS): b.entity(target, 'info_target', (x, y, 8), targetname=f'hold_{i + 1}')
    for name, (x, y) in LANES.items(): b.entity(target, 'info_target', (x, y, 8), targetname=f'lane_{name}')
    b.entity(target, 'point_script', (0, 0, 300), targetname='round_script', cs_script='maps/scripts/round.vjs')
    b.entity(target, 'custom_hud_layout', (0, 0, 320), targetname='round_hud', layout='panorama/layout/custom_game/round.vxml', observable='')
    b.entity(minimap, 'cs_minimap_boundary', (X, Y, 0)); b.entity(minimap, 'cs_minimap_boundary', (-X, -Y, 0))
    b.entity(light, 'env_combined_light_probe_volume', (0, 0, 120), box_mins=f'{-X - 80} {-Y - 80} -136', box_maxs=f'{X + 80} {Y + 80} 280')
    probe = b.box(-X - 80, X + 80, -Y - 80, Y + 80, -40, 260, 'materials/tools/toolslightmapres.vmat')
    probe.attrs['meshData'][1].attrs['faceData'][1].attrs['streams'][1][-1].attrs['data'] = next(
        s for s in lightmap.attrs['meshData'][1].attrs['faceData'][1].attrs['streams'][1] if s.name.startswith('lightmapScaleBias')).attrs['data']
    print(b.save(out), 'elements')
    json.dump({'walls': WALLS + [(x - r, x + r, y - r, y + r, h) for x, y, r, h in CRATES], 'attack': ATTACK, 'site': site, 'holds': HOLDS, 'lanes': LANES},
              open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'round-map.json'), 'w'))
    if svg:
        rect = lambda x0, x1, y0, y1, c: f'<rect x="{-y1}" y="{-x1}" width="{y1 - y0}" height="{x1 - x0}" fill="{c}"/>'
        dot = lambda p, c: f'<circle cx="{-p[1]}" cy="{-p[0]}" r="24" fill="{c}"/>'
        open(svg, 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="1100" viewBox="{-Y - EDGE} {-X - EDGE} {2 * (Y + EDGE)} {2 * (X + EDGE)}"><rect x="-3000" y="-3000" width="6000" height="6000" fill="#d8c08c"/>'
            + rect(*SITE, '#c46a4a') + ''.join(rect(*w[:4], '#6d6558') for w in WALLS) + ''.join(rect(x - r, x + r, y - r, y + r, '#8a5a2a') for x, y, r, _ in CRATES)
            + ''.join(dot(p, '#3d9bff') for p in ATTACK) + ''.join(dot(p, '#ff5a2e') for p in HOLDS) + '</svg>')


if __name__ == '__main__': main(*sys.argv[1:])
