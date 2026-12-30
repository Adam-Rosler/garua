import { cleanName, NAME_MAX } from '../player/clean';
import { badName, STRANGER } from './names';
import { calls, isInt } from './protocol';
/** How somebody in a room looks. Travels once, with the address of the room, and once to each newcomer; never while playing.
 * On the wire: [body, hair, skin, top, bottom, shoes, size, build, name]. Whoever reads it checks everything again. */
export interface Look { body: string; hair: string; skin: string; top: string; bottom: string; shoes: string; size: number; build: number; /** '' = the callsign of the place, STRANGER = "Causa" and the number */ name: string }
export const maxLook = 480;
const word = /^[a-z0-9]{1,12}$/, colour = /^(?:#[0-9a-f]{6})?$/;
/** adult bodies of the game by the pattern of their names. Nobody can come as police, firefighter or serenazgo; whether a body exists is decided by the game that draws it */
const body = /^(?:maca|teo|[fm]_(?!police|fire)[a-z]{3,14}_\d\d)$/;
/** names of an office, the game's staff or another place at the table would mislead strangers */
const plainText = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
const office = /polic|seren[ao]|guardiacivil|admin|moderador|moderator|garua|soporte|support|oficialdel/, taken = new Set(calls.map(plainText));
export function publicName(raw: unknown): string {
  const s = cleanName(raw, NAME_MAX), k = plainText(s);
  if (!s || office.test(k) || taken.has(k)) return '';
  return badName(s) || badName(raw as string) || /^causa\d*$/i.test(s.replace(/[^\p{L}\p{N}]/gu, '')) ? STRANGER : s;
}
/** anything → a look that is safe to pass on, or null */
export function readLook(raw: unknown): unknown[] | null {
  if (!Array.isArray(raw) || raw.length !== 9) return null;
  const [b, hair, skin, top, bottom, shoes, size, build, name] = raw;
  if (typeof b !== 'string' || b.length > 24 || !body.test(b)) return null;
  for (const v of [hair, skin]) if (typeof v !== 'string' || !word.test(v)) return null;
  for (const v of [top, bottom, shoes]) if (typeof v !== 'string' || !colour.test(v)) return null;
  if (!isInt(size, -2, 2) || !isInt(build, -2, 2) || typeof name !== 'string' || name.length > 80) return null;
  return [b, hair, skin, top, bottom, shoes, size, build, publicName(name)];
}
export function parseLook(text: string | null): unknown[] | null {
  if (!text || text.length > maxLook) return null;
  try { return readLook(JSON.parse(text)); } catch { return null; }
}
export const packLook = (l: Look): unknown[] => [l.body, l.hair, l.skin, l.top, l.bottom, l.shoes, l.size, l.build, l.name];
export function toLook(raw: unknown): Look | null {
  const r = readLook(raw) as any[] | null; if (!r) return null;
  const [body, hair, skin, top, bottom, shoes, size, build, name] = r;
  return { body, hair, skin, top, bottom, shoes, size, build, name };
}
