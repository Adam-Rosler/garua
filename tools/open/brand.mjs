// The one place that reads game.config.json: name, logo, addresses. Nothing here contacts a server.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const ORIGINAL = 'GARÚA';
const keys = ['name','title','description','site','source','roomServer','logo','icon','shareImage'];
// These files use the word for a credit or for the drizzle, not for the game's title.
const keep = /^src\/(?:world\/|audio\/|game\/live\/rock\/|game\/story\/|phys\/)/;

const need = (ok, text) => { if (!ok) throw Error('game.config.json: ' + text); };
function origin(value, field, schemes) {
  if (!value) return '';
  let url;
  try { url = new URL(value); } catch { need(false, field + ' is not a complete address'); }
  need(schemes.includes(url.protocol), field + ' must start with ' + schemes.map(s => s + '//').join(' or '));
  need(!url.username && !url.password && url.pathname === '/' && !url.search && !url.hash, field + ' must be an address without a path, name or password');
  return url.origin === 'null' ? url.protocol + '//' + url.host : url.origin;
}

export function check(raw, root = '.') {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'expected one object');
  for (const key of Object.keys(raw)) need(keys.includes(key), 'unknown entry "' + key + '"');
  const c = {};
  for (const key of keys) { need(raw[key] === undefined || typeof raw[key] === 'string', key + ' must be text'); c[key] = (raw[key] ?? '').trim(); }
  need(/^[\p{L}\p{N}][\p{L}\p{N} .!-]{0,23}$/u.test(c.name), 'name needs 1 to 24 letters, numbers, spaces, dots, hyphens or exclamation marks');
  for (const key of ['title','description']) need(c[key].length <= 200 && !/[\r\n]/.test(c[key]), key + ' must be one line of at most 200 characters');
  c.title ||= c.name;
  c.site = origin(c.site, 'site', ['https:','http:']);
  c.roomServer = origin(c.roomServer, 'roomServer', ['wss:','ws:']);
  if (c.source) { let ok = false; try { ok = new URL(c.source).protocol === 'https:'; } catch {} need(ok, 'source must be an https:// address'); }
  for (const key of ['logo','icon','shareImage']) {
    if (!c[key]) continue;
    const file = path.resolve(root, c[key]);
    need(file.startsWith(path.resolve(root) + path.sep) && fs.existsSync(file), key + ' does not point to a file in this folder');
    c[key] = file;
  }
  c.own = c.name !== ORIGINAL;
  if (c.logo) c.logoPath = logoPath(fs.readFileSync(c.logo, 'utf8'));
  else if (c.own) c.logoPath = letters(c.name, 370, 120);
  return c;
}
export const readConfig = root => check(JSON.parse(fs.readFileSync(path.join(root, 'game.config.json'), 'utf8')), root);

export function logoPath(svg) {
  need(/viewBox\s*=\s*["']0 0 370 120["']/.test(svg), 'logo must be an SVG with viewBox="0 0 370 120"');
  need(!/\btransform\s*=/.test(svg), 'logo must not use transform; flatten the drawing first');
  const parts = [...svg.matchAll(/<path\b[^>]*?\sd\s*=\s*["']([^"']+)["']/g)].map(m => m[1].replace(/\s+/g, ' ').trim());
  need(parts.length && parts.every(d => /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.eE+-]+$/.test(d)), 'logo needs at least one plain <path d="...">');
  return parts.join('');
}

// Plain block letters for a new name without a logo. Seven rows of five dots, top to bottom.
const rows = {
  A:'01110 10001 10001 11111 10001 10001 10001', B:'11110 10001 10001 11110 10001 10001 11110', C:'01111 10000 10000 10000 10000 10000 01111',
  D:'11110 10001 10001 10001 10001 10001 11110', E:'11111 10000 10000 11110 10000 10000 11111', F:'11111 10000 10000 11110 10000 10000 10000',
  G:'01111 10000 10000 10011 10001 10001 01111', H:'10001 10001 10001 11111 10001 10001 10001', I:'11111 00100 00100 00100 00100 00100 11111',
  J:'00111 00001 00001 00001 00001 10001 01110', K:'10001 10010 10100 11000 10100 10010 10001', L:'10000 10000 10000 10000 10000 10000 11111',
  M:'10001 11011 10101 10101 10001 10001 10001', N:'10001 11001 10101 10101 10011 10001 10001', O:'01110 10001 10001 10001 10001 10001 01110',
  P:'11110 10001 10001 11110 10000 10000 10000', Q:'01110 10001 10001 10001 10101 10010 01101', R:'11110 10001 10001 11110 10100 10010 10001',
  S:'01111 10000 10000 01110 00001 00001 11110', T:'11111 00100 00100 00100 00100 00100 00100', U:'10001 10001 10001 10001 10001 10001 01110',
  V:'10001 10001 10001 10001 10001 01010 00100', W:'10001 10001 10001 10101 10101 11011 10001', X:'10001 10001 01010 00100 01010 10001 10001',
  Y:'10001 10001 01010 00100 00100 00100 00100', Z:'11111 00001 00010 00100 01000 10000 11111',
  0:'01110 10001 10011 10101 11001 10001 01110', 1:'00100 01100 00100 00100 00100 00100 01110', 2:'01110 10001 00001 00110 01000 10000 11111',
  3:'11110 00001 00001 01110 00001 00001 11110', 4:'10010 10010 10010 11111 00010 00010 00010', 5:'11111 10000 11110 00001 00001 10001 01110',
  6:'01110 10000 10000 11110 10001 10001 01110', 7:'11111 00001 00010 00100 00100 00100 00100', 8:'01110 10001 10001 01110 10001 10001 01110',
  9:'01110 10001 10001 01111 00001 00001 01110', ' ':'00000 00000 00000 00000 00000 00000 00000', '.':'00000 00000 00000 00000 00000 01100 01100',
  '-':'00000 00000 00000 11111 00000 00000 00000', '!':'00100 00100 00100 00100 00100 00000 00100',
};
export function letters(text, width, height) {
  // Accents are dropped here only. The written name keeps them. Other alphabets need a logo file.
  const all = [...text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()];
  need(all.every(ch => rows[ch]), 'the built-in letters cannot draw this name. Add a logo file');
  const dot = Math.min(width / (all.length * 6 - 1), height / 7);
  const n = v => String(+v.toFixed(2)), top = (height - dot * 7) / 2;
  let out = '';
  all.forEach((ch, i) => rows[ch].split(' ').forEach((line, y) => {
    for (const run of line.matchAll(/1+/g)) {
      const x = (i * 6 + run.index) * dot, w = run[0].length * dot;
      out += 'M' + n(x) + ' ' + n(top + y * dot) + 'h' + n(w) + 'v' + n(dot) + 'h' + n(-w) + 'z';
    }
  }));
  return out;
}

/** Changes the title in the source files while Vite reads them. The files on disk stay as they are. */
export function brandSource(source, rel, c) {
  if (rel === 'src/ui/logo.ts' && c.logoPath) {
    const change = (from, to) => { if (source.split(from).length !== 2) throw Error('Review the logo switch in ' + rel); source = source.replace(from, () => to); };
    change("letters: SET.map(([g, x]) => g.map(p => poly(p, x)).join(''))", 'letters: [' + JSON.stringify(c.logoPath) + ']');
    source = source.replace(/canopy: '[^']*'/, "canopy: 'M235 -46L283 -26L235 -6z'").replace(/lines: '[^']*'/, "lines: 'M0 0'").replace(/pilot: \[[^\]]*\]/, 'pilot: [259, -26, 0]');
    change('<path d="${LOGO.canopy}" fill="${W}"/>', '');
  }
  if (!c.own || keep.test(rel) || !/\.(ts|js|html)$/.test(rel)) return source;
  return source.replaceAll(ORIGINAL, c.name);
}
export function brandPlugin(root, c) {
  return { name: 'garua-name', enforce: 'pre', transform(source, id) {
    const rel = path.relative(root, id.split('?')[0]).split(path.sep).join('/');
    if (!rel.startsWith('src/') || !/\.(ts|js)$/.test(rel)) return;
    const next = brandSource(source, rel, c);
    return next === source ? undefined : { code: next, map: null };
  } };
}

/** Icon and sharing picture. With a new name neither may show the original logo. */
export async function writePictures(root, dir, c) {
  const letter = [...c.name][0];
  const svg = c.icon ? fs.readFileSync(c.icon, 'utf8') : !c.own ? fs.readFileSync(path.join(root, 'tools/pack/icon.svg'), 'utf8') :
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="24" fill="#0a1619"/><path transform="translate(34 24)" fill="#f4e8ce" d="' +
    (rows[letter.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()] ? letters(letter, 60, 80) : 'M0 10h60v60h-60z') + '"/></svg>\n';
  need(/<svg[\s>]/.test(svg), 'icon must be an SVG file');
  fs.writeFileSync(path.join(dir, 'icon.svg'), svg);
  const out = path.join(dir, 'share.jpg');
  if (c.shareImage) await sharp(c.shareImage).resize(1800, 942, { fit: 'cover' }).jpeg({ quality: 88 }).toFile(out);
  else if (!c.logoPath) fs.copyFileSync(path.join(root, 'tools/pack/share.jpg'), out);
  else await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="942"><rect width="1800" height="942" fill="#0a1619"/><path transform="translate(345 291) scale(3)" fill="#f4e8ce" fill-rule="evenodd" d="' + c.logoPath + '"/></svg>')).jpeg({ quality: 88 }).toFile(out);
  return svg;
}
