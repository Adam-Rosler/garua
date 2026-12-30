import { kinds, weapons, type Gear, type Pose } from './api';
export const limit = 8;
export const colors = [0x69e8d4,0xffbd77,0xfe90bd,0x83c8ff,0xffe55c,0xcda1ff,0xff8970,0xabef76];
export const calls = ['Cóndor','Quilla','Cobre','Pacífico','Sol','Morada','Ají','Limón'];
export const moods = ['idle','run','jump','wave','dance','sit','brake','away'] as const;
export const words = [
  ['¡Habla, causa!', 'Hey, friend!'],['Sígueme', 'Follow me'],['¡Sube, sube!', 'Hop in!'],
  ['¿Una vuelta?', 'Race?'],['En camino', 'On my way'],['Te espero acá', 'I’ll wait here'],
  ['¡Qué buena!', 'Nice!'],['¡Gracias!', 'Thanks!'],['¡Chau!', 'Bye!']
] as const;
// Driveable waypoints from the city street-racing routes. Both clients use
// these exact metres and the relay is in charge of advancing the checkpoints.
export const circuits = [
  {title:['Vuelta al Kennedy','Kennedy sprint'], points:[[-42,210],[-292,105],[-345,-172],[-116,-245],[-165,-40],[-342,201],[-166,329],[-42,210]]},
  {title:['Costa Verde','Costa Verde'], points:[[-1076,453],[-1777,-68],[-1607,150],[-1099,458],[-735,935],[-910,615],[-1076,453]]},
  {title:['Postas del malecón','Clifftop relay'], points:[[-1480,-210],[-1100,238],[-930,337],[-720,710],[-620,880],[-460,966],[-309,1067],[-152,1087]], cooperative:true}
] as const;
export const relayIndex=2;
export { validCode } from './invitation';
export const isInt=(n:unknown,a:number,b:number):n is number=>typeof n==='number' && Number.isInteger(n) && n>=a && n<=b;
export const inCity=(x:unknown,z:unknown)=>isInt(x,-36000,36400) && isInt(z,-26000,26800);
const stances=['free','ready','reload','aim'] as const;
/** One number from 0 to 63 for the weapon in the hand. */
export const packGear=(g?:Gear)=>g&&g.weapon!=='fists'?weapons.indexOf(g.weapon)+4*stances.indexOf(g.stance)+16*(g.shots&3):0;
export const readGear=(n:number):Gear=>({weapon:weapons[n%4],stance:stances[Math.floor(n/4)%4],shots:Math.floor(n/16)});
/** Shots or blows since the last message. Only with the same weapon still in the hand: putting away and drawing are not shots. */
export const newShots=(was?:Gear,now?:Gear)=>was&&now&&now.weapon!=='fists'&&now.weapon===was.weapon?now.shots-was.shots&3:0;
/** The ninth number, the weapon, goes only to a relay and to players that know it. An older one refuses it. */
export function encodePose(p:Pose,gear=false):number[]{
  const out=[Math.round(10*p.x),Math.round(10*p.y),Math.round(10*p.z),Math.round(100*Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))),
    kinds.indexOf(p.kind),p.lead==='teo'?1:0,Math.round(Math.max(-120,Math.min(120,p.speed))*10),moods.indexOf(p.action??'idle')];
  if(gear)out.push(packGear(p.gear));
  return out;
}
export function validPose(p:unknown,gear=false):p is number[]{
  return Array.isArray(p) && (p.length===8 || gear && p.length===9 && isInt(p[8],0,63)) && inCity(p[0],p[2]) && isInt(p[1],-1200,18000) && isInt(p[3],-315,315) &&
    isInt(p[4],0,kinds.length-1) && isInt(p[5],0,1) && isInt(p[6],-1200,1200) && isInt(p[7],0,moods.length-1);
}
export function decodePose(p:number[]):Pose {
  return {x:p[0]/10,y:p[1]/10,z:p[2]/10,yaw:p[3]/100,kind:kinds[p[4]],lead:p[5]?'teo':'maca',speed:p[6]/10,action:moods[p[7]],...(p.length>8?{gear:readGear(p[8])}:{})};
}
