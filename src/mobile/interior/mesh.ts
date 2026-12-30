import * as T from 'three';
import type { Interaction, InteriorAction, Obstacle } from '../interior';
import type { Style } from './style';
import type { Model, Prop } from './furniture';
import { sizes } from './sizes';

export const W = 4.8, D = 6, H = 3.66;
export const turn = Math.PI/2;
const cube = new T.BoxGeometry();
// Extra wall vertices let the warm cove and window light fall off gradually.
// These are baked into vertex colours once without adding dynamic lights.
const sidePanel = new T.BoxGeometry(1,1,1,1,10,26);
const endPanel = new T.BoxGeometry(1,1,1,24,10,1);
const topPanel = new T.BoxGeometry(1,1,1,22,1,26);
const shade = new T.CylinderGeometry(.28, .5, 1, 16);
export const cylinder = new T.CylinderGeometry(.5, .5, 1, 16);
const rgb = new T.Color();

/** Small static batches for painted timber, trim, luminaires and printed panels. */
export class Batch {
  private p: number[] = [];
  private n: number[] = [];
  private rgb: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];

  solid(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0, shape: T.BufferGeometry = cube) {
    if (shape === cube) {
      if (w >= 8 && d >= 8) shape = topPanel;
      else if (h >= 2.5 && w >= 8) shape = endPanel;
      else if (h >= 2.5 && d >= 8) shape = sidePanel;
    }
    const { position: p, normal: n } = shape.attributes;
    const start = this.p.length / 3, c = Math.cos(yaw), s = Math.sin(yaw);
    rgb.setHex(color);
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i)*w, pz = p.getZ(i)*d, yy = y + p.getY(i)*h;
      this.p.push(x + c*px + s*pz, yy, z + c*pz - s*px);
      const nx = n.getX(i), nz = n.getZ(i);
      this.n.push(c*nx + s*nz, n.getY(i), c*nz - s*nx);
      let ao = yy < .1 ? .62 : 1, warmth = 0;
      if (shape === topPanel) {
        const edge = Math.min(W - Math.abs(px), D - Math.abs(pz));
        const beam = Math.abs(Math.sin((pz-.35)*Math.PI/3.72));
        ao = (.99 + .4*beam) * Math.min(1, .74 + edge*.53);
        warmth = .08;
      } else if (shape === sidePanel || shape === endPanel) {
        const side = shape === sidePanel;
        const end = side ? D - Math.abs(pz) : W - Math.abs(px);
        const across = side ? pz-.35 : px;
        const spot = Math.cos(across*Math.PI/(side ? 3.72 : 2.51)) ** 6;
        const falloff = Math.max(0,1-Math.abs(yy-2.88)*.48);
        const bay = Math.min(1, .56+end*.48);
        warmth = falloff*spot*.40;
        ao *= bay * (.84 + .26*falloff + .67*warmth - Math.max(0,yy-3.32)*1.35);
        if (side && x<0) ao *= 1.18;
      }
      this.rgb.push(rgb.r * ao * (1+warmth*.49), rgb.g * ao, rgb.b * ao * (1-warmth*.4));
    }
    for (const i of shape.index!.array) this.indices.push(start + i);
  }

  // Cards are viewed from local +Z. UVs use top-left image origin.
  card(x: number, y: number, z: number, width: number, height: number, yaw: number, tile: number) {
    const start = this.p.length/3, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [u,v] of [[0,1],[1,1],[1,0],[0,0]]) {
      const r = (u-.5)*width;
      this.p.push(x+c*r, y+(.5-v)*height, z-s*r);
      this.uv.push((tile%2 + .004+u*.992)/2, (Math.floor(tile/2)+.008+v*.984)/4);
    }
    this.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  mesh(map?: T.Texture, lit = false) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p,3));
    if (map) geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv,2));
    else {
      geo.setAttribute('normal', new T.Float32BufferAttribute(this.n,3));
      geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb,3));
    }
    geo.setIndex(this.indices);
    const mat = map ? new T.MeshBasicMaterial({ map }) : lit ?
      new T.MeshLambertMaterial({ vertexColors: true }) : new T.MeshBasicMaterial({ vertexColors: true });
    return new T.Mesh(geo, mat);
  }
}

export class Design {
  readonly props: Prop[] = [];
  readonly actions: Interaction[] = [];
  readonly obstacles: Obstacle[] = [];
  readonly lamps: { x: number; z: number }[] = [];
  readonly solids = new Batch();
  readonly signage = new Batch();
  readonly glow = new Batch();
  // Mirror the plan for some addresses. Transform positions and headings,
  // keeping sign lettering and all imported models right-handed.
  readonly side: number;
  constructor(readonly style: Style) { this.side = style.seed & 16 ? -1 : 1; }

  wall(x: number, y: number, z: number, w: number, h: number, d: number, rgb: number) {
    this.solids.solid(this.side*x,y,z,w,h,d,rgb);
  }
  block(x: number, z: number, width: number, depth: number) {
    this.obstacles.push({ x: this.side*x, z, width, depth });
  }
  prop(id: Model, x: number, z: number, yaw = 0, y = 0, scale = 1) {
    const [w,h,d] = sizes[id];
    this.props.push({ id, x: this.side*x, y, z, yaw: this.side*yaw, scale });
    if (y < .05) {
      const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
      this.block(x, z, (c*w+s*d)*scale, (c*d+s*w)*scale);
    }
    return y + h * scale;
  }
  action(action: InteriorAction, x: number, z: number, es: string, en: string, range = 1.55, detail?: string) {
    this.actions.push({ action, x: this.side*x, z, range, label: this.style.es ? es : en, detail });
  }
  inspect(x: number, z: number, es: string, en: string, infoES: string, infoEN: string, range = 1.55) {
    this.actions.push({ action: 'other', x: this.side*x, z, range,
      label: this.style.es ? es : en, detail: this.style.es ? infoES : infoEN });
  }
  print(tile: number, x: number, y: number, z: number, w: number, h: number, yaw = 0, trim = 0x482e22) {
    x *= this.side; yaw *= this.side;
    this.solids.solid(x, y, z, w+.10, h+.10, .065, trim, yaw);
    this.signage.card(x+.034*Math.sin(yaw), y, z+.034*Math.cos(yaw), w, h, yaw, tile);
  }
  pendant(x: number, z: number, y = 2.55) {
    x *= this.side;
    const body = this.style.dark ? 0x495158 : 0x293234;
    this.solids.solid(x,(H+y)/2+.1,z,.019,H-y-.2,.019,body);
    this.solids.solid(x,H-.045,z,.20,.09,.20,body,0,cylinder);
    this.solids.solid(x,y+.14,z,.43,.28,.43,body,0,shade);
    this.solids.solid(x,y+.015,z,.443,.032,.443,0xce8846,0,cylinder);
    this.glow.solid(x,y-.005,z,.394,.017,.394,0xffe9b7,0,cylinder);
    this.lamps.push({ x,z });
  }
}

export function remove(mesh: T.Mesh) {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  const mat = mesh.material as T.MeshBasicMaterial;
  mat.map?.dispose();
  mat.dispose();
}
