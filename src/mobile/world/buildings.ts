import { Batch, Edge, area, color, tint, type Ring } from './geometry';
import type { Signs } from './signs';

export type HeightFn = (x: number,z: number) => number;

export interface Block {
  record: any;
  solid: boolean;
  x0: number; x1: number; z0: number; z1: number;
}

export function footprint(record: any): Block {
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const [x,z] of record.poly) {
    x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z);
  }
  return {record,solid:record.use!=='canopy' && record.roof!=='canopy' && record.lm!=='muelle_trastienda',
    x0,x1,z0,z1};
}

// -1 is outside, 0 touches an edge, +1 is inside.
function intersects(poly: Ring,x: number,z: number,rr: number) {
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[j],b=poly[i],dx=b[0]-a[0],dz=b[1]-a[1];
    if((a[1]>z)!==(b[1]>z) && x<a[0]+(z-a[1])*dx/dz)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    if((a[0]+dx*t-x)**2+(a[1]+dz*t-z)**2<=rr)return 0;
  }
  return inside?1:-1;
}

export function hits(b: Block,x: number,z: number,r: number) {
  if(!b.solid || x<b.x0-r || z<b.z0-r || x>b.x1+r || z>b.z1+r)return false;
  const {poly,holes}=b.record;
  if(intersects(poly,x,z,r*r)<0)return false;
  if(holes)for(const h of holes)if(intersects(h,x,z,r*r)===1)return false;
  return true;
}

function wallColor(b: any) {
  const c=b.col;
  const fallback=c ? (Math.sqrt(c[0])*250<<16)|(Math.sqrt(c[1])*250<<8)|Math.sqrt(c[2])*250 : 0xddd4c0;
  return color(b.fac?.wall?.[1],fallback);
}

function plaster(b: any) {
  const material=b.fac?.wall?.[0] ?? '';
  if(material.includes('brick') || b.style==='brick_modern')return 26;
  if(material.includes('corrugated') || b.style==='industrial_shed')return 27;
  if(material.includes('wood'))return 28;
  if(material.includes('tile'))return 61;
  if(material.includes('concrete'))return 62;
  return (b.fac?.wear??0)>.25?60:24+(b.seed&1);
}

function windowFinish(b: any) {
  switch(b.style) {
    case 'hotel_tower': return 33;
    case 'office_curtainwall': case 'modern_glass': return 37+(b.seed&1);
    case 'glass_retail': return 46;
    case 'art_deco': case 'republican_casona':return 40+(b.seed&1);
    case 'colonial_revival':case 'tudor_house':return 41+(b.seed&1);
    case 'office_70s': return 36;
    case 'modern_balcony': return 39;
    case 'brick_modern':return 44;
    case 'simple_house':return 42+(b.seed&1);
    case 'institutional':return 34;
    default:return b.fac?.win?.kind==='ribbon'?36:32+(b.seed%4);
  }
}

const signs = [0x216161,0xe5bd68,0x1f4356,0x9a3936,0x446747,0xc16035,0x413a49,0x965668,0x375282];
const restaurants=/cafe|burger|nikkei|pizza|chifa|italian|bar|juice|icecream|restaurant|world|bakery|seafood/;

function shopfront(e: Edge,s: any,a: number,b: number,y: number,top: number,seed: number,labels: Signs) {
  const w=b-a;
  if(w<.45)return;
  const bg=color(s.sign?.[0], signs[seed%signs.length]);
  const fg=color(s.sign?.[1], bg===signs[1]?0x2a3531:0xfff3d6);
  const h=Math.min(1.05,Math.max(.46,(top-y)*.22));
  const bar=top-h;
  const canopy=restaurants.test(s.cat)&&w>2.4;
  const shutter=/garage|vacant|hardware|laundry/.test(s.cat);
  const f=shutter?56:48+seed%6;
  const base=shutter?0x939b99:0xc5ced5;
  e.panel(a,b,y-.17,bar,.047,base,f,Math.max(1,Math.round(w/3.45)));
  e.ledge(a,b,bar-.02,top,.01,.22,bg);
  e.ledge(a-.015,b+.015,top-.04,top+.042,.01,.29,tint(bg,.8));
  labels.board(e,a+.025,b-.025,bar+.012,h-.036,.245,s.name,bg,fg,seed%5+1);
  const trim=tint(bg,.74);
  e.ledge(a,a+.087,y-.05,bar,.013,.16,trim);
  e.ledge(b-.087,b,y-.05,bar,.013,.16,trim);
  if(canopy) {
    const depth=w>3.6?.94:.64;
    e.ledge(a+.02,b-.02,bar-.22,bar-.026,.03,depth,bg,seed%3===1?58:63,Math.max(1,Math.round(w/2.5)));
    e.panel(a+.02,b-.02,bar-.32,bar-.22,depth,tint(bg,.79));
  }
}

function groundLevel(e: Edge,b: any,i: number,flip: boolean,y: number,top: number,rgb: number,labels: Signs) {
  const len=e.len;
  const along=(t: number) => (flip?1-t:t)*len;
  const seed=(b.seed+i*37)>>>0;
  const accent=color(b.fac?.accent?.[1],tint(rgb,.76));
  const base=color(b.fac?.base?.[1],tint(rgb,.93));
  const shops=b.shops?.filter((s: any) => s.edge===i && !s.floor);
  const shop=(shops?.length??0)>0;
  const garage=b.garage?.[0]===i;
  const door=b.door?.[0]===i;
  const front=b.edges[i]==='S'||b.front===i;
  const glazed=front&&len>2.4&&!shop&&!garage&&!door;
  const f=glazed? (b.gf==='shop'?46:42+seed%4):plaster(b);
  e.panel(0,len,y,top,0,base,f,Math.max(1,Math.round(len/3.3)),1,tint(base,.75));
  e.panel(0,len,y-2.5,y+.16,.009,tint(base,.66),21,len*.3,.6);
  if(!front&&!shop&&!door&&!garage)return;
  let inShop=false;
  if(shop) for(let k=0;k<shops.length;k++) {
    const s=shops[k],u=along(s.t?.[0]??0),v=along(s.t?.[1]??1);
    const l=Math.min(u,v),r=Math.max(u,v);
    shopfront(e,s,l,r,y,top,seed+k*11,labels);
    if(door&&along(b.door[1])>l-.18&&along(b.door[1])<r+.18)inShop=true;
  }
  if(garage) {
    const c=along(b.garage[1]), w=b.garage[2]*.5;
    e.panel(Math.max(0,c-w),Math.min(len,c+w),y-.11,Math.min(top-.1,y+2.42),.039,
      tint(accent,.85),seed%2?56:57);
  }
  if(door&&!inShop&&len>.68) {
    const center=along(b.door[1]),w=Math.min(len*.48,b.fl>4?.98:.59);
    const a=Math.max(0,center-w),d=Math.min(len,center+w),cap=Math.min(top-.13,y+2.48);
    e.panel(a,d,y-.12,cap,.05,seed%2?0x875b3c:0x685345,seed%2?54:55);
    if(!shop)e.ledge(a-.08,d+.08,cap,cap+.105,.01,.32,accent);
    if(b.name&&!shop&&len>3&&top>cap+.4) {
      const l=Math.max(0,center-2.2),r=Math.min(len,center+2.2);
      labels.board(e,l,r,cap+.15,Math.min(.57,top-cap-.18),.09,b.name,0x414946,0xf2e3bd,2);
    }
    if(a>.5&&!shop) {
      labels.number(e,a-.45,a-.09,y+1.67,.21,.027,b,0x304a48,0xf2e5ca);
    }
  }
  if(door&&inShop&&len>2.1) {
    labels.number(e,.12,.56,y+1.63,.24,.29,b,0x233e40,0xf1ead8);
  }
  if(len>2.4&&!shop)e.ledge(0,len,top-.12,top+.035,0,.16,accent);
}

function balconies(e: Edge,y: number,top: number,stories: number,rgb: number,accent: number,depth: number) {
  const n=Math.min(stories,18), step=(top-y)/Math.max(1,stories);
  const a=.22, b=e.len-.22;
  for(let i=0;i<n;i++) {
    const floor=y+i*step;
    e.ledge(a,b,floor-.09,floor+.08,.01,depth,rgb);
    e.panel(a,b,floor+.08,floor+.87,depth-.055,0x699199,47,Math.max(1,Math.round((b-a)/2.6)));
    e.ledge(a,b,floor+.87,floor+.96,depth-.14,depth,accent);
  }
  e.ledge(a,a+.11,y,top,0,depth,rgb);
  e.ledge(b-.11,b,y,top,0,depth,rgb);
}

type Deck = {h: number; poly: Ring; holes: Ring[]};

function edgeDistance(poly: Ring,x: number,z: number) {
  let best=Infinity;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[j],dx=poly[i][0]-a[0],dz=poly[i][1]-a[1];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    best=Math.min(best,Math.hypot(a[0]+dx*t-x,a[1]+dz*t-z));
  }
  return best;
}

/** Height of the roof an object stands on: the highest one over the point, else the one
 * whose edge is nearest, up to 35 cm away (parapets). Where the walls of tower and base
 * coincide the tower wins, it covers the lower roof. null = no roof, as on desktop. */
export function deckAt(decks: Deck[],x: number,z: number): number | null {
  let over: number | null=null,edge: number | null=null,near=.35;
  for(const d of decks) {
    const inside=intersects(d.poly,x,z,0)>0 && !d.holes.some(q=>intersects(q,x,z,0)>0);
    const depth=Math.min(...[d.poly,...d.holes].map(q=>edgeDistance(q,x,z)));
    if(inside && depth>=.05){over=Math.max(over??d.h,d.h);continue;}
    const away=inside?0:depth;
    if(away>=.35 || away>near+.05)continue;
    edge=edge===null||away<near-.05?d.h:Math.max(edge,d.h);near=Math.min(near,away);
  }
  return over??edge;
}

/** Lower podium, upper wings and courtyards all follow the public record's rings. */
export function building(batch: Batch,b: any,at: HeightFn,labels: Signs) {
  if(b.lm)return;
  const [i,t]=b.door, a=b.poly[i],c=b.poly[(i+1)%b.poly.length];
  const y=at(a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t)+.025;
  const rgb=wallColor(b);
  const accent=color(b.fac?.accent?.[1],tint(rgb,.74));
  const canopy=b.use==='canopy'||b.roof==='canopy';
  const levels=b.parts?.length?b.parts:[{h:b.h,h0:0,f0:0,f1:b.fl}];
  const decks:Deck[]=[];
  for(const part of levels) {
    const poly:Ring=part.poly??b.poly, holes:Ring[]=part.holes??(part.poly?[]:b.holes??[]);
    decks.push({h:part.h,poly,holes});
    const top=y+part.h, first=part.h0<=.04;
    const base=y+part.h0, low=canopy?top-.34:first?Math.min(top,y+b.gh):base;
    const stories=Math.max(1,part.f1-part.f0-(first?1:0));
    const edges=part.edges??b.edges;
    const roofCol=color((part.rcol??b.rcol)?.[1],tint(rgb,.82));
    const pitched=(part.roof??b.roof)==='pitched';
    batch.roof(poly,holes,top,pitched?0xb56847:roofCol,pitched?23:22,
      canopy?{y:low,rgb}:undefined);
    for(const ring of [poly,...holes]) {
      const outer=ring===poly,flip=(area(ring)>0)===outer;
      for(let j=0;j<ring.length;j++) {
        const from=ring[j],to=ring[(j+1)%ring.length];
        const e=new Edge(batch,flip?to:from,flip?from:to);
        if(e.len<.025)continue;
        const front=outer&&(edges[j]==='S'||b.front===j);
        if(first&&!canopy&&outer)groundLevel(e,b,j,flip,y,low,rgb,labels);
        if(first&&!outer)e.panel(0,e.len,y-1,low,0,tint(rgb,.72),24,e.len/3);
        if(canopy&&j%2===0)e.ledge(0,.18,y-1,top,-.18,.01,accent);
        if(low<top-.04) {
          const windows=!canopy&&e.len>=1.82&&(!outer||edges[j]!=='P')&&b.style!=='industrial_shed';
          const tex=windows?windowFinish(b):plaster(b);
          const w=Math.max(2.35,Math.min(4.15,1.33+(b.fac?.win?.w??1.7)));
          const bays=Math.max(1,Math.round(e.len/w));
          e.panel(0,e.len,low,top,0,rgb,tex,bays,stories,tint(rgb,first?.86:.95));
          if(front&&e.len>3.9&&e.len<42&&windows&&(b.style==='modern_balcony'||b.fac?.bal?.cont)) {
            balconies(e,low,top,stories,rgb,accent,Math.min(1.03,b.fac?.bal?.depth??.84));
          }
        }
        if(front&&e.len>1.55) {
          e.ledge(0,e.len,top-.12,top+.09,-.02,.17,pitched?0x9f5b32:accent);
          if((b.style==='art_deco'||b.style==='republican_casona')&&e.len>3) {
            e.ledge(0,e.len,top-.37,top-.25,-.02,.23,rgb);
            for(const pos of [0,e.len-.27])e.ledge(pos,pos+.27,low,top+.53,-.02,.19,accent);
          }
        }
      }
    }
  }
  for(const q of (b.roofx??[]).slice(0,5)) {
    const [kind,x,z,w,d,h,yaw,hex]=q;
    if(!(w>.22&&d>.22&&h>.22)||kind==='plants')continue;
    const deck=deckAt(decks,x,z);
    if(deck===null)continue;
    const dx=Math.cos(yaw)*w*.5,dz=-Math.sin(yaw)*w*.5;
    const e=new Edge(batch,[x-dx,z-dz],[x+dx,z+dz]);
    e.ledge(0,w,y+deck,y+deck+h,-d*.5,d*.5,color(hex,0xa3a197));
  }
}
