import { onPages } from '../core/distribution';
import { textureParts } from './texture-parts.mjs';
import { firstPacks, toStreet } from '../core/firstpack';
import { loadGBin, openGBin, versionedAssets, type GBin } from '../core/gbin';

// The grouped previews work for both hosts. Pages serves the higher levels
// as individual compressed assets. Local builds request ranges of one GTEX.
const layout = onPages ? textureParts : undefined;
const groups = new Map<string, Promise<GBin | null>>(), first = new Map<string, Promise<GBin | null>>();
export async function openTexture(path: string, priority = 0) {
  const asset = path.replace(/^\//, '');
  const group = versionedAssets && /^tex\/(world|veg|stream|props_custom|vehicles)\//.exec(asset)?.[1];
  // The street where one begins has its own small packs (tools/pack/first-models.mjs); the whole one comes with the first texture that is not in them.
  if (group && !groups.has(group) && toStreet() && (await firstPacks()).heads?.includes(group)) {
    let near = first.get(group); if (!near) first.set(group, near = loadGBin('tex/init-v1/' + group + '-first.gbin', 50).catch(() => null));
    const part: Uint8Array | undefined = (await near)?.arr[asset]; if (part) return openGBin(path, 65536, priority, part.slice().buffer, layout);
  }
  if (group) {
    let pending = groups.get(group);
    if (!pending) {
      pending = loadGBin('tex/init-v1/' + group + '.gbin', 50).catch(() => null);
      groups.set(group, pending);
    }
    const pack = await pending;
    const part: Uint8Array | undefined = pack?.arr[asset];
    if (part) return openGBin(path, 65536, priority, part.slice().buffer, layout);
  }
  return openGBin(path, 65536, priority, undefined, layout);
}
