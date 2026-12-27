# PROTOTYPE - NOT FOR PRODUCTION. Writes a layout of the hiding places into config.js MAPDATA.spots: python3 apply.py layout.json (the list the editor page saves: id, name, x, z, look, fits, off).
import json, re, sys
cfg = '../../config.js'; s = open(cfg).read(); spots = [q for q in json.load(open(sys.argv[1])) if not q.get('off')]
Y = json.load(open('floors.json'))  # height of the floor under each place; `on`: he stands on a crate there, not on the walk grid
rows = []
for q in spots:
    f = Y.get(q['id'], {}); y = f.get('y', 0)
    rows.append(f"    {{ id: '{q['id']}', label: {json.dumps(q['name'], ensure_ascii=False).replace(chr(34), chr(39))}, x: {q['x']:g}, z: {q['z']:g}, y: {y:g}, fits: {json.dumps(q['fits']).replace(chr(34), chr(39))}, look: {q['look']}{', on: true' if f.get('on') else ''} }},")
s, n = re.subn(r"  spots: \[\n.*?\n  \],\n", lambda m: "  spots: [\n" + "\n".join(rows) + "\n  ],\n", s, count=1, flags=re.S); assert n == 1
open(cfg, 'w').write(s); print(len(rows), 'places')
