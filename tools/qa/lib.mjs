// Start a local production build for a fresh Playwright browser.
import { chromium } from 'playwright';
import { preview } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(import.meta.dirname, '../..');
export const OUT = process.env.QA_OUT ?? path.join(os.tmpdir(), 'garua-qa');
fs.mkdirSync(OUT, { recursive: true });
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch(o = {}) {
  let server, browser;
  async function close() {
    await browser?.close().catch(() => {});
    await server?.close().catch(() => {});
  }
  try {
    let base = process.env.QA_URL;
    if (!base) {
      server = await preview({ root, logLevel: 'silent', preview: { port: 0, host: '127.0.0.1' } });
      base = 'http://127.0.0.1:' + server.httpServer.address().port;
    }
    const url = new URL(base);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      throw new Error('Use an HTTP loopback preview');
    }
    base = url.origin;
    browser = await chromium.launch({ executablePath: process.env.QA_CHROMIUM, headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPUDeveloperFeatures', '--use-angle=vulkan', '--ignore-gpu-blocklist', '--disable-vulkan-surface', '--enable-precise-memory-info', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
    const [W, H] = o.size ?? [1600, 900]; const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: o.locale }); const errors = new Map(); let bytes = 0, files = 0; const by = new Map(), slow = []; const add = s => { s = s.slice(0, 500); errors.set(s, (errors.get(s) ?? 0) + 1); };
    page.on('console', m => { if (m.type() === 'error') add(m.text()); else if (process.env.QA_VERBOSE) console.log(`[${m.type()}]`, m.text().slice(0, 300)); }); page.on('pageerror', e => add('PAGE ' + String(e.stack ?? e))); page.on('crash', () => add('PAGE CRASH')); page.on('requestfinished', async r => { try { const n = Math.max(0, (await r.sizes()).responseBodySize), pn = new URL(r.url()).pathname; files++; bytes += n; by.set(pn, (by.get(pn) ?? 0) + n); } catch { } }); page.on('response', r => { if (r.status() >= 400) add(`HTTP ${r.status()} ${new URL(r.url()).pathname}`); });
    if (o.beforeNavigate) await o.beforeNavigate(page);
    const q = new URLSearchParams(o.params ?? {}); const t0 = Date.now(); await page.goto(`${base}/?${q}`, { waitUntil: 'commit' }); try { await page.waitForFunction(() => window.__garua?.ready, null, { timeout: (o.timeout ?? +(process.env.QA_READY ?? 100)) * 1000, polling: 100 }); } catch (e) { const st = await Promise.race([page.evaluate(() => { const G = window.__garua, r = G?.start; return { systems: G?.engine?.systems?.map(s => s.name).join(','), errors: G?.engine?.errors, start: r ? JSON.stringify(r).slice(0, 1500) : null, jobs: G?.ctx?.jobs?.pending, text: document.body.innerText.slice(0, 160) }; }), sleep(4000).then(() => 'page does not answer (main thread busy)')]).catch(x => x.message); await page.screenshot({ path: path.join(OUT, 'stuck.jpg'), type: 'jpeg', timeout: 4000 }).catch(() => { }); await browser.close().catch(() => { }); await server?.close().catch(() => { }); throw new Error('not ready after ' + (o.timeout ?? 100) + ' s: ' + JSON.stringify(st) + '\n' + [...errors].slice(0, 8).map(([m, n]) => 'x' + n + ' ' + m.slice(0, 300)).join('\n')); } const readyS = (Date.now() - t0) / 1000; const fatal = await page.evaluate(() => window.__garua.fatal ?? null); if (fatal) add('FATAL ' + fatal);
    const S = { page, browser, errors, readyS, fatal, net: () => ({ files, MB: +(bytes / 1e6).toFixed(1), top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`) }), ev: (f, a) => page.evaluate(f, a), stats: () => page.evaluate(() => window.__garua.stats()),
      /** hud:true puts the live interface on top of the 3-D picture */
      async shot(name, { hud = false } = {}) {
        const f = path.resolve(OUT, name);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        try {
          if (!hud) fs.writeFileSync(f, Buffer.from(await page.evaluate(() => window.__garua.capture('image/jpeg')), 'base64'));
          else {
            const held = await page.evaluate(() => { const e = window.__garua.engine, was = e.hold; e.hold = true; return was; });
            try {
              await page.evaluate(async () => {
                const G = window.__garua, b = await G.capture('image/jpeg'), i = new Image();
                i.id = 'qa-shot'; i.src = 'data:image/jpeg;base64,' + b;
                i.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none';
                await i.decode(); const c = G.ctx.canvas; c.parentNode.insertBefore(i, c.nextSibling);
              });
              await page.screenshot({ path: f, type: 'jpeg', quality: 88 });
            } finally {
              await page.evaluate(was => { document.getElementById('qa-shot')?.remove(); window.__garua.engine.hold = was; }, held);
            }
          }
          return f;
        } catch (e) { add('shot ' + e.message); return null; }
      },
      close
    };
    return S;
  } catch (e) {
    await close();
    throw e;
  }
}
