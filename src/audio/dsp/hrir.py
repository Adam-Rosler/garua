"""hrir.bin is GARÚA's modified headphone filter bank for nearby sounds.
Original SADIE Binaural Measurements, Subject_002 (Neumann KU100), University of York.
Copyright 2016, University of York. Apache-2.0. See docs/open/performances/SADIE-{LICENSE,NOTICE}.txt.
https://www.york.ac.uk/sadie-project/database_old.html
https://doi.org/10.5281/zenodo.12542676 (Subject_002_Wav.zip, DFC/48K_24bit)
Mirror at https://github.com/resonance-audio/resonance-audio/tree/4556a46afd4ffae092aa281bfd072eb0279d3a29/third_party/SADIE_hrtf_database
  tools/.venv/bin/python src/audio/dsp/hrir.py <.../WAV/Subject_002/DFC/48K_24bit>
Every response is averaged with its mirror image, smoothed to 1/5 octave (a stranger's sharp ear notches only colour the sound), levelled below 200 Hz, turned into minimum phase and
resampled on a 5 x 10 degree grid. The delay between the ears is kept separately, so directions can be interpolated without comb filtering.
Layout: 'HRIR', u32 taps, u32 azimuths, u32 elevations, f32 full scale, 3 x u32 0, f32 delay[el][az] (samples, left ear), i16 fir[el][az][taps] (left ear; the right ear is the mirrored azimuth, + = left)."""
import os, re, struct, sys
import numpy as np, soundfile as sf
HT, HAZ, HEL, FS, NF = 96, 72, 15, 48000, 2048
d = sys.argv[1]; P = {}
for f in os.listdir(d):
    m = re.match(r'azi_(-?[\d.,]+)_ele_(-?[\d.,]+)_DFC\.wav', f)
    if m: P[(float(m[1].replace(',', '.')) % 360, float(m[2].replace(',', '.')))] = sf.read(d + '/' + f)[0]
K = list(P); U = np.array([[np.cos(np.radians(e)) * np.sin(np.radians(a)), np.sin(np.radians(e)), np.cos(np.radians(e)) * np.cos(np.radians(a))] for a, e in K])
fr = np.fft.rfftfreq(NF, 1 / FS)


def minphase(mag):
    n = 2 * (len(mag) - 1); c = np.fft.irfft(np.log(np.maximum(mag, 1e-6)), n); w = np.zeros(n); w[0] = 1; w[1:n // 2] = 2; w[n // 2] = 1; return np.fft.irfft(np.exp(np.fft.rfft(c * w)), n)


def smooth(mag, frac=5.0):
    p = mag ** 2; c = np.concatenate([[0], np.cumsum(p)]); i = np.arange(len(p)); a = np.floor(i * 2 ** (-.5 / frac)).astype(int); b = np.minimum(len(p) - 1, np.ceil(i * 2 ** (.5 / frac)).astype(int)); return np.sqrt((c[b + 1] - c[a]) / (b + 1 - a))


def delay(h):
    """arrival time in samples: best fit of the response with its own minimum-phase version, low-passed at 1.6 kHz where the ear uses timing"""
    H = np.fft.rfft(h, NF); M = np.fft.rfft(minphase(np.abs(H) + 1e-7), NF); lp = 1 / (1 + (fr / 1600) ** 6); X = np.fft.irfft(H * np.conj(M) * lp, NF * 8); k = int(np.argmax(X[:NF * 4])); y0, y1, y2 = X[k - 1], X[k], X[k + 1]; return (k + .5 * (y0 - y2) / (y0 - 2 * y1 + y2)) / 8


Mg, Dl = {}, {}
for k in K:
    x = P[k]; Mg[k] = [np.abs(np.fft.rfft(x[:, c], NF)) for c in (0, 1)]; Dl[k] = [delay(x[:, c]) for c in (0, 1)]
near = {}


def at(a, e):
    """inverse-distance blend of the closest measured directions (exact hit wins)"""
    v = np.array([np.cos(np.radians(e)) * np.sin(np.radians(a)), np.sin(np.radians(e)), np.cos(np.radians(e)) * np.cos(np.radians(a))]); g = np.degrees(np.arccos(np.clip(U @ v, -1, 1))); i = np.argsort(g)[:3]
    if g[i[0]] < .6: i = i[:1]
    w = 1 / (g[i] + .3) ** 2; return [(K[j], q) for j, q in zip(i, w / w.sum())]


H = np.zeros((HEL, HAZ, HT)); D = np.zeros((HEL, HAZ)); E = 0; WS = 0; full = np.zeros((HEL, HAZ, len(fr)))
for ie in range(HEL):
    for ia in range(HAZ):
        az, el = ia * 5., -50 + ie * 10.; m = 0; t = 0
        for (aa, c) in ((az, 0), ((360 - az) % 360, 1)):
            for k, w in at(aa, el): m = m + w * .5 * Mg[k][c]; t += w * .5 * (Dl[k][c] - Dl[k][1 - c]) / 2
        m = smooth(m); lo = m[(fr > 180) & (fr < 320)].mean(); q = np.clip((fr - 110) / 160, 0, 1); full[ie, ia] = m * q + lo * (1 - q); D[ie, ia] = t
lf = np.exp(np.log(full[:, :, 6]).mean()); full[:, :, :] *= (1 / np.maximum(full[:, :, 6:7], 1e-3)) ** np.clip(1 - (fr - 150) / 350, 0, 1) * lf ** np.clip(1 - (fr - 150) / 350, 0, 1)     # same bass at both ears
for ie in range(HEL):
    for ia in range(HAZ): h = minphase(full[ie, ia])[:HT]; h[-24:] *= np.cos(np.linspace(0, np.pi / 2, 24)) ** 2; H[ie, ia] = h; w = np.cos(np.radians(-50 + ie * 10)) + .02; E += w * (h ** 2).sum(); WS += w
H /= np.sqrt(2 * E / WS)                                                    # both ears together carry the energy of an equal-power pan
Dc = D.copy()
for ie in range(HEL): F = np.fft.rfft(D[ie]); F[9:] = 0; Dc[ie] = np.fft.irfft(F, HAZ)
Dc += 24; pk = np.abs(H).max(); out = struct.pack('<4sIIIfIII', b'HRIR', HT, HAZ, HEL, pk, 0, 0, 0) + Dc.astype('<f4').tobytes() + np.round(H / pk * 32767).astype('<i2').tobytes()
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hrir.bin'), 'wb').write(out)
z = 5; print(len(out), 'bytes; full scale %.3f' % pk, 'delay range %.1f..%.1f' % (Dc.min(), Dc.max()))
for a in (0, 6, 12, 18, 24, 30, 36, 54):
    l, r = H[z, a], H[z, (HAZ - a) % HAZ]; L, R = [20 * np.log10(np.abs(np.fft.rfft(x, 1024)) + 1e-9) for x in (l, r)]; f = np.fft.rfftfreq(1024, 1 / FS); B = lambda M: ' '.join('%6.1f' % M[(f > lo) & (f < hi)].mean() for lo, hi in ((60, 200), (400, 700), (1500, 2500), (4000, 6000), (9000, 13000)))
    print('az %3d  ITD %6.1f us  L %s | R %s | sum %.2f dB' % (a * 5, (Dc[z, (HAZ - a) % HAZ] - Dc[z, a]) / 48 * 1000, B(L), B(R), 10 * np.log10((l ** 2).sum() + (r ** 2).sum())))
