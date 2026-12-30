import { NAME_MAX, NICK_MAX } from '../player/clean';
import * as list from './names.hash';
/** Names of strangers: is this one fit for a public street? Racist, homophobic and sexual slurs, sexual violence, web addresses,
 * phone numbers and @handles are not; ordinary swearing is. The words are only here as numbers (tools/names/build.mjs).
 * Runs once per person and room: in the client that joins, in the room server and in every client that receives the name. */
const twins: Record<string, string> = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ѕ: 's', ј: 'j', α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ı: 'i', ł: 'l', ø: 'o' };
const digit: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g' }, sign: Record<string, string> = { '@': 'a', $: 's', '!': 'i', '|': 'i', '€': 'e' };
/** one spelling for letters that sound alike in Spanish */
export const fold = (s: string) => s.replace(/v/g, 'b').replace(/[kq]/g, 'c');
const step = (h: number, c: number, m: number) => Math.imul(h ^ c, m) >>> 0, A = 0x811c9dc5, B = 0x9e3779b1, MA = 0x01000193, MB = 0x5bd1e995;
const join = (a: number, b: number) => a * 0x100000 + (b >>> 12);
export function hash(s: string): number { let a = A, b = B; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = step(a, c, MA); b = step(b, c, MB); } return join(a, b); }
const kinds = [list.exact, list.part, list.honest, list.group, list.insult, list.solid, list.cut].map(s => new Set(s.split(' ').filter(Boolean).map(w => [...w].reduce((n, c) => n * 36 + parseInt(c, 36), 0))));
/** small letters without accents; look-alike letters and signs become the plain letter */
const base = (raw: string) => raw.replace(/(\p{Ll})(?=\p{Lu}(?:\p{Ll}|(?!\p{L})))/gu, '$1 ').normalize('NFKD').replace(/[\p{M}\p{DI}]/gu, '').toLowerCase().replace(/[^\x00-\x7f]/g, c => twins[c] ?? c).replace(/(?<=[a-z0-9])[@$!|€](?=[a-z0-9])|^[$](?=[a-z])/g, c => sign[c]);
/** repeated letters: "puuuta" is read with one, and with two where a word of the list has two */
function runs(s: string): string[] {
  let out = ['']; for (const m of s.matchAll(/(.)\1*/gsu)) { const n = m[0].length / m[1].length, o = n < 2 || !/[ceglnoprstkx]/.test(m[1]) ? [1] : n === 3 ? [1, 2, 3] : [1, 2]; const next: string[] = []; for (const k of o) for (const p of out) next.push(p + m[1].repeat(k)); out = next.length > 32 ? next.slice(0, 32) : next; }
  return out;
}
const article = /^(?:el|la|los|las|un|una|te|soy)(?=.{3})/;
function rude(text: string, full: boolean): boolean {
  const words = text.split(/[^\p{L}]+/u).filter(Boolean); if (!words.length) return false;
  const s = fold(words.join('')).slice(0, 48), start = new Map<number, number>(), end = new Map<number, number>(), of: number[] = [];
  let at = 0; words.forEach((w, i) => { start.set(at, i); const a = article.exec(w); if (a) start.set(at + a[0].length, i); for (let k = 0; k < w.length; k++) of.push(i); end.set(at += w.length, i); });
  const bad: [number, number][] = [], fine: [number, number][] = []; let group = false, insult = false;
  for (let i = 0; i < s.length; i++) {
    let a = A, b = B;
    for (let j = i; j < s.length && j < i + 20; j++) {
      const c = s.charCodeAt(j), n = j - i + 1; a = step(a, c, MA); b = step(b, c, MB); if (n < 3) continue;
      const one = of[i] === of[j], h = join(a, b);
      // a word written apart begins and ends with the pieces: "m.a.r.i.c.o.n", "pu ta"; but "Ana L" and "Mari Condori" are people
      const bits = !one && start.has(i) && end.has(j + 1) && n > 3 && words.slice(of[i], of[j] + 1).every(w => w.length < 3), apart = bits || (!one && start.has(i) && end.has(j + 1) && n > 5);
      const whole = one ? start.has(i) && end.has(j + 1) : apart, inside = one || apart;
      if (((whole && kinds[0].has(h)) || (inside && kinds[1].has(h)) || ((bits || one) && kinds[5].has(h))) && !(full && j === s.length - 1 && kinds[6].has(h))) bad.push([i, j]);
      if (inside || (start.has(i) && end.has(j + 1))) { if (kinds[2].has(h)) fine.push([i, j]); if (kinds[3].has(h)) group = true; if (kinds[4].has(h)) insult = true; }
    }
  }
  return (group && insult) || bad.some(([i, j]) => !fine.some(([a, b]) => a <= i && b >= j));
}
const web = /\bwww|https?|[a-z0-9]{2}\s?[.,]\s?(?:com|net|org|xyz)\b|[a-z0-9]{3}[.,](?:pe|io|gg|tv|me|ly|info|app|dev|link|site|online|shop|store|club|live|co|cl|ar|mx|es|us|ru|tk|to|cc|be|ai|page|bio)\b|\b(?:t|wa)\.me\b|(?:punto|dot)\s?com\b|whats\s?app|telegram/;
export function badName(raw: string): boolean {
  const s = base(raw.slice(0, 80)).slice(0, 80), full = [NAME_MAX, NICK_MAX].includes([...raw].length);
  if (/@\s*[\p{L}\p{N}_]/u.test(raw.normalize('NFKC')) || web.test(s) || (raw.match(/\p{Nd}/gu)?.length ?? 0) >= 7) return true;
  const map = (t: string, one = 'i') => t.replace(/\d/g, d => d === '1' ? one : digit[d] ?? ' '), bare = s.replace(/(?<![a-z0-9])\d+|\d+(?![a-z0-9])/g, ' ');
  // digits as decoration ("puta69"), as letters ("put4"), and both ("n1gg3r88")
  const seen = new Set<string>(); for (const v of [s.replace(/\d+/g, ' '), map(s), map(bare), map(bare, 'l')]) for (const r of runs(v)) seen.add(r);
  for (const v of seen) if (rude(v, full)) return true;
  return false;
}
/** what goes over the network instead; the client adds the number of the player: "Causa 3" */
export const STRANGER = 'Causa';
