import { publicAliases } from '../../collection/site';
import type { MobileMarker, Point } from './types';

export type PublicPlace = Point & { cat:string; name:string; aliases?:string[]; verified?:boolean; markerRadius?:number; ring?:[number,number][] };
export type Area = { p:number[][]; k?:string; n?:string };
export type ChartMarker = PublicPlace & MobileMarker & { minScale:number };
type SearchKind = 'address'|'street'|'zone'|'district'|'place'|'park'|'food'|'shop'|'school';
export type Match = Point & { name:string; type:SearchKind };
type Entry = { match:Match; terms:string[] };
type Source = {
  names:string[]; publicStreets?:number[];
  streets:[number,number,number,number,number][];
  roads:{c:number;n:number;p:number[]}[];
  districts:{name:string;district:string;label:[number,number]}[];
  markers:ChartMarker[];
};

const parks = new Set(['park','garden','golf']);
const food = new Set(['restaurant','cafe','bakery','icecream','sandwich','juice','ceviche','chifa','criollo','pollo','burger','food']);
const stores = new Set(['shop','mall','supermarket','market','books','convenience','pharmacy','clothes','electronics','store','gift','gifts']);
const sights = new Set(['beach','huaca','park','museum','viewpoint','plaza','garden','golf','cemetery']);
const fold = (s:string)=>s.normalize('NFD').replace(/\p{M}+/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const prefixes:Record<string,string> = { ca:'calle', av:'avenida', jr:'jiron', psje:'pasaje', pje:'pasaje', mal:'malecon', prol:'prolongacion' };
const terms = (s:string) => fold(s).replace(/^(ca|av|jr|psje|pje|mal|prol) /,(_,key)=>prefixes[key]+' ');

// Pick a point inside a polygon, including concave parks and islands. Intersect
// three horizontal lines with every ring and choose the widest interior span.
function areaPoint(rings:number[][]) {
  const line=rings[0];
  if(!line?.length)return;
  let low=Infinity,high=-Infinity;
  for(let i=1;i<line.length;i+=2){low=Math.min(low,line[i]);high=Math.max(high,line[i]);}
  let best:Point|undefined,wide=0;
  for(const ratio of [.5,.25,.75]){
    const z=low+(high-low)*ratio,xs:number[]=[];
    for(const ring of rings)for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      const a=ring[i+1],b=ring[j+1];
      if((a>z)!==(b>z))xs.push(ring[i]+(ring[j]-ring[i])*(z-a)/(b-a));
    }
    xs.sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i+=2)if(xs[i]-xs[i-1]>wide){
      wide=xs[i]-xs[i-1];best={x:(xs[i]+xs[i-1])*.5,z};
    }
  }
  return best;
}

export function chartMarkers(places:PublicPlace[],areas:Area[]) {
  const markers:ChartMarker[]=[];
  const known=new Map<string,Point[]>();
  function add(p:PublicPlace){
    const cat=p.cat;
    const kind=cat==='school'||cat==='university'?'school':parks.has(cat)?'park':food.has(cat)?'food':stores.has(cat)?'shop':'place';
    const minScale=cat==='landmark' ? .10 : cat==='beach' ? .24 : sights.has(cat) ? .55 : kind==='school' ? .70 : 1.05;
    markers.push({...p,kind,minScale});
    const key=fold(p.name),points=known.get(key)??[];
    points.push(p);known.set(key,points);
  }
  for(const p of places)if(p.name&&(p.verified||sights.has(p.cat)||p.cat==='landmark'))add(p);
  for(const a of areas){
    if(!a.n||!a.k||!sights.has(a.k))continue;
    const q=areaPoint(a.p);
    if(!q||known.get(fold(a.n))?.some(p=>Math.hypot(p.x-q.x,p.z-q.z)<140))continue;
    add({...q,name:a.n,cat:a.k,verified:true});
  }
  return markers.sort((a,b)=>a.minScale-b.minScale);
}

// Build the public place index on the first query. Door lookups remain separate.
export class Destinations {
  private entries:Entry[]=[];
  constructor(source:Source){
    const {markers,publicStreets,streets,names,roads,districts}=source;
    const add=(type:SearchKind,name:string,x:number,z:number,aliases:string[]=[])=>{
      if(!name||!Number.isFinite(x)||!Number.isFinite(z))return;
      const values=[...new Set([name,...aliases].map(terms).filter(Boolean))];
      if(values.length)this.entries.push({match:{type,name,x,z},terms:values});
    };
    for(const m of markers)if(m.verified===true){
      const type=m.kind==='park'||m.kind==='food'||m.kind==='shop'||m.kind==='school'?m.kind:'place';
      add(type,m.name,m.x,m.z,publicAliases(m));
    }
    const localities=new Set<string>();
    for(const d of districts){
      add('zone',d.name,...d.label);localities.add(d.name);
    }
    for(const d of districts)if(!localities.has(d.district)){
      add('district',d.district,...d.label);localities.add(d.district);
    }
    // A map label lands on the street. Short streets without a printed label
    // still get an anchor on the road, including those with only two points.
    const labels=new Map<number,Point>();
    for(const [id,x,z] of streets)if(!labels.has(id))labels.set(id,{x,z});
    const available=publicStreets??roads.filter(r=>r.c>=5).map(r=>r.n);
    for(const r of roads)if(!labels.has(r.n)&&r.p.length>=4){
      const i=2*Math.floor((r.p.length/2-1)*.5);
      labels.set(r.n,{x:(r.p[i]+r.p[i+2])*.5,z:(r.p[i+1]+r.p[i+3])*.5});
    }
    for(const id of new Set(available)){
      const p=labels.get(id);
      if(p)add('street',names[id],p.x,p.z);
    }
  }
  find(input:string,from:Point){
    const q=terms(input.slice(0,80));
    const words=q.split(' ');
    const ranked:{match:Match;score:number;dist:number}[]=[];
    for(const entry of this.entries){
      const {match}=entry;
      let score=Infinity;
      if(!q){
        if(input.trim()||match.type==='street'||match.type==='zone'||match.type==='district')continue;
        score=0;
      }else for(const term of entry.terms){
        const rank=term===q?0:term.startsWith(q)?1:term.includes(' '+q)?2:
          words.length>1&&words.every(w=>term.startsWith(w)||term.includes(' '+w))?3:
          q.length>=3&&term.includes(q)?4:Infinity;
        score=Math.min(score,rank);
      }
      if(!Number.isFinite(score))continue;
      const dist=(match.x-from.x)**2+(match.z-from.z)**2;
      ranked.push({match,score,dist});
    }
    ranked.sort((a,b)=>a.score-b.score||a.dist-b.dist);
    return ranked.slice(0,q?12:5).map(r=>r.match);
  }
}
