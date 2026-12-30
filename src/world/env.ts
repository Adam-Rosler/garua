// Time, sky bodies, weather, wind, climate. Service ctx.env. Contract: docs/runtime/gfx-atmos.md
import { DEG, clamp, lerp, sat, smooth, damp, type V3 } from '../core/math'; import { defaultEnv, type EnvState } from '../gfx/renderer'; import { hash01, hash32 } from '../core/rng';
const LAT = -12.121 * DEG, LON = -77.03, SL = Math.sin(LAT), CL = Math.cos(LAT);
// ---------------------------------------------------------------- astronomy (Meeus, truncated; ≤ 0.1° sun, ≤ 0.4° moon)
/** Julian date of a local time in Lima (UTC−5) */
export const julian = (year: number, day: number, tod: number) => { const y = year - 1; return 1721425.5 + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + day - 1 + (tod + 5) / 24; };
/** equatorial unit vector (x to the vernal equinox, z to the north pole) → world axes (x east, y up, z south) at sidereal angle lst */
const toWorld = (ra: number, dec: number, lst: number, out: number[]) => { const H = lst - ra, cd = Math.cos(dec), sd = Math.sin(dec); out[0] = -cd * Math.sin(H); out[1] = sd * SL + cd * Math.cos(H) * CL; out[2] = -(sd * CL - cd * Math.cos(H) * SL); return out; };
const lstOf = (jd: number) => (280.46061837 + 360.98564736629 * (jd - 2451545) + LON) * DEG;
function sunEq(jd: number): [number, number, number] { const n = jd - 2451545, L = (280.46646 + .98564736 * n) * DEG, g = (357.52911 + .98560028 * n) * DEG, l = L + (1.914602 * Math.sin(g) + .019993 * Math.sin(2 * g)) * DEG, e = 23.439 * DEG; return [Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), Math.asin(Math.sin(e) * Math.sin(l)), l]; }
function moonEq(jd: number): [number, number, number] { const T = (jd - 2451545) / 36525, D = (297.8501921 + 445267.1114034 * T) * DEG, M = (357.5291092 + 35999.0502909 * T) * DEG, N = (134.9633964 + 477198.8675055 * T) * DEG, F = (93.272095 + 483202.0175233 * T) * DEG, s = Math.sin;
  const l = (218.3164477 + 481267.88123421 * T + 6.288774 * s(N) + 1.274027 * s(2 * D - N) + .658314 * s(2 * D) + .213618 * s(2 * N) - .185116 * s(M) - .114332 * s(2 * F) + .058793 * s(2 * D - 2 * N) + .057066 * s(2 * D - M - N) + .053322 * s(2 * D + N) + .045758 * s(2 * D - M)) * DEG, b = (5.128122 * s(F) + .280602 * s(N + F) + .277693 * s(N - F) + .173237 * s(2 * D - F) + .055413 * s(2 * D - N + F) + .046271 * s(2 * D - N - F)) * DEG, e = 23.439 * DEG;
  return [Math.atan2(s(l) * Math.cos(e) - Math.tan(b) * s(e), Math.cos(l)), Math.asin(s(b) * Math.cos(e) + Math.cos(b) * s(e) * s(l)), l]; }
/** lift by atmospheric refraction, y = sin(altitude) */
const refract = (o: number[]) => { const h = Math.asin(clamp(o[1], -1, 1)) / DEG; if (h < -1.2) return o; const r = 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG) / 60, a = (h + r) * DEG, k = Math.cos(a) / Math.max(1e-6, Math.hypot(o[0], o[2])); o[0] *= k; o[2] *= k; o[1] = Math.sin(a); return o; };
/** Unit vector to the apparent sun for Miraflores (12.12° S, 77.03° W, UTC−5) in world axes (x east, y up, z south). */
export function sunVector(day: number, tod: number, out: number[] = [0, 0, 0], year = 2026) { const jd = julian(year, day, tod), s = sunEq(jd); return refract(toWorld(s[0], s[1], lstOf(jd), out)); }
/** moon direction, illuminated share, illuminance (lux) above the atmosphere */
export function moonState(day: number, tod: number, out: number[], year = 2026) { const jd = julian(year, day, tod), m = moonEq(jd), s = sunEq(jd); toWorld(m[0], m[1], lstOf(jd), out); const a = Math.asin(clamp(out[1], -1, 1)), p = a - .0166 * Math.cos(a), k = Math.cos(p) / Math.max(1e-6, Math.cos(a)); out[0] *= k; out[2] *= k; out[1] = Math.sin(p); refract(out); const el = Math.acos(clamp(Math.sin(m[1]) * Math.sin(s[1]) + Math.cos(m[1]) * Math.cos(s[1]) * Math.cos(m[0] - s[0]), -1, 1)), ph = (Math.PI - el) / DEG, mag = -12.73 + .026 * ph + 4e-9 * ph ** 4; let age = ((m[2] - s[2]) / DEG) % 360; if (age < 0) age += 360; return { lit: (1 - Math.cos(el)) / 2, lux: 10 ** (-.4 * (mag + 14.18)), age: age / 360 * 29.53 }; }
/** transmittance of the whole atmosphere towards a body at altitude sin(alt), seen from h km (same medium as atmosphere.wgsl) */
export function transmittance(sinAlt: number, mie: number, h0 = .06): [number, number, number] { const RG = 6360, RT = 6460, r0 = RG + h0; if (sinAlt < -.012) return [0, 0, 0]; const mu = Math.max(sinAlt, .0005), L = -r0 * mu + Math.sqrt(r0 * r0 * (mu * mu - 1) + RT * RT); const od = [0, 0, 0], N = 48; for (let i = 0; i < N; i++) { const t = L * ((i + .5) / N) ** 2, dt = L * (((i + 1) / N) ** 2 - (i / N) ** 2); const h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu * t) - RG, r = Math.exp(-h / 8), m = Math.exp(-h / 1.6) * mie, o = Math.max(0, 1 - Math.abs(h - 25) / 15); od[0] += (5.9e-3 * r + .0569 * m + 2.45e-3 * o) * dt; od[1] += (13.5e-3 * r + .0625 * m + 1.88e-3 * o) * dt; od[2] += (32e-3 * r + .0725 * m + .28e-3 * o) * dt; } const k = sat((sinAlt + .012) / .016); return [Math.exp(-od[0]) * k, Math.exp(-od[1]) * k, Math.exp(-od[2]) * k]; }

// ---------------------------------------------------------------- weather
export interface Weather { /** low cloud cover 0..1, ≥ 1 = closed deck */ cloud: number; /** aerosol, optical depth .10 per unit */ mie: number; /** haze extinction at sea level (1/m) */ fog: number; /** 1/scale height of the haze */ falloff: number; rain: number; wet: number; puddles: number; wind: number; sun: number; /** cloud base, thickness (m), optical density, cells (0 smooth stratus … 1 cellular/cumulus) */ base: number; thick: number; dens: number; cell: number; /** altocumulus, cirrus 0..1 */ alto: number; cirrus: number; /** drifting fog banks 0..1 and their top (m a.s.l.) */ bank: number; bankTop: number; /** drop diameter mm */ drop: number; warm: number }
const W = (o: Partial<Weather>): Weather => ({ cloud: .2, mie: 1.1, fog: .0001, falloff: .009, rain: 0, wet: 0, puddles: 0, wind: .3, sun: 1, base: 750, thick: 260, dens: 1, cell: .8, alto: .2, cirrus: .35, bank: 0, bankTop: 60, drop: .3, warm: 0, ...o });
export const WEATHERS: Record<string, Weather> = {
  clear: W({ cloud: .04, mie: 3.3, fog: .00005, wind: .32, alto: .10, cirrus: .30, warm: 1 }),
  haze: W({ cloud: .09, mie: 4.8, fog: .00022, falloff: .0085, wind: .22, sun: .97, alto: .24, cirrus: .5, bank: .06, warm: .4 }),
  cloudy: W({ cloud: .58, mie: 2.6, fog: .0001, wind: .45, sun: .98, thick: 330, alto: .5, cirrus: .3 }),
  overcast: W({ cloud: 1.03, mie: 1.8, fog: .0002, falloff: .0075, wet: .05, wind: .34, sun: .9, base: 520, thick: 280, dens: 1, cell: .7, alto: .3, cirrus: .2, bank: .05, warm: -.6 }),
  garua: W({ cloud: 1.08, mie: 2.5, fog: .0018, falloff: .0060, rain: .18, wet: .84, puddles: .26, wind: .27, sun: .8, base: 330, thick: 330, dens: 1.35, cell: .45, alto: 0, cirrus: 0, bank: .48, bankTop: 105, drop: .20, warm: -1.2 }),
  fog: W({ cloud: 1.04, mie: 2.6, fog: .0046, falloff: .0085, rain: .05, wet: .5, puddles: .06, wind: .12, sun: .85, base: 240, thick: 240, dens: .8, cell: .3, alto: 0, cirrus: 0, bank: 1, bankTop: 85, drop: .15, warm: -1 }),
  storm: W({ cloud: 1.12, mie: 2, fog: .0007, falloff: .005, rain: 1, wet: 1, puddles: .8, wind: .85, sun: .7, base: 420, thick: 900, dens: 2.2, cell: .8, alto: 0, cirrus: 0, bank: .1, drop: 1.6, warm: -.8 }) };
export const WEATHER_NAMES: Record<string, { es: string; en: string }> = { clear: { es: 'Despejado', en: 'Clear' }, haze: { es: 'Bruma marina', en: 'Sea haze' }, cloudy: { es: 'Nubes y sol', en: 'Clouds and sun' }, overcast: { es: 'Panza de burro', en: 'Overcast' }, garua: { es: 'Garúa', en: 'Garúa drizzle' }, fog: { es: 'Neblina', en: 'Fog' }, storm: { es: 'Lluvia', en: 'Rain' } };
export interface ForecastSlot { /** hours from now */ in: number; day: number; hour: number; weather: string; es: string; en: string; /** °C */ temp: number; /** m/s */ wind: number; /** 0..1 */ rain: number; /** UV index */ uv: number }
/** 3-hour climate table: [summer weight, winter weight] per weather and part of the day */
const CLIMATE: Record<string, [number, number]>[] = [ // 0 night, 1 morning, 2 midday, 3 evening, 4 late
  { clear: [.42, 0], haze: [.28, .02], cloudy: [.12, .06], overcast: [.18, .46], garua: [0, .36], fog: [0, .10] },
  { clear: [.20, 0], haze: [.34, .02], cloudy: [.20, .04], overcast: [.26, .42], garua: [0, .38], fog: [0, .14] },
  { clear: [.68, .06], haze: [.20, .10], cloudy: [.12, .18], overcast: [0, .60], garua: [0, .06] },
  { clear: [.62, .02], haze: [.22, .06], cloudy: [.15, .16], overcast: [.01, .60], garua: [0, .16] },
  { clear: [.46, 0], haze: [.30, .03], cloudy: [.14, .07], overcast: [.10, .52], garua: [0, .32], fog: [0, .06] }];
/** 0 in mid February (summer), 1 in mid August (winter) */
export const winterness = (day: number) => .5 - .5 * Math.cos((day - 45) / 365 * 2 * Math.PI);
const AIR = [1, 1, 1]; const slowly = (i: number, k: number, f: number) => lerp(hash01(i, k, 507), hash01(i + 1, k, 507), f);
/** No two sunny days are alike: factors for the amount of aerosol (.5 crystal clear after a change of air … 1.45 milky), altocumulus and cirrus on this day, `hours` since 1 January 2026. Changes between midnight and six. The range covers the days on which the reference photographs were taken */
export function airOfDay(hours: number, out = AIR) { const d = hours / 24 - .25, i = Math.floor(d), f = smooth(.75, 1, d - i); out[0] = .5 + .95 * slowly(i, 1, f); out[1] = 2 * smooth(.35, .95, slowly(i, 2, f)); out[2] = .25 + 1.4 * slowly(i, 3, f); return out; }
/** natural weather of a 3-hour slot; deterministic per calendar day */
export function climateAt(year: number, day: number, hour: number): string { const slot = Math.floor(hour / 3), part = hour < 6 ? 0 : hour < 9 ? 1 : hour < 15 ? 2 : hour < 21 ? 3 : 4, w = winterness(day), T = CLIMATE[part]; if (w < .12 && part > 1 && hash01(year, day, 77) < .012) return 'storm'; let s = 0; for (const k in T) s += lerp(T[k][0], T[k][1], w); let r = (hash01(year, day, 5) * .65 + hash01(year, day, slot, 9) * .35); r = clamp((r - .5) * 1.28 + .5, 0, .9999) * s; for (const k in T) { r -= lerp(T[k][0], T[k][1], w); if (r <= 0) return k; } return 'clear'; }
export const airTemp = (day: number, hour: number, w: Weather) => { const s = winterness(day), d = Math.cos((hour - 14) / 24 * 2 * Math.PI); return lerp(23.6, 16.6, s) + d * lerp(3.1, 1.3, s) * (w.cloud > .9 ? .55 : 1) + w.warm * .9; };

/** horizontal illuminance (lux rgb) of the cloudless sky without direct sun by sin(altitude), for aerosol amounts mie = 1, 3 and 6; the same model as the sky on the graphics card, check with __garua.measureSky(mie) in ?scene=gfx-atmos */
const SKY: number[][] = [[-.31, .0002309, .0003446, .0006876, .0002761, .0004188, .0008512, .0003191, .0004931, .001031], [-.26, .0004027, .0006024, .001864, .0003717, .0005981, .002035, .0003686, .0006157, .002261], [-.21, .001475, .002232, .01184, .001251, .002052, .01011, .001172, .001994, .01051], [-.17, .02373, .05063, .1367, .02874, .05901, .1385, .02546, .05523, .1419], [-.13, .783, 1.519, 4.189, .8275, 1.655, 4.456, .8683, 1.743, 4.563], [-.1, 4.4, 7.033, 15.01, 3.771, 6.539, 14.46, 3.297, 5.976, 13.5], [-.075, 28.56, 45.08, 95.46, 27.33, 45.93, 97.85, 26.78, 46.23, 98.09], [-.05, 104.7, 144.9, 263.2, 90.69, 137.7, 259.4, 80.88, 129.5, 249.9], [-.025, 296.6, 391.4, 612.1, 252.6, 357.9, 584.5, 220.8, 323.7, 543.4], [0, 667.9, 861.8, 1245, 580.1, 774.7, 1150, 522.5, 693.9, 1033], [.025, 1209, 1477, 1983, 1010, 1264, 1745, 878.1, 1091, 1506], [.05, 1904, 2295, 2962, 1727, 2031, 2623, 1548, 1798, 2281], [.12, 3869, 4780, 6149, 4621, 5011, 5752, 4351, 4591, 5102], [.25, 6617, 8425, 11500, 10550, 11470, 12930, 11890, 12180, 12670], [.5, 9626, 12550, 18190, 19080, 21380, 25270, 26330, 27650, 29570], [.75, 11260, 14910, 22320, 24360, 27860, 34170, 37210, 39990, 44420], [1, 12390, 16590, 25340, 27920, 32330, 40600, 44970, 49050, 55880]];
const skyAt = (s: number, mie: number): number[] => { let i = 1; while (i < SKY.length - 1 && SKY[i][0] < s) i++; const a = SKY[i - 1], b = SKY[i], t = sat((s - a[0]) / (b[0] - a[0])), m = clamp(mie, .7, 7), w0 = (m - 3) * (m - 6) / 10, w1 = (m - 1) * (m - 6) / -6, w2 = (m - 1) * (m - 3) / 15, at = (k: number) => Math.exp(lerp(Math.log(a[k]), Math.log(b[k]), t)); return [1, 2, 3].map(k => Math.max(1e-5, at(k) * w0 + at(k + 3) * w1 + at(k + 6) * w2)); };
/** share of light passing a cloud of optical depth t (two-stream, g = .85) */
export const twoStream = (t: number) => 1 / (1 + .1125 * t);
/** mean optical depth of the low clouds where they stand (= lowTau() in atmo_clouds.wgsl averaged over the deck) */
export const deckTau = (w: Weather) => .028 * w.dens * w.thick;

/** Everything the sky, sea and fog passes need beyond EnvState (kept there for others) */
export interface Atm { sun: number[]; moon: number[]; moonLit: number; moonAge: number; moonLux: number; /** 3×3 row-major equatorial → world */ stars: Float32Array; w: Weather; /** altocumulus and cirrus of this very day */ alto: number; cirrus: number; /** advected distance of low / high clouds (m) */ lowX: number; lowZ: number; highX: number; highZ: number; /** 0..1 share of direct sun that reaches the ground on average */ direct: number; /** closed-deck factor */ oc: number; /** wind at 10 m (m/s) */ U: number; tide: number; swell: number }
/** implemented by the ocean feature */
export interface Sea { /** ahead = seconds from now */ height(x: number, z: number, ahead?: number): number; normal(x: number, z: number, out: number[], ahead?: number): number[]; velocity(x: number, z: number, out: number[]): number[]; depth(x: number, z: number): number; surf(x: number, z: number, out?: any): any; disturb(x: number, z: number, radius: number, amount: number): void; ground(x: number, z: number): number; /** level of a pool, pond or fountain, −1e9 = none */ pool(x: number, z: number): number }

const G2 = (x: number, z: number) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), h = (a: number, b: number) => hash32(a, b) / 4294967296; return lerp(lerp(h(ix, iz), h(ix + 1, iz), u), lerp(h(ix, iz + 1), h(ix + 1, iz + 1), u), v); };
export class Env { state: EnvState = defaultEnv(); year = 2026; /** day of year: 28 January = high summer, sunsets over the bay */ day = 28; tod = 16.6; /** game seconds per real second */ timeScale = 30; paused = false; private w: Weather = { ...WEATHERS.clear }; private target: Weather = WEATHERS.clear; private rate = .02; weather = 'clear'; time = 0; sinAlt = .5; /** wetness lags rain and dries slowly */ private wet = 0; private pud = 0; /** 0 outdoors … 1 deep inside; written by the camera/interiors, read by rain and lens effects */ indoors = 0;
  /** true: the climate scheduler picks the weather. setWeather() switches it off until `hold` hours have passed or auto is set again */ auto = true; private holdUntil = -1; private slot = -1; ctx: any = null; sea: Sea | null = null; atm: Atm = { sun: [0, 1, 0], moon: [0, -1, 0], moonLit: .8, moonAge: 10, moonLux: .2, stars: new Float32Array(9), w: this.w, alto: 0, cirrus: 0, lowX: 0, lowZ: 0, highX: 0, highZ: 0, direct: 1, oc: 0, U: 5, tide: 0, swell: 1.15 }; /** bumps when time or weather jump (caches must refresh) */ jump = 0; /** EV added to the exposure (photo mode, tests) */ expBias = 0; /** false = the same air every day (calibration) */ dayAir = true; /** stops by which the lens is closed beyond what the meter does by itself, smoothed */ private over = 0; private seen = NaN; private free = NaN; /** 0..1 how much the view looks towards a low sun */ private into = 0; private windDir = .358; private liveAt = -1e9; live: { temp: number; at: number } | null = null;
  /** The preference is local to this player. The save still follows the city's clock and weather. */
  private city?: { weather: string; wet: number };
  private liveSky?: string;
  private liveApplied = false;
  private preference() {
    const g = this.ctx?.game, user = this.ctx?.settings?.user;
    if (!g?.started || g.isLoading || g.visiting || g.testing || g.story?.active || g.acts?.active || g.cine?.active) return 'auto';
    const mode = user?.weatherMode;
    return mode === 'garua' || mode === 'clear' ? mode : user?.liveWeather ? 'live' : 'auto';
  }
  /** hours since 1 January of the start year */ get hours() { return ((this.year - 2026) * 365 + this.day - 1) * 24 + this.tod; }
  setTime(h: number) { this.tod = ((h % 24) + 24) % 24; this.jump++; this.apply(); }
  setDate(day: number, year = this.year) { this.day = ((Math.round(day) - 1) % 365 + 365) % 365 + 1; this.year = year; this.jump++; this.slot = -1; this.apply(); }
  /** blend to a weather within `seconds`; holds it for `hold` game hours (default: until env.auto = true) */
  setWeather(name: string, seconds = 40, hold = Infinity) { if (name === 'auto') { this.auto = true; this.slot = -1; return; } const w = WEATHERS[name]; if (!w) { console.warn('[env] unknown weather', name); return; } this.city = undefined; this.auto = false; this.holdUntil = this.hours + hold; this.go(name, seconds); }
  private go(name: string, seconds: number) { const w = WEATHERS[name], ch = name !== this.weather; this.weather = name; this.target = w; this.rate = seconds > 0 ? 3 / seconds : 1e9; if (seconds <= 0) { Object.assign(this.w, w); this.wet = w.wet; this.pud = w.puddles; this.jump++; this.apply(); } if (ch) this.ctx?.events?.emit('weather', { name, seconds, ...WEATHER_NAMES[name] }); }
  /** natural weather for the coming hours (3-hour steps), what the scheduler will do */
  forecast(n = 8): ForecastSlot[] { const out: ForecastSlot[] = [], h0 = this.hours; for (let i = 0; i < n; i++) { const abs = (Math.floor(h0 / 3) + i) * 3, d = Math.floor(abs / 24), day = d % 365 + 1, year = 2026 + Math.floor(d / 365), hour = abs - d * 24; const name = this.city || (i === 0 && !this.auto) ? this.weather : climateAt(year, day, hour), w = WEATHERS[name], s = Math.max(0, sunVector(day, hour + 1.5, [0, 0, 0], year)[1]); out.push({ in: Math.max(0, abs - h0), day, hour, weather: name, ...WEATHER_NAMES[name], temp: Math.round(airTemp(day, hour + 1.5, w) * 10) / 10, wind: Math.round(this.breeze(w.wind, hour + 1.5) * 10) / 10, rain: w.rain, uv: Math.round(13 * s ** 1.35 * (w.cloud > .95 ? .45 : 1 - .3 * w.cloud)) }); } return out; }
  /** °C at street level now */ get temperature() { return airTemp(this.day, this.tod, this.w); } /** °C of the sea (Humboldt current) */ get seaTemperature() { return lerp(20.5, 15.8, winterness(this.day - 12)); } get humidity() { return clamp(.72 + .22 * this.atm.oc + .1 * this.w.rain - .06 * Math.max(0, this.sinAlt), .5, 1); }
  /** sea breeze: strongest in the afternoon, faint before dawn. m/s at 10 m */ private breeze(k: number, h: number) { return (1.2 + 11 * k) * (.72 + .34 * Math.cos((h - 15.5) / 24 * 2 * Math.PI)); }
  /** gust factor (≈ .55 … 1.6, mean 1) travelling with the wind */
  gust(x: number, z: number, t = this.time) { const s = this.state.wind, U = this.atm.U, px = x - s[0] * U * t, pz = z - s[1] * U * t; return .55 + .62 * G2(px * .011, pz * .011) + .43 * G2(px * .037 + 9.1, pz * .037 + 3.7); }
  /** wind velocity (m/s) at a world point incl. gusts, height profile and the lift over the cliff */
  windAt(p: ArrayLike<number>, out: number[] = [0, 0, 0]) { const g = this.sea ? this.sea.ground(p[0], p[2]) : 0, h = Math.max(1, p[1] - g), k = this.atm.U * this.gust(p[0], p[2]) * clamp((h / 10) ** .16, .6, 1.7) * (g > 20 ? lerp(.55, 1, sat((h - 3) / 25)) : 1), d = this.state.wind; out[0] = d[0] * k; out[1] = 0; out[2] = d[1] * k; if (this.sea) { const e = 26, sx = (this.sea.ground(p[0] + e, p[2]) - this.sea.ground(p[0] - e, p[2])) / (2 * e), sz = (this.sea.ground(p[0], p[2] + e) - this.sea.ground(p[0], p[2] - e)) / (2 * e), sl = clamp(d[0] * sx + d[1] * sz, -.4, 1.1); out[1] = k * sl * .62 * Math.exp(-Math.max(0, p[1] - g) / 55); } return out; }
  /** reading of the exposure meter: mean log2 luminance (nits) of the picture; log2 of the exposure it asked for and `closed` of that frame. fresh = first readings after a cut, they count at once */
  sawPicture(ev: number, fresh: boolean, asked = NaN, ours = 0) { if (!isFinite(ev)) return; this.seen = ev; this.free = asked + ours; if (fresh) this.over = this.stopDown(); }
  /** our own part of the exposure (stops, positive = darker), contained in state.expComp */ get closed() { return this.over * (1 - this.state.night); }
  /** The meter keeps streets near the exposure that the daylight asks for and never closes much below it. Sea, sky, beach and a low sun need a photographer: fitted to 14 photographs with known place, hour and direction. By day the bay is taken like a sunny street;
   *  towards the evening the exposure follows what is in the picture (`x` = mean luminance in stops over a grey card on level ground), with the sun in the picture a little darker still. `free` tells what meter and film would do without us, so the result does not depend on their constants */
  private stopDown() { const s = this.state, day = (s.moon ? 0 : s.sunLux[1] * (.35 + .5 * Math.max(0, s.sunDir[1]))) + s.skyLux[1] * .8; if (!isFinite(this.seen) || s.moon || day <= 0) return 0; const card = Math.log2(.18 / Math.PI * day), x = this.seen - card; if (day <= 60) return .5 * smooth(-.15, .35, x) * (1 - sat(this.indoors)); /* dusk: the meter is free, the photographer keeps it dusky */ const a = this.sinAlt, alone = isFinite(this.free) ? this.free + card - Math.log2(.30) : -.41, glow = sat((-.41 - alone) / 1.4), aim = -.5 - .5 * smooth(0, -.06, a) + .5 * smooth(-.02, .10, a) + .75 * smooth(.10, .50, a) - lerp(.4, .8, smooth(.10, .35, a)) * glow, want = Math.max(-3.9, Math.min(-.15, aim - x));
    return lerp(clamp((alone - want) * smooth(-.15, .35, x) + .6 * this.into * glow, -.3 * (1 - glow), 3.2), clamp(x + .13, 0, 1) * .8, this.atm.oc) * (1 - sat(this.indoors)); }
  // ---- sea (needs the ocean feature; harmless without it)
  /** height of the sea surface (m a.s.l.) with waves, surf and run-up, `ahead` seconds from now; −1e9 where the ground is above the reach of the sea */
  waterY(x: number, z: number, ahead = 0) { const s = this.sea; if (!s) return -1e9; if (s.ground(x, z) > 3.2) return s.pool(x, z); return s.height(x, z, ahead); }
  waterNormal(x: number, z: number, out: number[] = [0, 1, 0], ahead = 0) { if (!this.sea || this.sea.ground(x, z) > 3.2) { out[0] = out[2] = 0; out[1] = 1; return out; } return this.sea.normal(x, z, out, ahead); }
  /** velocity of the water at the surface (orbital motion, bores), m/s */ waterVel(x: number, z: number, out: number[] = [0, 0, 0]) { if (!this.sea || this.sea.ground(x, z) > 3.2) { out[0] = out[1] = out[2] = 0; return out; } return this.sea.velocity(x, z, out); }
  inWater(p: ArrayLike<number>) { return p[1] < this.waterY(p[0], p[2]); } /** still-water depth, negative on land */ waterDepth(x: number, z: number) { return this.sea ? this.sea.depth(x, z) : -1e9; }
  /** surf state for surfing, audio, spray: see docs */ surf(x: number, z: number, out?: any) { return this.sea?.surf(x, z, out) ?? null; } /** ripples and foam where something moves through the water */ disturb(p: ArrayLike<number>, radius = .5, amount = 1) { this.sea?.disturb(p[0], p[2], radius, amount); }
  /** clear-sky illuminance (lux rgb) for the present sun altitude */ clearSky() { const k = skyAt(this.sinAlt, this.state.mie), n = this.state.night; return [k[0] + n * .0015, k[1] + n * .002, k[2] + n * .003]; }
  save() {
    return { year: this.year, day: this.day, tod: this.tod, weather: this.city?.weather ?? this.weather, auto: this.auto,
      wet: this.city?.wet ?? this.wet, time: this.time, ...(!this.auto && Number.isFinite(this.holdUntil) ? { holdUntil: this.holdUntil } : {}) };
  }
  load(d: any) {
    if (!d) return;
    this.city = undefined;
    this.liveApplied = false;
    this.year = d.year ?? this.year; this.day = d.day ?? this.day; this.tod = d.tod ?? this.tod; this.time = d.time ?? this.time;
    if (WEATHERS[d.weather]) this.go(d.weather, 0);
    this.auto = d.auto ?? true;
    // Older saves omitted the expiry. Never inherit the title camera's infinite hold.
    this.holdUntil = Number.isFinite(d.holdUntil) ? d.holdUntil : this.hours + 3;
    this.wet = d.wet ?? this.wet; this.slot = -1; this.jump++; this.apply();
  }
  private schedule(dt: number) {
    const mode = this.preference(), manual = mode === 'garua' || mode === 'clear';
    if (manual && !this.city) this.city = { weather: this.weather, wet: this.wet };
    if (!this.auto && this.hours > this.holdUntil) { this.auto = true; this.slot = -1; }
    const slot = Math.floor(this.hours / 3);
    if (this.auto && slot !== this.slot) {
      const first = this.slot < 0;
      this.slot = slot;
      const n = climateAt(this.year, this.day, Math.floor(this.tod / 3) * 3);
      if (this.city) this.city.weather = n;
      else if (n !== this.weather) this.go(n, first ? 25 : clamp(3600 / Math.max(1, this.timeScale), 30, 240));
    }
    if (this.city) {
      const sky = manual ? mode : this.city.weather;
      const w = WEATHERS[this.city.weather];
      this.city.wet = this.streetWet(this.city.wet, w, dt);
      if (!manual) this.city = undefined;
      if (sky !== this.weather) this.go(sky, 4);
    }
    // Only consume the network response on an eligible gameplay frame. A slow
    // request that finishes in a cinematic cannot overrule its scripted sky.
    if (mode === 'live') {
      this.pullLive();
      if (this.liveSky && !this.liveApplied) { this.liveApplied = true; this.setWeather(this.liveSky, 60, 1); }
    } else this.liveApplied = false;
  }
  private streetWet(current: number, w: Weather, dt: number) {
    return damp(current, w.wet, w.wet > current ? .05 + .25 * w.rain : .006 + .012 * Math.max(0, this.sinAlt) * (1 - this.atm.oc), dt * clamp(this.timeScale / 30, .2, 8));
  }
  update(dt: number) { this.time += dt; if (!this.paused) { this.tod += dt * this.timeScale / 3600; while (this.tod >= 24) { this.tod -= 24; if (++this.day > 365) { this.day = 1; this.year++; } } }
    if (!this.paused && dt > 0) this.schedule(dt);
    const w = this.w as any, T = this.target as any, k = 1 - Math.exp(-this.rate * dt); for (const n in w) w[n] += (T[n] - w[n]) * k; this.wet = this.streetWet(this.wet, w, dt); this.pud = damp(this.pud, w.puddles, w.puddles > this.pud ? .03 : .005, dt * clamp(this.timeScale / 30, .2, 8));
    // clouds drift with the wind aloft; time-lapse speeds them up a little so that they do not look frozen
    const A = this.atm, a = dt * (this.paused ? 1 : 1 + .12 * Math.min(this.timeScale, 120)), U = 2.5 + A.U * .9, s = this.state.wind; A.lowX += s[0] * U * a; A.lowZ += s[1] * U * a; A.highX += 11 * a; A.highZ += 4.5 * a; { const o = this.stopDown(); this.over = damp(this.over, o, o > this.over ? 2.5 : 1.4, dt); } this.apply(); }
  /** real current weather of Lima (Open-Meteo, CC-BY 4.0; fixed city coordinates, nothing about the player is sent) */
  private pullLive() { const now = performance.now(); if (now - this.liveAt < 9e5) return; this.liveAt = now; this.liveSky = undefined; fetch('https://api.open-meteo.com/v1/forecast?latitude=-12.12&longitude=-77.03&current=temperature_2m,weather_code,cloud_cover,visibility&timezone=America%2FLima').then(r => r.json()).then(j => { const c = j.current, k = c.weather_code, n = k >= 61 && k < 70 || k >= 80 ? 'storm' : k >= 50 && k < 60 ? 'garua' : k >= 45 && k < 50 || c.visibility < 1500 ? 'fog' : c.cloud_cover > 88 ? 'overcast' : c.cloud_cover > 45 ? 'cloudy' : c.visibility < 9000 ? 'haze' : 'clear'; if (now !== this.liveAt) return; this.live = { temp: c.temperature_2m, at: now }; this.liveSky = n; this.liveApplied = false; }).catch(() => { }); }
  apply() { const s = this.state, w = this.w, A = this.atm, jd = julian(this.year, this.day, this.tod), lst = lstOf(jd), sun = sunVector(this.day, this.tod, A.sun, this.year), a = sun[1]; this.sinAlt = a; s.time = this.time; s.tod = this.tod; const night = smooth(-.07, -.24, a); s.night = night; const oc = smooth(.8, 1.0, w.cloud); A.oc = oc; airOfDay(this.hours); if (!this.dayAir) AIR.fill(1); const mie = s.mie = w.mie * lerp(AIR[0] * (this.dayAir ? lerp(.86, 1.12, winterness(this.day)) : 1), 1, oc) /* dated photographs: 1.6 … 2.2 on clear summer days, 3 … 4 in winter */; A.alto = w.alto * AIR[1]; A.cirrus = w.cirrus * AIR[2]; s.lamps = Math.max(smooth(.045, -.03, a), oc * w.fog > .001 ? smooth(.14, .05, a) : 0);
    const m = moonState(this.day, this.tod, A.moon, this.year); A.moonLit = m.lit; A.moonAge = m.age; A.moonLux = m.lux; { const c = Math.cos(lst), n = Math.sin(lst), S = A.stars; S[0] = -n; S[1] = c; S[2] = 0; S[3] = c * CL; S[4] = n * CL; S[5] = SL; S[6] = c * SL; S[7] = n * SL; S[8] = -CL; }
    // the one shadow-casting light: sun, or the moon once twilight is over
    const tau = deckTau(w), Tc = twoStream(tau), moon = a < -.2, L = moon ? A.moon : sun; s.moon = moon; if (moon && L[1] < .02) { const h = Math.hypot(L[0], L[2]) || 1; s.sunDir = [L[0] / h * .995, .1, L[2] / h * .995]; } else s.sunDir = [L[0], L[1], L[2]]; const T = transmittance(L[1], mie), up = Math.max(0, L[1]); const E = moon ? m.lux * smooth(-.2, -.26, a) : 125000 * w.sun; A.direct = 1 - oc; const raw = [T[0] * E, T[1] * E, T[2] * E]; s.sunLux = [raw[0] * (1 - oc) * (moon ? .86 : 1), raw[1] * (1 - oc), raw[2] * (1 - oc) * (moon ? 1.32 : 1)]; /* silver moon, twin of MOONC in atmosphere.wgsl */ s.sunRadius = .00465;
    // sky light: clear sky, haze whitening, light through the cloud deck, city glow
    const k = skyAt(a, mie), glow = lerp(.045 + .040 * Math.min(mie, 5), 1.25, oc) * s.lamps * night; const cov = Math.min(1, w.cloud), part = cov * (1 - oc) * .55; /* on top of the deck, 300–900 m up, the sun is stronger; thin decks let some light straight through; the ground sends 7 % back up and down again */ const R2 = oc > 0 ? transmittance(L[1], mie, (w.base + .6 * w.thick) / 1000) : T, thru = .75 * Math.exp(-.24 * tau / Math.max(up, .25)); const D = [0, 1, 2].map(i => k[i] + R2[i] * E * up), dl = .2126 * D[0] + .7152 * D[1] + .0722 * D[2]; s.skyLux = [0, 1, 2].map(i => { const top = k[i] * .9 + raw[i] * up; return lerp(k[i] * (1 - part * .5) + part * top * Tc, lerp(D[i], dl * [.975, 1, 1.05][i], .8) * Tc * 1.07 + R2[i] * E * up * thru, oc) + glow * s.lampCol[i] + night * .0025; }); s.skyGlow = s.lamps * lerp(1, 3, oc) * (1 + Math.min(2, w.fog * 900)); const sunIn = up * .035 + .012; s.interior = [0, 1, 2].map(i => s.skyLux[i] * .17 + (moon ? 0 : s.sunLux[i] * sunIn)); s.lampLux = 240; s.lampCol = [1, .80, .56];
    s.fogDensity = w.fog; s.fogFalloff = w.falloff; s.fogG = lerp(.72, .5, oc); s.cloud = w.cloud; s.rain = w.rain; s.wet = this.wet; s.puddles = this.pud * sat(this.wet * 1.3); const wd = this.windDir + .22 * Math.sin(this.hours * .7) + .1 * Math.sin(this.time * .013); s.wind = [Math.sin(wd), -Math.cos(wd)]; A.U = this.breeze(w.wind, this.tod); s.windK = clamp((A.U - 1.2) / 11, .03, 1); const h = this.hours; A.tide = .24 * Math.cos(h / 12.4206 * 2 * Math.PI) + .09 * Math.cos(h / 23.93 * 2 * Math.PI + 1.1); A.swell = lerp(1.30, 1.85, winterness(this.day)) * (1 + .22 * Math.sin(h / 97 * 2 * Math.PI));
    const f = this.ctx?.view?.fwd; this.into = f ? smooth(.15, .92, f[0] * sun[0] + f[1] * sun[1] + f[2] * sun[2]) * smooth(.46, .12, a) * smooth(-.14, -.02, a) * (1 - oc) : 0; const dim = oc * (1 - night), gl = s.lamps * night, P = this.ctx?.view?.pos, /* with the back to the lamps, eyes on the open sea, hardly any stray light falls into the lens */ veil = gl * (f && P ? 1 - .72 * smooth(.1, -.7, f[0] * .74 - f[2] * .67) * smooth(260, 60, (P[0] + 700) * .74 - (P[2] - 1030) * .67) : 1);
    /* exposure, contrast and saturation are fitted so that street views have the same distribution of tones as 40 photographs of the same streets (tools/qa/tone.py); under a closed deck the sky stays below white and keeps its structure; at night the lens veils the deepest black a little. FROZEN: film curve, local exposure and exposure in gfx/passes/post.ts (gfx-light) are fitted on top of these numbers */
    s.expComp = lerp(lerp(.35, .15, oc), -.6, night) - this.closed + this.expBias; s.grade = { sat: lerp(1.02, 1.05, night), contrast: lerp(lerp(1.8, 1.62, oc), 1.6, night), temp: lerp(0, -.38, gl) - dim * .10, lift: [.046 * veil, .035 * veil, .025 * veil], gain: [1 - .05 * dim, 1 - .042 * dim, 1 - .03 * dim] }; } }
