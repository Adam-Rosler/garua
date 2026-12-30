// The packs of furniture are made for the whole district. For the street where free roam begins the public build has small ones beside them
// (tools/pack/first-models.mjs): the same models, only those that stand there. Plants too far away to show their nearest shape come without it at first.
// Without that list every pack is read whole, as ever.
import { loadJSON, versionedAssets } from './gbin';
import type { Ctx } from './types';
interface First { /** the street */ at: number[]; packs: Record<string, string[]>; plants: string[]; /** groups of texture previews that have a small pack */ heads?: string[]; /** landmarks in two files */ lm?: string[] }
const NONE: First = { at: [0, 0], packs: {}, plants: [] };
let list: Promise<First> | null = null;
export const firstPacks = () => list ??= versionedAssets ? loadJSON<First>('models/first/index.json', 40).then(l => l?.packs && l.plants ? l : NONE, () => NONE) : Promise.resolve(NONE);
/** the smallest file that has all these models of the pack */
export async function packWith(path: string, models: string[]) { const l = (await firstPacks()).packs[path]; return l && models.every(m => l.includes(m)) ? path.replace(/^models\//, 'models/first/') : path; }
/** True while the first street is being built: from there nobody sees farther than about 900 m, so what lies beyond comes once one is playing. */
export async function streetFirst(c: Ctx) { const x = c as any; if (!versionedAssets) return false; await x.undecided; const f = await firstPacks(), p = c.view.pos; return f !== NONE && !x.opened && Math.hypot(p[0] - f.at[0], p[2] - f.at[1]) < 40; }
/** is this place in the street that has the small files? */ export async function inStreet(p: ArrayLike<number>) { const f = await firstPacks(); return f !== NONE && Math.hypot(p[0] - f.at[0], p[2] - f.at[1]) < 60; }
export async function playing(c: Ctx) { while (!(c as any).opened) await new Promise(r => setTimeout(r, 300)); }
/** What comes after the opening nobody waits for, so nobody would ask for it again either: this one asks until it is there (2 s, 4 s … 30 s apart, about ten minutes) */
export async function stubborn<T>(what: string, get: () => Promise<T>, tries = 24): Promise<T> {
  for (let n = 1; ; n++) try { return await get(); } catch (e: any) { if (n >= tries) throw e; if (n === 1) console.warn('[world] again:', what, e?.message ?? e); await new Promise(r => setTimeout(r, Math.min(30, 2 * n) * 1000)); }
}
/** After the opening the rest of the city comes one thing after the other with a breath between, lowest number first, so that the picture stays smooth meanwhile.
 *  All at once would take the processor from the game for the first ten seconds. What fails goes to the end of the line and is asked for again. */
const line: { order: number; n: number; what: string; run: () => Promise<void> }[] = []; let going = false; const breath = (ms: number) => new Promise(r => setTimeout(r, ms));
export function quietly<T>(c: Ctx, order: number, what: string, get: () => Promise<T>): Promise<T> { return new Promise((res, rej) => {
  const j = { order, n: 0, what, run: async () => { try { res(await get()); } catch (e: any) { if (++j.n >= 24) { rej(e); return; } if (j.n === 1) console.warn('[world] again:', what, e?.message ?? e); setTimeout(() => { line.push(j); void walk(c); }, Math.min(30, 2 * j.n) * 1000); } } };
  line.push(j); void walk(c); }); }
/** what waits for the line longer than 3 s does not hold up what comes behind it, but never more than four at once */ const under = new Set<Promise<void>>();
async function walk(c: Ctx) {
  if (going) return; going = true; await playing(c); await breath(1200);
  while (line.length) { line.sort((a, b) => a.order - b.order); const r: Promise<void> = line.shift()!.run().finally(() => { under.delete(r); }); under.add(r); await Promise.race([r, breath(3000)]); while (under.size >= 4) await Promise.race(under); await breath(150); }
  going = false;
}
/** plants that may stand there without their nearest shape: only while the first street is being built */
export async function litePlants(c: Ctx) { return await streetFirst(c) ? (await firstPacks()).plants : []; }
/** where the player begins, as far as it is known: before a choice the street, most people go there */ let place: 'street' | 'coast' = 'street';
export const heading = (p: 'street' | 'coast') => { place = p; }; export const toStreet = () => place === 'street';
