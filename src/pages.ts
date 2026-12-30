// Public entry. Don't send a phone hundreds of megabytes of scenery just for opening a shared link.
// Its few styles (pages.css) are inside the page itself (tools/pack/pages-shell.mjs): a style sheet that never arrives would keep the screen empty.

// Why a computer got the light version: 'nogpu' is known here, the other reasons come from the full game's own failure (ui/fatal.ts).
// The reason leaves the address at once, so that nobody shares it, and stays with this page of the history for a reload.
type Why = 'nogpu' | 'adapter' | 'format' | 'targets';
const reasons: Why[] = ['nogpu', 'adapter', 'format', 'targets'];
let why: Why | undefined = reasons.find(k => k === history.state?.garuaWhy);
let sent = false; // just now, by the full game; not on a reload
{
  const url = new URL(location.href), given = url.searchParams.get('why');
  if (given !== null) {
    why = reasons.find(k => k === given);
    sent = !!why;
    url.searchParams.delete('why');
    try { history.replaceState({ ...history.state, garuaWhy: why }, '', url); } catch { /* A restricted web view may deny History access. */ }
  }
}
const mobile = new URLSearchParams(location.search).get('mobile') === '1'
  || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const params = new URLSearchParams(location.search);
const es = params.has('lang') ? params.get('lang')==='es' : /^(es|qu|ay|gn)/i.test(navigator.language);
const say = (a: string, b: string) => es ? a : b;
document.documentElement.lang = es ? 'es' : 'en';

const intro = document.getElementById('entry')!;
const address = new URL('/', location.href).href;

function tag<K extends keyof HTMLElementTagNameMap>(name: K, text: string) {
  const item = document.createElement(name);
  item.textContent = text;
  return item;
}

// A browser caches a failed ES module request until the next navigation.
// So the whole module graph is loaded anew, only before play, and only once the lost file can be had again:
// a reload into a dead line would end on the browser's own error page. The waiting is in the page itself
// (tools/pack/pages-shell.mjs), because the very first script needs it too. False: it has been tried often enough.
type Again = { (lost: string): boolean; clear(): void };
const again: Again | undefined = (window as any).__garuaAgain;
let interrupted = false;
// Whoever had already pressed Play before such a reload does not have to press it again. Good for one start only.
if (history.state?.garuaGo) {
  intro.dataset.go = '1';
  const state = { ...history.state };
  delete state.garuaGo;
  try { history.replaceState(state, ''); } catch { /* A restricted web view may deny History access. */ }
}
function recoverModule(event?: Event) {
  const game = (window as any).__garua;
  if (interrupted || game?.ready || game?.ctx?.game?.started) return;
  interrupted = true;
  if (!intro.isConnected) document.body.append(intro);
  intro.style.zIndex = '2147483647';
  // Chrome and Firefox name the lost file, Safari does not: then the page itself shows whether the line is back.
  const lost = /https?:\/\/\S+|\/assets\/\S+/.exec(String((event as any)?.payload?.message))?.[0] ?? '/';
  if (again?.(new URL(lost, location.href).href)) {
    intro.className = 'starting';
    intro.replaceChildren(tag('span', say('Reconectando con Miraflores…', 'Reconnecting to Miraflores…')));
  } else welcome(true);
}
window.addEventListener('vite:preloadError', recoverModule);
window.addEventListener('garua:ready', () => {
  window.removeEventListener('vite:preloadError', recoverModule);
  // The game runs, whatever was lost on the way: no message stays on top of it, and nothing reloads it any more.
  again?.clear();
  if (interrupted) { interrupted = false; intro.remove(); }
}, { once:true });

async function play(light = mobile) {
  // A phone already sees the first screen (tools/pack/first-screen.mjs). It stays until the real one stands in its place.
  if (!intro.classList.contains('first')) {
    intro.replaceChildren(tag('span', say('Cargando Miraflores…', 'Loading Miraflores…')));
    intro.className = 'starting';
  }
  performance.setResourceTimingBufferSize?.(4096);
  try {
    if (params.has('taller') || params.get('postal')==='test') {
      const { depart } = await import('./taller/entry');
      if (await depart(es, mobile)) await import('./main');
    }
    else if (params.has('trip')) await (await import('./trips/entry')).openTrips(es,mobile);
    else if (light) {
      const { bootMobile } = await import('./mobile/entry');
      // A finger that is down on the button right now belongs to that button: the screen changes after it is up.
      while (intro.dataset.down) await new Promise(done => setTimeout(done, 20));
      bootMobile(es, why);
    }
    else await import('./main');
    if (!interrupted) intro.remove();
  } catch {
    if (!interrupted) welcome(true);
  }
}

// Everything in the link (room invitation, language) goes along to the light version.
function lightLink() {
  const url = new URL(location.href);
  url.searchParams.set('mobile', '1');
  return url.href;
}

function welcome(retry = false) {
  // Which page was shown, and whether the light version was chosen on it.
  (window as any).cuenta?.(retry ? -192 : -64);
  const image = new Image();
  image.src = '/share.jpg';
  image.alt = 'GARÚA · Miraflores, Lima';
  // The shared picture carries an English line under the name. The page shows it only down to the name; the line follows as text.
  const line = tag('p', say('Miraflores, Lima. Una ciudad entera al borde del mar.', 'Miraflores, Lima. A whole city at the edge of the sea.'));
  line.className = 'line';
  const title = tag('h1', retry ? say('Se cortó la conexión', 'The game didn’t load') :
    say('Listo para jugar', 'Ready to play'));
  const text = tag('p', retry
    ? say('Revisa tu conexión y vuelve a cargar la página.', 'Check your connection and reload this page.')
    : say('Tu navegador usa la versión ligera de GARÚA. Gratis, sin instalar nada.',
          'Your browser runs the light version of GARÚA. Free, nothing to install.'));
  const copy = tag('button', say('Copiar enlace', 'Copy link'));
  const value = tag('input', '');
  // Whoever opens the link in another browser still lands in the friend's room.
  const link = !retry && /^#sala=[a-z0-9]+$/i.test(location.hash) ? address + location.hash : address;
  value.readOnly = true;
  value.value = link;
  value.setAttribute('aria-label', say('Enlace al juego', 'Game link'));
  value.onclick = () => value.select();
  copy.setAttribute('aria-live', 'polite');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      copy.textContent = say('Enlace copiado', 'Link copied');
    } catch {
      value.focus(); value.select(); value.setSelectionRange(0, link.length);
      copy.textContent = say('Copia el texto seleccionado', 'Copy the selected text');
    }
  };
  const action = tag('button', retry ? say('Volver a cargar', 'Reload') : say('Jugar ahora', 'Play now'));
  action.onclick = () => {
    if (!retry) { (window as any).cuenta?.(-256); location.assign(lightLink()); return; }
    again?.clear();
    location.reload();
  };
  const row = tag('div', '');
  const panel = tag('section', '');
  const credits=tag('a',say('Datos, licencias y código ↗','Data, licenses and code ↗'));
  credits.href='/licenses/';credits.target='_blank';credits.rel='noopener noreferrer';credits.style.cssText='font-size:.85rem;color:inherit';
  if (retry) {
    row.append(copy, action);
    panel.append(image, line, title, text, value, row, credits);
  } else {
    const full = tag('p', '');
    full.append(tag('b', say('¿Quieres los gráficos completos?', 'Want the full graphics?')),
      say(' Abre este enlace en Chrome o Edge en una computadora.', ' Open this link in Chrome or Edge on a computer.'));
    const note = tag('p', say('¿Ya estás en Chrome o Edge? Actualízalo, activa la aceleración gráfica (WebGPU) y reinicia el navegador.',
      'Already in Chrome or Edge? Update it, turn on graphics acceleration (WebGPU) and restart the browser.'));
    action.className = 'go';
    full.className = 'full';
    note.className = 'note';
    row.append(value, copy);
    panel.className = 'offer';
    panel.append(image, line, title, text, action, full, row, note, credits);
  }
  intro.className = 'welcome';
  intro.replaceChildren(panel);
}
// A computer without WebGPU gets the light version at once, in this same page: without a second address there is nothing to go round in circles.
// Whoever asks for the full version (?mobile=0) is told what it needs instead.
if (!mobile && !navigator.gpu && !params.has('trip') && !params.has('taller') && params.get('postal')!=='test') {
  if (params.get('mobile') === '0') welcome();
  else { why = 'nogpu'; (window as any).cuenta?.(-320); void play(true); }
}
else void play();
