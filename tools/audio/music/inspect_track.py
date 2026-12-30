"""Look at a rendered track because nobody can listen: inspect_track.py out.png id [id...] -> spectrogram, chroma, loudness, stereo width, tempo and key estimate"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import soundfile as sf
from PIL import Image, ImageDraw
import matplotlib; CM = matplotlib.colormaps['magma']
KM = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]); Km = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]); NN = 'C C# D Eb E F F# G Ab A Bb B'.split()


def chroma(x, hop=4800, n=8192):
    f = np.fft.rfftfreq(n, 1 / SR); S = np.abs(signal.stft(x, SR, nperseg=n, noverlap=n - hop, boundary=None)[2]); ok = (f > 70) & (f < 2200); p = np.round(12 * np.log2(f[ok] / 440) + 69).astype(int) % 12; C = np.zeros((12, S.shape[1])); 
    for k in range(12): C[k] = (S[ok][p == k] ** 1.5).sum(0)
    return C / (C.max(0) + 1e-9)


def key(c):
    b = max(((np.corrcoef(np.roll(K, k), c)[0, 1], NN[k] + m) for k in range(12) for K, m in ((KM, ''), (Km, 'm')))); return b[1], round(float(b[0]), 2)


def tempo(x):
    e = np.sqrt(np.convolve(hp(x, 60) ** 2, np.ones(480) / 480, 'same'))[::480]; d = np.maximum(0, np.diff(np.log(e + 1e-4))); d -= d.mean(); a = np.correlate(d, d, 'full')[len(d) - 1:]; r = [(a[int(round(6000 / b))] + .5 * a[min(len(a) - 1, int(round(12000 / b)))], b) for b in np.arange(60, 190, .5)]; return max(r)[1]


def card(i, W=1500):
    x, _ = sf.read(f'{R}/assets_src/audio/master/music/{i}.wav'); m = mono(x); n = 4096; f, t, S = signal.stft(m, SR, nperseg=n, noverlap=0 if len(m) / n > W else n - max(64, len(m) // W), boundary=None); S = 20 * np.log10(np.abs(S) + 1e-7); y = np.geomspace(35, 18000, 150)[::-1]; S = S[np.clip((y / (SR / 2) * (n / 2)).astype(int), 0, n // 2)][:, np.linspace(0, S.shape[1] - 1, W).astype(int)]; v = np.clip((S - np.percentile(S, 99.8) + 70) / 70, 0, 1); A = (CM(v)[..., :3] * 255).astype(np.uint8); C = chroma(m); C = C[:, np.linspace(0, C.shape[1] - 1, W).astype(int)][::-1].repeat(4, 0); B = (CM(C ** 1.5)[..., :3] * 255).astype(np.uint8); L = lufs_short(x, 1.0, .25); im = Image.new('RGB', (W, 150 + 48 + 50 + 14), (16, 16, 20)); im.paste(Image.fromarray(A), (0, 14)); im.paste(Image.fromarray(B), (0, 166)); d = ImageDraw.Draw(im); L = np.interp(np.linspace(0, len(L) - 1, W), np.arange(len(L)), L)
    for a in range(1, W): d.line([(a - 1, 262 - (np.clip(L[a - 1], -35, -5) + 35) * 1.5), (a, 262 - (np.clip(L[a], -35, -5) + 35) * 1.5)], fill=(110, 220, 255))
    w = np.sqrt(np.mean((x[:, 0] - x[:, 1]) ** 2) / np.mean((x[:, 0] + x[:, 1]) ** 2)); k = key(chroma(m).mean(1)); sp = signal.welch(m, SR, nperseg=8192); band = lambda a, b: 10 * np.log10(sp[1][(sp[0] >= a) & (sp[0] < b)].sum() + 1e-12); T0 = band(20, 20000); txt = f"{i} {len(x) / SR:.0f}s LUFS {lufs(x):.1f} key {k[0]} ({k[1]}) tempo~{tempo(m)} width {w:.2f} | sub {band(20, 60) - T0:.0f} bass {band(60, 200) - T0:.0f} lowmid {band(200, 800) - T0:.0f} mid {band(800, 3000) - T0:.0f} pres {band(3000, 7000) - T0:.0f} air {band(7000, 18000) - T0:.0f} dB"; d.text((3, 1), txt, fill=(255, 255, 255))
    p = f'{R}/assets_src/audio/master/music_meta/{i}.json'
    if os.path.exists(p):
        q = json.load(open(p)); b = 60 / q['bpm'] * q.get('bpb', 4)
        for nm, a, c in q.get('form') or []: X = int(a * b / (len(x) / SR) * W); d.line([(X, 14), (X, 262)], fill=(255, 255, 255)); d.text((X + 2, 15), nm, fill=(255, 255, 160))
    print(txt); return im


if __name__ == '__main__':
    ims = [card(i) for i in sys.argv[2:]]; H = sum(i.height for i in ims); o = Image.new('RGB', (ims[0].width, H)); y = 0
    for i in ims: o.paste(i, (0, y)); y += i.height
    o.save(sys.argv[1])
