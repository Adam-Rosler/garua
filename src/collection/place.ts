import { venue } from './site';

type P2=[number,number];
export interface ShopRow {name?:string;verified?:boolean;floor?:number;edge?:number;t?:number[]}
export interface ShopHost {poly:P2[];shops?:ShopRow[];gh?:number;fh?:number}
/** Where the shop's own window is: middle of it on the façade line, the direction it looks, its width, storey and height over the ground floor. */
export interface ShopPlace {shop:number;floor:number;x:number;z:number;nx:number;nz:number;yaw:number;width:number;lift:number;a:P2;b:P2}

/** Finds the shop in a building record by its name alone. Neither an id nor a coordinate of the city is known here, so a rebuilt city cannot lose it. */
export function shopPlace(rec:ShopHost|null|undefined):ShopPlace|undefined {
  const shop=rec?.shops?.findIndex(s=>s.verified===true&&s.name===venue)??-1;
  if(!rec||shop<0)return;
  const s=rec.shops![shop],P=rec.poly,floor=s.floor??0;
  if(s.edge===undefined||!s.t||!P[s.edge])return;
  const [ax,az]=P[s.edge],[bx,bz]=P[(s.edge+1)%P.length],len=Math.hypot(bx-ax,bz-az);
  if(!(len>.1))return;
  const at=(t:number):P2=>[ax+(bx-ax)*t,az+(bz-az)*t],a=at(s.t[0]),b=at(s.t[1]);
  let area=0;
  for(let i=0;i<P.length;i++){const q=P[(i+1)%P.length];area+=P[i][0]*q[1]-q[0]*P[i][1];}
  const k=(area>0?1:-1)/len,nx=(bz-az)*k,nz=-(bx-ax)*k;
  return {shop,floor,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,nx,nz,yaw:Math.atan2(nx,nz),width:Math.hypot(b[0]-a[0],b[1]-a[1]),
    lift:floor>0?(rec.gh??3.2)+(floor-1)*(rec.fh??2.8):0,a,b};
}
