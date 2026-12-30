import * as THREE from 'three';

export function tint(c: number, f: number) {
  return (Math.min(255, (c >> 16) * f) << 16) | (Math.min(255, (c >> 8 & 255) * f) << 8) | Math.min(255, (c & 255) * f);
}

export function color(c?: string, fallback = 0xbdb9a6): number {
  return typeof c === 'string' && c[0] === '#' ? parseInt(c.slice(1), 16) : fallback;
}

export type Sector = { box:THREE.Box3; start:number; end:number };
// Morton order keeps each quadrant contiguous, including in negative city tiles.
const spread=[0,1,4,5,16,17,20,21];
export const sectorKey=(x:number,z:number)=>spread[x&7]+2*spread[z&7];

export function staticMesh(geometry: THREE.BufferGeometry, material: THREE.Material, parts?:Sector[]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  // These meshes and their parent groups all use world-space coordinates.
  // A sphere around a 128 m block includes much of the neighbouring streets.
  if(parts?.length){
    geometry.boundingBox=new THREE.Box3();
    for(const part of parts)geometry.boundingBox.union(part.box);
  }else geometry.computeBoundingBox();
  const box=geometry.boundingBox!;
  geometry.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
  if(!parts && (geometry.index?.count??0)>=4500)parts=clipBlock(geometry,box);
  mesh.intersectsFrustum=frustum=>{
    if(!frustum.intersectsBox(box))return false;
    if(!parts)return true;
    let a=0,b=parts.length-1;
    while(a<=b&&!frustum.intersectsBox(parts[a].box))a++;
    if(a>b)return false;
    while(b>a&&!frustum.intersectsBox(parts[b].box))b--;
    geometry.setDrawRange(parts[a].start,parts[b].end-parts[a].start);
    return true;
  };
  return mesh;
}

/** Put adjacent pieces of dense blocks together once, then trim the draw range
 * as the camera turns. The GPU buffers stay immutable. Keep the floor's original
 * index order intact, since the collision grid refers to individual triangles. */
function clipBlock(g:THREE.BufferGeometry,box:THREE.Box3) {
  const source=g.index!.array, p=g.attributes.position.array;
  const x0=box.min.x,z0=box.min.z,w=box.max.x-x0,d=box.max.z-z0;
  if(Math.max(w,d)<20)return;
  const side=source.length>=18000?8:4;
  const sx=side/Math.max(.01,w*3),sz=side/Math.max(.01,d*3);
  const keys=new Uint8Array(source.length/3);
  const sectors=Array.from({length:side*side},()=>({box:new THREE.Box3(),start:0,end:0}));
  for(let i=0,k=0;i<source.length;i+=3,k++){
    const a=source[i]*3,b=source[i+1]*3,c=source[i+2]*3;
    const x=Math.min(side-1,(p[a]+p[b]+p[c]-3*x0)*sx|0);
    const z=Math.min(side-1,(p[a+2]+p[b+2]+p[c+2]-3*z0)*sz|0);
    const id=keys[k]=sectorKey(x,z);
    const sector=sectors[id],{min,max}=sector.box;
    min.x=Math.min(min.x,p[a],p[b],p[c]);max.x=Math.max(max.x,p[a],p[b],p[c]);
    min.y=Math.min(min.y,p[a+1],p[b+1],p[c+1]);max.y=Math.max(max.y,p[a+1],p[b+1],p[c+1]);
    min.z=Math.min(min.z,p[a+2],p[b+2],p[c+2]);max.z=Math.max(max.z,p[a+2],p[b+2],p[c+2]);
    sector.end+=3;
  }
  let offset=0;
  for(const part of sectors){
    const count=part.end;
    part.start=part.end=offset;
    offset+=count;
  }
  const sorted=source instanceof Uint32Array?new Uint32Array(source.length):new Uint16Array(source.length);
  for(let i=0,k=0;i<source.length;i+=3,k++){
    const sector=sectors[keys[k]],j=sector.end;
    sorted[j]=source[i];sorted[j+1]=source[i+1];sorted[j+2]=source[i+2];
    sector.end+=3;
  }
  g.setIndex(new THREE.BufferAttribute(sorted,1));
  return sectors.filter(q=>q.end>q.start);
}

export type P2 = [number, number];
export type Ring = P2[];

/** A single indexed batch per tile, irrespective of the number of façade finishes. */
export class Batch {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  uv: number[] = [];
  finish: number[] = [];
  idx: number[] = [];

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, rgb: number, u = 0, v = 0, f = 63) {
    this.p.push(x, y, z);
    this.n.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127));
    this.c.push(rgb >> 16, rgb >> 8 & 255, rgb & 255);
    this.uv.push(u, v); this.finish.push(f);
  }

  wall(x: number, z: number, x1: number, z1: number, low: number, high: number,
       nx: number, nz: number, rgb: number, f = 63, w = 1, h = 1, foot = rgb) {
    const i = this.finish.length;
    this.vertex(x, low, z, nx, 0, nz, foot, 0, h, f);
    this.vertex(x1, low, z1, nx, 0, nz, foot, w, h, f);
    this.vertex(x1, high, z1, nx, 0, nz, rgb, w, 0, f);
    this.vertex(x, high, z, nx, 0, nz, rgb, 0, 0, f);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  roof(poly: Ring, holes: Ring[], y: number, rgb: number, f: number,
       soffit?: {y:number;rgb:number}) {
    const pts = (r: Ring) => r.map(([x,z]) => new THREE.Vector2(x,z));
    const outer = pts(poly);
    const rings = holes.map(pts);
    const triangles = THREE.ShapeUtils.triangulateShape(outer, rings);
    const i = this.finish.length;
    for (const ring of [outer, ...rings]) for (const p of ring) {
      this.vertex(p.x,y,p.y,0,1,0,rgb,p.x*.24,p.y*.24,f);
    }
    // ShapeUtils uses +Y for its second dimension. On our XZ plane that
    // winding points down, so reverse it for an upward-facing cap.
    for (const [a,b,c] of triangles) this.idx.push(i+a,i+c,i+b);
    if (soffit) {
      // Reuse the roof triangulation, including the holes. Matte plaster
      // faces the ground and receives bounced light from the day/night sky.
      const j = this.finish.length;
      for (const ring of [outer, ...rings]) for (const p of ring) {
        this.vertex(p.x,soffit.y,p.y,0,-1,0,soffit.rgb,p.x*.24,p.y*.24,24);
      }
      for (const [a,b,c] of triangles) this.idx.push(j+a,j+b,j+c);
    }
  }

  geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    geo.setAttribute('normal', new THREE.Int8BufferAttribute(this.n, 3, true));
    geo.setAttribute('color', new THREE.Uint8BufferAttribute(this.c, 3, true));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('finish', new THREE.Uint8BufferAttribute(this.finish, 1));
    geo.setIndex(this.idx);
    return geo;
  }
}

export function area(poly: Ring) {
  let sum = 0;
  for (let i = 0, j = poly.length-1; i < poly.length; j = i++) {
    sum += poly[j][0]*poly[i][1]-poly[i][0]*poly[j][1];
  }
  return sum;
}

/** Façade frame. Positive depth projects out over the pavement. */
export class Edge {
  readonly x: number; readonly z: number;
  readonly dx: number; readonly dz: number;
  readonly nx: number; readonly nz: number;
  readonly len: number;

  constructor(readonly batch: Batch, a: P2, b: P2) {
    this.x = a[0]; this.z = a[1];
    this.len = Math.hypot(b[0]-a[0],b[1]-a[1]) || .0001;
    this.dx = (b[0]-a[0])/this.len; this.dz = (b[1]-a[1])/this.len;
    this.nx = -this.dz; this.nz = this.dx;
  }

  X(s: number, d: number) { return this.x + this.dx*s + this.nx*d; }
  Z(s: number, d: number) { return this.z + this.dz*s + this.nz*d; }

  panel(a: number,b: number,y: number,top: number,d: number,rgb: number,f=63,u=1,v=1,foot=rgb) {
    if (b-a < .015 || top-y < .015) return;
    this.batch.wall(this.X(a,d),this.Z(a,d),this.X(b,d),this.Z(b,d),y,top,
      this.nx,this.nz,rgb,f,u,v,foot);
  }

  ledge(a: number,b: number,y: number,top: number,back: number,d: number,rgb: number,f=63,u=1) {
    if (b-a<.015 || top<=y || d<=back) return;
    this.panel(a,b,y,top,d,rgb,f,u);
    const ax=this.X(a,back), az=this.Z(a,back), bx=this.X(b,back), bz=this.Z(b,back);
    const cx=this.X(b,d), cz=this.Z(b,d), ex=this.X(a,d), ez=this.Z(a,d);
    const q = this.batch;
    q.wall(ax,az,ex,ez,y,top,-this.dx,-this.dz,rgb);
    q.wall(cx,cz,bx,bz,y,top,this.dx,this.dz,rgb);
    const i = q.finish.length;
    const low = tint(rgb,.74);
    q.vertex(ax,top,az,0,1,0,rgb,0,0,f); q.vertex(bx,top,bz,0,1,0,rgb,u,0,f);
    q.vertex(cx,top,cz,0,1,0,rgb,u,1,f); q.vertex(ex,top,ez,0,1,0,rgb,0,1,f);
    q.vertex(ax,y,az,0,-1,0,low); q.vertex(bx,y,bz,0,-1,0,low);
    q.vertex(cx,y,cz,0,-1,0,low); q.vertex(ex,y,ez,0,-1,0,low);
    q.idx.push(i,i+2,i+1,i,i+3,i+2,i+4,i+5,i+6,i+4,i+6,i+7);
  }
}
