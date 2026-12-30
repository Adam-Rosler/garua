import fs from 'node:fs';
import path from 'node:path';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { textureParts } from '../../src/gfx/texture-parts.mjs';

const pack = promisify(gzip), unpack = promisify(gunzip);

// Each request gets its own cacheable file. A busy street should only cost a
// few KB per distant material even on hosts that ignore byte-range requests.
export async function splitTextures(dir) {
  const files = fs.readdirSync(dir, { recursive:true }).filter(f => f.endsWith('.gtex')).sort();
  let next = 0, sets = 0, filesWritten = 0, before = 0, after = 0;
  async function worker() {
    while (next < files.length) {
      const name = files[next++];
      if (name === 'fx/atlas.gtex') continue; // Particle atlas always read in full.
      const f = path.join(dir, name), raw = fs.readFileSync(f);
      const base = 16 + raw.readUInt32LE(8);
      const header = JSON.parse(raw.toString('utf8', 16, base));
      const parts = textureParts(header, base);
      if (parts[0].end > 65536 || parts.at(-1).end !== raw.length) throw Error('GTEX size mismatch in ' + name);
      for (const { start, end, suffix } of parts) {
        const data = raw.subarray(start, end);
        const compressed = await pack(data, { level:6 });
        if (!(await unpack(compressed)).equals(data)) throw Error('Corrupt GTEX part ' + name + suffix);
        fs.writeFileSync(f + suffix, compressed);
        before += data.length;
        after += compressed.length;
        filesWritten++;
      }
      sets++;
    }
  }
  await Promise.all(Array.from({ length:12 }, worker));
  console.log('Texture streaming', { sets, filesWritten, before, after });
}
