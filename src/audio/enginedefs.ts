/** Engine sound definitions (dsp/engines.json: firing angles, pipe lengths, frequencies; loudness from engines.cal.json) for the DSP, and which vehicle gets which. The arithmetic of pack() is the same as in tests/audio/native.py. */
import defs from './dsp/engines.json'; import cal from './dsp/engines.cal.json'; import { D, NED, OFF, SIZE } from './dsp/layout'; import { SR, type Core } from './core';
const A = defs as any, C = 520; /** speed of sound in hot exhaust gas */
export const KINDS = Object.keys(A).filter(k => k[0] !== '_').slice(0, NED); export const def = (k: number) => A[KINDS[k]]; const PLAIN = ['kap', 'pist', 'base', 'top', 'pipeR', 'pipeF', 'mufR', 'mufF', 'mufMix', 'cutLo', 'cutHi', 'asym', 'flow', 'rad', 'jitIdle', 'jitRun', 'inHz', 'inQ', 'inG', 'in2Hz', 'in2Q', 'in2G', 'inBase', 'hiss', 'mech', 'mechHz', 'mechHz2', 'knock', 'kQ', 'pwm', 'avas', 'gEx', 'gIn', 'gMech'];
export function pack(core: Core) {
  KINDS.forEach((name, k) => {
    const d = A[name], o = OFF.d + k * SIZE.d, f = core.f, q = (n: number, v: number) => { f[o + n] = v; }, L = D as any, list = (n: string, a: number[] | undefined, count: number, dflt: number) => { for (let j = 0; j < count; j++) q(L[n] + j, a ? a[j] ?? 0 : dflt); };
    core.i[o + D.n] = (d.fire ?? []).length; core.i[o + D.kind] = d.kind ?? 0; q(D.idle, d.idle); q(D.red, d.red); (d.fire ?? []).forEach((a: number, j: number) => { q(D.off + j, (a % 720) / 720); q(D.un + j, d.un[j]); q(D.run + j, d.run[j] / C * SR); });
    q(D.open, (d.open ?? 40) / 720); q(D.dur, (d.dur ?? 236) / 720); q(D.pipeD, Math.min(2040, 2 * (d.pipe ?? 2) / C * SR)); q(D.mufD, Math.min(1020, 2 * (d.muf ?? .4) / C * SR)); (d.ord ?? []).forEach((a: number, j: number) => { q(D.ord + j, a); q(D.ordG + j, d.ordG[j]); });
    for (const n of PLAIN) q(L[n], d[n] ?? 0); q(D.exLp, d.exLp ?? 3500); q(D.bayLp, d.bayLp ?? 7000); list('vol', (cal as any)[name], 12, 1); list('kHz', d.kHz, 5, 1000); list('kG', d.kG, 5, 1000); list('eqHz', d.eqHz, 3, 100); list('eqQ', d.eqQ, 3, 1); list('eqDb', d.eqDb, 3, 0);
  });
}
const ix = (n: string) => KINDS.indexOf(n);
/** engine of a vehicle, -1 = it has none (bicycle) or it is recorded (helicopter) */
export function kindOf(spec: any): number {
  const cls = String(spec?.cls ?? ''), t = String(spec?.sound?.type ?? spec?.raw?.sound?.type ?? '').toLowerCase(), cyl = +(spec?.sound?.cyl ?? spec?.raw?.sound?.cyl ?? 4), ev = !!spec?.engine?.ev || /(^|_)ev|electr/.test(t);
  if (cls === 'bicycle' || cls === 'heli' || cls === 'glider' || cls === 'board') return -1; if (ev) return ix('ev'); if (cls === 'jetski') return ix('jet'); if (cls === 'boat') return ix('outboard'); if (cls === 'atv') return ix('i1'); if (cls === 'moto' || cls === 'trimoto' || cls === 'scooter') return ix(cyl > 1 ? 'm2' : 'm1'); if (cls === 'buggy') return ix('b4');
  // The route van's legacy mesh says petrol_van. Use the catalogue's
  // diesel voice even with that mesh. Keep the three-cylinder taxi distinct.
  if (spec?.id === 'van_rutero') return ix('d4');
  if (cls === 'taxi' && cyl === 4) return ix('i4old');
  if (/diesel/.test(t) || cls === 'bus' || cls === 'truck' || cls === 'minibus') return ix(cyl >= 6 || cls === 'bus' ? 'd6' : /mid|big|truck/.test(t) || cls === 'minibus' || cls === 'truck' ? 'd4big' : 'd4'); if (cyl >= 6) return ix(cls === 'sports' ? 'f6' : 'v6'); if (cyl === 3) return ix('i3'); const old = +(spec?.age ?? 0) > 14 || +(spec?.raw?.sound?.rattle ?? 0) > .5; return ix(old ? 'i4old' : 'i4');
}
