// Yordy's mototaxi: every word, who says it and how. No recording yet: subtitles alone (see spoken.ts).
import { T } from '../../util';
import { registerAll } from '../spoken';
import { PERDIDO_LATER, PERDIDO_TABLE, PERDIDO_TAKEN, PERDIDO_VOICE, type PerdidoLine } from './rules';

/** name on the screen → voice */
export const VOICE: Record<string, string> = PERDIDO_VOICE;
export type Line = PerdidoLine;
export const W = PERDIDO_TABLE;
for (const [k, [es, en, mood, who]] of Object.entries(W)) registerAll('perdido_' + k, who.split(' '), mood, T(es, en));

/** what he writes afterwards, one per visit */
export const LATER = PERDIDO_LATER.map(([es, en]) => T(es, en));
export const TAKEN = T(PERDIDO_TAKEN[0], PERDIDO_TAKEN[1]);
