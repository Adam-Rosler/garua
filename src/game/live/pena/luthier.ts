import type { MeshData, ModelHandle } from '../../../gfx/scene';
import type { Game } from '../../game';
import { box, lathe, put, ring, rod } from '../../dressing';
import type { P3 } from '../../types';

type Paint = (id: string, color: P3, roughness: number, metal?: number) => number;
type XY = [number,number];
const pi = Math.PI, turn = 2*pi;
const parts = new WeakMap<object, Map<string,ModelHandle>>();
const block = (x:number,y:number,z:number,w:number,h:number,d:number,m:number) =>
  box(w/2,h/2,d/2,m,[x,y-h/2,z]);

/** Small meshes share one instance and draw per material class. Each
 * vertex retains its own material index and the wood's grain tint. */
export function combine(pieces: MeshData[]): MeshData {
  const size = pieces.reduce((n,m)=> n + m.pos.length/3,0);
  const pos = new Float32Array(3*size), nrm = new Float32Array(3*size);
  const uv = new Float32Array(2*size), col = new Uint8Array(4*size).fill(255);
  const mat = new Uint16Array(size), idx = new Uint32Array(pieces.reduce((n,m)=>n+m.idx.length,0));
  let a = 0, b = 0;
  for (const m of pieces) {
    pos.set(m.pos,3*a);
    nrm.set(m.nrm,3*a);
    uv.set(m.uv,2*a);
    if (m.col) col.set(m.col,4*a);
    if (typeof m.mat === 'number') mat.fill(m.mat,a,a+m.pos.length/3);
    else mat.set(m.mat,a);
    for (const i of m.idx) idx[b++] = i+a;
    a += m.pos.length/3;
  }
  return {pos,nrm,uv,col,mat,idx};
}

function model(g: Game, id: string, build: (m: Paint, fine: boolean) => MeshData[]) {
  const gfx = g.ctx.gfx, sc = gfx?.scene;
  if (!sc?.registerModel) return null;
  let cache = parts.get(sc);
  if (!cache) parts.set(sc, cache=new Map());
  let h = cache.get(id);
  if (h) return h;
  const material: Paint = (name,color,roughness,metalness=0) => {
    const key='pena/'+name;
    return gfx.mats.has(key) ? gfx.mats.id(key) : gfx.mats.define({
      name:key, baseColor:[...color,1], roughness, metalness,
    });
  };
  h = sc.registerModel('pena/'+id, [[combine(build(material,true))],[combine(build(material,false))]], [10,68]);
  cache.set(id,h);
  return h;
}

// Interpolated luthier's outline in metres, relative to the soundhole.
// Counterclockwise, from neck, around the waist to the lower bout.
const ribs: XY[] = [[.16,0],[.148,.079],[.095,.134],[.023,.144],
  [-.064,.113],[-.115,.131],[-.19,.185],[-.258,.178],[-.315,.136],[-.348,.068],[-.355,0]];
function outline(curve: XY[], steps: number) {
  const loop = [...curve,...curve.slice(1,-1).reverse().map(([x,y]):XY=>[x,-y])], n=loop.length;
  const out: XY[] = [];
  for (let i=0; i<n; i++) {
    const a=loop[(i+n-1)%n], b=loop[i], c=loop[(i+1)%n], d=loop[(i+2)%n];
    for (let k=0; k<steps; k++) {
      const t=k/steps, f=(j:number)=> b[j]+.5*t*(c[j]-a[j]+t*(2*a[j]-5*b[j]+4*c[j]-d[j]+t*(3*(b[j]-c[j])+d[j]-a[j])));
      out.push([f(0),f(1)]);
    }
  }
  return out;
}

/** Closed ribbon between two contours. The contours can be at different
 * depths (sides, binding and the inside lip of the soundhole). */
export function band(a: XY[], za: number, b: XY[], zb: number, mat: number): MeshData {
  const P:number[]=[], N:number[]=[], I:number[]=[];
  for (let i=0; i<a.length; i++) {
    const j=(i+1)%a.length;
    const dx=a[j][0]-a[i][0], dy=a[j][1]-a[i][1], dz=zb-za;
    const nx=dy*dz, ny=-dx*dz, nz=dx*(b[i][1]-a[i][1])-dy*(b[i][0]-a[i][0]);
    const d=Math.hypot(nx,ny,nz)||1;
    for (const [x,y,z] of [[...a[i],za],[...a[j],za],[...b[j],zb],[...b[i],zb]]) {
      P.push(x,y,z);
      N.push(nx/d,ny/d,nz/d);
    }
    const o=4*i;
    I.push(o,o+1,o+2,o,o+2,o+3);
  }
  return {pos:new Float32Array(P),nrm:new Float32Array(N),uv:new Float32Array(P.length/3*2),
    idx:new Uint32Array(I),mat};
}

// The soundhole floor, back and case lining fan out from a single vertex.
export function cap(rim:XY[],z:number,mat:number,back=false):MeshData {
  const n=rim.length, pos=new Float32Array((n+1)*3);
  const nrm=new Float32Array(pos.length), idx=new Uint32Array(n*3);
  for(let i=0;i<=n;i++) {
    const [x,y]=rim[i]??[0,0];
    pos.set([x,y,z],3*i);
    nrm[3*i+2]=back?-1:1;
    if(i<n) {
      const j=(i+1)%n;
      idx.set(back?[n,j,i]:[n,i,j],i*3);
    }
  }
  return {pos,nrm,idx,mat,uv:new Float32Array((n+1)*2)};
}

// The spruce grain runs along the neck. The cajón tapa is sawn in the
// other direction. Bake a quiet flame in vertex colours on the near LOD,
// including a slight variation between the two halves of the soundboard.
function wood(a:XY[],b:XY[],z:number,mat:number,closed:boolean):MeshData {
  const rows=closed?13:4,w=a.length,n=(rows+1)*w;
  const pos=new Float32Array(n*3), nrm=new Float32Array(n*3), col=new Uint8Array(n*4);
  const idx=new Uint32Array((closed?w:w-1)*rows*6);
  let k=0;
  for(let j=0;j<=rows;j++)for(let i=0;i<w;i++) {
    const t=j/rows,id=j*w+i;
    const x=a[i][0]*(1-t)+b[i][0]*t,y=a[i][1]*(1-t)+b[i][1]*t;
    const length=closed?x:y,cross=closed?y:x;
    const r=cross+.0022*Math.sin(13*length+33*cross)+.0013*Math.sin(7*length);
    const v=Math.round(222+14*Math.sin(101*r)+9*Math.sin(286*r+2)+5*Math.cos(648*r)
      +(closed&&y<0?3:0));
    pos.set([x,y,z],3*id);
    nrm[3*id+2]=1;
    col.set([v,Math.round(v*.97),Math.round(v*.92),255],4*id);
    if(j<rows&&(closed||i<w-1)){
      const next=j*w+(i+1)%w;
      idx.set([id,next,next+w,id,next+w,id+w],k);k+=6;
    }
  }
  return {pos,nrm,col,idx,uv:new Float32Array(n*2),mat};
}
const scale = (p: XY[], k: number) => p.map(([x,y]):XY=>[x*k,y*k]);
const circle = (p: XY[], r: number) => p.map(([x,y]):XY=>{const s=r/Math.hypot(x,y);return [x*s,y*s]});

export const guitar = (g: Game) => model(g,'guitarra',(m,fine) => {
  const spruce=m('pino',[.79,.39,.105],.31), rose=m('palisandro',[.162,.038,.017],.28);
  const ebony=m('ebano',[.036,.013,.009],.36), bone=m('hueso',[.86,.73,.5],.36);
  const brass=m('laton',[.87,.53,.15],.29,.86), steel=m('acero',[.71,.73,.73],.28,.84);
  const black=m('boca',[.006,.002,.001],.95), blue=m('azul',[.012,.138,.172],.46);
  const p=outline(ribs,fine?4:1), hole=circle(p,.044);
  const list=[band(p,-.05,p,.05,rose),fine?wood(p,hole,.05,spruce,true):band(p,.05,hole,.05,spruce),
    band(hole,.05,hole,-.038,black),cap(hole,-.038,black),
    cap(p,-.05,rose,true),
    block(.306,0,.021,.375,.058,.052,rose),block(.266,0,.054,.466,.056,.014,ebony),
    block(-.167,0,.057,.033,.171,.014,rose),block(.486,0,.061,.008,.059,.008,bone)];
  // Slotted headstock with three rollers on each side.
  for (const y of [-.033,0,.033]) list.push(block(.566,y,.029,.151,.013,.031,rose));
  for (const x of [.497,.638]) list.push(block(x,0,.029,.018,.078,.031,rose));
  for (const s of [-1,1]) for (let i=0; i<3; i++) {
    const x=.526+.041*i;
    list.push(rod([x,s*.004,.029],[x,s*.055,.029],.005,brass,7),
      block(x,s*.058,.029,.017,.009,.012,bone));
  }
  if (!fine) {
    list.push(put(ring(.054,.006,ebony,22,4),[0,0,.05]));
    return list;
  }
  // Purfling, herringbone rosette, saddle, 19 frets and six tied strings.
  list.push(band(p,.0501,scale(p,.971),.0501,ebony),band(scale(p,.987),.0503,scale(p,.98),.0503,bone));
  for(const [r,w,mat] of [[.044,.0016,bone],[.049,.004,ebony],[.054,.003,blue],[.058,.002,ebony],[.061,.001,rose]])
    list.push(put(ring(r,w,mat,48,5),[0,0,.0504]));
  for(let k=0;k<30;k++){
    const a=k*turn/30;
    list.push(put(block(0,0,0,.004,.004,.001,k%2?bone:brass),[.054*Math.cos(a),.054*Math.sin(a),.0535],0,0,a+.77));
  }
  list.push(block(-.164,0,.067,.004,.087,.007,bone));
  for (let k=1;k<=19;k++) {
    const x=.486-.65*(1-2**(-k/12));
    list.push(block(x,0,.061,.00165,.055,.0024,steel));
  }
  for(let i=0;i<6;i++) {
    const y=(2.5-i)*.009, x=.526+.041*Math.min(i,5-i), s=i<3?1:-1;
    list.push(rod([-.175,y*1.48,.07],[.484,y,.065],i<3?.00104:.00071,i<3?brass:bone,5),
      rod([.484,y,.065],[x,s*.016,.034],.00075,steel,5),
      block(-.173,y*1.48,.067,.006,.005,.005,bone));
  }
  // Woven shoulder strap. Runs from the heel over the left shoulder
  // and down the back to the button at the end of the lower bout.
  const strap:P3[]=[[.157,.045,-.034],[.19,.135,-.062],[.22,.205,-.113],[.238,.267,-.174],
    [.233,.274,-.248],[.194,.244,-.295],[.087,.155,-.33],[-.078,.068,-.335],
    [-.202,.049,-.277],[-.309,.034,-.164],[-.356,0,-.038]];
  for(let i=1;i<strap.length;i++){
    const a=strap[i-1],b=strap[i];
    // A webbing strip has two flat faces, with contrasting woven edges.
    const along=(p:P3,t:number,k:number):P3=>{
      const angle=Math.max(0,Math.min(1,(k-4)/3))*pi/2;
      return [p[0]+Math.cos(angle)*t,p[1]-Math.sin(angle)*t,p[2]];
    };
    for(const [l,r,c] of [[-.016,-.012,rose],[-.012,-.01,bone],[-.01,.01,blue],[.01,.012,bone],[.012,.016,rose]]) {
      const points=[along(a,l,i-1),along(a,r,i-1),along(b,r,i),along(b,l,i)];
      const [v,w]=points.slice(1,3).map(p=>p.map((x,k)=>x-points[0][k]));
      const n=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]];
      const f=Math.hypot(...n)||1;
      for (const s of [-1,1]) list.push({pos:new Float32Array(points.flat()),
        nrm:new Float32Array(Array(4).fill(n.map(x=>s*x/f)).flat()),uv:new Float32Array(8),mat:c,
        idx:new Uint32Array(s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])});
    }
  }
  return list;
});

export const CAJON_H=.478;
export const cajon = (g: Game, guest=false) => model(g,guest?'segundo':'cajon',(m,fine) => {
  const side=m('nogal',[.22,.059,.022],.4), dark=m('ebano',[.036,.013,.009],.36);
  const face=guest ? m('cedro',[.58,.248,.064],.42):m('arce',[.76,.43,.169],.4);
  const red=m('grana',[.57,.028,.018],.48), blue=m('azul',[.012,.138,.172],.46);
  const bone=m('hueso',[.86,.73,.5],.36), steel=m('acero',[.71,.73,.73],.28,.84);
  const tapa=block(0,.245,.157,.306,.452,.009,face);
  const pieces=[block(0,.245,0,.312,.457,.308,side),tapa,block(0,.47,0,.318,.016,.311,dark)];
  if(fine) {
    tapa.idx=tapa.idx.filter(i=>tapa.nrm[i*3+2]!==1);
    const row=(y:number)=>Array.from({length:84},(_,i):XY=>[(i/83-.5)*.306,y]);
    pieces.push(wood(row(.019),row(.471),.1615,face,false));
  }
  for(const s of [-1,1]){
    pieces.push(block(.15*s,.245,.162,.006,.452,.002,dark));
    for(const t of [-1,1])pieces.push(block(s*.12,.011,t*.117,.04,.022,.038,dark));
  }
  // Port in the rear wall. Decorative inlay across the foot of the tapa.
  pieces.push(rod([0,.27,-.152],[0,.27,-.156],.059,dark,24),put(ring(.06,.003,bone,28,4),[0,.27,-.155]));
  pieces.push(block(0,.099,.162,.298,.055,.002,guest?red:blue));
  if(!fine) return pieces;
  for(const y of [.062,.134]) pieces.push(block(0,y,.1621,.296,.003,.002,dark));
  for(let k=-3;k<=3;k++){
    const x=.041*k;
    for (const [d,depth,mat] of [[.029,.163,bone],[.019,.164,guest?blue:red],[.007,.165,bone]])
      pieces.push(put(block(0,0,0,d,d,.001,mat),[x,.099,depth],0,0,pi/4));
  }
  for(let k=0;k<7;k++)for(const s of [-1,1]){
    const x=.139*s,y=.035+k*.069;
    pieces.push(rod([x,y,.161],[x,y,.164],.0043,steel,8));
    if (k<3) for (const t of [.035,.449]) pieces.push(rod([k*.042*s,t,.161],[k*.042*s,t,.164],.0043,steel,8));
  }
  return pieces;
});

export const coin = (g: Game) => model(g,'sol',(m,fine) => {
  const nickel=m('acero',[.71,.73,.73],.28,.84), brass=m('laton',[.87,.53,.15],.29,.86);
  return [lathe([[.0001,0],[.013,0],[.013,.0024],[.0001,.0024]],fine?20:7,nickel),
    lathe([[.008,.0024],[.008,.0027],[.0001,.0027]],fine?15:6,brass)];
});

/** An open travel case, velvet lining and loose change. */
export const caseModel = (g: Game) => model(g,'estuche',(m,fine)=>{
  const leather=m('cuero',[.025,.018,.014],.51), satin=m('terciopelo',[.21,.018,.032],.82);
  const edge=m('vivo',[.41,.17,.045],.62), brass=m('laton',[.87,.53,.15],.29,.86);
  const shell=outline([[.69,0],[.65,.066],[.25,.07],[.14,.107],[.04,.174],[-.075,.15],
    [-.205,.216],[-.31,.19],[-.38,.09],[-.39,0]],fine?3:1);
  const inside=scale(shell,.955), line=scale(shell,.983);
  const pieces=[band(shell,0,shell,.1,leather),band(shell,.1,line,.1,edge),
    band(line,.1,inside,.096,leather),band(inside,.096,inside,.024,satin),
    cap(inside,.024,satin)];
  for(const x of [-.24,.052,.51])pieces.push(block(x,x>.2?.071:.183,.083,.026,.015,.035,brass));
  if(fine){
    for(let i=0;i<12;i++) {
      const x=-.21+.052*(i%5)+.008*Math.sin(i*53), y=.078*Math.sin(i*17);
      pieces.push(rod([x,y,.024],[x,y,.027],.013,brass,12));
    }
  }
  return pieces.map(p=>put(p,[0,0,0],0,-pi/2));
});
