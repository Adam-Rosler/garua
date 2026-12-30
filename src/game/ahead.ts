// What is fetched before anybody asks for it, and in which order. Until the menu stands only the map of the city uses the line beside it;
// then come the files every place needs, then those of the place where the player begins (first.json, ordered by the first requests of a cold load).
import { fetchEarly, warm } from '../core/gbin'; import { heading } from '../core/firstpack';
import { onPages } from '../core/distribution';
import type { Ctx } from '../core/types';
type Place = 'coast' | 'street';
let list: Promise<{ common: string[]; coast: string[]; street: string[] } | null> | null = null, going: Promise<void> | null = null;
const get = () => list ??= onPages ? import('./first.json').then(m => m.default, () => null) : Promise.resolve(null);
/** the menu is there, or none will come: the line belongs to the city */
export function ahead(): Promise<void> {
  return going ??= (async () => { fetchEarly(['data/map.json', 'data/net/roads.gbin', 'data/height.gbin', 'data/stream/props.gbin', 'data/net/ped.gbin']); const l = await get(); if (l) await warm(l.common); })();
}
/** the files of one place, after the common ones */
export async function towards(p: Place) { heading(p); await ahead(); const l = await get(); if (l) await warm(l[p]); }
/** the street for somebody who has already seen the view of the title: the game then reads the complete landmarks and has the far ground, so the small versions for a quick start would be loaded for nothing */
export async function streetBehind() { heading('street'); await ahead(); const l = await get(); if (l) await warm(l.street.filter(p => !p.endsWith('/farground-near.gbin')).map(p => p.replace('-lite.gbin', '.gbin'))); }
/** While the menu is open and nothing is chosen, no place is loaded yet: most players choose within seconds, and the other place would only stand in the line. */
export function undecided(c: Ctx, chosen: Promise<unknown>, street: () => boolean) {
  const x = c as any; if (!onPages) return; x.undecided = Promise.race([chosen, ahead()]).then(() => { if (!street()) void towards('coast'); x.undecided = null; });
}
