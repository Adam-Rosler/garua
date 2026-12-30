import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { check, destination, directory, MiB, noticePrefix, openFile, plan, readExactly, readFile,
  readNotices, sha256, stat, validate } from './catalog.mjs';
import { download } from './download.mjs';
import { checkIndex, inspectZip } from './zip.mjs';

const help = `npm run assets                         Download missing packs and install into public/
npm run assets -- --from <folder>       Use local release ZIPs offline
npm run assets -- --verify              Check installed files offline, read-only
npm run assets -- --verify --from <dir> Check release ZIPs only, read-only
Add --root <checkout> to select the directory containing assets.lock.json.`;

function localArchive(from, pack) {
  const file = path.join(from, pack.name);
  check(stat(file), `Missing ${file}. Download it from ${pack.url}`);
  const fd = openFile(file);
  try { return { fd, ...inspectZip(fd, pack) }; }
  catch (err) { fs.closeSync(fd); throw err; }
}

// The cache holds only small [path, size, SHA-256] lists after installation.
// A manual unzip (or deleted cache) can be recognized by rebuilding the list.
function knownFiles(pack, receipt, layout, root) {
  if (stat(receipt)) {
    const bytes = readFile(receipt);
    if (sha256(bytes) === pack.indexSha256) return { index: JSON.parse(bytes.toString()) };
    console.warn(`  Ignoring damaged cache index: ${receipt}`);
  }
  const entries = layout().get(pack.name);
  if (entries?.length !== pack.files - (pack.notices?.files ?? 0)) return {};
  const prefix = noticePrefix(pack.name);
  const notices = pack.notices && directory(root, destination(prefix.slice(0, -1)));
  if (pack.notices && !notices) return {};
  const index = entries.map(({ name, size }) => {
    const file = destination(name);
    check(directory(root, path.posix.dirname(file)), `Missing asset directory: ${name}`);
    return [name, size, sha256(readFile(path.join(root, file)))];
  });
  if (notices) {
    for (const [name, size, digest] of readNotices(notices)) index.push([prefix + name, size, digest]);
    index.sort(([a], [b]) => a < b ? -1 : 1);
  }
  return sha256(JSON.stringify(index)) === pack.indexSha256 ? { index, verified: true } : {};
}

function missingFiles(root, index) {
  const missing = [], conflicts = [];
  for (const [i, [name, size, digest]] of index.entries()) {
    const rel = destination(name);
    const dir = directory(root, path.posix.dirname(rel));
    const file = path.join(root, rel);
    const s = dir && stat(file);
    if (!s) missing.push(i);
    else if (!s.isFile() || s.size !== size || sha256(readFile(file)) !== digest) conflicts.push(rel);
  }
  check(!conflicts.length, `${conflicts.length} changed or linked file(s), e.g. ${conflicts.slice(0, 4).join(', ')}. ` +
    'Move conflicting files somewhere safe before reinstalling. Existing files are never replaced.');
  return missing;
}

// Publish a complete file without ever replacing an existing destination.
// COPYFILE_EXCL covers filesystems that cannot hard-link (e.g. USB drives).
function publish(temp, dest, data) {
  const fd = fs.openSync(temp, 'wx');
  try {
    try { fs.writeFileSync(fd, data); }
    finally { fs.closeSync(fd); }
    try { fs.linkSync(temp, dest); }
    catch (err) {
      if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'EXDEV', 'ENOSYS'].includes(err.code)) throw err;
      fs.copyFileSync(temp, dest, fs.constants.COPYFILE_EXCL);
    }
  } finally { fs.unlinkSync(temp); }
}

function install(root, cache, archive, missing, receipt) {
  const { fd, index, offsets } = archive;
  const work = fs.mkdtempSync(path.join(cache, 'install-'));
  const temp = path.join(work, 'entry');
  try {
    for (const i of missing) {
      const [name, size, digest] = index[i];
      const data = readExactly(fd, size, offsets[i]);
      check(sha256(data) === digest, `Archive changed during installation: ${name}`);
      const rel = destination(name);
      const dir = directory(root, path.posix.dirname(rel), true);
      publish(temp, path.join(dir, path.posix.basename(rel)), data);
    }
    if (!stat(receipt)) publish(temp, receipt, JSON.stringify(index));
  } finally { fs.rmdirSync(work); }
}

async function main() {
  const { values: args } = parseArgs({ options: {
    root: { type: 'string' }, from: { type: 'string' }, verify: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (args.help) return console.log(help);
  const root = path.resolve(args.root ?? path.join(import.meta.dirname, '../..'));
  const from = args.from === undefined ? undefined : path.resolve(args.from);
  check(stat(root)?.isDirectory(), `Expected a checkout without links: ${root}`);
  if (from) check(stat(from)?.isDirectory(), `Expected an archive directory without links: ${from}`);
  const lock = validate(JSON.parse(readFile(path.join(root, 'assets.lock.json'), MiB).toString()));
  const archivesOnly = args.verify && from;
  const pub = archivesOnly ? undefined : directory(root, 'public');
  if (!archivesOnly) directory(root, '.garua-assets');
  const paths = new Map();
  let snapshot;
  const layout = () => snapshot ??= pub ? plan(pub, false, lock.notices) : new Map();
  console.log(`Garúa ${lock.tag} · ${lock.files} files · ${(lock.bytes / MiB).toFixed(1)} MiB in ${lock.packs.length} ZIPs`);
  for (const [i, entry] of lock.packs.entries()) {
    const pack = { ...entry, notices: lock.notices };
    const label = `[${i + 1}/${lock.packs.length}] ${pack.name}`;
    try {
      if (archivesOnly) {
        const { fd, index } = localArchive(from, pack);
        fs.closeSync(fd);
        checkIndex(index, pack, paths);
        console.log(label, 'verified');
        continue;
      }
      const receipt = path.join(root, '.garua-assets', pack.indexSha256 + '.json');
      const { index, verified } = knownFiles(pack, receipt, layout, root);
      let missing;
      if (index) {
        checkIndex(index, pack, paths);
        missing = verified ? [] : missingFiles(root, index);
        if (!missing.length) {
          console.log(label, 'already verified');
          continue;
        }
      }
      if (args.verify) {
        const why = missing ? `Missing ${missing.length} file(s), e.g. ${destination(index[missing[0]][0])}` :
          'Missing, extra or modified files in this pack';
        throw Error(why + '. Run npm run assets to check and install missing files.');
      }
      const cache = directory(root, '.garua-assets', true);
      const partial = path.join(cache, pack.sha256 + '.zip.part');
      console.log(label, from ? 'checking local ZIP' : `downloading ${(pack.bytes / MiB).toFixed(1)} MiB`);
      const archive = from ? localArchive(from, pack) : await download(partial, pack);
      try {
        if (!index) {
          checkIndex(archive.index, pack, paths);
          missing = missingFiles(root, archive.index);
        }
        install(root, cache, archive, missing, receipt);
      } finally { fs.closeSync(archive.fd); }
      if (!from) fs.unlinkSync(partial);
      console.log(`  Installed ${missing.length} files, kept ${pack.files - missing.length} matching files`);
    } catch (err) {
      throw Error(`${label}: ${err.message}`);
    }
  }
  if (archivesOnly) console.log('All release ZIPs verified.');
  else {
    console.log(`Verified ${lock.assets?.files ?? lock.files} assets in public/.`);
    if (lock.notices) console.log(`Verified ${lock.notices.files} notices per pack in .garua-assets/notices/.`);
  }
}

try { await main(); }
catch (err) {
  console.error('assets:', err.message);
  process.exitCode = 1;
}
