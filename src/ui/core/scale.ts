/** One unit for everything: 1rem = 10 px on a 1080p screen, a little calmer on very large ones, never below a readable minimum. */
import { assetURL } from '../../core/gbin';
import '../css/base.css';
let user = 1, extra: (() => void)[] = []; export let unit = 1;
export function rescale() { const h = innerHeight, w = innerWidth, k = Math.min(h / 1080, w / 1660); unit = Math.max(.6, Math.pow(k, k > 1 ? .9 : .82)) * user; document.documentElement.style.fontSize = (10 * unit).toFixed(3) + 'px'; for (const f of extra) f(); }
export const setUserScale = (s: number) => { user = s; rescale(); }; export const setTextScale = (s: number) => document.documentElement.style.setProperty('--ts', String(s)); export const onScale = (f: () => void) => { extra.push(f); };
let once: Promise<void> | null = null;
export function fonts(): Promise<void> {
  return once ??= (async () => { addEventListener('resize', rescale); rescale(); const mk = (fam: string, file: string, d: FontFaceDescriptors) => { const f = new FontFace(fam, `url("${assetURL('fonts/' + file)}") format("woff2")`, { display: 'swap', ...d }); (document.fonts as any).add(f); return f.load().catch(e => console.warn('[ui] font', file, e?.message)); };
    await Promise.all([mk('Garua Text', 'garua-text.woff2', { weight: '300 900', stretch: '62% 100%' }), mk('Garua Poster', 'garua-poster.woff2', { weight: '500 900', stretch: '50% 100%' })]); void mk('Garua Press', 'garua-press.woff2', { weight: '400 700' }); void mk('Garua Press', 'garua-press-italic.woff2', { weight: '400 600', style: 'italic' }); })();
}
