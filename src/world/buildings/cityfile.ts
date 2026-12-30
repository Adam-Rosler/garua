import { assetURL, fetchBuf, fetchPacked, loadGBin, maybeGunzip, parseGBin, type GBin } from '../../core/gbin';

const path = 'data/city/city.gbin';
const pending = new WeakMap<object, Promise<GBin>>();

// Pages has a 25 MiB per-file limit. Each part is independently compressed.
// Bake tools and local releases continue to use the original single file.
interface CityPart { size: number; hash: string }
declare const __GARUA_CITY_PARTS__: CityPart[];

// The streamed texture set can evict the first 47 MB of city data from the
// browser's HTTP cache before the player even leaves the menu. Retain just
// those compressed slices. One key per slot bounds space across releases.
// A changed or unreadable entry is a miss. Storage is never required to play.
async function mapCache() {
  try {
    if (globalThis.crypto?.subtle) return await globalThis.caches?.open('garua-city-v1');
  } catch { /* browser storage unavailable */ }
}
async function matches(buf: ArrayBuffer, part: CityPart) {
  if (buf.byteLength !== part.size) return false;
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(bytes, v => v.toString(16).padStart(2, '0')).join('') === part.hash;
}
async function getPart(i: number, part: CityPart, cache?: Cache) {
  const name = `data/city/city-${i}.gbin`;
  if (!cache) return fetchBuf(name, 50);
  const key = assetURL(name).split('?', 1)[0];
  try {
    const hit = await cache.match(key);
    if (hit) {
      const buf = await maybeGunzip(await hit.arrayBuffer());
      if (await matches(buf, part)) return buf;
    }
  } catch { /* unreadable, truncated or not a valid gzip stream */ }
  const packed = await fetchPacked(name, 50);
  const buf = await maybeGunzip(packed);
  if (!await matches(buf, part)) throw new Error(`City data changed (part ${i + 1}). Reload the page.`);
  // A quota failure only affects the next visit. Do not delay the first one.
  cache.put(key, new Response(packed)).catch(() => {});
  return buf;
}
/** The far city lies on the server in parts, nearest to the start first (tools/pack/city-parts.mjs): the first one holds the records of all houses */
const parted = () => typeof __GARUA_CITY_PARTS__ !== 'undefined';
export const cityParts = () => parted() ? __GARUA_CITY_PARTS__.length : 1;
let store: ReturnType<typeof mapCache> | null = null;
export async function cityPart(i: number): Promise<GBin> {
  const part = __GARUA_CITY_PARTS__[i], buf = await getPart(i, part, await (store ??= mapCache()));
  if (buf.byteLength !== part.size) throw new Error(`Incomplete city download (part ${i + 1})`);
  return parseGBin(buf);
}
const getCity = () => parted() ? cityPart(0) : loadGBin(path, 50);

/** key of a download that began before there was an engine */
export const EARLY = {};
/** Fetch in parallel with the terrain while the renderer sets up materials. */
export function warmCity(ctx: object) {
  if (pending.has(ctx) || pending.has(EARLY)) return;
  const request = getCity();
  pending.set(ctx, request);
  // A failed speculative transfer must not prevent a retry during init.
  request.catch(() => { if (pending.get(ctx) === request) pending.delete(ctx); });
}

export function takeCity(ctx: object) {
  const key = pending.has(ctx) ? ctx : EARLY, request = pending.get(key);
  pending.delete(key);
  return request ?? getCity();
}
