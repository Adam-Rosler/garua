// GBIN container loader (docs/ARCHITECTURE.md §4)
import { unsort } from './unsort.mjs';
import { groupOf, numberOf } from './groups.mjs';
const CT: Record<string, any> = { f32: Float32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, i32: Int32Array, u32: Uint32Array, f16: Uint16Array };
export interface GBin { meta: any; arr: Record<string, any>; bytes: number }
export function parseGBin(buf: ArrayBuffer): GBin {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x4e494247) throw new Error('not a GBIN file');
  const jl = dv.getUint32(8, true); const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 16, jl))); const base = 16 + jl; const arr: any = {};
  for (const k in j.arrays) { const d = j.arrays[k]; arr[k] = new CT[d.t](buf, base + d.o, d.n); }
  return { meta: j.meta, arr, bytes: buf.byteLength };
}
/** the container as it was built, whatever the way it travelled */
export async function maybeGunzip(b: ArrayBuffer): Promise<ArrayBuffer> { return unsort(await gunzip(b)) as ArrayBuffer; }
async function gunzip(b: ArrayBuffer): Promise<ArrayBuffer> {
  const u = new Uint8Array(b, 0, Math.min(2, b.byteLength)); if (u[0] !== 0x1f || u[1] !== 0x8b) return b;
  // Older mobile WebKit has WebGL 2 but no native compression streams.
  if (typeof DecompressionStream !== 'function') {
    const { gunzipSync } = await import('fflate');
    return gunzipSync(new Uint8Array(b)).buffer as ArrayBuffer;
  }
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
let active = 0; const waiting: { pr: number; go: () => void }[] = []; const MAX = 24;
async function slot(pr: number) { if (active < MAX) { active++; return; } await new Promise<void>(go => { waiting.push({ pr, go }); waiting.sort((a, b) => b.pr - a.pr); }); active++; }
function done() { active--; waiting.shift()?.go(); }
export const baseURL = (globalThis as any).__GARUA_BASE ?? (typeof document !== 'undefined' ? new URL('./', document.baseURI).href : '');
declare const __GARUA_V__: string | undefined;
declare const __GARUA_MOBILE_V__: string | undefined;
declare const __GARUA_GROUPS__: Record<string, string> | undefined;
/** release builds carry a version of the data (tools/pack/release.mjs), so that the browser may keep every file for good */
const VER = typeof __GARUA_V__ === 'string' && __GARUA_V__ ? '?v=' + __GARUA_V__ : '';
const MOBILE_VER = typeof __GARUA_MOBILE_V__ === 'string' && __GARUA_MOBILE_V__ ? '?m=' + __GARUA_MOBILE_V__ : VER;
export const versionedAssets = Boolean(VER);
/** Public builds number every folder by itself (tools/pack/versions.mjs), so that a release leaves alone what players already have. What is not in the table goes by the number of the whole release. */
const NUMBERS = VER && typeof __GARUA_GROUPS__ === 'object' ? numberOf(__GARUA_GROUPS__) : null;
function version(rel: string) { const touch = rel.startsWith('mobile/'), n = NUMBERS?.get(groupOf(rel)); return n ? (touch ? '?m=' : '?v=') + n : touch ? MOBILE_VER : VER; }
export function assetURL(p: string) {
  if (/^(https?:|blob:|data:)/.test(p)) return p;
  const rel = p.replace(/^\//, '');
  return baseURL + rel + (/[?]|\/$/.test(p) ? '' : version(rel));
}
// CDN connections can drop while streaming a district. Retry transient
// network / overload failures, never a permanent 4xx or a missing asset.
/** what came over the line through this loader, compressed as it travelled. Workers report theirs (core/jobs.ts) */
export const arrived = { bytes: 0 };
/** the same as it comes in, piece by piece, for a loading bar: a piece that has to be fetched again counts again */
export const incoming = { bytes: 0 };
const count = (n: number) => { arrived.bytes += n; (globalThis as any).__arrived?.(n); };
// An attempt ends when nothing has come for this long, not after a fixed time: with 24 files at once on a slow line a big one
// takes minutes, and giving it up then would throw away everything that had already arrived. Retries wait while the tab is hidden.
const STALL = 30000;
async function body(response: Response, alive: () => void): Promise<ArrayBuffer> {
  // The initial response has its own deadline. Restart the stall timer at the headers.
  alive();
  const reader = response.body?.getReader?.(); if (!reader) return response.arrayBuffer();
  const parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; alive(); parts.push(value); n += value.byteLength; incoming.bytes += value.byteLength; }
  if (parts.length === 1 && parts[0].byteLength === parts[0].buffer.byteLength) return parts[0].buffer as ArrayBuffer;
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.byteLength; } return out.buffer;
}
async function download(url: string, init: RequestInit | undefined, label: string) {
  for (let attempt = 0; ; attempt++) {
    let response: Response | undefined;
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => controller.abort(), response ? STALL : 20000); };
    try {
      alive(); response = await fetch(url, { ...init, signal: controller.signal });
      if (!response.ok) throw new Error(`${response.status} ${label}`);
      const data = await body(response, alive); count(data.byteLength);
      return { data, partial: response.status === 206 };
    } catch (error) {
      const status = response?.status;
      if (attempt >= 4 && controller.signal.aborted) throw new Error('Network timeout loading ' + label, { cause: error });
      // Without any answer the line itself is gone: a tunnel, a lift, a router starting again. Then it goes on for about 45 s in all, and at once when the line is back.
      const line = !status && !controller.signal.aborted;
      if (attempt >= (line ? 8 : 4) || (status && status >= 400 && status < 500 && status !== 408 && status !== 429)) throw error;
      clearTimeout(timer);
      await new Promise<void>(resolve => { const go = () => { clearTimeout(t); globalThis.removeEventListener?.('online', go); resolve(); }, t = setTimeout(go, Math.min(8000, 350 * (attempt + 1) ** 2) + Math.random() * 150); if (line) globalThis.addEventListener?.('online', go); });
      if (typeof document !== 'undefined' && document.hidden) {
        await new Promise<void>(resolve => {
          const wake = () => {
            if (document.hidden) return;
            document.removeEventListener('visibilitychange', wake);
            resolve();
          };
          document.addEventListener('visibilitychange', wake);
        });
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

const early = new Map<string, Promise<ArrayBuffer>>();
/** Files that every start needs set off at once, before the graphics card is ready. The first reader takes the download over; one that fails is simply fetched again. */
export function fetchEarly(paths: string[]) {
  for (const path of paths) {
    if (early.has(path)) continue;
    const p = payload(path, 50, false);
    early.set(path, p); p.catch(() => { if (early.get(path) === p) early.delete(path); });
  }
}
async function payload(path: string, priority: number, preserveGzip: boolean): Promise<ArrayBuffer> {
  if (!preserveGzip) { const p = early.get(path); if (p) { early.delete(path); return p; } }
  // Keep the whole-file URL separate from byte-range requests. Release
  // servers can decompress GBINs in the HTTP stack, saving a large JS copy.
  const url = assetURL(path);
  const whole = !preserveGzip && VER && !/^(https?:|data:|blob:)/.test(path) && /\.(gbin|gmdl)$/.test(path) && /\?v=\w+$/.test(url);
  await slot(priority); const net = (globalThis as any).__net; /* set in workers: this job is only waiting now */ net?.(1);
  try {
    const { data } = await download(whole ? url + '&unpack=1' : url, priority >= 50 ? { priority: 'high' } : undefined, path);
    net?.(-1);
    return preserveGzip ? data : await maybeGunzip(data);
  } catch (e) { net?.(0); throw e; } finally { done(); }
}
/** Puts files into the browser cache in this order, so that whoever needs them later finds them there: the first picture then no longer
 *  waits for one part of the game after the other to ask. Only for versioned builds (cached for good) and browsers that hand a running
 *  download to a second reader instead of starting it again. A file that is missing or fails is simply loaded by its reader. */
export async function warm(paths: string[], lanes = 8) {
  if (!VER || !(navigator as any).userAgentData || (navigator as any).connection?.saveData) return;
  let next = 0; const lane = async () => { while (next < paths.length) { const p = paths[next++], url = assetURL(p); try { await (await fetch(/\.(gbin|gmdl)$/.test(p) ? url + '&unpack=1' : url)).blob(); } catch { /* its reader tries again */ } } };
  await Promise.all(Array.from({ length: lanes }, lane));
}
export function fetchBuf(path: string, priority = 0) { return payload(path, priority, false); }
/** Preserve file compression when storing the public map on disk. */
export function fetchPacked(path: string, priority = 0) { return payload(path, priority, true); }
export const loadGBin = async (p: string, priority = 0) => parseGBin(await fetchBuf(p, priority));
export const loadJSON = async <T = any>(p: string, priority = 0): Promise<T> => JSON.parse(new TextDecoder().decode(await fetchBuf(p, priority)));
export async function tryJSON<T = any>(p: string): Promise<T | null> { try { return await loadJSON<T>(p); } catch { return null; } }
/** Progressive container access: header and first bytes now, further arrays on demand with one HTTP range request each time. Works with servers that ignore ranges (then everything is there at once). */
export interface GBinStream { meta: any; desc: Record<string, { t: string; o: number; n: number }>; /** bytes downloaded so far */ bytes: number; has(k: string): boolean; get(k: string): any; need(keys: string[], priority?: number): Promise<void>; /** drop downloaded data (header stays, need() fetches again) */ free(): void }
const SZ: Record<string, number> = { f32: 4, i8: 1, u8: 1, i16: 2, u16: 2, i32: 4, u32: 4, f16: 2 };
async function fetchRange(path: string, a: number, b: number, pr: number): Promise<{ buf: ArrayBuffer; at: number; all: boolean }> { await slot(pr); try { const { data: buf, partial } = await download(assetURL(path), { headers: { Range: `bytes=${a}-${b}` } }, path); if (partial) return { buf, at: a, all: false }; return { buf: await maybeGunzip(buf), at: 0, all: true }; } finally { done(); } }
type Layout = (header: any, base: number) => { start: number; end: number; suffix: string }[];
export async function openGBin(path: string, first = 65536, priority = 0, prefix?: ArrayBuffer, layout?: Layout): Promise<GBinStream> {
  if (layout && !prefix) prefix = await fetchBuf(path, priority);
  let p = prefix ? { buf: prefix, at: 0, all: false } : await fetchRange(path, 0, first - 1, priority); const head = new DataView(p.buf); if (head.getUint32(0, true) !== 0x4e494247) { if (head.getUint16(0, true) === 0x8b1f) { p = { buf: await fetchBuf(path, priority), at: 0, all: true }; } else throw new Error('not a GBIN file: ' + path); }
  const jl = new DataView(p.buf).getUint32(8, true), base = 16 + jl; if (p.buf.byteLength < base && layout) throw new Error('Incomplete header: ' + path);
  if (p.buf.byteLength < base) p = await fetchRange(path, 0, base + first - 1, priority);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(p.buf, 16, jl))), desc = j.arrays as GBinStream['desc']; let seg = [{ at: 0, buf: p.buf }]; const end = (k: string) => base + desc[k].o + desc[k].n * SZ[desc[k].t], find = (k: string) => seg.find(s => s.at <= base + desc[k].o && s.at + s.buf.byteLength >= end(k));
  const parts = layout?.(j, base);
  if (parts && parts[0].end !== p.buf.byteLength) throw new Error('Incomplete texture preview: ' + path);
  const S: GBinStream = { meta: j.meta, desc, bytes: p.buf.byteLength, has: k => !!desc[k] && !!find(k), get: k => { const d = desc[k], s = d && find(k); if (!s) return null; const o = base + d.o - s.at; return o % SZ[d.t] ? new CT[d.t](s.buf.slice(o, o + d.n * SZ[d.t])) : new CT[d.t](s.buf, o, d.n); },
    async need(keys, pr = priority) { const miss = keys.filter(k => desc[k] && !find(k)).map(k => [base + desc[k].o, end(k)]).sort((p, q) => p[0] - q[0]); if (!miss.length) return;
      if (parts) {
        const requested = parts.filter(part => miss.some(([a, b]) => part.start <= a && b <= part.end));
        await Promise.all(requested.map(async part => {
          const buf = await fetchBuf(path + part.suffix, pr);
          if (buf.byteLength !== part.end - part.start) throw new Error('Incomplete texture level: ' + path + part.suffix);
          seg.push({ at: part.start, buf });
          S.bytes += buf.byteLength;
        }));
        return;
      }
      const run: number[][] = []; for (const [a, b] of miss) { const l = run[run.length - 1]; if (l && a - l[1] < 40000) l[1] = Math.max(l[1], b); else run.push([a, b]); }
      await Promise.all(run.map(async ([a, b]) => { const r = await fetchRange(path, a, b - 1, pr); seg.push({ at: r.at, buf: r.buf }); S.bytes += r.buf.byteLength; })); }, free() { seg = []; } };
  return S;
}
