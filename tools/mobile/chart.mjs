// Only consume the verified public map and lane graph. Never use building,
// door, actor, address or story tables as a source of destinations.
import assert from 'node:assert/strict';

const legacySights = new Set(['landmark','beach','huaca','park','museum','viewpoint']);
const excluded = /^(?:address|private|house|home|residential|apartment|apartments|townhouse|adult|sexshop|brothel|stripclub|nightclub|casino|bookmaker|betting)$/i;
const usable = s => typeof s==='string' && !!s.trim() && !/[\u0000-\u001f]/.test(s);
const point = (x,z) => Number.isFinite(x) && Number.isFinite(z);
// Numbers are valid parts of park, campus and business names. Reject explicit
// unit/lot addresses and street+number labels instead of all numbered places.
const address = /(?:\b(?:dpto|depto|interior|lote|mz)\.?\s*[#º°]?\s*\d|\b(?:calle|avenida|av|j[ií]r[oó]n|jr|pasaje|psje|malec[oó]n)\.?\s+.+\s+(?:n[º°.]?\s*|#\s*)?\d{1,5}[a-z]?\s*$)/i;
const publicLabel = s => usable(s) && !address.test(s);

export function privateOnly(raw,start,meta,arrays) {
  const {l_name:names,l_flags:flags,l_kind:kind}=arrays;
  assert(names.t==='u16' && flags.t==='u32' && kind.t==='u8' && flags.n===names.n && kind.n===names.n);
  assert(Number.isInteger(meta.flags.private) && meta.flags.private>0);
  const hidden=new Set(), visible=new Set();
  for(let i=0;i<names.n;i++){
    if(raw[start+kind.o+i])continue;
    const name=meta.names[raw.readUInt16LE(start+names.o+2*i)];
    if(!name)continue;
    const restricted=raw.readUInt32LE(start+flags.o+4*i)&meta.flags.private;
    (restricted?hidden:visible).add(name);
  }
  for(const name of visible)hidden.delete(name);
  return hidden;
}

function pois(rows) {
  const out=[];
  // Older public maps lack the verification field. Keep their original six
  // marker categories, without letting them masquerade as verified places. One
  // confirmed shop on such a map does not make its unmarked sights disappear.
  const legacy=!rows.some(p=>legacySights.has(p.cat)&&typeof p.verified==='boolean');
  for(const p of rows){
    const {x,z,cat,name,aliases,verified}=p;
    if(verified!==true && !(legacy&&legacySights.has(cat)))continue;
    if(p.private || p.access==='private' || excluded.test(cat) || !point(x,z) || !publicLabel(name) || !usable(cat))continue;
    const place={x,z,cat,name};
    if(verified===true){
      place.verified=true;
      const ring=p.ring;
      if((cat==='school'||cat==='university') && Array.isArray(ring) && ring.length>=3 &&
          ring.every(q=>Array.isArray(q)&&q.length===2&&point(q[0],q[1])))place.ring=ring;
      if(!place.ring && (cat==='school'||cat==='university') && p.markerRadius===10)
        place.markerRadius=p.markerRadius;

      if(Array.isArray(aliases)) {
        const extra=[...new Set(aliases.filter(s=>publicLabel(s)&&s!==name))];
        if(extra.length)place.aliases=extra;
      }
    }
    out.push(place);
  }
  return out;
}

export function mobileChart(map,hidden){
  const {box,names,labels,coast,piers,cliffs,sea,buildingCell}=map;
  return {
    box,names,labels,coast,piers,cliffs,sea,buildingCell,
    roads:map.roads.map(({c,n,p})=>({c,n,p})),
    areas:map.areas.map(({k,p,n})=>usable(n)?{k,p,n}:{k,p}),
    paths:map.paths.map(({p})=>({p})),
    zones:map.zones.map(({name,area,label,polys,district})=>({name,area,label,polys,district})),
    // Lookup indices refer to the unmodified desktop string table. A street
    // with only private lanes cannot appear in the destination suggestions.
    publicStreets:names.flatMap((name,i)=>usable(name)&&!hidden.has(name)?[i]:[]),
    pois:pois(map.pois)
  };
}
