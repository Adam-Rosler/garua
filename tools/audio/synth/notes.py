"""CC0 single-note recordings used to *measure* bowed and blown instruments (synth/measured.py turns them into additive models).
  notes.py fetch [group...]     downloads into assets_src/audio/notes/<group>/ (never shipped)
Sources: VSCO 2 Community Edition and Versilian Community Sample Library (both CC0-1.0, Versilian Studios / Sam Gossner), a few CC0 clips of Freesound."""
import os, sys, json, re, subprocess, urllib.parse
from concurrent.futures import ThreadPoolExecutor
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); N = R + '/assets_src/audio/notes'
VS, VC = 'sgossner/VSCO-2-CE', 'sgossner/VCSL'; AE = 'Aerophones/Reed Aerophones/'; ED = 'Aerophones/Edge-blown Aerophones/'; SI = 'Idiophones/Struck Idiophones/'; MB = 'Membranophones/Struck Membranophones/'
SRC = {                                                                                      # group: [(repository, folder, file pattern)]
    'violin': [(VS, 'Strings/Solo Violin/Arco Vib', '.')], 'violins': [(VS, 'Strings/Violin Section/susVib', '.')], 'violas': [(VS, 'Strings/Viola Section/susvib', '.')], 'celli': [(VS, 'Strings/Cello Section/susvib', '.')], 'contrabass': [(VS, 'Strings/Solo Contrabass/SusVib', '.')],
    'violins_spic': [(VS, 'Strings/Violin Section/Spic', '.')], 'violas_spic': [(VS, 'Strings/Viola Section/spic', '.')], 'celli_spic': [(VS, 'Strings/Cello Section/spic', '.')], 'violins_trem': [(VS, 'Strings/Violin Section/Trem', '.')], 'violins_pizz': [(VS, 'Strings/Violin Section/Pizz', '.')], 'celli_pizz': [(VS, 'Strings/Cello Section/pizzT', '.')],
    'trumpet': [(VS, 'Brass/Trumpet/susvib', '.'), (VS, 'Brass/Trumpet/sus', '.')], 'harmon': [(VS, 'Brass/Trumpet/harmonM-sus', '.')], 'horn': [(VS, 'Brass/F Horn/sus', '.')], 'trombone': [(VS, 'Brass/Tenor Trombone/sus', '.'), (VS, 'Brass/Tenor Trombone/vib', '.')], 'tuba': [(VS, 'Brass/Tuba/sus', '.')],
    'clarinet': [(VS, 'Woodwinds/Clarinet/susLong', '.')], 'flute': [(VS, 'Woodwinds/Flute/susvib', '.'), (VS, 'Woodwinds/Flute/susNV', '.')], 'oboe': [(VS, 'Woodwinds/Oboe/Vib', '.')],
    'tenor': [(VC, AE + 'Tenor Saxophone/Vibrato', '.'), (VC, AE + 'Tenor Saxophone/Non-Vibrato', '.')], 'saxello': [(VC, AE + 'Saxello/Vibrato', '.'), (VC, AE + 'Saxello/Non-Vibrato', '.')], 'recorder': [(VC, ED + 'Baroque Tenor Recorder/SusVib', '.'), (VC, ED + 'Baroque Alto Recorder/SusVib', '.')], 'ocarina': [(VC, ED + 'Ocarina, Typical/Sustains/SusVib', '.')],
    # struck and plucked instruments, played note by note (synth/struck.py)
    'piano': [(VC, 'Chordophones/Zithers/Upright Piano, Knight/Sustains', r'_(F0|G0|A0|B0|[A-G]#?[1-6]|C7)\.wav$')], 'harp': [(VC, 'Chordophones/Composite Chordophones/Concert Harp', '.')], 'pizz': [(VS, 'Strings/Solo Contrabass/Pizz', '.')],
    'vibes': [(VC, SI + 'Vibraphone/Soft Mallets', '.')], 'marimba': [(VC, SI + 'Marimba', '.')], 'glock': [(VC, SI + 'Glockenspiel', '.')], 'kalimba': [(VC, 'Idiophones/Plucked Idiophones/Kalimba, Tanzania', '.')],
    'organ': [(VC, ED + 'Pipe Organ/Loud', '.')], 'organ_soft': [(VC, ED + 'Pipe Organ/Quiet', '.')], 'organ_pedal': [(VC, ED + 'Pipe Organ/Loud Pedal', '.')],
    'cajon': [(VC, SI + 'Cajon', '.')], 'conga': [(VC, MB + 'Conga', '.')], 'bongo': [(VC, MB + 'Bongos', 'Hit')], 'guiro': [(VC, SI + 'Guiro', '.')],
    # single hits for the drum kit (synth/hits.py)
    'claps': [(VC, SI + 'Claps', '.')], 'claves': [(VC, SI + 'Claves', '.')], 'cowbell': [(VC, SI + 'Cowbells', '.')], 'scrapes': [(VC, SI + 'Guiro/Legacy', '.')], 'hihat': [(VC, SI + 'Hi-Hat Cymbal', '.')], 'shaker': [(VC, SI + 'Shaker, Small', '.'), (VC, SI + 'Shaker, Large', '.')],
    'cymbals': [(VC, SI + 'Suspended Cymbal 1', 'hit|cresc'), (VC, SI + 'Suspended Cymbal 2', 'hit|cresc')], 'tamb': [(VC, SI + 'Tambourine 1', 'Hit|Shake'), (VC, SI + 'Tambourine 2', 'Hit|Shake'), (VS, 'VSCO 1 Percussion/varWood', 'tambourine_')], 'maraca': [(VS, 'VSCO 1 Percussion/varWood', 'maraca')],
    'triangle': [(VC, SI + 'Triangles', 'Triangle3_Hit')], 'snare': [(VC, MB + 'Snare Drum, Modern 1', 'Hit|stick|taps'), (VC, MB + 'Snare Drum, Modern 2', 'Hit|stick|taps|Xstick'), (VC, MB + 'Snare Drum, Modern 3', 'Hit|stick|taps|rim')], 'toms': [(VC, MB + 'Tom 1/Stick', 'Hit'), (VC, MB + 'Tom 2/Stick', 'Hit')],
    'timpani': [(VC, MB + 'Timpani 1/Hit', '.')], 'bassdrum': [(VC, MB + 'Bass Drum 1', '.')], 'marktree': [(VC, SI + 'Mark Trees/Legacy', '.')], 'vibraslap': [(VC, SI + 'Vibraslap/Legacy', '.')], 'woodblock': [(VC, SI + 'Woodblock', '.')],
    'handbells': [(VC, SI + 'Hand Bells, Nepalese', '.')], 'reeds': [(VC, 'Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Normal', '.')], 'pipes': [(VC, ED + 'Ocarina, Small/Sustain', '.'), (VC, ED + 'Ocarina, Small/Staccato', '.')],    # street vendors: bell, reed horn, pan pipe (sfx/build_real.py)
    'whistle': [(VC, ED + 'Ball Whistle', '.')],                                                 # the traffic police whistle (sfx/build_syn.py)
}
FSD = {'accordion': '333724 333718 333725 333721 333719 333712 333715 333717 333711 333723 333720 333722 333713 333716 333714'.split(), 'cello': '179878 179879 179884 48024'.split(),
       'accordion_master': '333847 333848 333849 333850 333851 333852 333853 333854'.split(), 'tonewheel': '333747 333748 333749 333750 333751 333752 333753 333754 333756 333758 333759 333760 333761 333762 333763 333764 333765 333766 333767 333768 333769 333770'.split()}


# a CC0 recording of somebody practising the cello alone (179879): the notes that stand free, seconds and name -> group 'vc', the soloist
CUTS = {'vc': ('179879', [(.58, 1.22, 'C2'), (1.76, 2.20, 'E2'), (2.35, 2.97, 'G2'), (3.22, 4.32, 'C3'), (4.88, 5.27, 'F3'), (5.38, 6.66, 'G3'), (7.66, 8.09, 'A3'), (8.20, 8.65, 'B3'), (8.72, 9.23, 'D4'), (9.28, 10.16, 'C4'), (10.78, 11.92, 'F4'), (13.44, 14.32, 'F4'), (21.74, 22.96, 'C4')])}


def cuts(g):
    import soundfile as sf
    i, L = CUTS[g]; x, sr = sf.read(f'{N}/cello/{i}.wav'); x = x if x.ndim == 1 else x.mean(1); os.makedirs(f'{N}/{g}', exist_ok=True)
    for k, (a, b, nm) in enumerate(L): sf.write(f'{N}/{g}/solo_{nm}_{k:02d}.wav', x[int(a * sr):int(b * sr)], sr, subtype='PCM_24')
    print(g, len(L), 'notes cut out of', i)


def sources():
    """solo instruments measured per library (for the credits)"""
    solo = lambda repo: [g for g, L in SRC.items() if '_' not in g and g not in ('violins', 'violas', 'celli') and any(r == repo for r, _, _ in L)]
    return dict(vsco=solo(VS), vcsl=solo(VC))


def tree(repo):
    p = f"{N}/index/{'vsco' if repo == VS else 'vcsl'}.json"; os.makedirs(os.path.dirname(p), exist_ok=True)
    if not os.path.exists(p): subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', '-o', p, f'https://api.github.com/repos/{repo}/git/trees/master?recursive=1'], check=True)
    return [x for x in json.load(open(p))['tree'] if x['type'] == 'blob']


def fetch(g):
    J = []
    for repo, d, rx in SRC.get(g, []):
        for x in tree(repo):
            a, b = os.path.split(x['path'])
            if a == d and re.search(rx, b) and b.lower().endswith('.wav'): J.append((f'https://raw.githubusercontent.com/{repo}/master/' + urllib.parse.quote(x['path']), f"{N}/{g}/{b.replace('#', 's')}", x['size']))
    os.makedirs(f'{N}/{g}', exist_ok=True)
    def one(j):
        u, p, s = j
        if os.path.exists(p) and os.path.getsize(p) == s: return 1
        subprocess.run(['curl', '-sfL', '--retry', '4', '-m', '120', '-A', 'Mozilla/5.0', '-o', p + '.part', u], check=True); os.replace(p + '.part', p); return os.path.getsize(p) == s
    with ThreadPoolExecutor(5) as ex: ok = sum(ex.map(one, J))
    if g in FSD:
        sys.path.insert(0, R + '/tools/audio/sfx'); import fsd, shutil
        for i in FSD[g]: shutil.copy(fsd.fetch(i), f'{N}/{g}/{i}.wav'); J.append(i); ok += 1
    print(g, f'{ok}/{len(J)} files', round(sum(os.path.getsize(os.path.join(N, g, f)) for f in os.listdir(f'{N}/{g}')) / 1e6), 'MB', flush=True)


if __name__ == '__main__':
    if sys.argv[1:2] == ['fetch']: [cuts(g) if g in CUTS else fetch(g) for g in (sys.argv[2:] or list(SRC) + list(FSD) + list(CUTS))]
