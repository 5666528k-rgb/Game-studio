"""Local tool (not part of the game): cuts the two Suno themes to seamless loops and packs them into assets/music.js.
Usage: python3 tools/music.py <plan file> <bpm> <battle file> <bpm>      Needs ffmpeg and numpy.
A loop is a whole number of 4/4 bars; its last moment melts into what the music plays right before its first one.
Every packed piece carries a spare 0.25 s after the loop, so the silence that mp3 adds never falls inside it."""
import base64, json, pathlib, subprocess, sys
import numpy as np
SR, PAD, CROSS = 44100, 0.25, 0.12
OUT = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'music.js'

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)

def notes(x):
    """What sounds, every 10 ms: how much each of the twelve notes rises, so a likeness means the same tune at the same beat."""
    hop, n = SR // 100, 4096; m = np.pad(x.mean(1), n // 2); f = np.fft.rfftfreq(n, 1 / SR); band = (f > 60) & (f < 5000); note = np.round(12 * np.log2(f[band] / 440)).astype(int) % 12
    s = np.array([np.log1p(20 * np.abs(np.fft.rfft(m[i:i + n] * np.hanning(n)))[band]) for i in range(0, len(m) - n, hop)])
    c = np.maximum(0, np.diff(np.stack([s[:, note == k].sum(1) for k in range(12)], 1), axis=0)); return c - c.mean(0)

def loop(path, bpm):
    """The song plays from its start; at the end of the loop it goes back to an earlier place that sounds the same, so the intro is heard once."""
    x = load(path); bar = 240 / bpm; c = notes(x); win = 600; best = (-1,)
    env = np.array([np.sqrt(np.mean(x[i:i + SR // 2] ** 2)) for i in range(0, len(x) - SR // 2, SR // 2)]); full = (np.where(env > np.median(env) * 0.6)[0][-1] + 1) / 2   # before the ending fades
    for bars in range(int(30 / bar), int(full / bar) + 1):
        lag = int(round(bars * bar * 100)); a, b = c[:len(c) - lag], c[lag:]; add = lambda z: np.concatenate([[0], np.cumsum(z.sum(1))])
        ab, aa, bb = add(a * b), add(a * a), add(b * b); r = (ab[win:] - ab[:-win]) / np.sqrt((aa[win:] - aa[:-win]) * (bb[win:] - bb[:-win]))
        r = r[:max(0, int((full - 0.5) * 100) - lag - win // 2)]                    # six seconds round the joint are compared
        if len(r) and r.max() + bars * bar * 0.002 > best[0]: best = (r.max() + bars * bar * 0.002, r.max(), bars, (r.argmax() + win // 2) / 100)
    _, like, bars, at = best; rise = np.maximum(0, c).sum(1); i = int(at * 100); j = i - 40 + int(rise[i - 40:i + 40].argmax())   # on the loudest beat nearby, which hides it
    s, n, f, p = int((j / 100 - 0.03) * SR), int(round(bars * bar * SR)), int(CROSS * SR), int(PAD * SR); t = np.linspace(0, np.pi / 2, f)[:, None]
    y = x[:s + n + p].copy(); y[s + n - f:s + n] = x[s + n - f:s + n] * np.cos(t) + x[s - f:s] * np.sin(t); y[s + n:] = x[s:s + p]
    y *= min(0.14 / np.sqrt(np.mean(y ** 2)), 0.95 / np.abs(y).max())
    print(f'{path}: plays {(s + n) / SR:.2f} s, then goes back to {s / SR:.2f} s ({bars} bars, {n / SR:.3f} s), likeness of the joint {like:.2f}')
    return y, s / SR, n / SR

def pack(x, rate='112k'):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-b:a', rate, '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return base64.b64encode(p.stdout).decode()

if __name__ == '__main__':
    out = {}
    for name, f, bpm in (('music_plan', *sys.argv[1:3]), ('music_battle', *sys.argv[3:5])):
        y, s, n = loop(f, float(bpm)); out[name] = {'at': s + 0.1, 'len': n, 'mp3': pack(y)}   # 0.1 s past the joint: mp3 may shift the sound a little
    OUT.write_text('window.THEMES = ' + json.dumps(out) + ';\nfor (const k in THEMES) SOUND[k] = [THEMES[k].mp3];\n'); print(OUT, OUT.stat().st_size // 1024, 'KB')
