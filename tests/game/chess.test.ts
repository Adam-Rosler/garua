// The rules of chess against known counts of positions, and the opponent against small problems: node tests/game/run.mjs chess.test.ts
import * as C from '../../src/game/acts/chessmen';
let bad = 0; const ok = (n: string, a: any, b: any) => { const y = JSON.stringify(a) === JSON.stringify(b); if (!y) bad++; console.log(`${y ? 'ok  ' : 'FAIL'} ${n}: ${JSON.stringify(a)}${y ? '' : ' expected ' + JSON.stringify(b)}`); };
for (const [n, f, d, v] of [['start', C.START, 4, 197281], ['castling, pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862], ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624], ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333], ['mixed', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379]] as [string, string, number, number][]) ok(`perft ${n} ${d}`, C.perft(C.parse(f), d), v);
const best = (f: string, o: Partial<C.ThinkOpt> = {}) => { const p = C.parse(f), t = C.think(p, { depth: 8, ms: 1500, ...o }); return { s: C.san(p, t.move, false), t }; };
for (const [n, f, m] of [['mate in one', '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'Rd8#'], ['mate in two', 'kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', 'Ra6'], ['fork', 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'Nc7+'], ['take the free queen', 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', 'Nxh4']] as [string, string, string][]) ok(n, best(f).s, m);
{ const r = best(C.START, { depth: 30, ms: 1000 }); console.log(`     start: ${r.s} depth ${r.t.depth}, ${(r.t.nodes / 1000).toFixed(0)} k positions in 1 s`); }
{
  // Keep the relative per-level budgets, independent of CPU load. Running
  // a movie render or the city bake in parallel must not change the winner.
  const timed = { depth: 12, ms: 60000, nodes: 10000, seed: 123 };
  const before = best(C.START, timed).t;
  best(C.START, { ...timed, nodes: 25000 });
  ok('fixed work survives other games', best(C.START, timed).t, before);
  ok('node budget', before.nodes, timed.nodes);
  const duel = (A: C.ThinkOpt, B: C.ThinkOpt, n: number) => { let a = 0, d = 0; for (let k = 0; k < n; k++) { let p = C.parse(C.START), e: C.End = '', i = 0; while (!(e = C.over(p)) && i++ < 220) { const me = (p.turn > 0) === (k % 2 === 0); p = C.play(p, C.think(p, { ...(me ? A : B), seed: k * 131 + i }).move); } if (e === 'mate') { if ((p.turn < 0) === (k % 2 === 0)) a++; } else d++; } return [a, d]; };
  const { LEVEL } = await import('../../src/game/acts/chess'); for (let i = 0; i + 1 < LEVEL.length; i++) { const f = (o: C.ThinkOpt) => ({ ...o, nodes: o.ms * 60, ms: 60000 }), [a, d] = duel(f(LEVEL[i + 1].think), f(LEVEL[i].think), 6); ok(`${LEVEL[i + 1].id} against ${LEVEL[i].id}: ${a} of 6 won, ${d} drawn`, a + d / 2 >= 3.5, true); } }
{ let p = C.parse(C.START); const s: string[] = []; for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1']) { const k = C.moves(p).find(x => C.name(C.from(x)) + C.name(C.to(x)) === m)!; s.push(C.san(p, k)); p = C.play(p, k); } ok('notation', s.join(' '), 'e4 e5 ♞f3 ♞c6 ♝b5 a6 ♝xc6 dxc6 0-0'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
