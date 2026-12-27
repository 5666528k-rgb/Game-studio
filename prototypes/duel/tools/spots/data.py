# PROTOTYPE - NOT FOR PRODUCTION. Makes data.js of the hiding-place editor from /tmp/orth.json (map mask) and the reading of the person's drawing.
import json, math, sys
o = json.load(open('/tmp/orth.json')); w = o['out']; old = {s['id']: s for s in o['old']}
GONE = 'N1 N2 N5 N13 N15 N16 N19 N22 N23 N24 N27 N29 N30'.split()
GUESS = {'N3': (34, 19), 'N9': (22, 42.5), 'N10': (5.5, 42), 'N17': (54, 66), 'N20': (43.5, 12), 'N21': (50.5, 22), 'F': (13, 23)}  # he drew no line here: my own guess
NEW = {'A': ('N31', 'У двойного', 'anchor'), 'B': ('N32', 'За плентом', 'anchor sniper'), 'C': ('N33', 'За зелёным ящиком', 'anchor'), 'D': ('N34', 'На ящиках', 'anchor'), 'E': ('N35', 'Угол под плентом', 'support'),
  'F': ('N36', 'За зелёным на миде', 'support'), 'G': ('N37', 'Дверь мида', 'support'), 'H': ('N38', 'За кузовом', 'anchor sniper'), 'I': ('N39', 'Угол над синим', 'support'), 'J': ('N40', 'Ящик у синего', 'support'),
  'K': ('N41', 'Дверь лонга', 'support'), 'L': ('N42', 'Внутри дверей', 'support'), 'M': ('N43', 'Стена тупика', 'support'), 'N': ('N44', 'Спуск в яму', 'support sniper'), 'O': ('N45', 'Лестница ямы', 'support sniper')}
def look(k, x, z, marks):
    pts = [(p[0], p[1]) for p in marks[1:]]; guess = not pts
    if guess: pts = [GUESS[k]]
    return [round(math.degrees(math.atan2(px - x, pz - z))) for px, pz in pts], guess
out = []
for k, marks in w.items():
    if k in old: s = old[k]; x, z, d = s['x'], s['z'], dict(id=k, name=s['label'], fits=s['fits'])
    else: x, z = marks[0][:2]; d = dict(id=NEW[k][0], name=NEW[k][1], fits=NEW[k][2].split())
    l, g = look(k, x, z, marks); d.update(x=round(x, 1), z=round(z, 1), look=l)
    if g: d['guess'] = True
    out.append(d)
gone = [dict(id=i, name=old[i]['label'], fits=old[i]['fits'], x=round(old[i]['x'], 1), z=round(old[i]['z'], 1), look=[0], guess=True, off=True) for i in GONE]
out.sort(key=lambda s: int(s['id'][1:]))
open('data.js', 'w').write('// Metres on the map: x to the right, z down. look: degrees, 0 = down the picture, 90 = right. floor: a row per half metre, 1 = floor, 2 = something low, 0 = wall.\nwindow.MAP = ' + json.dumps(dict(x0=-2, z0=-1, w=70, h=84, cell=o['R'], floor=o['mask'])) + ';\nwindow.START = ' + json.dumps(out + gone, ensure_ascii=False).replace('}, ', '},\n  ') + ';\n')
print(len(out), len(gone)); [print(s) for s in out]
