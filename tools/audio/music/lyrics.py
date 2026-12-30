"""Original lyrics + vocal melodies for the sung tracks (Dembow del Sur). python lyrics.py writes assets_src/audio/songs.json for tools/audio/vocal.py.
A line = (lyric with '-' between syllables and '_' joining words sung on one syllable, notes). gr() writes rap flows on a sixteenth grid: x syllable, . hold, _ rest."""
import json, os, re
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))


def gr(pat, pitches, step=.25):
    """'__xx.x' + pitch list (cycled) -> mel() text"""
    pat = pat.replace(' ', '').replace('|', ''); P = pitches.split(); out = []; i = k = 0
    while i < len(pat):
        c = pat[i]; j = i + 1
        if c == 'x':
            while j < len(pat) and pat[j] == '.': j += 1
            out.append(f'{P[min(k, len(P) - 1)]}:{(j - i) * step:g}'); k += 1
        else:
            while j < len(pat) and pat[j] == '_': j += 1
            out.append(f'R:{(j - i) * step:g}')
        i = j
    return ' '.join(out)


M, F = 'x_tenor', 'r_dembowf'
S = {}

# ---------------------------------------------------------------- Sube la Marea - 92 bpm, F minor. Two people meet on the stairs down to the beach.
f10, f11, f12 = '__xxx.xxx.xxx.x.', '_xxx.xxxx.xxx.x.', 'xx.xxx.xxx.xxx.x'
S['marea'] = dict(bpm=92, lines=dict(
    c1=('Su-be, su-be la ma-re-a', 'C4:.5 C4:.5 R:.5 C4:.5 Bb3:.5 Ab3:.5 Bb3:.5 C4:.5 | Ab3v:1.5', 'MF'), c2=('sú-be-te con-mi-go tú', 'R:.5 Db4:.5 C4:.5 Bb3:.5 Ab3:.5 Bb3:.5 C4:1 | G3v:2', 'MF'),
    c3=('que_es-ta no-che_en la Ba-ja-da', 'R:.5 F3:.5 Ab3:.5 Bb3:.5 C4:.5 Eb4:.5 Db4:.5 C4:.5 | Ab3v:1.5', 'MF'), c4=('no nos mo-ja la ga-rú-a', 'R:.5 Db4:.5 C4:.5 Bb3:.5 G3:.5 Bb3:.5 Ab3:.5 G3:.5 | F3v:2', 'MF'),
    v1=('Te vi ba-jan-do por la_es-ca-le-ra', gr(f10, 'F3 F3 F3 G3 Ab3 Ab3 Ab3 G3 F3 Eb3'), 'M'), v2=('pe-lo mo-ja-do, za-pa-ti-lla_en la ma-no', gr(f12, 'F3 F3 F3 F3 F3 G3 G3 G3 Ab3 G3 F3 F3'), 'M'), v3=('me di-jis-te_ho-la co-mo cual-quie-ra', gr(f10, 'Ab3 Ab3 Ab3 Bb3 C4 C4 Bb3 Ab3 G3 F3'), 'M'),
    v4=('y se me_ol-vi-dó has-ta de dón-de soy, her-ma-no', gr('xxxxx.xxxxx.xxxx', 'F3 F3 F3 G3 Ab3 Ab3 Ab3 G3 G3 F3 F3 Eb3 G3 F3'), 'M'), v5=('Yo no pro-me-to la lu-na com-ple-ta', gr(f11, 'C4 C4 C4 Bb3 Ab3 Ab3 Bb3 C4 Bb3 Ab3 Ab3'), 'M'), v6=('a-pe-nas un pe-da-ci-to de_a-re-na', gr(f11, 'Ab3 Ab3 G3 G3 F3 F3 G3 Ab3 G3 F3 F3'), 'M'),
    v7=('un an-ti-cu-cho, tu ri-sa co-que-ta', gr(f11, 'C4 C4 C4 Bb3 Ab3 Ab3 Bb3 C4 Db4 C4 Bb3'), 'M'), v8=('y_u-na can-ción que no te da pe-na', gr(f10, 'Bb3 Bb3 Bb3 Ab3 G3 G3 Bb3 Ab3 G3 F3'), 'M'),
    p1=('Que se_a-pa-gue_el fa-ro, que se_a-pa-gue_el fa-ro', gr('x.x.x.x.x.x.____x.x.x.x.x.x.____', 'Ab3 Ab3 Ab3 Bb3 C4 Ab3 Bb3 Bb3 Bb3 C4 Db4 Bb3'), 'MF'), p2=('que_a mí me guí-a tu ca-mi-nar ra-ro', gr('x.x.x.x.x.x.x.x.x.x.x...........', 'C4 C4 C4 Db4 C4 Bb3 Ab3 G3 Ab3 Bb3 C4'), 'MF'),
    w1=('O-ye, tran-qui-lo, que_el mar es-tá bra-vo', gr(f11, 'C4 C4 C4 C4 C4 Bb3 Bb3 C4 Eb4 Db4 C4'), 'F'), w2=('yo no me ca-so por un par de ver-sos', gr(f11, 'Ab3 Ab3 Ab3 Bb3 C4 Bb3 Bb3 Ab3 Bb3 Ab3 F3'), 'F'), w3=('pe-ro si bai-las co-mo_es-tás ha-blan-do', gr(f11, 'C4 C4 C4 Eb4 Eb4 Db4 Db4 C4 Db4 C4 Bb3'), 'F'), w4=('ca-paz te cam-bio la no-che por be-sos', gr(f11, 'Bb3 Bb3 Bb3 C4 Db4 C4 Bb3 Ab3 G3 Ab3 F3'), 'F'),
    w5=('Trae tu cha-que-ta que_el vien-to no_es jue-go', gr(f11, 'C4 C4 C4 C4 C4 Bb3 Bb3 C4 Eb4 Db4 C4'), 'F'), w6=('que_a-quí_el ve-ra-no se_a-ca-ba tem-pra-no', gr(f11, 'Ab3 Ab3 Ab3 Bb3 C4 Bb3 Bb3 Ab3 Bb3 Ab3 F3'), 'F'), w7=('yo no te pi-do la lu-na ni_el cie-lo', gr(f11, 'C4 C4 C4 Eb4 Eb4 Db4 Db4 C4 Db4 C4 Bb3'), 'F'), w8=('so-lo que no me suel-tes la ma-no', gr(f10, 'Bb3 Bb3 Db4 C4 Bb3 Ab3 G3 Bb3 Ab3 F3'), 'F')))

# ---------------------------------------------------------------- Modo Avion - 118 bpm, A minor. Phone off, volume up.
g6, g8 = 'x.x.x...x.x.x...', 'xxx.x.x.x.x.x...'
S['avion'] = dict(bpm=118, lines=dict(
    h1=('Mo-do a-vión, mo-do a-vión', gr('x.xxx...x.xxx...', 'A3 A3 A3 C4 A3 A3 A3 D4'), 'MF'), h2=('que no me lla-me ni_el pa-trón', gr(g8, 'E4 E4 D4 C4 D4 C4 B3 A3'), 'MF'), h4=('hoy so-lo sue-na_el co-ra-zón', gr(g8, 'F4 F4 E4 D4 C4 B3 G#3 A3'), 'MF'),
    a1=('Ten-go cua-ren-ta men-sa-jes del je-fe', gr(f11, 'E3 E3 E3 E3 E3 D3 E3 G3 F3 E3 E3'), 'M'), a2=('diez de mi vie-ja y_el gru-po del ba-rrio', gr(f11, 'E3 E3 E3 G3 G3 F3 F3 E3 D3 E3 E3'), 'M'), a3=('a-pa-go to-do, que na-die me lle-gue', gr(f11, 'A3 A3 A3 A3 A3 G3 A3 C4 A3 G3 E3'), 'M'), a4=('hoy no con-tes-to ni_al ca-len-da-rio', gr(f10, 'G#3 G#3 G#3 B3 B3 G#3 G#3 F3 E3 E3'), 'M'),
    b1=('Bá-ja-le, bá-ja-le, bá-ja-le_al bri-llo', gr('xxx_xxx_xxx_x.x.', 'C4 B3 A3 C4 B3 A3 C4 B3 A3 G#3 E3'), 'M'), b2=('sú-be-le, sú-be-le, sú-be-le_al rui-do', gr('xxx_xxx_xxx_x.x.', 'E3 G#3 A3 E3 G#3 A3 E3 G#3 A3 B3 C4'), 'M'), b3=('Sin se-ñal, sin se-ñal', gr(g6, 'E4 E4 F4 E4 E4 D4'), 'MF'), b4=('me sien-to fe-no-me-nal', gr('__x.x.x.x.x.x.x.', 'C4 D4 C4 B3 A3 G#3 A3'), 'MF'),
    f1=('No me bus-ques en el ma-pa', gr('x.x.x.x.x.x.x.x.', 'A3 A3 C4 C4 B3 A3 E4 C4'), 'F'), f2=('que_es-ta no-che no_hay an-te-na', gr('x.x.x.x.x.x.x.x.', 'A3 A3 C4 C4 B3 A3 G3 A3'), 'F'), f3=('si me quie-res, da la ca-ra', gr('x.x.x.x.x.x.x.x.', 'C4 C4 F4 E4 D4 C4 D4 C4'), 'F'), f4=('que_en per-so-na sue-no bue-na', gr('x.x.x.x.x.x.x.x.', 'B3 B3 D4 D4 C4 B3 G#3 A3'), 'F')))

# ---------------------------------------------------------------- Via Expresa - 70 bpm, C minor. Driving home after a goodbye.
t9, t10, t11 = 'x.xxx.x.xxx.x...', 'x.xxx.x.xxx.x.x.', 'xxxxx.x.xxx.x.x.'
S['expresa'] = dict(bpm=70, lines=dict(
    h1=('Voy por la Ví-a_Ex-pre-sa_a las tres', gr(t9, 'G3 G3 G3 Bb3 C4 Bb3 G3 F3 Eb3'), 'M'), h2=('lu-ces na-ran-jas ba-jo mis pies', gr(t9, 'Eb3 Eb3 Eb3 G3 Ab3 G3 F3 Eb3 C3'), 'M'), h3=('tú me de-jas-te_en vis-to_o-tra vez', gr(t9, 'Ab3 Ab3 Ab3 C4 D4 C4 Ab3 G3 F3'), 'M'), h4=('y yo te bus-co don-de no_es-tés', gr(t9, 'F3 F3 F3 Ab3 B3 Ab3 G3 F3 G3'), 'M'),
    a1=('Com-bi va-cí-a, ra-dio pren-di-da', gr(t10, 'C3 C3 D3 Eb3 Eb3 D3 D3 C3 Eb3 C3'), 'M'), a2=('lle-vo_en el a-sien-to tu des-pe-di-da', gr(t11, 'C3 C3 C3 D3 Eb3 Eb3 F3 F3 Eb3 D3 C3'), 'M'), a3=('la ciu-dad gris me que-da_a me-di-da', gr(t10, 'Eb3 Eb3 Eb3 G3 G3 F3 F3 Eb3 F3 D3'), 'M'), a4=('to-do_es sa-li-da, na-da_es sa-li-da', gr(t10, 'D3 D3 D3 F3 F3 Ab3 G3 F3 D3 B2'), 'M'),
    a5=('Di-cen que Li-ma no tie-ne cie-lo', gr(t10, 'G3 G3 G3 Bb3 Bb3 G3 G3 F3 G3 Eb3'), 'M'), a6=('yo di-go que lo guar-da_en el sue-lo', gr(t10, 'Eb3 Eb3 Eb3 G3 G3 F3 Eb3 D3 Eb3 C3'), 'M'), a7=('en ca-da char-co bri-lla_un an-he-lo', gr(t10, 'Ab3 Ab3 Ab3 C4 C4 Ab3 Ab3 G3 Ab3 F3'), 'M'), a8=('y yo lo pi-so, y yo lo vue-lo', gr(t10, 'G3 G3 G3 B3 B3 G3 Ab3 G3 F3 G3'), 'M'),
    f1=('Qué-da-te_un ra-to más', gr('x.x.x.x.x.x.....', 'G3 C4 D4 Eb4 D4 C4'), 'F'), f2=('que la ga-rú-a no_ha-ce rui-do', gr(t9, 'C4 C4 C4 Eb4 F4 Eb4 D4 C4 Bb3'), 'F'), f3=('y_el si-len-cio sin tu voz', gr('x.x.x.x.x.x.x...', 'Ab3 C4 D4 Eb4 F4 Eb4 D4'), 'F'), f4=('se me_ha-ce mu-cho más frí-o', gr('x.x.x.x.x.x.x.x.', 'D4 D4 F4 Eb4 D4 C4 B3 G3'), 'F')))

# ---------------------------------------------------------------- Perreo en la Azotea - 98 bpm, G minor. The neighbour comes up to complain.
S['azotea'] = dict(bpm=98, lines=dict(
    h1=('Pe-rre-o_en la_a-zo-te-a', gr('x.x.x.x.x.x.x...', 'D4 D4 D4 C4 Bb3 C4 D4'), 'MF'), h2=('la ve-ci-na ya gol-pe-a', gr('xx.x.x.x.x.x.x..', 'Bb3 Bb3 Bb3 C4 D4 C4 Bb3 G3'), 'MF'), h3=('que su-ba si lo de-se-a', gr('xx.x.x.x.x.x.x..', 'Eb4 Eb4 Eb4 D4 C4 Bb3 C4 D4'), 'MF'), h4=('que la do-ña se me-ne-a', gr('xx.x.x.x.x.x.x..', 'C4 C4 D4 C4 Bb3 A3 F#3 G3'), 'MF'),
    a1=('Tra-je_el par-lan-te, la luz de Na-vi-dad', gr('_xxxx.xxxx.xx.x.', 'D3 D3 D3 F3 Eb3 D3 D3 D3 Eb3 F3 D3'), 'M'), a2=('diez va-sos, un pe-rro y mu-cha_hu-me-dad', gr('_xxxx.xxxx.xx.x.', 'Eb3 Eb3 Eb3 G3 F3 Eb3 Eb3 Eb3 D3 C3 Eb3'), 'M'), a3=('las sá-ba-nas bai-lan con la ve-cin-dad', gr('_xxxx.xxxx.xx.x.', 'G3 G3 G3 Bb3 G3 Eb3 Eb3 G3 A3 Bb3 G3'), 'M'), a4=('es-to no_es fies-ta, es co-mu-ni-dad', gr('__xxx.xxxx.xx.x.', 'F#3 F#3 F#3 A3 A3 G3 G3 F#3 Eb3 D3'), 'M'),
    f1=('Yo vi-vo_a-ba-jo, su-bí_a re-cla-mar', gr('__xxx.xxxx.xx.x.', 'D4 D4 D4 D4 D4 C4 C4 Bb3 C4 D4'), 'F'), f2=('con la pi-ja-ma y_el pe-lo sin pei-nar', gr('_xxxx.xxxx.xx.x.', 'Bb3 Bb3 Bb3 D4 C4 Bb3 Bb3 A3 Bb3 A3 G3'), 'F'), f3=('me die-ron un va-so, me pu-se_a bai-lar', gr('_xxxx.xxxx.xx.x.', 'D4 D4 D4 F4 Eb4 D4 D4 C4 D4 C4 Bb3'), 'F'), f4=('y_a-ho-ra no_hay quien me pue-da ba-jar', gr('__xxx.xxxx.xx.x.', 'C4 C4 C4 Eb4 D4 C4 C4 Bb3 A3 G3'), 'F'),
    b1=('Sú-be-le dos, sú-be-le tres', gr('xxx.x...xxx.x...', 'G3 G3 G3 Bb3 G3 G3 G3 C4'), 'MF'), b2=('que_el ve-ci-no del sie-te tam-bién vie-ne des-pués', gr('xxxxx.xxxx.xxxx.', 'G3 G3 G3 G3 G3 F#3 F#3 F#3 F#3 A3 G3 F#3 D3'), 'M')))


# sung harmony a third above: key, and where the dominant chord sounds (line -> first beat with a raised seventh)
HARM = dict(marea=('F', dict(c1=99, c2=4, c3=99, c4=2)), avion=('A', dict(h1=99, h2=99, h4=0)), expresa=('C', dict(h1=99, h2=99, h3=99, h4=0)), azotea=('G', dict(h1=99, h2=99, h3=99, h4=0)))


def third(me, key, dom):
    """melody text -> [[beat, midi, dur, mods]] a diatonic third higher"""
    from synth.theory import mel, scale
    out = []
    for b, m, d, o in mel(me)[0]:
        pcs = [x % 12 for x in scale(key, 'harm' if b >= dom - 1e-6 else 'minor')]; k = m; n = 0
        while n < 2:
            k += 1; n += (k % 12) in pcs
        if m % 12 not in pcs: k = m + 3
        out.append([b, k, d, o])
    return out


# spoken source takes that need another reading than the default one
TAKE = {'v_avion_h1_f': dict(say='Modo... avión. Modo... avión.', style='speaking slowly and very clearly, pronouncing every single syllable', seed=5)}


def songs():
    out = []
    for s, d in S.items():
        for k, (ly, me, who) in d['lines'].items():
            for w in who:
                m2 = re.sub(r'([A-G][#b]?)(-?\d)', lambda m: f'{m[1]}{int(m[2]) - 1}', me) if who == 'MF' and w == 'M' else me          # duet lines: he sings an octave below her
                out.append(dict(id=f'v_{s}_{k}_{w.lower()}', voice=M if w == 'M' else F, bpm=d['bpm'], lyr=ly, mel=m2, tune=.95 if k[0] in 'chpb' else .85, **TAKE.get(f'v_{s}_{k}_{w.lower()}', {})))
            if k in HARM[s][1]: w = 'F' if 'F' in who else 'M'; out.append(dict(id=f'v_{s}_{k}_h_{w.lower()}', src=f'v_{s}_{k}_{w.lower()}', voice=M if w == 'M' else F, bpm=d['bpm'], lyr=ly, notes=third(me, HARM[s][0], HARM[s][1][k]), tune=1.))
    return out


if __name__ == '__main__':
    import sys; sys.path.insert(0, R + '/tools/audio'); from vocal import syllables, plain; from synth.theory import mel
    L = songs(); bad = 0
    for l in L:
        n, m = len(syllables(l['lyr'])), len(l['notes'] if 'notes' in l else mel(l['mel'])[0])
        if n != m: bad += 1; print('MISMATCH', l['id'], n, 'syllables', m, 'notes', l['lyr'])
    json.dump(L, open(R + '/assets_src/audio/songs.json', 'w'), ensure_ascii=False, indent=0); print(len(L), 'vocal lines', bad, 'mismatches')
