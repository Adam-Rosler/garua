"""'Two-Ply Thunder' by Doble Hoja, the studio band of Causa FM (both invented for GARUA). An original instrumental in the manner of late sixties and seventies rock. Every note is written below; the players are CC0 single-note recordings (causa/band.py), the organ, amplifiers and rooms are models of audio/synth.
  rock.py [--draft]   -> assets_src/audio/causa/causa_rock.wav + .json, stems in assets_src/audio/causa/rock_stems/                (venv, processor only)
112.5 beats a minute, 48 bars, the first downbeat is sample 0. causa/build.py makes the MP3."""
import json, os, sys
for v in ('OMP', 'OPENBLAS', 'MKL', 'NUMBA'): os.environ.setdefault(v + '_NUM_THREADS', '4')
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H + '/..', H]
import numpy as np, soundfile as sf
import band
from band import *
from synth import keys
from synth import song
from synth.song import master
song.CURVE['rock'] = [-9, -1, 0, -1.5, -3, -4, -5, -6.5, -8.5, -10, -12, -15, -19, -27]      # guitars forward, less sparkle than a pop record
BPM = 112.5; BAR = 240 / BPM; BARS = 48; N = sec(BAR * BARS + 2.9); SIX = BAR / 16; OUT = R + '/assets_src/audio/causa'
FORM = [('intro', 1), ('riff', 5), ('verse', 9), ('chorus', 17), ('breakdown', 25), ('solo', 29), ('stops', 37), ('last chorus', 41), ('end', 48)]


# ------------------------------------------------------------------ the riff (two bars and its answers)
RA = 'E2:2> G2:1 A2:1s E2:2 B2:1 D3:1h -:1 E3:3v> D3:1 B2:1h A2:1b.5 G2:1'
RB = 'E2:2> -:1 A2+E3+A3:3> G2+D3+G3:2 E2:1m E2:1m D3+A3+D4:3> B2:1 G2:1 G#2:1h'
RC = 'E2:2> -:1 A2+E3+A3:3> G2+D3+G3:2 A2:1 B2:1h D3:1 E3:1h G3:1 E3:1 D3:1 B2:1h'
# verse: room for the answers
VA = 'E2:2> E2:1m E2:1m D3+A3+D4:2>. -:2 E2:1m E2:1m G2:1 A2:1h E3+B3:2.> -:2'
VB = 'E2:2> E2:1m E2:1m A2+E3+A3:2>. -:1 G2+D3+G3:3 E2:1m E2:1m B2:1 D3:1h E2:2.'
VG, VAA = 'G2+D3+G3:3> G2:1m G2+D3+G3:2. -:1 D3:1 G2:1m G2:1m G2+D3+G3:2 F#2:2 G2:2s', 'A2+E3+A3:3> A2:1m A2+E3+A3:2. -:1 G3:1 A2:1m A2:1m A2+E3+A3:2 G2:2 G#2:2h'
strum = lambda c, m, tail='': f'{c}:3> {c}:3 {c}:2 {m}:1m {m}:1m {c}:2> ' + (tail or f'{c}:4')
GG, FF, CC, DD, AA = 'G2+D3+G3+B3', 'F2+C3+F3+A3', 'C3+G3+C4+E4', 'D3+A3+D4+F#4', 'A2+E3+A3+C#4'


def rhythm(side):
    s = []; L = side == 'L'
    for b, t in {1: RA, 2: RB, 3: RA, 4: RC}.items():
        if L or b > 2: line(s, b, t, .82)
    for b, t in {5: RA, 6: RB, 7: RA, 8: RC}.items(): line(s, b, t, .86)
    for b, t in {9: VA, 10: VB, 11: VG, 12: VAA, 13: VA, 14: VB}.items(): line(s, b, t, .78)
    line(s, 15, f'{CC}:6> C3:1m C3:1m {CC}:3 {CC}:3 B2:2', .84); line(s, 16, f'{DD}:6> D3:1m D3:1m {DD}:2> {DD}:2> {DD}:2> {DD}:2>', .88)
    ch = [(GG, 'G2', ''), (FF, 'F2', ''), (CC, 'C3', ''), (DD, 'D3', f'{DD}:2 F#2:2'), (GG, 'G2', ''), (FF, 'F2', ''), (AA, 'A2', '')]
    for k, c in enumerate(ch): line(s, 17 + k, strum(*c), .84)
    line(s, 24, f'{CC}:4> {CC}:4 {DD}:4> {DD}:2 B2:1 D3:1h', .88)
    if L: line(s, 25, 'E2+B2+E3:12> -:4', .9); line(s, 28, '-:8 E3:1x E3:1x -:1 E3:1x E3+B3:1. -:1 D3+A3:1. -:1', .7)
    else: line(s, 25, 'E2+B2+E3:12> -:4', .9); line(s, 26, '-:4 E3+G3+B3:1. -:7 E3+G3+B3:1. -:3', .62); line(s, 27, '-:4 E3+G3+B3:1. -:7 E3+A3+C#4:1. -:3', .62); line(s, 28, '-:4 E3+G3+B3:1. -:3 E3:1x E3:1x -:1 E3:1x E3+B3:1. -:1 D3+A3:1. -:1', .7)
    for b, t in {29: VA, 30: VB, 31: VG, 32: VAA, 33: RA, 34: RB}.items(): line(s, b, t, .82)
    line(s, 35, strum(CC, 'C3'), .86); line(s, 36, strum(DD, 'D3', f'{DD}:2> {DD}:2>'), .9)
    line(s, 37, 'E2+B2+E3:2.> -:1 E2+B2+E3:2.> -:1 G2+D3+G3:1.> A2+E3+A3:1.> -:8', .95); line(s, 38, 'E2+B2+E3:2.> -:1 E2+B2+E3:2.> -:1 D3+A3+D4:1.> A2+E3+A3:1.> -:8', .95)
    line(s, 39, 'E2+B2+E3:2.> -:1 G2+D3+G3:2.> -:1 A2+E3+A3:2.> -:1 B2+F#3+B3:2.> -:5', .95); line(s, 40, 'E2+B2+E3:2.> -:10 B2:1 D3:1h D#3:1h E3:1', .95)
    for k, c in enumerate(ch[:4] + [(CC, 'C3', ''), (DD, 'D3', '')]): line(s, 41 + k, strum(*c), .92)
    line(s, 47, RC, .96); line(s, 48, 'E2+B2+E3+G#3+B3+E4:16>', .98) if L else line(s, 48, 'E2+B2+E3+B3:16>', .98)
    return s


def bassline():
    s = []; O = lambda t: ' '.join(('+'.join([re.sub(r'\d', lambda m: str(int(m.group()) - 1), t0.split('+')[0], count=1)]) + ':' + t1) if t0 != '-' else '-:' + t1 for t0, t1 in (x.split(':') for x in t.split()))
    # one octave under the guitars, the lowest string is E1
    line(s, 3, 'E1:14> -:2', .7); line(s, 4, 'E1:8> G1:2 G#1:2 A1:2 B1:2', .8)
    for b in (5, 7): line(s, b, O(RA), .85)
    line(s, 6, O(RB), .85); line(s, 8, O(RC), .88)
    VE = 'E1:3> E1:1x B1:1 D2:1h E2:2 -:1 E1:1x E1:2 G1:2 G#1:2h'; VF = 'E1:3> E1:1x E2:2 D2:1 B1:1h A1:2 G1:1 E1:1x E1:2 B1:1 D2:1h'
    for b, t in {9: VE, 10: VF, 13: VE, 14: VF, 29: VE, 30: VF}.items(): line(s, b, t, .82)
    for b in (11, 31): line(s, b, 'G1:3> G1:1x G1:2 D2:1 F2:1h G2:2 F2:1 D2:1h G1:2 F#1:2', .82)
    for b in (12, 32): line(s, b, 'A1:3> A1:1x A1:2 E2:1 G2:1h A2:2 G2:1 E2:1h A1:2 B1:2', .82)
    line(s, 15, 'C2:3> C2:1x C2:2 G1:2 C2:2 E2:2 G2:2 C2:2', .85); line(s, 16, 'D2:2> D2:2 D2:2 D2:2 D2:2> D2:2 E2:2 F#2:2s', .88)
    W = dict(G='G1:3> G1:1 B1:2 D2:2 G2:3 D2:1 B1:2 A1:2', F='F1:3> F1:1 A1:2 C2:2 F2:3 C2:1 A1:2 B1:2', C='C2:3> C2:1 E2:2 G2:2 A2:3 G2:1 E2:2 D2:2', D='D2:3> D2:1 F#2:2 A2:2 B2:3 A2:1 F#2:2 D2:2', D2='D2:3> D2:1 F#2:2 A2:2 D2:2 A1:2 G1:2 F#1:2', A='A1:3> A1:1 C#2:2 E2:2 F#2:3 E2:1 C#2:2 B1:2')
    for b, c in {17: 'G', 18: 'F', 19: 'C', 20: 'D2', 21: 'G', 22: 'F', 23: 'A', 41: 'G', 42: 'F', 43: 'C', 44: 'D', 45: 'C', 46: 'D'}.items(): line(s, b, W[c], .86 if b < 40 else .92)
    line(s, 24, 'C2:4> C2:2 G2:2 D2:4> D2:2 A1:1 B1:1', .88)
    line(s, 25, 'E1:3> E1:1x G1:1 A1:1h E1:2 B1:1 D2:1h E1:1x E2:2v D2:1 B1:1 A1:1h', .84); line(s, 26, 'E1:3> E1:1x A1:2 G1:2 E1:1 E1:1x D2:2 B1:1 G1:1 G#1:2h', .84)
    line(s, 27, 'E1:3> E1:1x G1:1 A1:1h E1:2 B1:1 D2:1h E1:1x E2:2v D2:1 B1:1 A1:1h', .88); line(s, 28, 'E1:2> G1:1 A1:1h B1:1 D2:1h E2:2 G2:2 E2:1 D2:1h B1:1 A1:1h G1:1 G#1:1h', .92)
    line(s, 33, O(RA), .88); line(s, 34, O(RB), .88); line(s, 35, 'C2:2> C2:2 C2:2 C2:2 C2:2> E2:2 G2:2 C2:2', .9); line(s, 36, 'D2:2> D2:2 D2:2 D2:2 D2:2> F#2:2 A2:2 D2:2', .92)
    line(s, 37, 'E1:2.> -:1 E1:2.> -:1 G1:1.> A1:1.> -:8', .95); line(s, 38, 'E1:2.> -:1 E1:2.> -:1 D2:1.> A1:1.> -:8', .95); line(s, 39, 'E1:2.> -:1 G1:2.> -:1 A1:2.> -:1 B1:2.> -:5', .95); line(s, 40, 'E1:2.> -:10 B1:1 D2:1h D#2:1h E2:1', .95)
    line(s, 47, O(RC), .96); line(s, 48, 'E1:16>', 1.)
    return s


# ------------------------------------------------------------------ lead: verse answers, the chorus tune (two guitars), the solo
TUNE = {17: 'D5:3> D5:1 E5:2 D5:2 B4:4v A4:2 B4:2h', 18: 'C5:6v> A4:2 F4:2 A4:2 C5:4v', 19: 'E5:3> E5:1 G5:2 E5:2 D5:2 C5:2 E5:4v', 20: 'D5:4 F#5:4 A5:8v>',
        21: 'B5:3> B5:1 A5:2 G5:2 D5:4v G5:2 A5:2h', 22: 'A5:2 C6:6v> A5:2 G5:2 F5:4v', 23: 'E5:3> A5:3 C#6:2> B5:2 A5:2 E5:4v', 24: 'G5:4> E5:2 G5:2 A5:2> F#5:2 A5:2 B5:2h'}
# the second guitar moves under the first, mostly in thirds and sixths of the chord
UNDER = {17: 'B4:3> B4:1 C5:2 B4:2 G4:4v F#4:2 G4:2h', 18: 'A4:6v> F4:2 C4:2 F4:2 A4:4v', 19: 'C5:3> C5:1 E5:2 C5:2 B4:2 G4:2 C5:4v', 20: 'A4:4 D5:4 F#5:8v>',
         21: 'G5:3> G5:1 F#5:2 D5:2 B4:4v D5:2 F#5:2h', 22: 'F5:2 A5:6v> F5:2 C5:2 A4:4v', 23: 'C#5:3> E5:3 A5:2> G#5:2 E5:2 C#5:4v', 24: 'E5:4> C5:2 E5:2 F#5:2> D5:2 F#5:2 F#5:2'}
LAST = {45: ('E5:3> G5:3 C6:2> B5:2 G5:2 E5:2 G5:2h', 'C5:3> E5:3 G5:2> G5:2 E5:2 C5:2 E5:2h'), 46: ('A5:3> F#5:3 A5:2 D6:8b2v>', 'F#5:3> D5:3 F#5:2 A5:8b2v>')}
UP = lambda t, o=1: re.sub(r'([A-G][#b]?)(\d)', lambda m: m.group(1) + str(int(m.group(2)) + o), t)
SOLO = {29: 'B4:3b2> B4:1 D5:1 B4:1h A4:1 G4:1h A4:2b1 G4:1 E4:1h G4:1 E4:3v', 30: '-:1 D4:1 E4:1h G4:1 A4:1h B4:1 D5:1h E5:5v> D5:1 B4:1h D5:2b2', 31: 'G5:3b2> G5:1 D5:1 G5:3b2> G5:1 D5:1 G5:2b2 E5:2 D5:2v',
        32: 'C#5:2s E5:2 A5:4v> G5:2b1 E5:1 C#5:1h A4:2 B4:2s', 33: 'G5:1> E5:1h D5:1 E5:1 D5:1h B4:1 D5:1> B4:1h A4:1 B4:1 A4:1h G4:1 A4:1> G4:1h E4:2v', 34: 'E5b2+E5:2> E5b2+E5:2 G5:2b2> G5:2 A5:2b2> B5:6v>',
        35: 'C6:1> G5:1 E5:1 G5:1 C6:1> G5:1 E5:1 G5:1 B5:1> G5:1 E5:1 G5:1 B5:1> G5:1 E5:1 G5:1', 36: 'A5:1> F#5:1 D5:1 F#5:1 A5:1> F#5:1 D5:1 F#5:1 D6:8b2v>'}


def lead(second=False):
    s = []
    T = UNDER if second else TUNE
    for b, t in T.items(): line(s, b, t, .84)
    for b in (17, 18, 19, 20): line(s, b + 24, T[b], .92)
    for b, t in LAST.items(): line(s, b, t[second], .94)
    line(s, 47, UP(RC) if not second else RC.replace('+E3+A3', '').replace('+D3+G3', ''), .94)
    if second: line(s, 48, 'B4:16v>', .9)
    else:
        line(s, 5, '-:16'); line(s, 9, '-:6 B4:1 D5:1h E5:3v> D5:1 B4:1h A4:1 G4:2v', .8); line(s, 10, 'A4:2b1 G4:1 E4:3v -:10', .78)
        line(s, 13, '-:4 E5:1 G5:1 A5:2r1> G5:1 E5:1h D5:2 B4:2 D5:2h', .84); line(s, 14, 'E5:6v> -:10', .84)
        for b, t in SOLO.items(): line(s, b, t, .9)
        line(s, 48, 'E5:16v>', .95)
    return s


# ------------------------------------------------------------------ organ
def organ(n):
    speed = np.zeros(n); f = lambda a, b: slice(sec((a - 1) * BAR), sec((b - 1) * BAR))
    for a, b in ((8, 9), (11.5, 13), (16, 25), (27, 29), (35, 37), (40, 49.5)): speed[f(a, b)] = 1
    o = keys.Drawbar(5, bars=(8, 8, 8, 4, 0, 0, 0, 0, 2), perc=.35, drive=3.2, speed=speed); M = lambda c: [midi(x) for x in c.split()]
    def ch(b, p, d, c, v=.7, **k):
        for x in M(c): o.note((b - 1) * BAR + p * SIX, x, d * SIX * .985, v, **k)
    def ln(b, t, v=.8):
        for e in line([], b, t, v): o.note(e['p'] * SIX, e['m'], e['d'] * SIX * (.5 if '.' in e['a'] else .97), v)
    ch(5, 0, 16, 'E3 B3 E4', .6); ch(6, 0, 3, 'E3 B3 E4'); ch(6, 3, 3, 'E3 A3 C#4'); ch(6, 6, 4, 'D3 G3 B3'); ch(6, 10, 6, 'D3 F#3 A3'); ch(7, 0, 16, 'E3 G3 B3 E4', .6); ch(8, 0, 3, 'E3 B3 E4'); ch(8, 3, 3, 'E3 A3 C#4'); ch(8, 6, 2, 'D3 G3 B3'); ch(8, 8, 8, 'E3 B3 E4 G4')
    for b in (9, 13, 29, 30): ch(b, 0, 16, 'E3 G3 B3 D4', .5)
    for b in (10, 14): ch(b, 0, 4, 'E3 G#3 D4'); ch(b, 4, 4, 'E3 A3 C#4')
    ln(10, '-:8 E4+G4:1> F#4+A4:1 G4+B4:2 A4+D5:2 G4+B4:1 E4+G4:1'); ln(11, 'D4+B4:3> D4+A4:1 B3+G4:4 D5:1 E5:1 F5:1 D5:1 B4:2 D5:2'); ln(12, 'C#5+E5:3> C#5+E5:1 A4+C#5:2 G4:1 A4:1 C#5:2 E5:2 G5:2 E5:2'); ln(14, '-:8 B4+E5:2> D5+G5:2> E5+A5:2 D5+G5:1 B4+E5:1')
    ch(15, 0, 16, 'E3 G3 C4 E4', .75); ch(16, 0, 16, 'F#3 A3 D4 F#4', .85)
    V = dict(G='D3 G3 B3 D4', F='C3 F3 A3 C4', C='C3 G3 C4 E4', D='D3 A3 D4 F#4', A='C#3 E3 A3 C#4')
    for b, c in {17: 'G', 18: 'F', 19: 'C', 20: 'D', 21: 'G', 22: 'F', 23: 'A', 35: 'C', 36: 'D'}.items(): ch(b, 0, 15.6, V[c], .75)
    ch(24, 0, 7.8, V['C'], .8); ch(24, 8, 8, V['D'], .8); ch(31, 0, 16, V['G'], .6); ch(32, 0, 16, V['A'], .6); ch(33, 0, 16, 'E3 B3 E4', .6); ch(34, 0, 16, 'E3 B3 E4', .6)
    # four bars of his own
    ch(25, 0, 14, 'E3 B3 E4 G4', .8); ln(25, '-:8 B4:1 D5:1 E5:3> G5:1 E5:1 D5:1'); ln(26, 'E5:2> D5:1 B4:1 D5:1 B4:1 A4:1 G4:1 A4:1 B4:3 G4+B4:1. G4+B4:1. A4+D5:2')
    ln(27, 'B4+E5:3> D5+G5:3 E5+A5:2 G5:1 A5:1 G5:1 E5:1 D5:1 E5:1 D5:1 B4:1'); ln(28, 'A4:1 B4:1 D5:1 B4:1 D5:1 E5:1 D5:1 E5:1 G5:1 E5:1 G5:1 A5:1 B5:4>')
    for b, k in ((37, 0), (38, 0)): ch(b, 0, 1.2, 'E3 B3 E4 G4', .9); ch(b, 3, 1.2, 'E3 B3 E4 G4', .9); ch(b, 6, .8, ('D3 G3 B3 D4', 'D3 A3 D4 F#4')[b - 37], .9); ch(b, 7, .8, 'E3 A3 C#4 E4', .9)
    ch(39, 0, 1.2, 'E3 B3 E4 G4', .9); ch(39, 3, 1.2, 'D3 G3 B3 D4', .9); ch(39, 6, 1.2, 'E3 A3 C#4 E4', .9); ch(39, 9, 1.2, 'F#3 B3 D#4 F#4', .9); ch(40, 0, 1.2, 'E3 B3 E4 G4', .9)
    for k, m in enumerate([p for p in range(midi('B3'), midi('G5')) if p % 12 in (0, 2, 4, 5, 7, 9, 11)]): o.note((39 * 16 + 12 + k * 4 / 13) * SIX, m, .05, .8)                                                    # the palm up the white keys
    for b, c in {41: 'G', 42: 'F', 43: 'C', 44: 'D', 45: 'C', 46: 'D'}.items(): ch(b, 0, 15.8, V[c], .95); ch(b, 0, 15.8, UP(V[c].split()[-2]), .6)
    ch(47, 0, 3, 'E3 B3 E4', .9); ch(47, 3, 3, 'E3 A3 C#4', .9); ch(47, 6, 2, 'D3 G3 B3', .9); ch(47, 8, 8, 'E3 B3 E4 G4', .9); ch(48, 0, 17, 'E3 B3 E4 G#4 B4 E5', 1.)
    return o.render(n)


# ------------------------------------------------------------------ drums
def drumscore():
    h = []; X = {'X': .97, 'x': .8, 'o': .62, '-': .4, '.': 0}
    def pat(b, **rows):
        for q, r in rows.items():
            q = q.rstrip('_'); r = r.replace(' ', ''); assert len(r) in (16, 32), (b, q, r)
            for k, c in enumerate(r):
                if X[c]: h.append(((b - 1) * 16 + k * 16 / len(r), q, X[c] * dict(kick=1., hatq=.85, hats=.8, edge=.62).get(q, .97)))
    crash = lambda b, q='crash', p=0, v=.95: h.append(((b - 1) * 16 + p, q, v))
    # intro: hats and kick under one guitar, then it grows
    crash(1); pat(1, kick='X... .... .... ....', foot='.... x... x... x...'); pat(2, foot='x... x... x... x...', kick='.... .... .... ..o.')
    pat(3, kick='X... x... x... x...', hats='x.o. x.o. x.o. x.o.', snare='.... .... .... ....'); pat(4, kick='X... x... x... x...', hats='x.o. x.o. .... ....', snare='.... .... x-xx XxXX', tom3='.... .... .... ..X.'); crash(3, 'sizzle', 0, .7)
    K1, K2 = 'X..x ..x. .x.. x.x.', 'X..X ..X. .x.. X...'; S1, S2 = '.... X..- .-.. X..-', '.... X..- .... X.-.'
    for b in (5, 6, 7, 8): pat(b, kick=(K1, K2)[b % 2 == 0], snare=(S1, S2)[b % 2 == 0], hatq='X.x. X.x. X.x. X.x.')
    crash(5); crash(7, 'sizzle', 0, .8); h[:] = [e for e in h if not (e[0] >= 7 * 16 + 8 and e[0] < 8 * 16)]; pat(8, snare='.... .... xxX. ..xx', tom1='.... .... ...X .... ', tom2='.... .... .... Xx..', kick='.... .... X... X.X.', tom3='.... .... .... ....')
    # verse: tight hats, ghost notes
    for b in range(9, 15): pat(b, kick=('X..x ..x. ..x. ....', 'X... ..xx ..x. ..x.')[b % 2], snare=('.... X..- .-.- X.-.', '.... X.-- .-.. X..-')[b % 2], hat='x-o- x-o- x-o- x-o-' if b % 2 else 'x-o- x-o- x-o- x-..'); b % 2 or pat(b, hato='.... .... .... ..x.')
    crash(9); crash(13, 'sizzle', 0, .75); pat(15, kick='X.x. X.x. X.x. X.x.', snare='.... X... .... X..x', hatq='X.x. X.x. X.x. X.x.'); crash(15)
    pat(16, kick='X... X... X... X...', snare='X.x. X.x. XxXx ....', tom1='.... .... .... Xx..', tom3='.... .... .... ..XX', crash='X... .... .... ....')
    # chorus: the ride is a crash
    def chorus(b0, m, big):
        for k in range(m):
            b = b0 + k; pat(b, kick=('X..x ..X. x.X. ..x.', 'X..X ..X. ..X. x...')[k % 2], snare=('.... X... .... X..-', '.... X..- .... X.x.')[k % 2], **{('edge' if big else 'bell'): 'x... x... x... x...' if big else 'x.o. x.o. x.o. x.o.'}); crash(b, ('crash', 'sizzle')[k % 2], 0, .95 if k % 2 == 0 else .75)
    chorus(17, 7, False); pat(20, tom1='.... .... .... ..X.', tom3='.... .... .... ...X'); pat(24, kick='X... x.x. X... x...', snare='.... X... x... xxXX', bell='x.o. x.o. .... ....', tom2='.... .... ..Xx ....', tom3='.... .... .... ....'); crash(24); crash(24, 'sizzle', 8, .9)
    # breakdown: the pocket
    crash(25)
    for b in (25, 26, 27): pat(b, kick='X..x .... ..xx ....' if b != 26 else 'X... ..x. .x.. ..x.', snare='.... X.-- .-.- X.--', hats='x-o- x-o- x-o- x-o-')
    pat(28, kick='X... x... X... X...', snare='x-xx X-xx XxXx X...', tom1='.... .... .... .Xx.', tom3='.... .... .... ...X')
    # solo: ride and pushing kick
    for b in range(29, 35): pat(b, kick=('X..x ..X. .xx. ....', 'X..X ..x. ..X. x.x.')[b % 2], snare=('.... X..- .-.. X..-', '.... X.-. .-.. X.--')[b % 2], ride='X.x- X.x- X.x- X.x-'); b % 2 and crash(b, 'crash' if b % 4 == 1 else 'sizzle', 0, .85)
    pat(32, tom1='.... .... .... ..X.', tom2='.... .... .... ...X'); pat(35, kick='X.X. X.X. X.X. X.X.', snare='.... X... .... X.xx', edge='X... X... X... X...'); crash(35); pat(36, kick='X.X. X.X. X.X. X.X.', snare='X... X... X.X. XXXX', edge='X... X... .... ....')
    # stops and the break
    for b in (37, 38): pat(b, kick='X..X ..XX .... ....', crash='X... .... .... ....', sizzle='...X .... .... ....', snare='X..X ..XX .... ....')
    pat(37, snare='.... .... X-xX ....', tom1='.... .... .... Xx..', tom3='.... .... .... ..Xx', kick='.... .... x... x...')
    for k, q in enumerate(('snare', 'tom1', 'tom3', 'snare', 'tom2', 'tom3')): h.append((37 * 16 + 8 + k * 4 / 3, q, (.95, .85, .92)[k % 3]))                                                                        # triplets across the kit
    pat(38, kick='.... .... X... X...')
    pat(39, kick='X..X ..X. .X.. ....', crash='X... ..X. .... ....', sizzle='...X .... .X.. ....', snare='X..X ..X. .X.. ....', tom3='.... .... .... X.X.')
    pat(40, kick='X... x... x... X.X.', snare='X... XxX. .... xxXX', tom1='.... ...X x... ....', tom2='.... .... .Xx. ....', tom3='.... .... ...X ....', crash='X... .... .... ....')
    chorus(41, 6, True); pat(42, snare='.... .... .... ..xX'); pat(44, tom1='.... .... .... X...', tom2='.... .... .... .xX.', tom3='.... .... .... ...X'); pat(46, snare='.... .... X.X. xXXX')
    pat(47, kick='X..X ..X. X... X...', snare='X..X ..X. X.xx X.XX', crash='X..X ..X. .... ....', tom3='.... .... .... .X..')
    crash(48); crash(48, 'sizzle', 0, 1.); pat(48, kick='X... .... .... ....', snare='X... .... .... ....', tom3='X... .... .... ....'); h.extend(((47 * 16 + 4 + k, q, .5 + .03 * k) for k, q in enumerate(['snare', 'snare', 'tom1', 'tom1', 'tom2', 'tom2', 'tom3', 'tom3']))); crash(48, 'crash', 12, 1.); h.append((47 * 16 + 12, 'kick', 1.))
    D = {}                                                                                                      # one stroke per drum and moment, the harder one; a drummer has two hands
    for p, q, v in h: D[(round(p, 3), q)] = max(v, D.get((round(p, 3), q), 0))
    L = [(p, q, v) for (p, q), v in D.items()]; T = {}
    for e in sorted(L, key=lambda e: -e[2] - (.3 if e[1] in ('snare', 'rim', 'tom1', 'tom2', 'tom3', 'crash', 'sizzle') else 0)): T.setdefault(e[0], []).append(e)
    return [e for p, E in T.items() for e in [x for x in E if x[1] in ('kick', 'foot')] + [x for x in E if x[1] not in ('kick', 'foot')][:2 if p < 47 * 16 else 4]]


def percussion(n):
    bell = [((b - 1) * 16 + 4 * q, .8 if q % 2 == 0 else .62) for b in range(3, 9) for q in range(4)]; tamb = []
    for b in list(range(17, 25)) + list(range(41, 47)): tamb += [((b - 1) * 16 + 2 * q, (.45, .9)[q % 4 == 2] if q % 2 == 0 else .35) for q in range(8)]
    return perc(bell, BAR, 3, n, 'cowbell', r'Cowbell1_Muted_v3', -.18) * .13 + perc(tamb, BAR, 4, n, 'tamb', r'^tambourine_down_[2346]', .3) * .16


# ------------------------------------------------------------------ mix
def level(x, d): e = lufs(stereo(x)); return stereo(x) * db(d - e)


def render():
    from concurrent.futures import ProcessPoolExecutor
    plate = make_ir('plate', 3, t=1.5); room = make_ir('room', 9, t=.5); slap = lambda x, t, g, fb=.18: echo(x, t, fb, 3200., 220.)[:len(x)] * g
    with ProcessPoolExecutor(6) as ex: J = [ex.submit(f, *a) for f, a in ((r_side, ('L',)), (r_side, ('R',)), (r_lead, (False,)), (r_lead, (True,)), (r_bass, ()), (r_drums, ()), (organ, (N,)))]; gl, gr, l1, l2, bs, dm, og = [j.result() for j in J]
    S = {}
    gl, gr = (eq(hp(g, 100, 2), ('peak', 330, .8, -2.), ('peak', 750, .8, -1.5), ('peak', 1500, .8, 1.5)) for g in (gl, gr))                       # room for bass and organ
    S['guitar_left'] = pan(gl, -.78) + reverb(gl, room, .10); S['guitar_right'] = pan(gr, .78) + reverb(gr, room, .10)
    d = lambda x, p: pan(x, p) + pan(slap(x, BAR / 16 * 3, .17), -p * .8) + reverb(hp(x, 250, 1), plate, .15)
    S['lead'] = d(l1, .10); S['lead_harmony'] = d(l2, -.32); S['bass'] = stereo(bs); S['organ'] = og + reverb(hp(mono(og), 200, 1), room, .12); S['percussion'] = percussion(N); S['percussion'] = S['percussion'] + reverb(S['percussion'], room, .2)
    c = dict(kick=1.25, snare=.5, over=.8, front=.9, room=.4); D = sum(dm[k] * g for k, g in c.items()); S['drums'] = comp(eq(D, ('ls', 95, .8, -3.5), ('peak', 5200, .7, 2.), ('hs', 8500, .7, 5.5)), -14, 2.2, .02, .12, 6)
    G_ = dict(drums=-18.8, bass=-20.6, guitar_left=-22., guitar_right=-22., lead=-18.2, lead_harmony=-22.5, organ=-23.5, percussion=-34.)
    for k, g in G_.items(): S[k] = level(S[k][:N], g)
    # the parts make room for each other, section by section
    ride = lambda pts: np.interp(np.arange(N) / SR, [(b - 1) * BAR for b, _ in pts], [db(v) for _, v in pts])[:, None]
    S['organ'] = S['organ'] * ride([(1, 0), (9, -1), (10.4, 1.5), (12.9, 1.5), (13, -1), (14.4, 1.5), (15, 0), (24.9, 0), (25, 3), (28.9, 3), (29, -2.5), (37, 0), (41, -1), (47, 0), (48, 1)])
    S['guitar_left'] = S['guitar_left'] * ride([(1, 3.5), (2.9, 3.5), (3, .5), (8.9, .5), (9, -1), (17, 0), (29, -1.5), (36.9, -1), (37, .5), (40.9, .5), (41, -.5), (46.9, -.5), (47, .5), (48, .5)]); S['guitar_right'] = S['guitar_right'] * ride([(1, .5), (8.9, .5), (9, -1), (17, 0), (29, -1.5), (36.9, -1), (37, .5), (48, .5)])
    S['drums'] = S['drums'] * ride([(1, 1), (4.9, 1), (5, -1.5), (8.9, -1.5), (9, .5), (24.9, .5), (25, -1), (28.9, -1), (29, .5), (36.9, .5), (37, 0), (40.9, 0), (41, .5), (48, .5)])
    S['lead'] = S['lead'] * ride([(1, -1.5), (16.9, -1.5), (17, -.5), (28.9, 0), (29, 1.), (36.9, 1.), (41, .5), (46.9, .5), (47, -2), (48, -3)])
    return S


def r_side(s):
    d = guitar(rhythm(s), 'green' if s == 'L' else 'black', BAR, 11 if s == 'L' else 23, N, late=.002 if s == 'L' else .004)
    return stack(d, 2.7 if s == 'L' else 1.7, 1, 1.5, 1. if s == 'L' else -.5, '4x12' if s == 'L' else '2x12', seed=1 if s == 'L' else 8)
def r_lead(second):
    d = guitar(lead(second), 'black' if not second else 'green', BAR, 37 + second, N, tight=.006, late=.004, rel=.25)
    return stack(d, 6.5, 0, 3., -2., 'lead', fuzz=.9 if not second else .5, sag=4., seed=3 + second)
def r_bass(): return bass_amp(bass(bassline(), BAR, 5, N))
def r_drums(): return drum_mix(drums(drumscore(), BAR, 7, N))


def main():
    S = render(); x = sum(S.values()); y = master(x, -13.5, 1.05, glue=1.6, ceiling=-1.2, curve='rock', amt=.65); n = sec(BAR * 47 + 4.6); y = y[:n]; k = sec(2.0); y[-k:] *= (np.linspace(1, 0, k) ** 1.5)[:, None]
    sf.write(OUT + '/causa_rock.wav', y, SR, subtype='PCM_24'); g = db(-1.5) / max(np.abs(x).max(), max(np.abs(s).max() for s in S.values())); os.makedirs(OUT + '/rock_stems', exist_ok=True)
    for k_, s in S.items(): sf.write(f'{OUT}/rock_stems/{k_}.wav', s[:n] * g, SR, subtype='PCM_24')
    q = dict(id='causa_rock', title='Two-Ply Thunder', artist='Doble Hoja', dur=round(n / SR, 3), bpm=BPM, key='E', bars=BARS, bar=round(BAR, 6), downbeat=0., lufs=round(float(lufs(y)), 2), note=dict(es='Tema original de Causa FM.', en='A Causa FM original.'), form=[[a, round((b - 1) * BAR, 3)] for a, b in FORM]); json.dump(q, open(OUT + '/causa_rock.json', 'w'), ensure_ascii=False, indent=1); print(q)


if __name__ == '__main__': main()
