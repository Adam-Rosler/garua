import * as T from 'three';
import type {Batch} from '../interior/mesh';
import {paints} from './art';

const tire=new T.CylinderGeometry(.5,.5,1,12).rotateX(Math.PI/2);
const hub=new T.CylinderGeometry(.5,.5,1,8).rotateX(Math.PI/2);

// Separate rooflines meet a shallow, tapered beltline. The taper captures
// light along both front and rear glass without a transparent second pass.
function taper(back:number,front:number,side:number){
  const box=new T.BoxGeometry();
  const p=box.attributes.position;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<0)continue;
    const x=p.getX(i);
    p.setXYZ(i,x+(x<0?back:-front),p.getY(i),p.getZ(i)*side);
  }
  box.computeVertexNormals();return box;
}
const body=taper(.029,.044,.90),coupe=taper(.26,.25,.8),estate=taper(.06,.26,.91),cab=taper(.048,.097,.96);
const black=0x182134,chrome=0xd4dadc,amber=0xffda88;

// One local frame per car, with wheels, headlamps, a painted roof and trim.
// Shelf models are batched into the shop. Only the turntable rotates.
export function miniature(batch:Batch,x:number,y:number,z:number,len:number,angle:number,index:number,show=false){
  const base=parseInt(paints[index%paints.length].slice(1),16);
  const c=Math.cos(angle),s=Math.sin(angle);
  const add=(a:number,b:number,d:number,w:number,h:number,l:number,ink:number,shape?:T.BufferGeometry)=>{
    batch.solid(x+(a*c+d*s)*len,y+b*len,z+(d*c-a*s)*len,w*len,h*len,l*len,ink,angle,shape);
  };
  const van=index%5===2,wagon=index%3===1,sport=!van&&!wagon;
  const height=van?.225:wagon?.147:.124,width=van?.444:.427;
  add(0,.142,0,1,.16,width,base,body);
  add(0,.096,0,.99,.047,width+.008,black);
  add(van?-.012:-.058,.22+height*.5,0,van?.95:wagon?.73:.615,height,width*.863,0x648ba3,van?cab:wagon?estate:coupe);
  add(van?-.037:wagon?-.13:-.058,.22+height,0,van?.83:wagon?.51:.326,.028,width*(van?.856:.778),base);
  add(-.066,.22+height*.5,0,.025,height,.37,base);
  if(van)for(const col of [-.284,.168,.329])add(col,.22+height*.5,0,.018,height,.375,base);
  if(index%8===1)add(-.105,.22+height+.039,0,.15,.052,.166,0xf3f5dc);
  for(const side of [-1,1]){
    add(.482,.166,.133*side,.026,.042,.093,amber);
    add(-.486,.16,.122*side,.019,.044,.116,0xc7352d);
    if(show){
      add(.138,.237,.208*side,.043,.039,.046,base);
      add(-.015,.136,.211*side,.45,.017,.005,0xeedfcd);
    }
    for(const u of [-.311,.301]){
      add(u,.097,.201*side,.194,.194,.092,0x121827,tire);
      add(u,.097,.248*side,.119,.119,.014,show?chrome:0xbabdc0,hub);
      if(show){
        add(u,.097,.257*side,.076,.076,.012,black,hub);
        add(u,.097,.265*side,.039,.039,.009,0xf4b447,hub);
        add(u,.097,.27*side,.018,.018,.006,chrome,hub);
      }
    }
  }
  if(sport){
    add(.493,.131,0,.018,.047,.166,black);
    add(.323,.225,0,.256,.008,.068,0xfff5df);
    add(-.057,.361,0,.316,.008,.068,0xfff5df);
    if(show){
      add(-.42,.241,0,.022,.045,.283,black);
      add(-.424,.274,0,.09,.025,.474,black);
      add(.217,.176,0,.033,.034,.423,base);
      add(.501,.11,0,.016,.018,.364,chrome);
      add(.506,.166,0,.012,.017,.051,chrome);
      add(.491,.087,0,.058,.028,.435,black);
      for(const side of [-1,1]){
        add(.499,.167,.138*side,.013,.027,.067,0xfff8d4);
        add(.016,.312,.167*side,.117,.012,.007,0xafcbcf);
        add(-.137,.312,.167*side,.087,.012,.007,0xafcbcf);
        add(.316,.102,.261*side,.013,.079,.005,chrome);
        add(-.111,.195,.207*side,.048,.012,.013,chrome);
        add(.076,.202,.204*side,.009,.036,.013,black);
        add(.072,.145,.211*side,.009,.08,.006,black);
        add(.325,.219,.109*side,.202,.014,.021,0xf7c34c);
        add(.335,.222,.075*side,.192,.009,.009,chrome);
      }
    }
  }
}
