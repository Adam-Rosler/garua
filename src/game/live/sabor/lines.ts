// Who says what around the carts, the grill and the orange boxes, and in which voice. The menu keeps the talk of the sellers, this file the rest.
import type { L } from '../../types';
import { T } from '../../util';
import { register, registerAll } from '../spoken';
import { STALLS, YUM } from './menu';
import { JOKE } from './vendors';
import { BRASA_ASK, BRASA_MEH, BRASA_NO, BRASA_OPEN, BRASA_SHUT, BRASA_WANT, BRASA_YES, type BrasaLine, type BrasaSay } from './brasaRules';

const toL = (p: BrasaLine): L => T(p[0], p[1]);
const toSay = (s: BrasaSay): Say => s.map(([w, l]) => [w, toL(l)]);

/** cart → voice of its seller. Meche and the tricycles have none yet and speak in subtitles */
export const VENDOR: Record<string, string> = { pocha: 'tia_pocha', nico: 'nico', flor: 'flor', fermin: 'fermin', julia: 'julia', beto: 'beto', veneno: 'veneno', domitila: 'domitila' };
/** Sellers with only some of their lines recorded: the finished ones, by the end of their id. What is not named here stays a subtitle with the crackle of the loudspeaker */
export const RECORDED: Record<string, readonly string[]> = {
  fermin: ['hello_0', 'hello_1', 'hello_2', 'bye_0', 'broke_0', 'serve_0', 'cry_0', 'cry_1', 'cry_3', 'joke_one', 'joke_shout_0', 'joke_shout_1', 'joke_two_0', 'joke_two_1', 'joke_three_1', 'joke_sold', 'joke_again'],
  julia: ['hello_0', 'hello_1', 'hello_2', 'serve_0', 'serve_1'],
  beto: ['hello_0', 'hello_1', 'hello_2', 'serve_0', 'serve_1'],
  veneno: ['hello_0', 'hello_2', 'serve_0', 'serve_1'],
  domitila: [],
};
/** seed of a guest → voice. Nobody changes voice between two bites */
export const GUEST: Record<number, string> = { 9311: 'cliente_a', 9312: 'clienta_a', 9313: 'cliente_b', 9321: 'clienta_a', 9322: 'cliente_a', 9323: 'clienta_b', 9331: 'cliente_b', 9332: 'clienta_b', 9333: 'cliente_a', 9501: 'cliente_a', 9502: 'clienta_a', 9503: 'cliente_b', 9504: 'clienta_b', 9505: 'cliente_a', 9506: 'clienta_a' };
export const HELLO: L[] = [T('¿Pedido de comida? Salió volando de la cocina y llegó volando yo.', 'Food order? It flew out of the kitchen and I flew over here.'), T('Aquí tiene. Vine por la Arequipa: puro semáforo y pura fe.', 'Here you go. I came down Arequipa: all traffic lights and all faith.'), T('¡Su pedido! Calientito. La gaseosa no, esa está helada.', 'Your order! Nice and hot. Not the soda, that’s cold.')];
export const THANKS: L[] = [T('¡Gracias, de verdad! Hoy se cena en mi casa.', 'Thank you, really! There’s dinner at my place tonight.'), T('¡Se pasó! Que le aproveche.', 'Too kind! Enjoy your meal.')], NOTIP = T('Ya. Que le aproveche igual.', 'Right. Enjoy it anyway.');
export const LOOK = [{ model: 'm_adult_18', sex: 'm', seed: 9501, palette: { upper: 'forest', lower: 'charcoal' } }, { model: 'f_adult_01', sex: 'f', seed: 9502 }, { model: 'm_adult_16', sex: 'm', seed: 9503, palette: { upper: 'red', lower: 'indigo_denim' } }, { model: 'f_adult_13', sex: 'f', seed: 9504, palette: { upper: 'teal', lower: 'slate' } }, { model: 'm_adult_06', sex: 'm', seed: 9505, palette: { upper: 'mustard', lower: 'black' } }, { model: 'f_adult_17', sex: 'f', seed: 9506, palette: { upper: 'fuchsia', lower: 'black_denim' } }];
export const WANT = BRASA_WANT.map(row => [...row]);
export const ASK: L[] = BRASA_ASK.map(toL);
export const YES: L[] = BRASA_YES.map(toL), MEH: L[] = BRASA_MEH.map(toL), NO: L[] = BRASA_NO.map(toL);
export type Say = [who: 'p' | 'n', text: L][];
export const OPEN: Say[] = BRASA_OPEN.map(toSay);
export const SHUT: [good: Say, bad: Say][] = BRASA_SHUT.map(([g, b]) => [toSay(g), toSay(b)]);
export const ASKS = T('¿Karina? Lomo saltado, sin cebolla, con la nota “corre que tengo hambre”.', 'Karina? Stir-fried beef, no onion, with a note saying “run, I’m hungry”.'), EATEN = T('Qué bueno. Pensé que me tocaba comérmelo a mí.', 'Great. I thought I’d have to eat it myself.'), FOUND = T('¡Era a la vuelta! Gracias. Tome esta chicha, me la dieron de más.', 'It was round the corner! Thanks. Have this chicha, they gave me one too many.');

const MOOD: Record<string, string> = { hello: 'charming', counter: 'haggling', last: 'haggling', insult: 'haggling', deal: 'cheerful', yapaYes: 'warm', yapaNo: 'haggling', back: 'calling', bye: 'wry', broke: 'dry', serve: 'smiling', cry: 'hawking', late: 'tired' };
const snake = (k: string) => k.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
/** Don Nico and Doña Flor sell the same fish with the same jokes; where one is drawn out of two, each has one of his own */
const SPLIT = ['last', 'deal', 'serve', 'cry'], skip = (d: string, k: string, i: number) => SPLIT.includes(k) && (d === 'nico' && i === 1 || d === 'flor' && i === 0);
const has = (d: string, key: string) => !RECORDED[d] || RECORDED[d].includes(key);
for (const d of STALLS) if (VENDOR[d.id]) for (const [k, v] of Object.entries(d.lines)) (Array.isArray(v) ? v : [v]).forEach((t, i) => skip(d.id, k, i) || !has(d.id, `${snake(k)}_${i}`) || register(`sabor_${d.id}_${snake(k)}_${i}`, VENDOR[d.id], MOOD[k], t));
// The scene of the man who is not frying: sabor_fermin_joke_one, _two_0, _shout_1 …
const { one, two, shout, three, sold, again } = JOKE;
for (const [k, v] of Object.entries({ one, two, shout, three, sold, again })) (Array.isArray(v) ? v : [v]).forEach((t: L, i) => { const key = 'joke_' + k + (Array.isArray(v) ? '_' + i : ''); if (has('fermin', key)) register('sabor_fermin_' + key, VENDOR.fermin, k === 'shout' || k === 'sold' ? 'hawking' : 'dry', t); });
// At every cart somebody can say each of the three, but nobody knows them all.
const EATS: Record<string, string[][]> = { anticucho: [['cliente_a'], ['clienta_a'], ['cliente_b']], ceviche: [['clienta_a', 'cliente_b'], ['cliente_a', 'clienta_b'], ['clienta_b', 'cliente_a']] };
for (const [kind, L] of Object.entries(YUM)) if (EATS[kind]) L.forEach((t, i) => registerAll(`sabor_yum_${kind}_${i}`, EATS[kind][i], 'delighted', t));
// The three evenings: only what somebody can really say, guest by guest.
const talk = (id: string, S: Say) => S.forEach(([w, t], i) => register(`sabor_brasa_${id}_${i}`, w === 'p' ? 'tia_pocha' : 'nico', 'teasing', t));
OPEN.forEach((S, c) => talk('open_' + c, S)); SHUT.forEach(([good, bad], c) => { talk('good_' + c, good); talk('bad_' + c, bad); });
WANT.forEach((W, c) => W.forEach((_, i) => { const a = (i + c) % ASK.length; registerAll('sabor_brasa_ask_' + a, [GUEST[LOOK[(i + c) % LOOK.length].seed]], 'polite', ASK[a]); }));
const PRAISE: string[][] = [['cliente_a', 'clienta_b'], ['clienta_a', 'cliente_a'], ['cliente_b']], SHRUG: string[][] = [['cliente_a', 'clienta_b'], ['clienta_a', 'cliente_b']];
YES.forEach((t, i) => registerAll('sabor_brasa_yes_' + i, PRAISE[i], 'delighted', t)); MEH.forEach((t, i) => registerAll('sabor_brasa_meh_' + i, SHRUG[i], 'doubtful', t));
registerAll('sabor_brasa_no_1', ['cliente_a', 'cliente_b', 'clienta_a', 'clienta_b'], 'annoyed', NO[1]);
// The courier who comes with order n says greeting n: each of the three has one of his own.
['yerson', 'marisol', 'wilmer'].forEach((w, i) => { register('sabor_envio_hola_' + w, w, 'cheerful', HELLO[i]); THANKS.forEach((t, k) => register(`sabor_envio_gracias_${k}_${w}`, w, 'glad', t)); register('sabor_envio_nada_' + w, w, 'dry', NOTIP); });
register('sabor_perdido_0', 'repartidor', 'confused', ASKS); register('sabor_perdido_1', 'repartidor', 'relieved', EATEN); register('sabor_perdido_2', 'repartidor', 'glad', FOUND);
