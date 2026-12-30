export type Tier = 'low' | 'medium' | 'high' | 'ultra';
/** What the player and Auto choose from. `rescue` is `low` for every system that only knows tiers, with `Quality.rescue` set and much smaller budgets. */
export type Mode = 'rescue' | Tier;
export interface Quality { tier: Tier; /** below Performance: 30 FPS on weak machines. Fewer passes, some of them not in every frame */ rescue: boolean; /** scale of the distances at which models get simpler and small things vanish (renderer) */ detail: number; renderScale: number; dynamicRes: boolean; targetFps: number; shadowRes: number; cascades: number; shadowDist: number; /** local lights with their own shadow map */ shadowLights: number; texDrop: number; /** texture layers per size class 2048, 1024, 512, 256, 128 px */ texLayers: number[]; /** texels wanted per output pixel */ texBias: number; ao: number; ssr: boolean; ssgi: boolean; volumetrics: number; clouds: number; bloom: boolean; dof: boolean; motionBlur: number; nearDist: number; midDist: number; vegDist: number; grassDensity: number; pedMax: number; carMax: number; maxLights: number; particles: number; debris: number; aniso: number }
export const ORDER: Tier[] = ['low', 'medium', 'high', 'ultra'];
export const isTier = (v: unknown): v is Tier => ORDER.includes(v as Tier);
export const MODES: Mode[] = ['rescue', ...ORDER];
export const isMode = (v: unknown): v is Mode => MODES.includes(v as Mode);
export const modeOf = (q: Pick<Quality, 'tier' | 'rescue'>): Mode => q.rescue ? 'rescue' : q.tier;

export type TextureDetail = 'compact' | 'high' | 'ultra';
// Texture memory is allocated once. Never change its density or filtering when
// lowering the lighting, draw distance, crowds or internal rendering resolution.
const TEXTURES = {
  compact: { texDrop: 1, texLayers: [0, 36, 100, 200, 2048], texBias: .9, aniso: 16 },
  high: { texDrop: 0, texLayers: [8, 110, 200, 320, 2048], texBias: .9, aniso: 16 },
  ultra: { texDrop: 0, texLayers: [14, 170, 280, 420, 2048], texBias: 1, aniso: 16 }
};
export const TIERS: Record<Tier, Quality> = {
  low: { tier: 'low', rescue: false, detail: 1, renderScale: .65, dynamicRes: true, targetFps: 60, shadowRes: 1024, cascades: 3, shadowDist: 180, shadowLights: 6, ...TEXTURES.high, ao: 1, ssr: false, ssgi: false, volumetrics: 0, clouds: 1, bloom: true, dof: false, motionBlur: 0, nearDist: 70, midDist: 320, vegDist: 220, grassDensity: .3, pedMax: 30, carMax: 26, maxLights: 160, particles: .4, debris: 120 },
  medium: { tier: 'medium', rescue: false, detail: 1, renderScale: .7, dynamicRes: true, targetFps: 60, shadowRes: 1536, cascades: 4, shadowDist: 300, shadowLights: 12, ...TEXTURES.high, ao: 1, ssr: true, ssgi: false, volumetrics: 1, clouds: 1, bloom: true, dof: true, motionBlur: .5, nearDist: 95, midDist: 480, vegDist: 320, grassDensity: .6, pedMax: 55, carMax: 40, maxLights: 320, particles: .7, debris: 220 },
  high: { tier: 'high', rescue: false, detail: 1, renderScale: .72, dynamicRes: true, targetFps: 60, shadowRes: 2048, cascades: 4, shadowDist: 450, shadowLights: 16, ...TEXTURES.high, ao: 2, ssr: true, ssgi: true, volumetrics: 2, clouds: 2, bloom: true, dof: true, motionBlur: .6, nearDist: 130, midDist: 700, vegDist: 450, grassDensity: 1, pedMax: 90, carMax: 60, maxLights: 640, particles: 1, debris: 400 },
  ultra: { tier: 'ultra', rescue: false, detail: 1, renderScale: .85, dynamicRes: true, targetFps: 60, shadowRes: 3072, cascades: 4, shadowDist: 650, shadowLights: 32, ...TEXTURES.ultra, ao: 3, ssr: true, ssgi: true, volumetrics: 3, clouds: 3, bloom: true, dof: true, motionBlur: .7, nearDist: 170, midDist: 950, vegDist: 650, grassDensity: 1.5, pedMax: 130, carMax: 80, maxLights: 1024, particles: 1.4, debris: 700 } };
/** Textures and their filtering stay those of the other modes: signs, walls and faces remain sharp. */
export const RESCUE: Quality = {
  ...TIERS.low, rescue: true, detail: .62, renderScale: .5, targetFps: 30,
  shadowRes: 1024, shadowDist: 90, shadowLights: 2, ao: 0, maxLights: 72,
  nearDist: 55, midDist: 240, vegDist: 150, grassDensity: .2, pedMax: 14, carMax: 14, particles: .25, debris: 60
};
export const preset = (mode: Mode): Quality => mode === 'rescue' ? RESCUE : TIERS[mode];

function quality(mode: Mode, detail: TextureDetail): Quality {
  const textures = TEXTURES[detail];
  return { ...preset(mode), ...textures, texLayers: textures.texLayers.slice() };
}

export const TARGETS = [30, 45, 60, 75, 90, 120, 144];
/** Only the values the player can adjust survive a version change. */
function overrides(over: any): Partial<Quality> {
  const result: Partial<Quality> = {};
  if (!over) return result;
  for (const key of ['dynamicRes', 'dof'] as const) if (typeof over[key] === 'boolean') result[key] = over[key];
  for (const [key, lo, hi] of [['renderScale', .4, 1], ['motionBlur', 0, 1], ['pedMax', 10, 150], ['carMax', 10, 100]] as const) {
    if (Number.isFinite(over[key])) result[key] = Math.max(lo, Math.min(hi, over[key]));
  }
  if (TARGETS.includes(over.targetFps)) result.targetFps = over.targetFps;
  return result;
}

function urlLang(): 'es' | 'en' | null {
  try {
    const v = new URLSearchParams(globalThis.location?.search ?? '').get('lang');
    return v === 'es' || v === 'en' ? v : null;
  } catch { return null; }
}

export class Settings {
  readonly q: Quality;
  custom: Partial<Quality> = {};
  /** A manual mode, including a player override of a single graphics control. */
  stored: boolean;
  texture0: TextureDetail;
  private defaultTexture: boolean;
  user = {
    mouse: 1, invertY: false, fov: 62, master: .9, music: .6, sfx: 1, voice: 1, subtitles: true,
    lang: (/^es|^qu|^ay|^gn/i.test(globalThis.navigator?.language ?? 'es') ? 'es' : 'en') as 'es' | 'en',
    hud: true, gore: true, liveWeather: false, textures: 'high' as TextureDetail, showFps: false, potholes: false
  };
  constructor(tier?: Mode) {
    let s: any;
    try { s = JSON.parse(localStorage.getItem('garua.settings') ?? 'null'); } catch { }
    Object.assign(this.user, s?.user ?? {});
    this.user.potholes = this.user.potholes === true;
    const ql = urlLang();
    if (ql) this.user.lang = ql;
    const forced = isMode(tier), saved = isMode(s?.tier);
    this.stored = forced || saved;
    const t = forced ? tier : saved ? s.tier : 'high';
    this.defaultTexture = typeof s?.user?.textures !== 'string' || !Object.hasOwn(TEXTURES, s.user.textures);
    if (this.defaultTexture) this.user.textures = (globalThis.navigator as any)?.deviceMemory <= 4 ? 'compact' : t === 'ultra' ? 'ultra' : 'high';
    this.texture0 = this.user.textures;
    this.q = quality(t, this.texture0);
    if (saved && !forced) { this.custom = overrides(s.over); Object.assign(this.q, this.custom); }
  }
  /** Auto changes are transient. Keep the shared object held by the renderer. */
  auto(t: Mode, boot = false) {
    if (boot && this.defaultTexture && t === 'ultra' && this.texture0 === 'high') this.user.textures = this.texture0 = 'ultra';
    Object.assign(this.q, quality(t, this.texture0));
    this.stored = false;
    this.custom = {};
  }
  setTier(t: Mode) {
    Object.assign(this.q, quality(t, this.texture0));
    this.custom = {};
    this.stored = true;
    this.save();
  }
  edit(change: Partial<Quality>) {
    Object.assign(this.custom, overrides(change));
    Object.assign(this.q, this.custom);
    this.stored = true;
    this.save();
  }
  save() {
    const over = Object.keys(this.custom).length ? this.custom : undefined;
    try { localStorage.setItem('garua.settings', JSON.stringify({ tier: this.stored ? modeOf(this.q) : undefined, over: this.stored ? over : undefined, user: this.user })); } catch { }
  }
}
