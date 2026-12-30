/** Language switch and text helpers. Spanish is the original, English the second language. */
export interface L { es: string; en?: string }
export type Txt = L | string;
/** explicit ?lang=es|en in the page URL takes precedence on load */
export const urlLang: 'es' | 'en' | null = (() => {
  try {
    const v = new URLSearchParams(globalThis.location?.search ?? '').get('lang');
    return v === 'es' || v === 'en' ? v : null;
  } catch { return null; }
})();
/** until somebody chooses: the language of the browser, by the same rule as src/core/settings.ts (the loading picture appears before the settings exist) */
let lang: 'es' | 'en' = urlLang ?? (/^(es|qu|ay|gn)/i.test(globalThis.navigator?.language ?? 'es') ? 'es' : 'en'); if (globalThis.document?.documentElement) document.documentElement.lang = lang;
const subs = new Set<() => void>();
export const getLang = () => lang;
export const tr = (t: Txt | null | undefined): string => t == null ? '' : typeof t === 'string' ? t : (lang === 'en' ? t.en ?? t.es : t.es) ?? '';
export const l = (es: string, en?: string): L => ({ es, en: en ?? es });
export const onLang = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** switches the language and rewrites every element created with a bilingual text */
export function setLang(x: 'es' | 'en', root: ParentNode = document) {
  lang = x === 'en' ? 'en' : 'es'; document.documentElement.lang = lang; sums.clear();
  for (const e of root.querySelectorAll<HTMLElement>('[data-es]')) e.textContent = lang === 'en' ? e.dataset.en! : e.dataset.es!;
  for (const f of [...subs]) f();
}
const nf: Record<string, Intl.NumberFormat> = {};
const fmt = (d: number) => nf[lang + d] ??= new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'es-PE', { minimumFractionDigits: d, maximumFractionDigits: d });
export const num = (n: number, d = 0) => fmt(d).format(n);
/** Peruvian soles: S/ 1,284.50 – cents only when there are any */
const sums = new Map<number, string>();
export const soles = (n: number, sign = false) => { const a = Math.round(Math.abs(n) * 100) / 100; let t = sums.get(a); if (t === undefined) { t = `S/ ${fmt(Math.abs(a - Math.round(a)) > .004 ? 2 : 0).format(a)}`; if (sums.size > 300) sums.clear(); sums.set(a, t); } return (n < 0 ? '−' : sign ? '+' : '') + t; };
export const dist = (m: number) => m < 0 ? '' : m < 995 ? `${m < 95 ? Math.round(m) : Math.round(m / 10) * 10} m` : `${num(m / 1000, m < 9950 ? 1 : 0)} km`;
export const mmss = (s: number) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${String(r).padStart(2, '0')}`; };
export const lapTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor(s * 100 % 100)).padStart(2, '0')}`;
export const hhmm = (h: number) => { const m = Math.floor(((h % 24) + 24) % 24 * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const DAYS = [['lunes', 'Monday'], ['martes', 'Tuesday'], ['miércoles', 'Wednesday'], ['jueves', 'Thursday'], ['viernes', 'Friday'], ['sábado', 'Saturday'], ['domingo', 'Sunday']];
/** 0 = Monday */
export const weekday = (d: number) => DAYS[((d % 7) + 7) % 7][lang === 'en' ? 1 : 0];
/** lower-case, accent-free, for searching */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
