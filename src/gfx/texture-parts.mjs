// Shared by the static packer and the renderer. GTEX stores its mip levels
// from coarse to fine, with all maps for a given display resolution together.
// This preserves the original offsets and bytes without relying on HTTP 206.
export function textureParts({ meta, arrays }, base) {
  const parts = [{ start: 0, end: base, suffix: '' }];
  let level = 128;
  for (const [id, d] of Object.entries(arrays).sort(([,a], [,b]) => a.o - b.o)) {
    const [map, mip] = id.split('.');
    const size = Math.max(128, (meta.maps[map].width >> +mip) * (map === 'orm' ? 2 : 1));
    const start = base + d.o;
    if (d.t !== 'u8' || start !== parts.at(-1).end || size < level) throw Error('Unsupported GTEX layout for ' + id);
    if (size > level) {
      level = size;
      parts.push({ start, end: start, suffix: '.' + size + '.mip' });
    }
    parts.at(-1).end = start + d.n;
  }
  return parts;
}
