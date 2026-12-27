"""Local tool (not part of the game): cuts, levels and packs the sounds into assets/sound.js.
Usage: python3 tools/sound.py <folder with the ElevenLabs mp3 files> [plan-music-file battle-music-file]
Needs ffmpeg and numpy. Effects become mono mp3; footsteps are cut one by one out of the long takes.
The announcer (voice_*.mp3) is Kokoro-82M (Apache 2.0), voice am_onyx.
Music is cut to a loop: the tail is laid over the head, so the end runs into the start without a gap."""
import base64, json, pathlib, subprocess, sys
import numpy as np
SR = 44100
SRC = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'sound.js'

def load(path, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()

def pack(x, rate):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-map_metadata', '-1', '-b:a', rate, '-f', 'mp3', '-'], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), capture_output=True, check=True)
    return base64.b64encode(p.stdout).decode()

def trim(x, peak=0.89, tail=0.02, pre=0.003):
    """Start at the first loud sample, drop the silent end, bring the peak to one level."""
    a = np.abs(x).max(1); on = np.where(a > a.max() * 0.06)[0]
    s, e = max(0, on[0] - int(pre * SR)), min(len(x), np.where(a > a.max() * 0.012)[0][-1] + int(tail * SR))
    x = x[s:e] / a.max() * peak; n = min(len(x), int(0.03 * SR)); x[-n:] *= np.linspace(1, 0, n)[:, None]
    return x

def steps(x, want, length):
    """The clearest separate footsteps in a long take."""
    a = np.abs(x).max(1); w = int(0.01 * SR); env = np.array([a[i:i + w].max() for i in range(0, len(a) - w, w)]); gap = int(length / 0.01)
    found, e = [], env.copy()
    while len(found) < want and e.max() > env.max() * 0.12:
        i = int(e.argmax()); found.append(i); e[max(0, i - gap):i + gap] = 0
    out = []
    for i in sorted(found):
        s = max(0, i * w - int(0.03 * SR)); y = x[s:s + int(length * SR)]
        if len(y) > 0.1 * SR: out.append(trim(y, 0.8))
    return out

def loop(path, cross=1.5):
    x = load(path, 2); a = np.abs(x).max(1); w = SR // 2
    env = np.sqrt([np.mean(x[i:i + w] ** 2) for i in range(0, len(x) - w, w)]); full = np.median(env); ok = np.where(env > full * 0.6)[0]
    x = x[ok[0] * w:(ok[-1] + 1) * w]                     # leave out a quiet intro and the fading end
    n = int(cross * SR); t = np.linspace(0, np.pi / 2, n)[:, None]
    head = x[:n] * np.sin(t) + x[-n:] * np.cos(t); y = np.concatenate([head, x[n:-n]])
    return y * min(0.14 / np.sqrt(np.mean(y ** 2)), 0.95 / np.abs(y).max())

s = {}
s['run'] = steps(load(SRC / 'steps_run.mp3'), 8, 0.24)
s['walk'] = steps(load(SRC / 'steps_walk.mp3'), 5, 0.32)
s['die_atk'] = [trim(load(SRC / f'death_a{k}.mp3')) for k in (1, 2, 3)]
s['die_def'] = [trim(load(SRC / f'death_b{k}.mp3')) for k in (1, 2, 3)]
s['burn'] = [trim(load(SRC / f'cloth{k}.mp3')) for k in (1, 2)]
s['head'] = [trim(load(SRC / f'head{k}.mp3')) for k in (1, 2)]
for name, f in dict(body='body', rifle='shot_rifle2', smg='shot_smg2', pistol='shot_pistol2', shotgun='shot_shotgun', sniper='shot_sniper', he='boom_he', bomb='boom_bomb', flash='flash', smoke='smoke', fire='fire', throw='throw', ignite='ignite1', planted='voice_planted', plant20='voice_plant20').items():
    s[name] = [trim(load(SRC / (f + '.mp3')), pre=0.06 if f.startswith('voice') else 0.003)] # a word starts softly
data = {k: [pack(x, '80k') for x in v] for k, v in s.items()}
print({k: [round(len(x) / SR, 2) for x in v] for k, v in s.items()})
for name, f in zip(('music_plan', 'music_battle'), sys.argv[2:4]):
    y = loop(f); data[name] = [pack(y, '112k')]; print(name, round(len(y) / SR, 1), 's')
OUT.write_text('window.SOUND = ' + json.dumps(data) + ';\n'); print(OUT, OUT.stat().st_size // 1024, 'KB')
