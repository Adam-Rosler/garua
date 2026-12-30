import { checkRecords } from './records.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { check, checkName, MiB, noticeInfo, noticePrefix, plan, readNotices, stat, totals, urlFor, validate } from './catalog.mjs';
import { makeZip } from './zip.mjs';

const usage = 'node tools/open/packs.mjs --dist <verified-pages-dist> --out <empty-folder> --tag <release-tag> [--licenses <folder>]';

function outputDirectory(inputs, out) {
  // Resolve existing ancestors first so an output alias cannot point into dist.
  let parent = out;
  while (!stat(parent)) {
    check(parent !== path.dirname(parent), `Unavailable output drive: ${out}`);
    parent = path.dirname(parent);
  }
  const target = path.resolve(fs.realpathSync.native(parent), path.relative(parent, out));
  for (const input of inputs) {
    const rel = path.relative(fs.realpathSync.native(input), target);
    check(rel.startsWith('..' + path.sep) || rel === '..' || path.isAbsolute(rel),
      'Use an output directory outside the input');
  }
  if (!stat(out)) fs.mkdirSync(out, { recursive: true });
  check(stat(out)?.isDirectory() && !fs.readdirSync(out).length, `Expected an empty output folder: ${out}`);
}

function main() {
  const { values: args } = parseArgs({ options: {
    dist: { type: 'string' }, out: { type: 'string' }, tag: { type: 'string' },
    licenses: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  if (args.help) return console.log(usage);
  check(args.dist && args.out && args.tag && args.licenses !== '', usage);
  const { tag } = args;
  const dist = path.resolve(args.dist), out = path.resolve(args.out);
  check(stat(dist)?.isDirectory(), `Expected a Pages directory without links: ${dist}`);
  const base = args.licenses ? path.resolve(args.licenses) : path.join(dist, 'licenses');
  const include = args.licenses !== undefined || !!stat(base);
  const sources = new Map();
  const index = include ? readNotices(base, sources) : [];
  check(!include || index.length, 'The selected licenses folder is empty');
  const notices = index.length ? noticeInfo(index) : undefined;
  const layout = plan(dist, true, notices);
  for (const entries of layout.values()) for (const { name } of entries) checkRecords(dist, name);
  check(layout.has('garua-geo.zip'), 'Geodata no longer fits in garua-geo.zip');
  urlFor(tag, 'garua-geo.zip');
  outputDirectory(include ? [dist, base] : [dist], out);

  const packs = [];
  if (notices) console.log(`Including ${notices.files} notices (${notices.bytes} bytes) in every ZIP`);
  else console.warn('No licenses folder found. Creating asset-only packs.');
  for (const [name, assets] of layout) {
    const entries = [...assets];
    for (const [notice, size, digest] of index) {
      const member = noticePrefix(name) + notice;
      checkName(member, name);
      entries.push({ name: member, size, source: sources.get(notice), base, digest });
    }
    entries.sort((a, b) => a.name < b.name ? -1 : 1);
    const pack = { name, ...makeZip(dist, path.join(out, name), entries), url: urlFor(tag, name) };
    packs.push(pack);
    console.log(`${name}  ${pack.files} files  ${(pack.bytes / MiB).toFixed(2)} MiB`);
  }
  const lock = { version: 1, tag, ...totals(packs) };
  if (notices) {
    lock.assets = { files: lock.files - notices.files * packs.length,
      bytes: lock.unpackedBytes - notices.bytes * packs.length };
    lock.notices = notices;
  }
  lock.packs = packs;
  validate(lock);
  fs.writeFileSync(path.join(out, 'assets.lock.json'), JSON.stringify(lock, null, 2) + '\n', { flag: 'wx' });
  console.log(`Wrote ${packs.length} archives for ${lock.files} files and assets.lock.json to ${out}`);
}

try { main(); }
catch (err) {
  console.error('packs:', err.message);
  process.exitCode = 1;
}
