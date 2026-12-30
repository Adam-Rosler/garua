import * as T from 'three';
import { fetchBuf, loadGBin } from '../../core/gbin';
import type { sizes } from './sizes';

export type Model = keyof typeof sizes;
export interface Prop {
  id: Model; x: number; y: number; z: number; yaw: number; scale: number;
}

const file = 'mobile/interior/furniture';
let resources: Promise<Awaited<ReturnType<typeof read>>> | undefined;
async function read() {
  const [pack, imageBytes] = await Promise.all([
    loadGBin(file + '.gbin', 50),
    fetchBuf(file + '.webp', 50),
  ]);
  const url = URL.createObjectURL(new Blob([imageBytes], { type: 'image/webp' }));
  const image = await new T.ImageLoader().loadAsync(url).finally(() => URL.revokeObjectURL(url));
  return { pack, image };
}
export function furniture() {
  return resources ??= read().catch(err => { resources = undefined; throw err; });
}

// Transform only this room's props. One indexed draw, one material, no
// per-object draw or update cost while walking around a dense shop.
export function furnish(props: Prop[], { pack, image }: Awaited<ReturnType<typeof read>>) {
  const models: Record<Model, number[]> = pack.meta.models;
  const a = pack.arr;
  let nv = 0, ni = 0;
  for (const { id } of props) { nv += models[id][1]; ni += models[id][3]; }
  const positions = new Float32Array(nv*3), normals = new Int8Array(nv*3);
  const colors = new Uint8Array(nv*3), uv = new Uint16Array(nv*2);
  const indices = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  nv = 0; ni = 0;
  for (const prop of props) {
    const [v, n, i, count] = models[prop.id];
    const s = Math.sin(prop.yaw), c = Math.cos(prop.yaw), k = prop.scale / 4096;
    for (let j = 0; j < n; j++) {
      const old = (v+j)*3, to = (nv+j)*3;
      const x = a.pos[old], y = a.pos[old+1], z = a.pos[old+2];
      positions[to] = prop.x + k*(x*c + z*s);
      positions[to+1] = prop.y + k*y;
      positions[to+2] = prop.z + k*(z*c - x*s);
      const nx = a.nrm[old], nz = a.nrm[old+2];
      normals[to] = Math.round(nx*c + nz*s);
      normals[to+1] = a.nrm[old+1];
      normals[to+2] = Math.round(nz*c - nx*s);
      const ambient = Math.min(1, .66 + positions[to+1]*1.7);
      for (let t = 0; t < 3; t++) colors[to+t] = Math.round((a.col[old+t] ** 2) / 255 * ambient);
    }
    uv.set(a.uv.subarray(v*2,(v+n)*2), nv*2);
    for (let j = i; j < i + count; j++) indices[ni++] = a.idx[j] + nv;
    nv += n;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions,3));
  geo.setAttribute('normal', new T.BufferAttribute(normals,3,true));
  geo.setAttribute('color', new T.BufferAttribute(colors,3,true));
  geo.setAttribute('uv', new T.BufferAttribute(uv,2,true));
  geo.setIndex(new T.BufferAttribute(indices,1));
  const map = new T.Texture(image);
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.needsUpdate = true;
  const material = new T.MeshLambertMaterial({ vertexColors: true, map, side: T.DoubleSide, alphaTest: .44 });
  return new T.Mesh(geo, material);
}
