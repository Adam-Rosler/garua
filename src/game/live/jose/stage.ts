import type { V3Like } from '../../../core/types';
import type { Body } from '../../cast';
import type { Game } from '../../game';
import type { Scr } from '../../script';
import type { P3 } from '../../types';
import { T, ahead } from '../../util';
import { lamp } from '../deuda/kit';
import { frame, near, performer } from '../sequence';
import { line, type Cue } from './lines';

/** «La Garza Dorada», one of the eleven houses of an invented chain. Its door
 * is the closed side door in the passage behind the invented Banco Tumi: the
 * sign hangs there for the length of this chapter, the door is always there. */
export const DOOR={pos:[38.47,86.6,90.68] as P3,yaw:1.498};
export const names={jose:'José',dario:'Darío',jose_sergio:'Sergio',tello:'Capitana Tello',hernando:'Hernando'};
export const results={
  ficha:T('La ficha dorada','The golden chip'),
  foto:T('La foto del pago','The payoff photo'),
  reservado:T('Testigo protegido','Protected witness'),
  grabado:T('Darío da la cara','Darío on the record'),
  declara:T('Sergio declara','Sergio testifies'),
  libro:T('El libro de cuentas','The ledger'),
  ley:T('La última llamada','The last call'),
  aire:T('Primera fila','Front row'),
  plata:T('Los lunes se cobra','Collection day')
};
export type Result=keyof typeof results;
export type Id='jose_casa'|'jose_teatro'|'jose_contratos'|'jose_amanecer';
export type Book=Partial<Record<Id,{current:Result;seen:Result[]}>>;
export function history(g:Game):Book{return g.acts?.data?.jose??{};}
export const say=(s:Scr,c:Cue,radio=false)=>s.say(line(c),radio?{fx:'radio'}:{});
export const mac=(s:Scr)=>s.who==='maca';
export function sergio(s:Scr,p:P3){
  return performer(s,'jose_sergio',p,{model:'m_adult_11',sex:'m',seed:8524,palette:{upper:'slate',lower:'black'}});
}
export function partners(s:Scr,mid:P3,y:number,apart=.54){
  const a=near(s,mid,y,0,-apart),b=near(s,mid,y,.07,apart);
  const jose=performer(s,'jose',a,{},b),dario=performer(s,'dario',b,{},a);
  return {jose,dario};
}
export function eyes(s:Scr,left:Body,right:Body,side=1){
  left.gaze(right.a);right.gaze(left.a);frame(s,[left,right],side);
}
export function bars(s:Scr,p:V3Like,y:number,night=false){
  // The gold and the blue sides of the footlights trade places in the finale.
  const lights:(()=>void)[]=[];
  for(const r of [-1,1]){
    const at=near(s,p,y,1.8,r*2.17);
    s.prop('ph:lantern_brass',at,y+.32*r,{solid:false,own:true});
    lights.push(lamp(s,ahead(at,y,0,0,.45),r===(night?-1:1)?[18,8.9,2.7]:[4.7,11,21],4.4));
  }
  lights.push(lamp(s,ahead(p,y,-1.72,.32,3.15),[18.5,14,10.5],5.5));
  return ()=>{for(const off of lights)off();};
}
export function programme(s:Scr,at:P3,y:number){
  const p=ahead(at,y,0,0,1.28);
  s.sheet(p,y,.92,1.64,(c,w,h)=>{
    c.scale(w/460,h/820);
    const grad=c.createLinearGradient(0,300,140,780);
    grad.addColorStop(0,'#151b33');grad.addColorStop(.56,'#7e2535');grad.addColorStop(1,'#351422');
    c.fillStyle=grad;c.fillRect(0,0,460,820);
    c.strokeStyle='#ddad75';c.lineWidth=2;c.strokeRect(20,20,420,780);
    c.fillStyle='#ffd19c';c.beginPath();c.arc(230,343,124,0,Math.PI*2);c.fill();
    // A cut-paper pier reflected in ripples, with two seats in the circle.
    for(let i=0;i<13;i++){c.fillStyle=i%2?'#762535':'#581c2c'; c.fillRect(77+i*3,335+12*i,306-i*6,i*.49+4);}
    c.fillStyle='#241c33';c.fillRect(56,320,282,11);
    for(let i=0;i<5;i++)c.fillRect(96+i*55,329,5,28+12*(i%2));
    for(const x of [227,254]){c.fillRect(x,297,20,24);c.beginPath();c.arc(x+10,297,10,0,Math.PI*2);c.fill();}
    c.fillStyle='#ffedc8';c.textAlign='center';
    c.font='600 19px sans-serif';c.fillText('T E M P O R A D A     /     X I',230,87);
    c.font='italic 700 61px Georgia, serif';c.fillText('Primera fila',230,558,374);
    c.font='700 22px sans-serif';c.fillText('UNA OBRA DE DARÍO',230,619);
    c.font='600 18px sans-serif';c.fillText('SÁBADOS     ·     20 H',230,756);
  },{kind:'panel',res:640});
  // Rigid sign supported by a pair of stacked stage crates.
  for(const u of [0,.34])s.prop('ph:crate_plastic_b',ahead(at,y,-.12,0,u),y,{solid:false,own:true});
  return p;
}
