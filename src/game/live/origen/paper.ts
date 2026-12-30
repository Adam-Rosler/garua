import type { Body } from '../../cast';
import type { Scr } from '../../script';
import { ahead, yawTo } from '../../util';
import { lamp } from '../deuda/kit';
import { near } from '../sequence';

type Exhibit = 'ruta'|'turno'|'azotea';
type Ink = OffscreenCanvasRenderingContext2D;

/** Diegetic inserts. The same red ink on the three props is the visual link
 * between Pepa’s rally book, Vincho’s radio tape and Ceci’s pay slips. */
function print(c:Ink, w:number, h:number, kind:Exhibit) {
  c.save(); c.scale(w/660,h/360);
  const ink='#1e3548', red='#9e291d', paper=c.createLinearGradient(0,0,625,195);
  paper.addColorStop(0,'#e3d2ae'); paper.addColorStop(.47,'#fff5d9');
  paper.addColorStop(.5,'#d5c9a8'); paper.addColorStop(.53,'#fff5da'); paper.addColorStop(1,'#e7daba');
  c.fillStyle=paper;c.fillRect(0,0,660,360);
  const txt=(text:string,x:number,y:number,px:number,color=ink,italic=false)=>{
    c.fillStyle=color;c.font=(italic?'italic 600 ':'700 ')+px+'px '+(italic?'"Garua Press", Georgia, serif':'"Garua Text", sans-serif');
    c.fillText(text,x,y,635-x);
  };
  const stroke=(points:number[][],width=2,color=ink)=>{
    c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.strokeStyle=color;
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();
  };
  const circle=(x:number,y:number,r:number,color:string)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  };
  // Low-contrast paper fibres, stable on re-upload after GPU recovery.
  let seed=1483179;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let i=0;i<8900;i++){
    c.fillStyle=rnd()<.6?'#41290b13':'#fff7df52';c.fillRect(rnd()*660,rnd()*360,rnd()*2.4,.95);
  }
  if(kind==='ruta'){
    for(let x=30;x<660;x+=37)circle(x,14,5.5,'#46392a');
    txt('PEPA   /   MACA',28,71,31);txt('HOJA',374,70,22);
    txt('26',516,84,67,red,true);stroke([[27,96],[625,96]],3);
    for(let i=0;i<3;i++){
      const y=145+i*73, r=i===1?-1:1;
      txt(['100','60','150'][i],43,y+14,38,ink,true);
      stroke([[210,y+23],[210,y],[210+r*25,y-17],[210+r*63,y-17]],6);
      stroke([[210+r*47,y-32],[210+r*65,y-17],[210+r*47,y-3]],6);
      txt(['D larga','¡cierra!','a fondo'][i],375,y+12,36,i===1?red:ink,true);
      stroke([[27,y+36],[627,y+36]],1,'#38597e82');
    }
  }else if(kind==='turno'){
    c.translate(119,41);c.rotate(-.026);
    c.shadowColor='#160f09b0';c.shadowOffsetX=7;c.shadowOffsetY=8;c.shadowBlur=12;
    c.fillStyle='#232423';c.beginPath();c.roundRect(0,0,424,279,15);c.fill();c.shadowBlur=c.shadowOffsetX=c.shadowOffsetY=0;
    c.fillStyle='#e9e4d3';c.fillRect(24,24,376,192);
    c.fillStyle='#b74024';c.fillRect(24,169,376,18);c.fillStyle='#c29441';c.fillRect(24,189,376,9);
    txt('A',37,67,34);txt('Vincho',97,65,36,ink,true);txt('04:40',271,63,33,red,true);
    c.fillStyle='#292a26';c.fillRect(60,84,305,75);
    c.fillStyle='#69523a';c.fillRect(143,105,138,35);
    for(const x of [105,319]){
      circle(x,122,29,'#dcd7c7');circle(x,122,21,'#141514');
      for(let i=0;i<6;i++)circle(x+19*Math.cos(i*Math.PI/3),122+19*Math.sin(i*Math.PI/3),3.1,'#ddd8c8');
    }
    stroke([[51,273],[72,228],[350,228],[372,273]],3,'#626561');
    for(const x of [14,410])for(const y of [14,266]){
      circle(x,y,6,'#999c91');stroke([[x-3,y+3],[x+3,y-3]],1.8,'#1f2421');
    }
    txt('NORMAL   /   60',135,259,18,'#c6c0ac');
  }else{
    txt('PLANILLA',23,52,33);txt('LIMPIEZA   /   2.ª QUINCENA',341,50,19);
    for(let i=0;i<12;i++){
      const y=89+(i%6)*41,x=i<6?24:353;
      txt(String(i+1).padStart(2,'0'),x,y+5,18);
      stroke([[x,y+14],[x+264,y+14]],1.5,'#71654b7f');
      const path:number[][]=[];
      for(let j=0;j<23;j++)path.push([x+44+j*6+9*Math.sin(j*1.7),y+7*Math.sin(j*1.5+i)-rnd()*15]);
      stroke(path,2.3,'#234572');
      txt('S/',x+223,y+5,17);
    }
    c.translate(453,224);c.rotate(-.21);c.strokeStyle=red;c.lineWidth=4;c.strokeRect(-16,-6,179,93);
    txt('CONFORME',2,19,19,red);txt('José',23,68,52,red,true);
  }
  c.restore();
}

export async function documentShot(s:Scr,kind:Exhibit,b:Body){
  const y=yawTo(b.pos,s.pos)+.16;
  const base=near(s,b.pos,y,.57,.33), p=ahead(base,y,0,0,.471);
  s.prop('ph:stool_wood',base,y-.18,{solid:false,own:true});
  s.prop('ph:notebook_open',ahead(base,y,0,0,.45),y,{solid:false,own:true});
  s.sheet(p,y,.33,.18,(c,w,h)=>print(c,w,h,kind),{kind:'matte',res:1800,pitch:-Math.PI/2});
  const off=lamp(s,ahead(p,y,.22,-.54,.94),[1.42,1.17,.9],1.8);
  const tape=kind==='turno';
  s.shot({from:ahead(p,y,.24,.087,.405),to:ahead(p,y,.11,-.024,tape?.313:.38),
    look:p,fov:31,fovTo:tape?27:30,clear:false,dur:3.15,ease:'io',hand:.005});
  await s.wait(3.1);off();
}
