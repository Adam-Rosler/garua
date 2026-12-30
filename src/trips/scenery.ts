import { Batch, tint, area } from '../mobile/world/geometry';
import { hash, groundY as Y, type P2, type Lot, type Ring, type Ground, type Road, type Anchor, type Directory } from './data';

const stucco=['#f5eee3','#d4bfab','#e8d9c3','#dccec0','#e6e7df','#c4ccb9','#e0b598','#f0e7d5','#cd9b8d','#bbbdb3'];
const lime=['#e5b04e','#ba5852','#96bcb8','#d59550','#dfc098','#efe0ba','#e6dbba','#b37369','#dcad67'];
const norte=['#e28255','#82bcb4','#bb6d50','#d0ab79','#98a9b6','#dfc9ac','#d4b4a8','#e3bd59','#d58475','#d99a82'];
const high=['#eeeeed','#d2d2c5','#a4b0b6','#d0d4d2','#bfb4a3','#cea380'];
const periods=['colonial_revival','art_deco','republican_casona','republican_casona','simple_house'];
export function lotAt(district:string,display:string,index:number,lot:Lot,future:boolean,book:Directory={}){
  const [poly,fl,h,front,,holes]=lot;
  const seed=hash(index+121*district.charCodeAt(0));
  const old=['trujillo','centro','callao'].includes(district)&&fl<5;
  const clay=['sjl','carabayllo','ate','olivos','chaclacayo'].includes(district)&&fl<6;
  const palette=old?lime:clay?norte:fl>6?high:stucco;
  const wall=palette[seed%palette.length];
  const style=future?'modern_glass':old?periods[(seed>>>6)%periods.length]:clay&&(seed&3)===0?'brick_modern':
    fl>6?((seed&1)?'office_curtainwall':'modern_balcony'):fl>3?'modern_balcony':(seed&1)?'simple_house':'art_deco';
  const board=book.signs?.[index],name=board?book.places?.[board[0]]?.[0]:'';
  const [num,street]=book.numbers?.[index]??[];
  const cat=board?.[1],retail=!!cat&&!!name;
  return {
    id:'street-'+district+'-'+index,seed,poly,holes,door:[front,.5],front,edges:poly.map((_,i)=>i===front?'S':'N'),
    name:name||undefined,district:display,street,num,style,use:retail?'retail':'house',h,fl,gh:3.2,
    fac:{wall:['stucco',wall],wear:(seed%7)*.046,accent:['stucco',old?'#efddbf':'#c9bfa9']},
    shops:retail?[{edge:front,t:[.02,.98],cat,name}]:undefined
  };
}
export type RecordAt=ReturnType<typeof lotAt>;
export function anchorRing([,x,z,w,d,,yaw]:Anchor) {
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[
    x+u*w*.5*Math.cos(yaw)+v*d*.5*Math.sin(yaw),z-u*w*.5*Math.sin(yaw)+v*d*.5*Math.cos(yaw)
  ] as P2);
}
export function silhouette(batch:Batch,r:RecordAt) {
  const top=Y+r.h;
  const rgb=parseInt(r.fac.wall[1].slice(1),16);
  const ring=r.poly;
  for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length],l=Math.hypot(u-x,v-z)||.1;
    batch.wall(u,v,x,z,Y-.26,top,(v-z)/l,(x-u)/l,rgb,l>2?32:24,Math.max(1,Math.round(l/3.3)),r.fl,tint(rgb,.65));
  }
  batch.roof(ring,r.holes??[],top,tint(rgb,.85),22);
}

const surfaces:Record<number,[number,number]>={
  21:[0xb1a791,-.18],12:[0xd1b592,-.155],9:[0x80a04c,-.126],4:[0xbc9880,-.095],
  3:[0xc0b9ae,-.065],2:[0xbab5aa,-.031],0:[0x66686b,0]
};
export function pave(g:Batch,tile:Ground){
  for(const [kind,ring,...holes] of tile[2]) {
    const [rgb,dy]=surfaces[kind];
    g.roof(ring,holes,Y+dy,rgb,kind);
    if(kind!==0&&kind!==21)continue;
    const minX=tile[0]*128,minZ=tile[1]*128;
    for(const r of [ring,...holes]){
      for(let i=0,j=r.length-1;i<r.length;j=i++) {
        const [x,z]=r[j],[x1,z1]=r[i],len=Math.hypot(z1-z,x1-x);
        if(len<.04||(x===x1&&(x===minX||x===minX+128))||(z===z1&&(z===minZ||z===minZ+128)))continue;
        // Continuous pavement even at the cut edges of a streaming block.
        if(kind===21) {
          g.wall(x,z,x1,z1,-1,Y+dy,(z-z1)/len,(x1-x)/len,0x9b8976,13,len*.25,1,0x4f5246);
          g.wall(x1,z1,x,z,-1,Y+dy,(z1-z)/len,(x-x1)/len,0x9b8976,13,len*.25,1,0x4f5246);
        } else {
          mark(g,x,z,x1,z1,.19,Y+.006,0x494949);
        }
      }
    }
  }
}
export function mark(batch:Batch,x:number,z:number,u:number,v:number,width:number,y:number,color:number,finish=63) {
  const len=Math.hypot(v-z,u-x);
  if(len<.03)return;
  const dx=(v-z)/len*.5*width,dz=(x-u)/len*.5*width;
  const i=batch.finish.length;
  batch.vertex(x-dx,y,z-dz,0,1,0,color,0,0,finish);batch.vertex(u-dx,y,v-dz,0,1,0,color,len*.23,0,finish);
  batch.vertex(u+dx,y,v+dz,0,1,0,color,len*.23,1,finish);batch.vertex(x+dx,y,z+dz,0,1,0,color,0,1,finish);
  batch.idx.push(i,i+1,i+2,i,i+2,i+3);
}
export function stripes(g:Batch,a:P2,b:P2,w:number,oneWay:number,offset:number,full:number,signal:boolean) {
  const x=a[0],z=a[1],u=b[0],v=b[1];
  const len=Math.hypot(v-z,u-x);if(len<.035||w<5.4)return;
  const tx=(u-x)/len,tz=(v-z)/len;
  const stroke=(from:number,to:number,lat:number,width:number,rgb:number,level=.018)=>{
    mark(g,x+tx*from+tz*lat,z+tz*from-tx*lat,x+tx*to+tz*lat,z+tz*to-tx*lat,width,Y+level,rgb);
  };
  const lanes=Math.max(2,Math.floor((w-.3)/3.06));
  for(let i=1;i<lanes;i++) {
    const lat=(i/lanes-.5)*w;
    for(let t=Math.floor(offset/8)*8-offset;t<len;t+=8) {
      const m=Math.max(t,0,9-offset),n=Math.min(t+3.65,len,full-offset-10);
      if(n>m)stroke(m,n,lat,.115,!oneWay&&Math.abs(lat)<1?0xe7be61:0xcfcfc8);
    }
  }
  if(w>7.8){
    for(const lat of [w*.5-.24,.24-w*.5]) {
      const m=Math.max(0,6-offset),n=Math.min(len,full-offset-6);
      if(n>m)stroke(m,n,lat,.113,0xe0d9bd,.022);
    }
  }
  if(signal&&full>36)for(const start of [6,full-9]){
    const m=Math.max(0,start-offset),n=Math.min(start+3-offset,len);
    if(n<=m)continue;
    for(let t=-w*.5+.58;t<w*.5-.35;t+=.74)stroke(m,n,t,.385,0xd8d6c8,.028);
  }
}
export function pothole(b:Batch,x:number,z:number,r:number) {
  const ring:Ring=[];
  for(let i=0;i<19;i++) {
    const theta=i*Math.PI*2/19,len=r*(.79+(hash(i+Math.round(x*31+z))%100)*.0023);
    ring.push([x+len*Math.cos(theta),z+len*Math.sin(theta)*.76]);
  }
  b.roof(ring,[],Y+.032,0x8f8578,1);
  const inner=ring.map(([u,v])=>[x+(u-x)*.84,z+(v-z)*.84] as P2);
  b.roof(inner,[],Y+.041,0x323337,1);
  b.roof(inner.map(([u,v])=>[x+(u-x)*.77,z+(v-z)*.71+.07*r] as P2),[],Y+.05,0x454744,1);
  for(let i=0;i<19;i+=4){
    const [u,v]=ring[i],k=(i%3)*.16+.26;
    mark(b,u,v,u+(u-x)*k,v+(v-z)*k,.029,Y+.034,0x2c2928);
  }
}
