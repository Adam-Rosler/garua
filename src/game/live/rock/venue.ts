import { quat } from '../../../core/math';
import { LAYER } from '../../../core/types';
import type { Nav } from '../../../ai/nav';
import { PT } from '../../../ai/nav/ped';
import type { Game } from '../../game';
import type { P3 } from '../../types';
import { floorAt } from '../../util';
import { sheet } from '../../dressing';
import { thing, type Thing } from '../../acts/shapes';
import { type Build, model, pi } from './build';
import { billing } from './real';

// The public entrance stays in El Suche on both surveys. In the one with
// the plaza extending west, railings divide the passage into narrow aisles.
// Use its open courtyard, including the tapered space for the back row.
export const yaw=pi*.5;
function courtyard(g:Game) {
  const ped=(g.ctx.nav as Nav|undefined)?.ped;
  return !!ped?.nearest(175,280,1.25,e=>ped.type[e]===PT.plaza);
}
export const entrance=(g:Game):P3=>{
  const [x,z]=courtyard(g)?[187.0,279.0]:[198.42,279.86];
  return [x,floorAt(g.ctx,x,z),z];
};
export type Place=(x:number,y:number,z:number)=>P3;
export const turn=(y=0,p=0,r=0)=>quat.euler([0,0,0,1],yaw+y,p,r);
export const deskX=(i:number)=>-.396+i*.119;
export const padX=(i:number)=>.14+.131*i;
export const shuttle=(dB:number)=>.07-dB*.0052;

function truss(b:Build,p:P3,len:number,horizontal=false) {
  b.group(p,0,0,horizontal?-pi*.5:0,()=>{
    for(const x of [-.077,.077])for(const z of [-.077,.077])
      b.rod('frame',[x,0,z],[x,len,z],.022);
    const m=Math.ceil(len/.28);
    for(let i=0;i<m;i++){
      const x=i%2?.077:-.077, y=len*i/m,h=len*(i+1)/m;
      b.rod('nickel',[x,y,.077],[-x,h,.077],.009,5);
      b.rod('iron',[.077,y,x],[.077,h,-x],.008,5);
      b.rod('iron',[-.077,y,-x],[-.077,h,x],.008,5);
    }
  });
}
function speaker(b:Build,x:number,y:number,z:number,w:number,amp=false) {
  b.group([x,y,z],0,0,0,()=>{
    const h=w*1.38;
    b.block('black',[0,h*.5,0],[w,h,.397]);
    b.block('ink',[0,h*.5,.199],[w-.038,h-.044,.01]);
    b.block('grille',[0,h*.38,.205],[w-.055,h*.679,.008]);
    b.spin('rubber',[0,h*.38,.213],[[w*.377,.008],[w*.34,.004],[w*.302,.001],[w*.215,-.01],[.003,-.01]],pi*.5);
    b.ring('iron',[0,h*.38,.221],w*.378,.007);
    b.ring(amp?'bronze':'black',[0,h*.38,.22],w*.328,.003);
    b.rod('grille',[0,h*.38,.197],[0,h*.38,.218],w*.115,16);
    if(amp){
      b.block('stripe',[0,h*.855,.206],[w-.043,.091,.009]);
      for(let i=0;i<8;i++) {
        const a=w*(i-3.5)/9.7;
        b.rod(i?'ink':'ivory',[a,h*.857,.201],[a,h*.857,.227],.014);
      }
      b.block('stop',[w*.396,h*.893,.214],[.011,.012,.012]);
    }else{
      b.block('grille',[0,h*.848,.206],[w*.71,h*.142,.016]);
      b.block('rubber',[0,h*.848,.216],[w*.57,h*.088,.006]);
      b.block('led',[w*.37,h*.078,.213],[.012,.012,.011]);
    }
    for(const a of [-1,1])for(const j of [.05,.95])
      b.block('frame',[a*(w*.5-.019),j*h,.16],[.042,.045,.092]);
  });
}
export const fixtures=[-1.86,-.62,.62,1.86];
const deck=(g:Game)=>model(g,'deck',b=>{
  b.block('black',[0,-.091,1.735],[5.08,.177,3.46]);
  for(let i=0;i<7;i++)b.block('rubber',[0,-.022,.251+.494*i],[5.068,.044,.491]);
  b.block('iron',[0,-.137,3.464],[5.084,.103,.012]);
  b.block('velvet',[0,-.433,3.41],[5.08,.556,.104]);
  b.block('amber',[0,-.059,3.466],[5.01,.013,.009]);
  for(let i=0;i<13;i++) b.block('chrome',[-2.38+.397*i,-.136,3.478],[.035,.022,.016]);
  // Pleated drape and a low rug under the drum riser.
  for(let j=0;j<40;j++)b.block(j%2?'velvet':'rubber',[(j-19.5)*.122,1.79,.105],[.145,3.54,.042],j%2?.474:-.474);
  b.block('iron',[-.551,.048,1.012],[1.893,.096,1.754]);
  b.block('burgundy',[-.551,.105,1.012],[1.86,.018,1.735]);
  b.block('stripe',[-.551,.116,1.859],[1.854,.004,.024]);
  b.block('ink',[0,2.652,.193],[3.87,1.318,.073]);
  for(const h of [1.99,3.314])b.block('chrome',[0,h,.195],[3.91,.043,.087]);
  truss(b,[-2.418,3.699,.27],4.836,true);
  truss(b,[-2.418,3.696,3.125],4.836,true);
  for(const s of [-1,1]){
    const x=2.412*s;
    for(const z of [.274,3.125])truss(b,[x,0,z],3.697);
    for(const d of [-.077,.077]){
      b.rod('frame',[x,3.69+d,.26],[x,3.69+d,3.16],.021);
      for(let j=0;j<4;j++)b.rod('iron',[x,3.69+d,.26+.71*j],[x,3.69-d,.615+.71*j],.011,6);
    }
    b.block('ink',[x,.046,.255],[.268,.085,.38]);
    b.block('black',[s*2.176,1.849,.247],[.378,3.365,.216]);
    for(let i=0;i<8;i++){
      b.block(i%3===0?'amber':s>0?'pink':'cyan',[s*2.173,.45+i*.395,.367],[.279,.073,.028],0,0,.32*s);
    }
    speaker(b,s*2.229,0,2.826,.488);
    speaker(b,s*2.229,.688,2.826,.488);
    speaker(b,s*2.229,1.376,2.826,.488);
    speaker(b,s*1.766,0,.59,.572,true);
    b.block('ink',[s*1.766,.897,.6],[.536,.188,.34]);
    b.block('stripe',[s*1.766,.91,.773],[.512,.077,.007]);
    for(let j=0;j<6;j++) b.rod('black',[s*1.766+(j-2.5)*.07,.91,.765],[s*1.766+(j-2.5)*.07,.91,.792],.016);
    b.block('black',[s*.91,.112,3.141],[.534,.192,.386],0,-.207);
    b.block('grille',[s*.91,.2,3.14],[.49,.024,.282],0,-.207);
    b.block('ink',[s*1.893,.143,3.203],[.243,.265,.249]);
    b.rod('iron',[s*1.889,.18,3.205],[s*1.84,.426,3.189],.056,12);
    b.wire('rubber',[[s*1.72,.015,.696],[s*1.897,.014,1.25],[s*1.83,.015,2.11],[s*1.75,.014,2.65],
      [s*1.631,.012,2.79],[s*1.223,.009,2.869],[s*.87,.016,3.116]],.008);
    for(let j=0;j<3;j++)b.ring('rubber',[s*(1.935+j*.009),.012,1.653],.124-j*.007,.005,pi*.5);
  }
  for(const x of fixtures){
    for(const z of [.295,3.12]) {
      b.rod('iron',[x,3.665,z],[x,3.458,z],.025);
      b.block('black',[x,3.475,z],[.263,.071,.124]);
      for(const s of [-1,1])b.block('iron',[x+s*.124,3.354,z],[.026,.245,.048]);
    }
    b.block('pink',[x*.976,.058,.357],[.932,.04,.032]);
  }
});
export const lampHead=(g:Game,key:string)=>model(g,'par-'+key,b=>{
  b.spin('black',[0,0,0],[[.0005,-.113],[.084,-.109],[.11,-.071],[.109,.131],[.099,.151],[.001,.151]],pi*.5,14);
  b.ring('iron',[0,0,.155],.104,.01,0,14);
  b.rod(key,[0,0,.15],[0,0,.159],.088,16);
});
const consoleModel=(g:Game)=>model(g,'desk',b=>{
  b.block('rubber',[0,.434,0],[1.17,.862,.582]);
  for(const y of [.058,.736,.839])b.block('frame',[0,y,0],[1.19,.031,.599]);
  for(const x of [-.565,.565])for(const z of [-.28,.28])b.block('frame',[x,.423,z],[.042,.805,.046]);
  b.block('iron',[0,.88,0],[1.223,.096,.627]);
  b.block('black',[0,.925,0],[1.194,.027,.58]);
  for(const x of [-.612,.612])b.block('oak',[x,.908,0],[.041,.104,.638]);
  for(let i=0;i<4;i++){
    const x=deskX(i);
    b.block('ink',[x,.943,.076],[.023,.008,.221]);
    for(let j=0;j<9;j++)b.block('ivory',[x+.032,.942,.176-.025*j],[j%4===0?.02:.011,.004,.003]);
    for(let j=0;j<3;j++){
      const z=-.085-j*.059;
      b.rod(j?'grille':'ivory',[x,.94,z],[x,.973,z],.018,12);
      b.block(j?'ivory':'ink',[x,.974,z+.009],[.003,.003,.016]);
      b.block(j===2?'amber':'led',[x+.035,.943,z],[.009,.005,.012]);
    }
    b.block(i%2?'orange':'paper',[x,.943,.231],[.077,.004,.033]);
  }
  b.block('rubber',[.271,.948,-.144],[.426,.031,.185]);
  b.block('grille',[.271,.966,-.144],[.392,.008,.159]);
  for(let i=0;i<17;i++){
    const h=.026+.074*Math.abs(Math.sin(i*.443)*Math.cos(i*1.061));
    b.block(h>.08?'amber':'led',[.103+.021*i,.972,-.204+h*.5],[.013,.005,h]);
  }
  for(let i=0;i<3;i++){
    b.block('ink',[padX(i),.952,.089],[.116,.025,.124]);
    b.block(['cyan','amber','pink'][i],[padX(i),.971,.089],[.091,.017,.093]);
  }
});
export const capModel=(g:Game)=>model(g,'fader',b=>{
  b.block('ivory',[0,0,0],[.064,.034,.042]);
  b.block('ink',[0,.018,0],[.062,.005,.004]);
});

/** Original lettering and shapes, with the historical bill kept distinct
 * from the real-time show. Drawn into the game sign atlas once per show. */
function backdrop(c:OffscreenCanvasRenderingContext2D,w:number,h:number){
  c.save();c.scale(w/960,h/320);
  c.fillStyle='#090815';c.fillRect(0,0,960,320);
  for(let k=0;k<16;k++){
    c.fillStyle=k%2?'#1f1022':'#130d26';
    c.beginPath();c.moveTo(480,138);
    for(const i of [k,k+1])c.lineTo(480+800*Math.cos(i*pi/8),138+800*Math.sin(i*pi/8));
    c.fill();
  }
  for(const side of [-1,1]){
    c.save();c.translate(480,157);c.scale(side,1);
    for(let j=0;j<4;j++){
      c.fillStyle=['#ffbd41','#ff7534','#f34348','#d73265'][j];
      c.beginPath();c.moveTo(471,-118+j*33);c.lineTo(352,4+j*17);c.lineTo(379,4+j*18);c.lineTo(471,-78+j*34);c.fill();
    }
    c.restore();
  }
  const line=(text:string,y:number,width:number,size:number,color:string)=>{
    c.save();c.textBaseline='middle';c.textAlign='center';c.translate(480,y);
    c.font='900 '+size+'px "Garua Poster", Impact, sans-serif';
    c.scale(width/Math.max(1,c.measureText(text).width),1);
    c.fillStyle=color;c.fillText(text,0,0);c.restore();
  };
  line('CAUSA FM    /    SESIÓN EN VIVO',41,411,32,'#ffbd41');
  line('DOBLE HOJA',164,760,155,'#b52248');
  line('DOBLE HOJA',155,760,155,'#fff3ce');
  line(billing,272,592,44,'#ffb444');
  // Screens in the street atlas are bright enough for daylight. Bring
  // this one down for the night show to keep the dedication legible.
  c.fillStyle='rgba(0,0,0,.58)';c.fillRect(0,0,960,320);
  c.restore();
}

export class Venue {
  readonly origin:P3;
  readonly desk:P3;
  readonly booth:P3;
  readonly put:Place;
  private readonly bend:number;
  private pieces:{remove():void}[]=[];
  constructor(readonly g:Game) {
    const inner=courtyard(g);
    const [x,z]=inner?[185.04,272.39]:[190.57,280.46];
    this.bend=inner?.158:0;
    const height=floorAt(g.ctx,x+1.7,z);
    this.origin=[x,height+.47,z];
    this.put=(side,h,f)=>[x+f,this.origin[1]+h,z-side];
    this.desk=this.floor(0,6.976);
    this.booth=this.floor(0,7.55);
    // The foot solver raycasts the city. Give it the actual stage floor,
    // including the raised drum rug, only while this set is in use.
    const physics=g.ctx.physics;
    if(physics?.add) {
      const platform=(center:P3,half:P3)=>{
        const body=physics.add({shape:{type:'box',half},pos:center,quat:turn(),
          motion:'static',layer:LAYER.world,surface:7});
        this.pieces.push({remove:()=>physics.remove(body)});
      };
      platform(this.put(0,-.106,1.735),[2.534,.106,1.72]);
      platform(this.put(-.551,.057,1.012),[.931,.057,.849]);
      platform(this.atDesk(0,.52,0),[.62,.52,.34]);
    }
    this.add(deck(g),this.origin);
    this.add(consoleModel(g),this.desk);
    this.pieces.push(sheet(g,this.put(0,2.65,.238),yaw,3.803,1.254,backdrop,{kind:'screen',res:960,dist:38}));
  }
  floor(side:number,f:number) {
    const p=this.put(side+Math.min(3,Math.max(0,f-3.8))*this.bend,0,f);
    p[1]=floorAt(this.g.ctx,p[0],p[2],p[1]-.47);
    return p;
  }
  atDesk(x:number,h:number,z:number):P3 {
    return [this.desk[0]+z,this.desk[1]+h,this.desk[2]-x];
  }
  add(h:ReturnType<typeof model>,p:P3=this.origin,q:ArrayLike<number>=turn()):Thing{
    const t=thing(this.g,h,p,q);this.pieces.push(t);return t;
  }
  remove(){ for(const t of this.pieces)t.remove();this.pieces.length=0; }
}
