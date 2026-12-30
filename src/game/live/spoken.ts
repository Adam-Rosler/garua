// Street talk that has a recording. The words stay where the scene is written; a module registers them in its lines.ts together with
// who says them, and whoever speaks asks for the recording of these words in this voice. No recording: the subtitle alone, as before.
import type { Entity } from '../../core/types';
import type { Game } from '../game';
import type { L } from '../types';
import { lines } from '../dialog';

const index = new Map<string, string>();
/** the same registry the stories use: tools/audio/barrio reads it and records what is new */
export function register(id: string, who: string, mood: string, t: L) {
  lines.set(id, { id, who, mood, es: t.es, en: t.en });
  index.set(who + '|' + t.es, id);
}
/** one text said by several people: a recording for each of them, <id>_<who> */
export function registerAll(id: string, who: readonly string[], mood: string, t: L) {
  for (const w of who) register(id + '_' + w, w, mood, t);
}
/** the recording of these words by this speaker, '' when there is none */
export const recorded = (who: string | undefined, es: string) => who ? index.get(who + '|' + es) ?? '' : '';
/** what this speaker can say out of several texts: the recorded ones, or all when none is. Anonymous people share the texts out between their voices */
export function mine<X>(who: string | undefined, all: readonly X[], es: (x: X) => string): readonly X[] {
  const own = all.filter(x => recorded(who, es(x)));
  return own.length ? own : all;
}
/** only the voice, for people whose words are already on the screen */
export function aloud(g: Game, e: Entity | null | undefined, who: string, t: L) {
  const id = recorded(who, t.es);
  if (id) void g.ctx.audio?.line?.(id, e ?? undefined, { who, es: t.es, en: t.en, subtitle: false });
}
