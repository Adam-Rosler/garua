// Publishes a finished build to a free Cloudflare Pages project, in two steps:
//   node tools/open/publish.mjs check   --project my-lima
//   node tools/open/publish.mjs preview --project my-lima
//   node tools/open/publish.mjs live    --project my-lima --fingerprint <the one that preview printed>
// `check` uploads nothing. `live` accepts only the build that is already on the preview address, byte for byte.
// Options: --dist dist, --site https://… (if the address is not <project>.pages.dev).
// Wrangler reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, or your own `npx wrangler login`. This script never reads them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const WRANGLER = 'wrangler@4.177.0';
const MAX_FILES = 20000, MAX_SIZE = 25 * 1024 * 1024; // Cloudflare Pages, free plan
const hidden = new Set(['_headers', '_redirects']);
const sha = data => createHash('sha256').update(data).digest('hex');
const need = (ok, text) => { if (!ok) throw Error(text); };

/** Every file of the build with its hash. Stops at the limits of the free plan and at anything that would run on a server. */
export function inspect(dist) {
  const files = new Map();
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(dist, dir), { withFileTypes: true })) {
      const name = dir ? dir + '/' + e.name : e.name;
      if (e.isDirectory()) { walk(name); continue; }
      need(e.isFile(), name + ' is a link, not a file');
      need(!/(^|\/)\.|\.(map|ts|env)$/.test(name) && !/^(_worker\.js|_routes\.json|functions\/)/.test(name), 'Unexpected file ' + name);
      const size = fs.statSync(path.join(dist, name)).size;
      need(size <= MAX_SIZE, name + ' has ' + size + ' bytes. Pages allows 25 MiB for one file');
      files.set(name, '');
    }
  })('');
  for (const name of ['index.html', '404.html', '_headers', 'licenses/index.html']) need(files.has(name), 'Missing ' + name);
  need(files.size <= MAX_FILES, files.size + ' files. The free plan allows ' + MAX_FILES);
  for (const name of files.keys()) files.set(name, sha(fs.readFileSync(path.join(dist, name))));
  return files;
}
export const fingerprint = files => sha([...files].map(([name, hash]) => hash + '  ' + name).sort().join('\n'));

/** Pages serves pages without .html, and Cloudflare may add its own counter to them. */
export const address = name => name.split('/').map(encodeURIComponent).join('/').replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
export const plain = data => Buffer.from(data.toString('latin1').replace(/<!-- Cloudflare Pages Analytics -->[\s\S]*?<!-- Cloudflare Pages Analytics -->/g, ''), 'latin1');

/** Downloads every file of the site and compares it with the build. */
export async function compare(files, site, { wait = 2000, tries = 6, log = console.log } = {}) {
  const list = [...files.keys()].filter(name => !hidden.has(name)), wrong = [];
  let at = 0, bytes = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (at < list.length) {
      const name = list[at++];
      let fault = '';
      for (let i = 0; i < tries; i++) {
        if (i) await new Promise(done => setTimeout(done, wait * i));
        try {
          const res = await fetch(new URL(address(name), site + '/'), { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(60000) });
          let data = Buffer.from(await res.arrayBuffer());
          if (name.endsWith('.html')) data = plain(data);
          if (res.status === 200 && sha(data) === files.get(name)) { bytes += data.length; fault = ''; break; }
          fault = res.status === 200 ? 'different content' : 'status ' + res.status;
        } catch (error) { fault = error.name; }
      }
      if (fault) wrong.push(name + ' (' + fault + ')');
    }
  }));
  need(!wrong.length, wrong.length + ' files are wrong on ' + site + ': ' + wrong.sort().slice(0, 10).join(', '));
  const page = await fetch(site + '/', { signal: AbortSignal.timeout(60000) });
  need(page.headers.get('cross-origin-embedder-policy') === 'require-corp', 'The isolation headers are missing on ' + site);
  const missing = await fetch(site + '/data/not-a-file.gbin', { signal: AbortSignal.timeout(60000) });
  need(missing.status === 404, 'A missing file returned ' + missing.status);
  log(list.length + ' files compared on ' + site + ', ' + Math.round(bytes / 1e6) + ' MB, all the same');
}

function upload(dist, project, branch) {
  // An empty folder, so that no local settings or functions are picked up.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-'));
  const heap = Math.min(12288, Math.floor(os.totalmem() / 1048576 * .75));
  const run = spawnSync('npx', ['--yes', WRANGLER, 'pages', 'deploy', dist, '--project-name', project, '--branch', branch, '--commit-dirty=true'],
    { cwd, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', NODE_OPTIONS: '--max-old-space-size=' + heap } });
  fs.rmSync(cwd, { recursive: true, force: true });
  need(run.status === 0, 'The upload failed. The site still shows its previous version');
}

export async function main(args, { send = upload, at = url => url } = {}) {
  const step = args[0], option = name => { const i = args.indexOf('--' + name); return i < 0 ? '' : args[i + 1] ?? ''; };
  need(['check', 'preview', 'live'].includes(step), 'Usage: publish.mjs <check|preview|live> --project <name>');
  const dist = path.resolve(option('dist') || 'dist'), project = option('project');
  need(/^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(project), 'Name the Cloudflare Pages project with --project');
  const site = new URL(option('site') || 'https://' + project + '.pages.dev').origin;
  const preview = 'https://preview.' + (site.endsWith('.pages.dev') ? new URL(site).host : project + '.pages.dev');
  // The official site has rooms, a visitor counter and a guest band that this copy does not contain.
  need(project !== 'garua-lima', 'garua-lima is the official game and is never published from this repository. Name your own project');
  const files = inspect(dist), mark = fingerprint(files);
  console.log(files.size + ' files, ' + (MAX_FILES - files.size) + ' below the limit. Fingerprint ' + mark);
  if (step === 'check') return mark;
  if (step === 'live') {
    need(option('fingerprint') === mark, 'This is not the build that was tried on the preview address');
    await compare(files, at(preview));
  }
  need(fingerprint(inspect(dist)) === mark, 'The build changed while it was being checked');
  send(dist, project, step === 'live' ? 'main' : 'preview');
  const where = step === 'live' ? site : preview;
  try { await compare(files, at(where)); }
  catch (error) {
    if (step === 'live') console.error('The new version is online but wrong. Go back in the Cloudflare dashboard: Workers & Pages, ' + project + ', Deployments, choose the previous one, Rollback.');
    throw error;
  }
  console.log(step === 'live' ? 'Published: ' + site : 'Play it at ' + preview + '. If it is good, publish this fingerprint: ' + mark);
  return mark;
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href)
  main(process.argv.slice(2)).catch(error => { console.error('STOP: ' + error.message); process.exit(1); });
