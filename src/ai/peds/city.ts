// Compact description of the city for the life model: buildings, shops, street posts, outdoor venues, spots and transit stops.
// Baked by tools/peds/bake.mjs (src/ai/peds/citybuild.ts) from the building, network and prop data → public/data/peds/city.gbin (docs/formats/peds.md).
import type { GBin } from '../../core/gbin';
/** building uses (docs/formats/buildings.md) in the order of City.use */
export const USES = ['house', 'townhouse', 'apartments', 'mixed', 'office', 'hotel', 'retail', 'restaurant', 'bank', 'supermarket', 'mall', 'church', 'school', 'kindergarten', 'university', 'hospital', 'clinic', 'police', 'fire', 'gov', 'embassy', 'museum', 'theatre', 'cinema', 'casino', 'gym', 'parking', 'garage', 'fuel', 'industrial', 'kiosk', 'canopy', 'construction', 'ruin', 'landmark', 'shed'] as const;
export const U = Object.fromEntries(USES.map((u, i) => [u, i])) as Record<typeof USES[number], number>;
/** shop categories; everything from `cart_emoliente` on is a post in the street without a building */
export const SHOPS = ['shop', 'bodega', 'supermarket', 'pharmacy', 'bakery', 'cafe', 'restaurant', 'bar', 'icecream', 'bank', 'clothes', 'books', 'electronics', 'beauty', 'gym', 'health', 'laundry', 'pet', 'hardware', 'office', 'hotel', 'school', 'cinema', 'casino', 'church', 'market', 'garage', 'fuel', 'travel', 'culture',
  'cart_emoliente', 'cart_churros', 'cart_fruit', 'cart_anticucho', 'kiosk_news', 'kiosk_snack', 'cambista', 'shoeshine', 'painter', 'musician', 'sereno', 'sweeper', 'gardener', 'lifeguard', 'surfschool', 'paraglide', 'valet', 'tamalero', 'artisan', 'balloons', 'bikerental', 'trafficcop', 'booth'] as const;
export const C = Object.fromEntries(SHOPS.map((u, i) => [u, i])) as Record<typeof SHOPS[number], number>; export const STREET0 = C.cart_emoliente;
/** outdoor venues */
export const VENUES = ['park', 'plaza', 'malecon', 'beach', 'playground', 'gymout', 'court', 'amphitheatre', 'viewpoint', 'surf', 'parapuerto', 'pier', 'dogpark', 'boulevard', 'churchyard'] as const; export const V = Object.fromEntries(VENUES.map((u, i) => [u, i])) as Record<typeof VENUES[number], number>;
/** places for people inside venues (and along streets) */
export const SPOTS = ['sit', 'stand', 'queue', 'exercise', 'sunbathe', 'surf', 'fish', 'photo', 'dogwalk', 'paraglide', 'cat', 'chess', 'play', 'lawn', 'paint', 'table', 'dance', 'ball', 'step'] as const; export const SP = Object.fromEntries(SPOTS.map((u, i) => [u, i])) as Record<typeof SPOTS[number], number>;
export interface City {
  nB: number; bid: string[]; bx: Float32Array; bz: Float32Array; /** street side of the main entrance (garden gate or door), direction to the street */ dx: Float32Array; dz: Float32Array; da: Float32Array; /** in front of the house door itself */ ex: Float32Array; ez: Float32Array; use: Uint8Array; fl: Uint8Array; ar: Float32Array; sd: Uint32Array; un: Uint16Array; /** wealth 0..255 */ we: Uint8Array; /** floor area that counts for jobs (0 = secondary building of an institution) */ wa: Float32Array; st: Uint16Array; no: Uint16Array; bs: Uint16Array /* nearest stop */; so: Uint32Array /* CSR shops of building */; bname: Record<number, string>;
  nS: number; sb: Uint32Array /* building or NONE */; sc: Uint8Array; sx: Float32Array; sz: Float32Array; sa: Float32Array; s0: Uint8Array; s1: Uint8Array /* half hours, may pass 48 */; sq: Uint8Array /* capacity */; sf: Uint8Array /* closed weekdays, bit 0 Monday */; sl: Int8Array /* storey */; sk: Uint8Array /* how many of those who would like to come find room, 255 = all, 4 values per shop: before 11:00, 16:00, 20:00, later (tools/peds/balance.mjs) */; sname: string[]; ss: Uint16Array /* nearest stop */;
  nV: number; vx: Float32Array; vz: Float32Array; vr: Float32Array; vk: Uint8Array; vc: Uint16Array; vname: string[]; vb: Uint8Array /* like sk */; vo: Uint32Array /* CSR spots */; vs: Uint16Array;
  nP: number; px: Float32Array; pz: Float32Array; pa: Float32Array; pk: Uint8Array; pv: Uint32Array;
  nT: number; tx: Float32Array; tz: Float32Array; tk: Uint8Array /* 0 bus 1 station */; tname: string[];
  streets: string[]; stamp?: string }
export const NONE = 0xffffffff;
const F32 = ['bx', 'bz', 'dx', 'dz', 'da', 'ex', 'ez', 'ar', 'wa', 'sx', 'sz', 'sa', 'vx', 'vz', 'vr', 'px', 'pz', 'pa', 'tx', 'tz']; const U8 = ['use', 'fl', 'we', 'sc', 's0', 's1', 'sq', 'sf', 'sl', 'sk', 'vk', 'vb', 'pk', 'tk']; const U16 = ['un', 'st', 'no', 'bs', 'ss', 'vc', 'vs']; const U32 = ['sd', 'so', 'sb', 'vo', 'pv'];
export const CITY_ARRAYS = [...F32, ...U8, ...U16, ...U32];
export function cityFrom(g: GBin): City { const m = g.meta; return { sk: new Uint8Array(m.nS * 4).fill(255), vb: new Uint8Array(m.nV * 4).fill(255), ...g.arr, nB: m.nB, nS: m.nS, nV: m.nV, nP: m.nP, nT: m.nT, bid: m.bid, sname: m.sname, vname: m.vname, tname: m.tname, streets: m.streets, bname: m.bname ?? {}, stamp: m.stamp } as any; }
export const cityMeta = (c: City) => ({ kind: 'pedcity', version: 1, nB: c.nB, nS: c.nS, nV: c.nV, nP: c.nP, nT: c.nT, bid: c.bid, sname: c.sname, vname: c.vname, tname: c.tname, streets: c.streets, bname: c.bname, stamp: c.stamp });
/** place codes: 4 bits kind, 28 bits index */
export const PK = { bldg: 0, shop: 1, venue: 2, stop: 3 } as const; export const place = (k: number, i: number) => ((k << 28) | i) >>> 0; export const pkind = (c: number) => c >>> 28; export const pidx = (c: number) => c & 0x0fffffff;
export function placeX(c: City, p: number) { const i = p & 0x0fffffff; switch (p >>> 28) { case 0: return c.dx[i]; case 1: return c.sx[i]; case 2: return c.vx[i]; default: return c.tx[i]; } } export function placeZ(c: City, p: number) { const i = p & 0x0fffffff; switch (p >>> 28) { case 0: return c.dz[i]; case 1: return c.sz[i]; case 2: return c.vz[i]; default: return c.tz[i]; } }
export function stopOf(c: City, p: number) { const i = p & 0x0fffffff; switch (p >>> 28) { case 0: return c.bs[i]; case 1: return c.ss[i]; case 2: return c.vs[i]; default: return i; } }
export const isDwelling = (u: number) => u <= U.mixed;
