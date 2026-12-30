/** "Se fue la luz": the page for browsers and machines that cannot run the city, with steps that really help. No dependency on the game. */
import { onPages } from '../core/distribution';
import { bi, h, setL } from './core/dom';
import { getLang, l, setLang, urlLang, type L } from './core/lang';
import { fonts } from './core/scale';
import { poster } from './art/poster';
import { Loading } from './loading';
import './css/load.css';
type Kind = 'nogpu' | 'adapter' | 'format' | 'targets' | 'memory' | 'lost' | 'net' | 'other';
const WHY: Record<Kind, L> = {
  nogpu: l('Este navegador todavía no habla WebGPU, el idioma con el que dibujamos la ciudad.', 'This browser does not speak WebGPU yet, the language we use to draw the city.'),
  adapter: l('El navegador conoce WebGPU, pero no encontró una tarjeta gráfica que pueda usar.', 'The browser knows WebGPU but found no graphics card it can use.'),
  format: l('Este equipo no admite las texturas comprimidas BC que usa el juego.', 'This graphics adapter cannot load the BC compressed textures used by the game.'),
  targets: l('El juego necesita más capacidad para dibujar la escena de la que ofrece este equipo.', 'The game needs more simultaneous render targets than this graphics adapter supports.'),
  memory: l('La tarjeta gráfica se quedó sin memoria. Miraflores entero pesa.', 'The graphics card ran out of memory. All of Miraflores is heavy.'),
  lost: l('Se perdió la conexión con la tarjeta gráfica. Suele pasar al dormir el equipo o al actualizar el controlador.', 'The connection to the graphics card was lost. It tends to happen when the computer sleeps or the driver is updated.'),
  net: l('Un pedazo de la ciudad no llegó. Puede ser la conexión.', 'A piece of the city did not arrive. It may be the connection.'), other: l('Algo se cruzó en los cables. No es culpa tuya.', 'Some wires got crossed. It is not your fault.'),
};
function browser(): { id: 'chrome' | 'edge' | 'safari' | 'firefox' | 'other'; v: number; os: 'win' | 'mac' | 'linux' | 'phone' } { const u = navigator.userAgent, g = (r: RegExp) => +(r.exec(u)?.[1] ?? 0); const os = /Android|iPhone|iPad/.test(u) ? 'phone' : /Mac/.test(u) ? 'mac' : /Win/.test(u) ? 'win' : 'linux'; if (/Edg\//.test(u)) return { id: 'edge', v: g(/Edg\/(\d+)/), os }; if (/Firefox\//.test(u)) return { id: 'firefox', v: g(/Firefox\/(\d+)/), os }; if (/Chrome\//.test(u)) return { id: 'chrome', v: g(/Chrome\/(\d+)/), os }; if (/Safari\//.test(u)) return { id: 'safari', v: g(/Version\/(\d+)/), os }; return { id: 'other', v: 0, os }; }
/** what to do, most likely remedy first */
function steps(k: Kind): L[] {
  const b = browser(), o: L[] = []; if (b.os === 'phone') return [l('Prueba la versión ligera para jugar desde el teléfono.', 'Try the lightweight version to play on your phone.')];
  if (k === 'nogpu') { if (b.id === 'chrome' || b.id === 'edge') o.push(l(`Actualiza ${b.id === 'edge' ? 'Edge' : 'Chrome'}: hace falta la versión 113 o más nueva${b.v ? ` (tienes la ${b.v})` : ''}.`, `Update ${b.id === 'edge' ? 'Edge' : 'Chrome'}: version 113 or newer is needed${b.v ? ` (you have ${b.v})` : ''}.`), l('Abre la página con https o desde localhost: en una dirección http común, WebGPU está apagado.', 'Open the page over https or from localhost: WebGPU is off on plain http addresses.')); if (b.id === 'safari') o.push(l('Actualiza a Safari 26 o más nuevo, que trae WebGPU encendido.', 'Update to Safari 26 or newer, which ships with WebGPU switched on.')); if (b.id === 'firefox') o.push(l('En Firefox, WebGPU llega por partes según el sistema. Actualízalo a la última versión.', 'In Firefox WebGPU is arriving system by system. Update it to the latest version.')); o.push(l('Lo más seguro: la última versión de Chrome o Edge en Windows, Mac o Linux.', 'The safest choice: the latest Chrome or Edge on Windows, Mac or Linux.')); }
  else if (k === 'format' || k === 'targets') {
    o.push(l('Si tienes dos tarjetas gráficas, usa la de alto rendimiento con Chrome o Edge y reinicia el navegador.', 'If you have two graphics adapters, set Chrome or Edge to use the high-performance one and restart the browser.'),
      l('Si el problema continúa, abre el enlace en otra computadora compatible con WebGPU.', 'If that doesn’t help, open this link on another computer with WebGPU support.'));
  }
  else if (k === 'adapter') { o.push(l('En la configuración del navegador busca «Sistema» y enciende «Usar aceleración gráfica cuando esté disponible». Luego ciérralo por completo y vuelve a abrirlo.', 'In the browser settings look for “System” and switch on “Use graphics acceleration when available”. Then close it completely and open it again.'), l('Actualiza el controlador de tu tarjeta gráfica.', 'Update the driver of your graphics card.')); if (b.os === 'linux') o.push(l('En Linux, revisa si WebGPU figura como acelerado por hardware en chrome://gpu. Si no aparece, prueba la versión ligera.', 'On Linux, check whether chrome://gpu shows WebGPU as hardware accelerated. If it does not, try the lightweight version.')); }
  else if (k === 'memory') o.push(l('Cierra otros juegos, videos y pestañas pesadas.', 'Close other games, videos and heavy tabs.'), l('Prueba el modo Mínimo con menos memoria para texturas. Puedes cambiarlo en Ajustes → Gráficos.', 'Try Minimum with a smaller texture cache. You can change it in Settings → Graphics.')); else if (k === 'net') o.push(l('Revisa tu conexión y vuelve a intentar: lo que ya bajó no se baja otra vez.', 'Check your connection and try again: what has already arrived is not downloaded twice.')); else o.push(l('Vuelve a intentar. Casi siempre alcanza con eso.', 'Try again. That is almost always enough.'), l('Si sigue igual, prueba el modo Rendimiento.', 'If it happens again, try Performance mode.')); return o;
}
export function kindOf(e: any): Kind { const m = String(e?.message ?? e ?? ''); if (!(navigator as any).gpu) return 'nogpu'; if (/BC texture compression/i.test(m)) return 'format'; if (/render targets|ColorAttachmentBytesPerSample/i.test(m)) return 'targets'; if (/adapter/i.test(m)) return 'adapter'; if (/memory|allocation|OOM/i.test(m)) return 'memory'; if (/lost|destroyed/i.test(m)) return 'lost'; if (/fetch|network|\b[45]\d\d\b|HTTP|Failed to load|import|conexi[oó]n|connection|No pudimos cargar|could not load/i.test(m)) return 'net'; return 'other'; }
/** the computer cannot run the whole city, whatever is tried */
const LIGHT: Kind[] = ['nogpu', 'adapter', 'format', 'targets'];
/** Somebody who has played the full version here gets repair and retry first, as before. */
function returning() { try { return !!localStorage.getItem('garua.settings'); } catch { return false; } }
/** the light version of this same link: a friend's room and everything else in the address go along */
function lightURL() { const u = new URL(location.href); u.searchParams.set('mobile', '1'); u.searchParams.set('lang', getLang()); return u.href; }
/** `mid` = the city was already running, `saved` = what became of the game */
export function showFatal(e: any, o: { host?: HTMLElement; mid?: boolean; saved?: Promise<L | null> | null } = {}) {
  // A first visit on a computer that cannot run the city plays the light version at once; its menu says why. Not after ?mobile=0:
  // that is the way back from there, and it ends on the page below. The light version never opens this one by itself, so there is no circle.
  if (onPages && !o.mid && LIGHT.includes(kindOf(e)) && !returning() && new URLSearchParams(location.search).get('mobile') !== '0') {
    // The page that opens now counts this visit; this one says nothing.
    (window as any).cuenta?.(-448);
    const u = new URL(lightURL()); u.searchParams.set('why', kindOf(e)); location.replace(u.href); return;
  }
  void fonts(); Loading.clear(); try { const u = JSON.parse(localStorage.getItem('garua.settings') ?? '{}')?.user; if (!urlLang && u?.lang) setLang(u.lang); } catch { } const old = document.getElementById('fatal'); if (old) old.style.display = 'none'; const k = kindOf(e), msg = String(e?.stack ?? e?.message ?? e ?? 'desconocido').slice(0, 1800); const host = o.host ?? document.getElementById('ui') ?? document.body; document.documentElement.classList.add('cursor'); document.exitPointerLock?.();
  const low = () => {
    const url = new URL(location.href);
    for (const key of ['scale', 'q', 'fixed', 'texcap']) url.searchParams.delete(key);
    try {
      const s = JSON.parse(localStorage.getItem('garua.settings') ?? '{}');
      localStorage.setItem('garua.settings', JSON.stringify({ ...s, tier: k === 'memory' ? 'rescue' : 'low', over: undefined, user: { ...s?.user, textures: 'compact' } }));
    } catch { url.searchParams.set('q', k === 'memory' ? 'rescue' : 'low'); url.searchParams.set('texcap', '0,36,100,200,2048'); }
    location.replace(url.href);
  };
  const light = h('a.light', { href: lightURL(), onclick: (e: MouseEvent) => { (window as any).cuenta?.(-256); (e.currentTarget as HTMLAnchorElement).href = lightURL(); } }, bi(l('Versión ligera', 'Lightweight version')));
  const copy = h('button', { onclick: () => { void navigator.clipboard?.writeText(`GARÚA\n${navigator.userAgent}\n${msg}`).then(() => setL(copy.firstElementChild as HTMLElement, l('Copiado', 'Copied')), () => { det.open = true; }); } }, bi(l('Copiar detalles', 'Copy the details'))); const det = h('details', h('summary', bi(l('Detalles para quien sepa de esto', 'Details for whoever knows about this'))), h('pre', msg)) as HTMLDetailsElement;
  const kept = o.saved ? h('p.kept') : null; void o.saved?.then(t => { if (!t || !kept) return; kept.append(bi(t)); kept.classList.add('on'); }, () => { }); const again = h('button.main', { onclick: () => location.reload() }, bi(l('Intentar otra vez', 'Try again'))), lang = h('button.lg_', { onclick: () => setLang(getLang() === 'es' ? 'en' : 'es') }, bi(l('English', 'Español'))); const offer = onPages && !o.mid && LIGHT.includes(k) && !returning();
  if (offer) again.className = '';
  if (!o.mid) (window as any).cuenta?.(k === 'nogpu' ? -64 : k === 'adapter' ? -128 : -192);
  const go = h('button.main.go', { onclick: () => { (window as any).cuenta?.(-256); location.assign(lightURL()); } }, bi(l('Jugar ahora', 'Play now')));
  const el = offer ? h('div.fatal_.offer', poster({ title: 'Garúa', motif: 'faro', tone: 'noche', sup: 'Miraflores', foot: l('Gratis', 'Free') }), h('div.tx', h('h1', bi(l('Listo para jugar', 'Ready to play'))), h('p.why_', bi(l('Tu computadora usa la versión ligera de GARÚA. Gratis, sin instalar nada.', 'Your computer runs the light version of GARÚA. Free, nothing to install.'))), go, h('h2', bi(l('¿Quieres los gráficos completos?', 'Want the full graphics?'))), h('p.why', bi(WHY[k])), h('ol', steps(k).map(x => h('li', bi(x)))), h('div.bs', again, copy), det, lang)) :
    h('div.fatal_', poster({ title: l('Se fue la luz', 'The lights went out'), motif: 'foco', tone: 'noche', sup: 'Miraflores', foot: l('Ya volvemos', 'Back soon') }), h('div.tx', h('h1', bi(o.mid ? l('La ciudad se quedó a oscuras', 'The city went dark') : l('No pudimos encender la ciudad', 'We could not switch the city on'))), h('p.why', bi(WHY[k])), kept, h('ol', steps(k).map(x => h('li', bi(x)))), h('div.bs', again, LIGHT.includes(k) ? null : h('button', { onclick: low }, bi(k === 'memory' ? l('Probar Mínimo', 'Try Minimum') : l('Probar Rendimiento', 'Try Performance'))), light, copy), det, lang));
  const first = offer ? go : again; host.append(el); first.focus(); drive(el, first);
}
/** the page works without the game: arrows, Enter, and the pad */
function drive(el: HTMLElement, first: HTMLElement) {
  const all = () => [...el.querySelectorAll<HTMLElement>('button, a, summary')], here = () => { const a = document.activeElement as HTMLElement | null; return a && el.contains(a) ? a : null; }, step = (d: number) => { const b = all(), i = b.indexOf(here()!); b[i < 0 ? 0 : (i + d + b.length) % b.length]?.focus(); };
  addEventListener('keydown', e => { const d = /^Arrow(Right|Down)$/.test(e.code) ? 1 : /^Arrow(Left|Up)$/.test(e.code) ? -1 : 0; if (d) step(d); else if (/^(Enter|NumpadEnter|Space)$/.test(e.code)) { if (!e.repeat) (here() ?? first).click(); } else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  let was = -1, dir = 0; const poll = () => { if (!el.isConnected) return; requestAnimationFrame(poll); const g = [...(navigator.getGamepads?.() ?? [])].find(p => p?.connected); if (!g) { was = -1; return; } const on = (i: number) => (g.buttons[i]?.value ?? 0) > .5, a = on(0) ? 1 : 0, x = Math.abs(g.axes[0] ?? 0) > Math.abs(g.axes[1] ?? 0) ? g.axes[0] : g.axes[1] ?? 0, d = on(15) || on(13) || x > .6 ? 1 : on(14) || on(12) || x < -.6 ? -1 : 0; if (was >= 0) { if (a && !was) (here() ?? first).click(); if (d && d !== dir) step(d); } was = a; dir = d; }; requestAnimationFrame(poll);
}
