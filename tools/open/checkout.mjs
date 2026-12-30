// Assemble the runtime tree from versioned files. Keep local edits intact.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { check, directory, register, family, stat } from './catalog.mjs';
import { checkRecords } from './records.mjs';
import { verifyPhone } from '../mobile/city.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const {values: args} = parseArgs({ options: {verify: {type:'boolean'}, from:{type:'string'}} });
const pub = path.join(root, 'public');
const municipal = !!directory(root, 'maps/municipal');
const selected = municipal ? 'maps/municipal' : 'maps/open';
const layers = ['assets', selected];
// The fallback edition uses its own pedestrian stops, campaign and routes.
const alternate = path.join(root, 'tools/open/alternate');
const phoneSource = !municipal && fs.existsSync(alternate) ? alternate : root;
const paths = new Map();
const files = new Map();
const hash = data => createHash('sha256').update(data).digest('hex');
const extension = name => ['NOTICE.md','PROVENANCE.csv','LICENSE','assets.lock.json'].includes(name);
function collect(folder, prefix='') {
  for (const child of fs.readdirSync(folder)) {
    const name = prefix + child;
    const source = path.join(folder, child);
    const s = stat(source);
    if (s.isDirectory()) { collect(source, name+'/'); continue; }
    check(s.isFile(), 'Refusing a link or special file in '+name);
    if (extension(name)) continue;
    family(name);
    register(paths, name);
    files.set(name, source);
  }
}
for (const layer of layers) {
  const from = directory(root, layer);
  check(from, 'Missing '+layer);
  collect(from);
}
if (args.from) {
  // Optional release archives use the same byte checks as the Git checkout.
  const { execFileSync } = await import('node:child_process');
  const lock = path.join(root,selected,'assets.lock.json');
  check(stat(lock)?.isFile(), 'This edition has no optional ZIP manifest');
  const temp = fs.mkdtempSync(path.join(root,'.unpack-'));
  try {
    fs.copyFileSync(lock,path.join(temp,'assets.lock.json'));
    execFileSync(process.execPath,[path.join(import.meta.dirname,'assets.mjs'),'--root',temp,'--from',path.resolve(args.from)],{stdio:'inherit'});
    for (const [name,source] of files) {
      const packed=path.join(temp,'public',name);
      check(hash(fs.readFileSync(source))===hash(fs.readFileSync(packed)), 'ZIP and checkout differ at '+name);
    }
    check(!stat(pub), 'Use an empty public/ destination for ZIP installation');
    fs.renameSync(path.join(temp,'public'),pub);
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
}
const existing = directory(root,'public');
if (!existing) {
  check(!args.verify, 'Run npm run assets first');
  const temp = fs.mkdtempSync(path.join(root,'.unpack-'));
  try {
    for (const [name,source] of files) {
      const target=path.join(temp,name);
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.copyFileSync(source,target,fs.constants.COPYFILE_FICLONE | fs.constants.COPYFILE_EXCL);
      checkRecords(temp,name);
    }
    verifyPhone(temp,path.join(temp,'mobile'),phoneSource);
    check(!stat(pub),'The public directory appeared during installation');
    fs.renameSync(temp,pub);
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
} else {
  const seen=new Set();
  for (const ent of fs.readdirSync(pub,{recursive:true,withFileTypes:true})) {
    const name=path.relative(pub,path.join(ent.parentPath,ent.name)).split(path.sep).join('/');
    if (ent.isDirectory()) continue;
    check(ent.isFile() && files.has(name),'Unexpected file in public/: '+name+'. Move public/ aside and rerun npm run assets.');
    seen.add(name);
    if (args.verify || name==='mobile/world/city.json') {
      check(hash(fs.readFileSync(files.get(name)))===hash(fs.readFileSync(path.join(pub,name))),
        'Changed file: '+name+'. Preserve your edits or move public/ aside and rerun npm run assets.');
    }
  }
  check(seen.size===files.size,'Different map or incomplete public/. Move it aside before reinstalling.');
  if (args.verify) verifyPhone(pub,path.join(pub,'mobile'),phoneSource);
}
console.log((args.verify?'Verified ':'Using ')+files.size+' runtime files with '+selected+'.');
