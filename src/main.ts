import { onPages } from './core/distribution';
import { Engine } from './engine'; import { Recorder } from './core/recorder';
/** ?scene=name runs src/scenes/<name>.ts in isolation; without it the full game boots. A scene exports default async (engine) => void. */
const scenes = onPages ? {} : import.meta.glob('./scenes/*.ts'); const game = import.meta.glob('./game/boot.ts');
/** Optional interface pages (loading picture, friendly error page); a glob so nothing breaks while they do not exist. */
const pages = import.meta.glob('./ui/{fatal,loading}.ts'); const isGame = onPages || !new URLSearchParams(location.search).get('scene'); const page = (n: string) => isGame ? (pages[`./ui/${n}.ts`]?.() as Promise<any> | undefined)?.catch(() => null) : undefined;
const fatal = (m: string) => { const f = document.getElementById('fatal')!; f.style.display = 'grid'; f.textContent = m; (window as any).__garua = { ...(window as any).__garua, ready: true, fatal: m }; };
async function boot() { page('loading')?.then(m => m?.Loading?.show?.()); const p = new URLSearchParams(location.search), name = onPages ? null : p.get('scene'); const e = await Engine.create(document.getElementById('gpu') as HTMLCanvasElement, document.getElementById('ui')!, undefined, !isGame); new Recorder(e); const G: any = (window as any).__garua = { engine: e, ctx: e.ctx, ready: false, stats: () => e.stats(), capture: async (type?: string) => { const b = new Uint8Array(await (await e.ctx.gfx.capture(type)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }, cam: (x: number, y: number, z: number, yaw: number, pitch: number, fov?: number) => { const v = e.ctx.view, cp = Math.cos(pitch); v.pos = [x, y, z]; v.fwd = [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp]; v.up = [-Math.sin(yaw) * Math.sin(pitch), cp, -Math.cos(yaw) * Math.sin(pitch)]; if (fov) v.fov = fov * Math.PI / 180; e.ctx.freeCam = true; e.ctx.gfx.resetHistory(); } }; const f = name ? scenes[`./scenes/${name}.ts`] : game['./game/boot.ts']; if (!f) throw new Error(name ? `Unknown scene "${name}"` : 'The game is not built yet; use ?scene=gfxtest'); const m: any = await f(); await m.default(e); e.start(); G.ready = true; }
const studioParams=new URLSearchParams(location.search);
if (!onPages && (studioParams.has('taller') || studioParams.get('postal')==='test')) {
  void import('./taller/entry').then(async m=>{
    if(await m.depart((studioParams.get('lang')??navigator.language).startsWith('es'),false))await boot();
  }).catch(err=>fatal(String(err)));
} else if (!onPages && studioParams.has('trip')) {
  void import('./trips/entry').then(m=>m.openTrips((new URLSearchParams(location.search).get('lang') ?? navigator.language).startsWith('es'),false)).catch(e=>fatal(String(e)));
} else boot().then(() => {
  if (onPages) window.dispatchEvent(new Event('garua:ready'));
}).catch(e => { console.error('[boot]', e?.stack ?? e); fatal(String(e?.message ?? e)); page('fatal')?.then(m => m?.showFatal?.(e)); });
