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

def band(x, lo, hi):
    """Only what lies between lo and hi Hz, with soft edges."""
    f = np.fft.rfftfreq(len(x), 1 / SR); k = 1 / (1 + (lo / np.maximum(f, 1)) ** 8) / (1 + (f / hi) ** 8)
    return np.fft.irfft(np.fft.rfft(x) * k, len(x))

def radio(x, hiss=0.014, on=0.09, off=0.16):
    """A voice over a walkie-talkie: the key clicks, a narrow overdriven voice in static, a burst of static when the key is let go."""
    rng = np.random.default_rng(7); v = band(x[:, 0], 320, 3600); v = np.tanh(v / v.std() * 0.45) * 0.62   # overdriven, every phrase equally loud
    v = band(v, 300, 3700); a, b = int(on * SR), int(off * SR); y = np.zeros(a + len(v) + b); y[a:a + len(v)] = v
    n = band(rng.standard_normal(len(y)), 500, 4200); n /= n.std(); lev = np.full(len(y), hiss)
    lev[:int(0.035 * SR)] = 0.2; lev[-b:] = 0.24 * np.linspace(1, 0.35, b)                                       # squelch at both ends
    y += n * lev
    for at in (int(0.004 * SR), len(y) - b): m = int(0.006 * SR); y[at:at + m] += 0.55 * np.sin(np.arange(m) * 2 * np.pi * 1300 / SR) * np.linspace(1, 0, m)
    e = int(0.004 * SR); y[:e] *= np.linspace(0, 1, e); y[-e:] *= np.linspace(1, 0, e)
    return (y / np.abs(y).max() * 0.92)[:, None]

def reload(at=(0.0, 0.62, 1.05, 1.17)):
    """Made here, not recorded: a magazine drops out, a new one snaps in, the bolt goes back and home."""
    rng = np.random.default_rng(11); y = np.zeros(int((at[-1] + 0.25) * SR))
    for t0, (body, ring, dur, vol) in zip(at, ((900, 2600, 0.05, 0.5), (420, 1900, 0.08, 1.0), (1500, 3400, 0.05, 0.6), (700, 2900, 0.07, 0.9))):
        n = int(dur * 3 * SR); t = np.arange(n) / SR; s = band(rng.standard_normal(n), body * 0.6, body * 5) * np.exp(-t / (dur * 0.22))
        s = s / np.abs(s).max() + 0.35 * np.sin(2 * np.pi * ring * t) * np.exp(-t / (dur * 0.4)) + 0.25 * np.sin(2 * np.pi * body * t) * np.exp(-t / (dur * 0.3))
        i = int(t0 * SR); y[i:i + n] += (vol * s)[:len(y) - i]
    return (y / np.abs(y).max() * 0.85)[:, None]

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
    voice = f.startswith('voice'); x = trim(load(SRC / (f + '.mp3')), pre=0.06 if voice else 0.003) # a word starts softly
    s[name] = [radio(x) if voice else x]
s['reload'] = [reload()]
data = {k: [pack(x, '80k') for x in v] for k, v in s.items()}
print({k: [round(len(x) / SR, 2) for x in v] for k, v in s.items()})
for name, f in zip(('music_plan', 'music_battle'), sys.argv[2:4]):
    y = loop(f); data[name] = [pack(y, '112k')]; print(name, round(len(y) / SR, 1), 's')
OUT.write_text('window.SOUND = ' + json.dumps(data) + ';\n'); print(OUT, OUT.stat().st_size // 1024, 'KB')
