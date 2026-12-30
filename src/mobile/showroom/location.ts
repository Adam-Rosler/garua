import type {Ring} from '../world/geometry';
import {shopPlace,type ShopRow} from '../../collection/place';

type Venue = {poly:Ring;shops?:ShopRow[];door:[number,number];gh:number;fh?:number};
type Point = {x:number;z:number};
export interface Bay extends Point {
  kind:'collection';y:number;angle:number;width:number;height:number;entrance:Point;/** height of the shop's floor over the street, 0 = at street level */lift:number;/** direction the door to the stairs looks */doorAngle:number;
}
const line=(poly:Ring,i:number,t:number)=>{
  const a=poly[i],b=poly[(i+1)%poly.length];
  return {x:a[0]+t*(b[0]-a[0]),z:a[1]+t*(b[1]-a[1])};
};

// Only the shop's own verified record counts: neither a building id nor a place
// on the map, and never a category shared with other tenants. It may be upstairs:
// then the entrance is the door to the stairs. An older untagged pack is inert.
export function locateBay(records:Venue[],ground:(x:number,z:number)=>number):Bay|undefined{
  for(const rec of records){
    const {poly,door,gh}=rec,at=shopPlace(rec);
    if(!at||!door||!poly[door[0]]||at.width<2.3||at.width>6.5)continue;
    const entrance=line(poly,...door),a=poly[door[0]],b=poly[(door[0]+1)%poly.length];
    const out=poly.reduce((s,p,i)=>{const q=poly[(i+1)%poly.length];return s+p[0]*q[1]-q[0]*p[1];},0)>0?1:-1;
    return {kind:'collection',x:at.x,z:at.z,entrance,width:at.width,angle:at.yaw,lift:at.lift,
      doorAngle:Math.atan2((b[1]-a[1])*out,-(b[0]-a[0])*out),
      height:at.lift?Math.min(2.45,(rec.fh??2.8)-.2):gh,y:ground(entrance.x,entrance.z)+.025};
  }
}

export function byEntrance(p:Point&{y:number},store:Bay){
  if(Math.abs(store.y-p.y)>2.1)return false;
  return Math.hypot(p.x-store.x,p.z-store.z)<3.85||
    Math.hypot(p.x-store.entrance.x,p.z-store.entrance.z)<2.35;
}
