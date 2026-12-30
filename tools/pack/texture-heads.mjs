import fs from 'node:fs';
import path from 'node:path';
import { writeGBin } from '../common/gbin.mjs';

// Only group categories where most sets are needed on the opening block.
// Localized packs (indoor props, landmarks and pedestrians) stay on demand.
const groups = ['world', 'veg', 'props_custom', 'vehicles', 'stream'];

export function readTail(src) {
  const fd = fs.openSync(src, 'r');
  try {
    const first = Buffer.alloc(65536);
    const n = fs.readSync(fd, first);
    const base = 16 + first.readUInt32LE(8);
    if (n < base || first.toString('ascii', 0, 4) !== 'GBIN') throw Error('Bad GTEX header ' + src);
    const { meta, arrays } = JSON.parse(first.toString('utf8', 16, base));
    let end = base;
    // Equal or smaller than the permanently resident 128 px texture level.
    // The occlusion/roughness/metallic map is stored at half resolution.
    for (const [id, part] of Object.entries(arrays)) {
      const [map, level] = id.split('.');
      if (!meta.maps[map] || part.t !== 'u8') throw Error('Unexpected map ' + src + ' ' + id);
      if ((meta.maps[map].width >> Number(level)) <= (map === 'orm' ? 64 : 128)) {
        end = Math.max(end, base + part.o + part.n);
      }
    }
    if (end === base || end > n) throw Error('GTEX tail length ' + src + ' ' + end);
    return new Uint8Array(first.buffer, first.byteOffset, end);
  } finally { fs.closeSync(fd); }
}

export function textureHeads(pub, dist) {
  let count = 0, bytes = 0;
  for (const group of groups) {
    const dir = path.join(pub, 'tex', group);
    const files = fs.readdirSync(dir, { recursive:true }).filter(f => f.endsWith('.gtex')).sort();
    const entries = {};
    for (const f of files) {
      entries['tex/' + group + '/' + f.split(path.sep).join('/')] = readTail(path.join(dir,f));
      count++;
    }
    bytes += writeGBin(path.join(dist,'tex/init-v1',group + '.gbin'), { kind:'gtex-heads', group }, entries);
  }
  console.log('Texture previews', count, 'sets in', groups.length, 'packs,', (bytes/1e6).toFixed(1), 'MB before compression');
}
