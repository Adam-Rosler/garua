// Disguises and loot of the street encounters. Own small meshes, no brands.
// Frame of head pieces: socket 'hat' (top of the skull, +Y up, +Z out of the face).
import type { Ctx } from '../../../core/types';
import type { MeshData, ModelHandle } from '../../../gfx/scene';
import { box, lathe, put, ring, rod } from '../../dressing';

export type WearId = 'bandana' | 'cap' | 'phone' | 'purse' | 'wallet';

/** open sheet of points around the head; both sides are drawn */
function wrap(nu: number, nv: number, mat: number, at: (u: number, v: number) => number[]): MeshData[] {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], front: number[] = [], back: number[] = [];
  const P = (i: number, j: number) => at(Math.max(0, Math.min(1, i / nu)), Math.max(0, Math.min(1, j / nv)));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = P(i, j), a = P(i - 1, j), b = P(i + 1, j), c = P(i, j - 1), d = P(i, j + 1);
    const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    // The axis of the head tells the outside, whichever way the grid runs.
    const out = n[0] * p[0] + n[2] * p[2] < 0 ? -1 : 1;
    pos.push(p[0], p[1], p[2]); nrm.push(n[0] / l * out, n[1] / l * out, n[2] / l * out); uv.push(i / nu, j / nv);
  }
  const tri = (a: number, b: number, c: number) => {
    const A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b * 3, b * 3 + 3), C = pos.slice(c * 3, c * 3 + 3);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ok = n[0] * nrm[a * 3] + n[1] * nrm[a * 3 + 1] + n[2] * nrm[a * 3 + 2] >= 0;
    front.push(a, ok ? b : c, ok ? c : b); back.push(a, ok ? c : b, ok ? b : c);
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; tri(a, a + 1, b); tri(b, a + 1, b + 1); }
  const mesh = (N: number[], idx: number[]): MeshData => ({ pos: new Float32Array(pos), nrm: new Float32Array(N), uv: new Float32Array(uv), idx: new Uint32Array(idx), mat });
  return [mesh(nrm, front), mesh(nrm.map(v => -v), back)];
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const CLOTH: Record<string, number[]> = { black: [.02, .021, .024], red: [.34, .026, .02], blue: [.02, .055, .18], grey: [.16, .165, .17] };
const PURSE: Record<string, number[]> = { black: [.03, .024, .022], red: [.42, .03, .035], tan: [.42, .2, .075] };
const cache = new Map<string, ModelHandle | null>();

/** `slim`: for a cropped or capped head, the knot sits closer to the neck */
export function wear(ctx: Ctx, id: WearId, tint = 'black', slim = false): ModelHandle | null {
  const key = id + '/' + tint + (slim ? '/slim' : ''), have = cache.get(key);
  if (have) return have;
  const gfx: any = ctx.gfx;
  if (!gfx?.scene?.registerModel || !gfx.mats?.define) return null;
  const M = (n: string, c: number[], roughness: number, x: object = {}) => gfx.mats.define({ name: 'theft/' + n, baseColor: [...c, 1], roughness, ...x }) as number;
  let mesh: MeshData[] = [], far = 90;
  switch (id) {
    case 'bandana': {
      // Tight cloth over the nose, tied at the back. The rows are the measured outline of the heads that wear it
      // (metres from the axis every 20 degrees from the front to the nape) plus the thickness of the cloth.
      const m = M('cloth_' + tint, CLOTH[tint] ?? CLOTH.black, .93);
      const R = [[.13, .124, .116, .104, .098, .101, .102, .108, .114, .115], [.143, .131, .119, .106, .096, .096, .097, .103, .107, .108], [.136, .128, .116, .102, .091, .09, .09, .092, .095, .096], [.124, .116, .104, .092, .086, .084, .084, .086, .088, .088]];
      const row = (r: number[], a: number) => { const x = a / Math.PI * 9, i = Math.min(8, Math.floor(x)), f = x - i, g = (k: number) => r[k < 0 ? -k : k > 9 ? 18 - k : k], p = g(i - 1), q = g(i), s = g(i + 1), t = g(i + 2); return q + .5 * f * (s - p + f * (2 * p - 5 * q + 4 * s - t + f * (3 * (q - s) + t - p))); };
      mesh = wrap(48, 12, m, (u, v) => {
        const a = (u - .5) * 2 * Math.PI, b = Math.abs(a), f = Math.max(0, Math.cos(a)), w = v * 3, k = Math.min(2, Math.floor(w));
        const back = Math.max(0, Math.min(1, (b - 1.75) / .9)), r = mix(row(R[k], b), row(R[k + 1], b), w - k) * (1 - (slim ? .165 : .015) * back * back * (3 - 2 * back)) + Math.sin(a * 9 + v * 5) * .0016 * v, top = -.127 + .006 * Math.exp(-((a / .22) ** 2)) - .012 * (1 - f) * (b / Math.PI), end = -.19 - .058 * f ** 2;
        return [Math.sin(a) * r, mix(top, end, v), Math.cos(a) * r];
      });
      break;
    }
    case 'cap': {
      const m = M('cap_' + tint, CLOTH[tint] ?? CLOTH.black, .86), d = M('cap_edge', [.012, .012, .013], .9);
      const dome = Array.from({ length: 12 }, (_, i) => { const a = i / 11 * 1.5; return [Math.max(.0005, Math.sin(a) * .098), Math.cos(a) * .088 - .066] as [number, number]; }).reverse();
      const crown = lathe(dome, 28, m, { squash: 1.16 }); // closer and lower at the back of the head
      for (let i = 0; i < crown.pos.length; i += 3) { const low = Math.max(0, Math.min(1, -crown.pos[i + 1] / .066)); crown.pos[i] *= .965; if (crown.pos[i + 2] < 0) { crown.pos[i + 1] -= -crown.pos[i + 2] * .2 * low; crown.pos[i + 2] *= slim ? .9 : .985; } }
      mesh = [crown, put(lathe([[.0005, 0], [.009, 0], [.008, .005], [.0005, .007]], 10, d), [0, .02, 0]),
        ...wrap(18, 5, m, (u, v) => { const a = (u - .5) * 2.2, r = mix(.1, .178, v); return [Math.sin(a) * mix(.098, .092, v), -.058 - .014 * v - .012 * Math.sin(a) ** 2 * v, Math.cos(a) * r * 1.02 + .004]; })];
      break;
    }
    case 'phone': {
      // 15 cm slab, camera bump, screen that stays readable at dusk
      const body = M('phone', [.025, .028, .034], .28, { clearcoat: .6 });
      const glass = M('phone_glass', [.01, .012, .016], .08, { shading: 'emissive', emissive: [58, 74, 92] });
      mesh = [box(.0375, .076, .0042, body, [0, -.076, 0]), box(.0345, .0715, .0003, glass, [0, -.0715, .0043]), box(.012, .012, .0014, body, [-.018, .04, -.0052])];
      far = 45;
      break;
    }
    case 'purse': {
      // hangs from the middle of its handles
      const m = M('purse_' + tint, PURSE[tint] ?? PURSE.black, .48), e = M('purse_edge', [.015, .012, .011], .5), b = M('purse_brass', [.72, .5, .2], .28, { metalness: 1 });
      const body = box(.15, .1, .052, m, [0, -.385, 0]);
      for (let i = 0; i < body.pos.length; i += 3) if (body.pos[i + 1] > -.29) { body.pos[i] *= .84; body.pos[i + 2] *= .42; }
      const handle = (z: number) => put(ring(.088, .0055, e, 26, 8), [0, -.115, z]);
      for (const h of [handle(.02), handle(-.02)]) { for (let i = 1; i < h.pos.length; i += 3) h.pos[i] = Math.max(-.19, h.pos[i] * 1.12); mesh.push(h); }
      mesh.push(body, box(.127, .006, .024, e, [0, -.195, 0]), rod([-.105, -.2, .024], [.105, -.2, .024], .0036, b, 8), box(.016, .012, .004, b, [0, -.245, .044]));
      far = 80;
      break;
    }
    case 'wallet': {
      const m = M('wallet', [.09, .042, .02], .62), e = M('wallet_edge', [.03, .016, .01], .7);
      mesh = [box(.056, .044, .009, m, [0, -.044, 0]), box(.0565, .044, .0022, e, [0, -.044, 0])];
      far = 40;
    }
  }
  let h: ModelHandle | null = null;
  try { h = gfx.scene.registerModel('theft/' + key, [mesh], [far]) as ModelHandle; } catch (e) { console.warn('[theft] model', key, e); }
  cache.set(key, h);
  return h;
}
