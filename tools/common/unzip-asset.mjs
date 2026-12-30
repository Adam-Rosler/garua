// Read a trusted game asset, including pre-sort files produced by offline tools.
import { gunzipSync } from 'node:zlib';
import { SORTED, unsort } from '../../src/core/unsort.mjs';

export function unzipAsset(file) {
  const data = gunzipSync(file);
  if (data.length < 16 || data.readUInt32LE(0) !== SORTED) return data;
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  return Buffer.from(unsort(buffer));
}
