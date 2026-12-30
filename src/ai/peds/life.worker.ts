// Dedicated worker of the life model (src/ai/peds/life.server.ts). Protocol: {id, fn, args} → {id, res | err}; first message {init}.
import { LifeServer } from './life.server'; import type { Life } from './life';
let S: LifeServer | null = null, busy = false; const ch = new MessageChannel(); const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t);
/** background planning in slices of a few milliseconds, questions are answered in between */
ch.port1.onmessage = () => { if (!S) return; const t = performance.now(); let more = true; while (more && performance.now() - t < 9) more = S.idle(250); if (more) ch.port2.postMessage(0); else busy = false; };
const kick = () => { if (!busy) { busy = true; ch.port2.postMessage(0); } };
const TABLES: (keyof Life)[] = ['hB', 'hU', 'hP', 'hS', 'hT', 'hW', 'hF', 'hSd', 'bH', 'pH', 'pA', 'pJ', 'pR', 'pF', 'pW', 'pO', 'pS', 'wOff', 'wL'];
self.onmessage = async (e: MessageEvent) => {
  const m = e.data; try {
    if (m.init) { const { x, z, day, city, ped, load } = m.init; const t1 = performance.now(); S = new LifeServer(city, ped, x, z, day); const L: any = S.L, o: any = { n: L.n, hN: L.hN }, tr: Transferable[] = []; for (const k of TABLES) { const a = L[k].slice(); o[k] = a; tr.push(a.buffer); } S.step(day, 1); const com = S.com.slice(); tr.push(com.buffer); post({ ready: { tables: o, com, stamp: S.c.stamp, build: ped.meta.build ?? '', load, ms: Math.round(performance.now() - t1) } }, tr); kick(); return; }
    if (!S) throw new Error('not ready'); const f = m.fn as string; let r: any, tr: Transferable[] = [];
    if (f === 'scan') { r = S.scan(m.args); tr = [r.W.buffer, r.F.buffer, r.E.buffer, r.V.buffer, r.VT.buffer, r.PL.buffer]; } else if (f === 'inside') r = S.inside(m.args.place, m.args.day, m.args.m); else if (f === 'way') r = S.way(m.args.x, m.args.z, m.args.to, m.args); else if (f === 'loop') r = S.loop(m.args.x, m.args.z, m.args.len, m.args.seed, m.args); else if (f === 'time') { S.now(m.args.day, m.args.tod); S.move(m.args.x, m.args.z); kick(); r = { done: S.day(S.today).done, ready: S.day(S.today).ready }; } else throw new Error('unknown ' + f); post({ id: m.id, res: r }, tr);
  } catch (err: any) { post({ id: m.id, err: String(err?.stack ?? err) }); }
};
export { };
