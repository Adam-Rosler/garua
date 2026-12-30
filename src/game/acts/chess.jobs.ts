import { parse, think, type ThinkOpt } from './chessmen';
export const jobs = { /** {fen, hist, o} → the move of an opponent */ 'game.chess': (a: { fen: string; hist: string[]; o: ThinkOpt }) => { const p = parse(a.fen); p.hist = a.hist; return { result: think(p, a.o) }; } };
