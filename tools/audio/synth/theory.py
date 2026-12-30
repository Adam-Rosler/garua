"""Notes, scales, chord symbols, voice-led voicings, guitar fingerings, a compact melody notation."""
import re, itertools
import numpy as np

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def pc(name):
    p = PC[name[0]]
    for c in name[1:]: p += {'#': 1, 'b': -1}[c]
    return p % 12


def midi(s):
    """'C#4' -> 61 (C4 = 60)"""
    m = re.match(r'([A-G][#b]*)(-?\d)$', s); return pc(m[1]) + 12 * (int(m[2]) + 1) + (12 if m[1].startswith('B#') else 0) - (12 if m[1] == 'Cb' else 0)


SC = dict(major=[0, 2, 4, 5, 7, 9, 11], minor=[0, 2, 3, 5, 7, 8, 10], harm=[0, 2, 3, 5, 7, 8, 11], mel=[0, 2, 3, 5, 7, 9, 11], dorian=[0, 2, 3, 5, 7, 9, 10], phryg=[0, 1, 3, 5, 7, 8, 10], phrygdom=[0, 1, 4, 5, 7, 8, 10], mixo=[0, 2, 4, 5, 7, 9, 10],
          pentm=[0, 3, 5, 7, 10], pentM=[0, 2, 4, 7, 9], blues=[0, 3, 5, 6, 7, 10], lydian=[0, 2, 4, 6, 7, 9, 11])


def scale(root, kind):
    r = pc(root); return sorted((r + i) % 12 for i in SC[kind])


QUAL = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], 'mmaj7': [0, 3, 7, 11], 'm7b5': [0, 3, 6, 10], 'dim7': [0, 3, 6, 9], 'dim': [0, 3, 6], 'aug': [0, 4, 8], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9],
        '9': [0, 4, 7, 10, 14], 'm9': [0, 3, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14], '69': [0, 4, 7, 9, 14], 'm69': [0, 3, 7, 9, 14], '13': [0, 4, 10, 14, 21], 'm11': [0, 3, 7, 10, 14, 17], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15], '7b13': [0, 4, 10, 20], '7alt': [0, 4, 10, 13, 20], '7#11': [0, 4, 7, 10, 18], 'maj7#11': [0, 4, 7, 11, 18],
        'sus4': [0, 5, 7], 'sus2': [0, 2, 7], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], 'add9': [0, 4, 7, 14], 'madd9': [0, 3, 7, 14], '5': [0, 7], '13b9': [0, 4, 10, 13, 21], 'maj13': [0, 4, 7, 11, 14, 21]}


class Chord:
    def __init__(s, sym):
        m = re.match(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?$', sym); s.sym = sym; s.root = pc(m[1]); s.q = m[2]; s.iv = QUAL[m[2]]; s.bass = pc(m[3]) if m[3] else s.root
        s.pcs = [(s.root + i) % 12 for i in s.iv]; s.minor = 3 in s.iv
    def __repr__(s): return s.sym


def ch(sym): return sym if isinstance(sym, Chord) else Chord(sym)


def near(pcv, target):
    """midi note with pitch class pcv nearest to target"""
    b = target + ((pcv - target) % 12); return b if b - target <= 6 else b - 12


def bass_note(c, lo=28, hi=45, use='bass'):
    c = ch(c); p = c.bass if use == 'bass' else c.root; m = lo + ((p - lo) % 12); return m


def voicing(c, center=60, n=4, prev=None, rootless=False, spread=17):
    """close-ish voicing with smooth voice leading from prev"""
    c = ch(c); tones = list(dict.fromkeys(c.pcs))
    if rootless and len(tones) > 3: tones = [t for t in tones if t != c.root]
    if len(tones) > n:
        keep = [(c.root + i) % 12 for i in c.iv if i % 12 in (3, 4, 10, 11, 9, 2, 1, 5, 6, 8)]; tones = (list(dict.fromkeys(keep)) + tones)[:n] if rootless else tones[:1] + [t for t in list(dict.fromkeys(keep)) if t != tones[0]][:n - 1]
    best, bc = None, 1e9; base = [[m for m in range(center - 14, center + 15) if m % 12 == t] for t in tones]
    for combo in itertools.product(*base):
        v = sorted(combo)
        if len(set(v)) < len(v) or v[-1] - v[0] > spread: continue
        if any(b - a < 2 for a, b in zip(v, v[1:])) and len(v) < 5 and v[0] < 60: continue
        cost = abs(np.mean(v) - center) * (.5 if prev else 1.0)
        if prev:
            pp = sorted(prev); k = min(len(pp), len(v)); cost += sum(abs(a - b) for a, b in zip(v[-k:], pp[-k:])) * .8
        if v[0] < 52: cost += sum(3 for a, b in zip(v, v[1:]) if b - a < 5 and a < 52)
        if cost < bc: best, bc = v, cost
    v = best or sorted(near(t, center) for t in tones)
    while len(v) < n: v = sorted(v + [v[len(v) % len(v)] + 12])
    return v


def voicings(chords, **k):
    out, p = [], None
    for c in chords: p = voicing(c, prev=p, **k); out.append(p)
    return out


STD = [40, 45, 50, 55, 59, 64]
_FR = {}


def frets(c, pos=0, tuning=tuple(STD), span=4, full=True, top=None, inv=False):
    """playable fingering near `pos`: list of fret|None per string low->high, root (or slash bass) in the bass"""
    key = (c if isinstance(c, str) else c.sym, pos, tuning, span, full, top, inv)
    if key in _FR: return _FR[key]
    c = ch(c); need = set(c.pcs) if len(set(c.pcs)) <= 4 else {(c.root + i) % 12 for i in c.iv if i % 12 not in (0, 7)}; ns = len(tuning)
    best, bc = None, 1e9; lo = pos; hi = pos + span - 1
    for bs in range(0, 3 if ns == 6 else 1):
        opts = []
        for s, o in enumerate(tuning):
            if s < bs: opts.append([None]); continue
            f = [x for x in range(max(lo, 0), hi + 1) if (o + x) % 12 in c.pcs or (s == bs and (o + x) % 12 == c.bass)]
            if pos <= 4 and (o % 12) in c.pcs and 0 not in f: f = [0] + f
            if s == bs: f = [x for x in f if (o + x) % 12 == c.bass]
            opts.append((f if s <= bs + 0 else f + [None]) or [None])
        if opts[bs] == [None] or not opts[bs]: continue
        for combo in itertools.product(*opts):
            fr = [x for x in combo if x is not None]; st = [x for x in fr if x > 0]
            if combo[bs] is None or len(fr) < min(4, ns): continue
            if st and max(st) - min(st) > span - 1: continue
            pcs_ = {(tuning[i] + x) % 12 for i, x in enumerate(combo) if x is not None}; miss = len(need - pcs_)
            inner = sum(1 for i in range(bs, ns) if combo[i] is None and any(combo[j] is not None for j in range(i, ns)))
            fing = len(st) - (st.count(min(st)) - 1 if st and st.count(min(st)) > 1 else 0) if st else 0
            cost = miss * 14 + inner * 5 + max(0, fing - 4) * 20 + (max(st) - min(st) if st else 0) * .6 + (ns - len(fr)) * (1.6 if full else .2) + bs * .8 + sum(abs(x - pos - 1) for x in st) * .15
            if top is not None: tn = [tuning[i] + x for i, x in enumerate(combo) if x is not None][-1]; cost += abs(tn - top) * 1.5
            if cost < bc: best, bc = list(combo), cost
    if best is None and pos < 10: best = frets(c, pos + 1, tuning, span, full, top, inv)
    _FR[key] = best; return best


# ---------------------------------------------------------------- melody notation
TK = re.compile(r'([A-G][#b]*-?\d|R|\d+)([\^\-\./hbtvsgfpo~!]*)(?::([\d\./]+))?$')


def mel(txt, default=1.0):
    """'A4:1 C5h:.5 R:.5 | E5^:1.5' -> [(beat, midi, dur_beats, mods)] and total length. chords in brackets: '[C4 E4 G4]:2'.
    mods: ^ accent  - soft  . staccato  / slide in  h hammer/slur  b bend up  t tremolo  v vibrato  g grace from above  f fall  p ghost  s slow slide  o octave double  ~ let ring  ! very loud"""
    out = []; b = 0.0
    for w in re.findall(r'\[[^\]]*\][^\s]*|\S+', txt):
        if w == '|': continue
        if w[0] == '[':
            body, rest = w[1:].split(']'); m = re.match(r'([\^\-\./hbtvsgfpo~!]*)(?::([\d\./]+))?$', rest); d = _num(m[2]) if m[2] else default
            for x in body.split(): out.append((b, midi(x), d, m[1] or ''))
            b += d; continue
        m = TK.match(w)
        if not m: raise ValueError('bad token ' + w)
        d = _num(m[3]) if m[3] else default
        if m[1] != 'R': out.append((b, midi(m[1]), d, m[2] or ''))
        b += d
    return out, b


def _num(s):
    if '/' in s: a, b = s.split('/'); return float(a) / float(b)
    return float(s)


def transpose(ns, k): return [(b, m + k, d, o) for b, m, d, o in ns]


def diatonic(ns, sc, steps, lo=None):
    """harmonise a melody by scale steps (e.g. -2 = a third below) inside pitch-class set sc"""
    out = []
    for b, m, d, o in ns:
        g = [x for x in range(m - 24, m + 25) if x % 12 in sc]
        i = min(range(len(g)), key=lambda j: abs(g[j] - m)); off = m - g[i]; out.append((b, g[min(max(i + steps, 0), len(g) - 1)] + (off if abs(off) < 1 else 0), d, o))
    return out


def chordal(ns, chord_at, below=True, mind=3):
    """harmonise with the nearest chord tone at least `mind` semitones under/over the melody"""
    out = []
    for b, m, d, o in ns:
        c = ch(chord_at(b)); k = mind
        while ((m - k if below else m + k) % 12) not in c.pcs: k += 1
        out.append((b, m - k if below else m + k, d, o))
    return out
