// Names people type. Used by the savegame, the creator, the network client and the room server, so it depends on nothing.
export const NAME_MAX = 18, NICK_MAX = 14;
/** letters, digits and a little punctuation of any script; nothing that hides, reverses or stacks up. '' when no letter is left */
export function cleanName(raw: unknown, max = NAME_MAX, typing = false): string {
  if (typeof raw !== 'string') return '';
  let s = raw.slice(0, 200).normalize('NFC').replace(/\p{DI}/gu, '').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/^[\p{M} ]+/u, '').replace(/ {2,}/g, ' ');
  s = [...s].slice(0, max).join(''); if (typing) return s;
  s = s.trim(); return /\p{L}/u.test(s) ? s : '';
}
