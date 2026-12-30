import fs from 'node:fs';
import path from 'node:path';
import { firstScreen } from './first-screen.mjs';
import { readConfig } from '../open/brand.mjs';

const h = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Empty "site" in game.config.json: no canonical address, and the sharing picture stays relative.
function page(brand) {
const home = brand.site ? brand.site+'/' : '';
const picture = (home || '/')+'share.jpg';
const title = h(brand.title), summary = h(brand.description), alt = h(brand.title);
const meta = [
  ['name','description',summary], ['name','theme-color','#0a1619'],
  ['name','mobile-web-app-capable','yes'], ['name','apple-mobile-web-app-capable','yes'],
  ['name','apple-mobile-web-app-title',brand.name], ['name','apple-mobile-web-app-status-bar-style','black-translucent'],
  ['property','og:type','website'], ...(home ? [['property','og:url',home]] : []),
  ['property','og:title',title], ['property','og:description',summary],
  ['property','og:image',picture], ['property','og:image:alt',alt],
  ['property','og:image:width','1800'], ['property','og:image:height','942'],
  ['name','twitter:card','summary_large_image'], ['name','twitter:title',title],
  ['name','twitter:description',summary], ['name','twitter:image',picture],
  ['name','twitter:image:alt',alt],
].map(([k,name,content]) => '<meta '+k+'="'+name+'" content="'+content+'">').join('\n');
return { home, title, meta };
}

// Runs before the public entry, even when that script itself cannot be fetched.
// A failed first request must leave a working action on the loading screen.
const scriptFallback = `<script>
// A lost file: ask for it until it comes, however long the line is gone, and load the page again then. At most three times for the
// same file and eight times in all. The count is in the history state, which survives a reload even without any storage.
(function () {
  let turn = 0;
  const pause = function (ms) { return new Promise(function (go) { setTimeout(go, ms); addEventListener('online', go, { once: true }); }); };
  const arrives = async function (url) {
    const control = new AbortController();
    let timer;
    const alive = function () { clearTimeout(timer); timer = setTimeout(function () { control.abort(); }, 20000); };
    try {
      alive();
      const reader = (await fetch(url, { signal: control.signal })).body.getReader();
      do alive(); while (!(await reader.read()).done);
      return true;
    } catch (lost) { return false; } finally { clearTimeout(timer); }
  };
  const again = window.__garuaAgain = function (url) {
    const state = history.state || {}, all = Number(state.garuaBootRetry) || 0, same = state.garuaLost === url ? Number(state.garuaSame) || 0 : 0;
    if (all >= 8 || same >= 3) return false;
    try { history.replaceState(state, ''); } catch (denied) { return false; }
    const mine = ++turn;
    (async function () {
      await pause(1200);
      for (let wait = 1000; mine === turn && !await arrives(url); wait = Math.min(8000, wait * 2)) await pause(wait);
      if (mine !== turn) return;
      const entry = document.getElementById('entry'), next = Object.assign({}, history.state, { garuaBootRetry: all + 1, garuaLost: url, garuaSame: same + 1 });
      if (entry && entry.dataset.go || window.__garuaGo) next.garuaGo = true;
      history.replaceState(next, '');
      location.reload();
    })();
    return true;
  };
  again.clear = function () {
    turn++;
    const state = Object.assign({}, history.state);
    if (!state.garuaBootRetry) return;
    delete state.garuaBootRetry; delete state.garuaLost; delete state.garuaSame; delete state.garuaGo;
    try { history.replaceState(state, ''); } catch (denied) { /* No storage is required to play. */ }
  };
})();
window.addEventListener('error', function (event) {
  if (!(event.target instanceof HTMLScriptElement) || event.target.type !== 'module') return;
  if (window.__garuaAgain(event.target.src)) return;
  function offerReload() {
    const entry = document.getElementById('entry');
    if (!entry || !entry.classList.contains('starting')) return;
    const es = /^(es|qu|ay|gn)/i.test(navigator.language);
    const message = document.createElement('p');
    message.textContent = es ? 'No se pudo cargar GARÚA.' : 'GARÚA couldn’t load.';
    const button = document.createElement('button');
    button.textContent = es ? 'Volver a cargar' : 'Reload';
    button.onclick = function () { window.__garuaAgain.clear(); location.reload(); };
    const panel = document.createElement('section');
    panel.append(message, button);
    entry.className = 'welcome';
    entry.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:24px';
    entry.replaceChildren(panel);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', offerReload, { once:true });
  else offerReload();
}, true);
// A request that is never answered gives no error, and browsers wait for minutes. After 25 seconds on the same start screen
// there is a way on, while the load itself continues.
(function () {
  let since = Date.now();
  const timer = setInterval(function () {
    const entry = document.getElementById('entry');
    // It may come back: src/pages.ts puts it over everything again while it waits for a lost file.
    if (!entry) { since = Date.now(); return; }
    const own = entry.dataset;
    if (document.hidden || !entry.classList.contains('starting') || entry.classList.contains('first') && !own.go && !own.later) { since = Date.now(); return; }
    if (Date.now() - since < 25000 || document.getElementById('entry-slow')) return;
    const es = (document.documentElement.lang || navigator.language).startsWith('es');
    const box = document.createElement('div');
    box.id = 'entry-slow';
    box.setAttribute('role', 'status');
    const line = document.createElement('p');
    line.textContent = es ? 'Está tardando más de lo normal.' : 'This is taking longer than usual.';
    const button = document.createElement('button');
    button.textContent = es ? 'Volver a cargar' : 'Reload';
    button.onclick = function () { location.reload(); };
    box.append(line, button);
    (entry.querySelector('.ph-progress') || entry).append(box);
  }, 1000);
  addEventListener('garua:ready', function () { clearInterval(timer); }, { once: true });
})();
</script>`;

/** without comments and indentation, line by line as written */
const small = script => script.replace(/^\s*\/\/.*\n/gm, '').replace(/\n\s+/g, '\n');

export function pagesShell(root, brand = readConfig(root)) {
  const { home, title, meta } = page(brand);
  return {
    name: 'garua-pages-entry',
    enforce:'pre',
    transformIndexHtml: {order:'pre', async handler(html) {
      // A replacement text must not be read as a pattern: both parts go in as functions.
      const first = await firstScreen(root, brand);
      const styles = '<style>'+fs.readFileSync(path.join(root,'src/pages.css'),'utf8')+'</style>';
      return html.replace('</head>', () => styles+first.style+'</head>').replace(/<title>[^<]*<\/title>/, '<title>'+title+'</title>\n'+small(scriptFallback.replaceAll('GARÚA', brand.name))+'\n'+meta+
        '\n'+(home ? '<link rel="canonical" href="'+home+'">' : '')+'<link rel="icon" href="/icon.svg" type="image/svg+xml">'+
        '\n<link rel="apple-touch-icon" sizes="180x180" href="/home-180.png"><link rel="manifest" href="/manifest.webmanifest">')
        .replace('width=device-width,initial-scale=1"', 'width=device-width,initial-scale=1,viewport-fit=cover"')
        .replace('<body>', () => '<body><main id="entry" class="starting" data-mb=""><span>'+brand.name+' · Miraflores</span><noscript>Activa JavaScript para jugar. / Enable JavaScript to play.</noscript></main>'+first.script)
        .replace('/src/main.ts','/src/pages.ts');
    }},
    // Strip test scenes before Vite expands glob imports into independently accessible URLs.
    transform(source, id) {
      if (id.replaceAll('\\', '/') !== path.join(root,'src/main.ts').replaceAll('\\', '/')) return;
      const scenes = "import.meta.glob('./scenes/*.ts')";
      if (!source.includes(scenes)) throw Error('Review public scene exclusions for the new entry');
      return source.replace(scenes, '{}');
    },
  };
}

