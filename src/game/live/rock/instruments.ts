import type { Game } from '../../game';
import type { P3 } from '../../types';
import { band, cap } from '../pena/luthier';
import { type Build, model, pi, tau } from './build';

type XY=[number,number];
function solid(b:Build,curve:XY[],front:string,side:string,z0:number,z1:number){
  const edge:XY[]=[];
  for(let i=0;i<curve.length;i++){
    const n=curve.length,[a,p,q,d]=[-1,0,1,2].map(k=>curve[(i+k+n)%n]);
    for(let k=0;k<4;k++){
      const t=k/4;
      const f=(j:number)=>p[j]+.5*t*(q[j]-a[j]+t*(2*a[j]-5*p[j]+4*q[j]-d[j]+t*(3*(p[j]-q[j])+d[j]-a[j])));
      edge.push([f(0),f(1)]);
    }
  }
  const trim=edge.map(([x,y]):XY=>[x*.967,y*.967]);
  b.add(cap(edge,z0,b.m(side),true),band(edge,z0,edge,z1-.004,b.m(side)),
    band(edge,z1-.004,trim,z1,b.m('ivory')),cap(trim,z1,b.m(front)));
}

export function electric(g:Game,bass=false,color=bass?'lagoon':'cherry') {
  return model(g,(bass?'bass':'guitar')+(color==='ink'?'-ink':''),b=>{
    const nut=bass?.642:.505, bridge=bass?-.156:-.132;
    // A solid slab with two different horns and hand-cut binding.
    solid(b,[[.152,0],[.219,.083],[.203,.115],[.112,.135],[.005,.1],
      [-.066,.09],[-.166,.144],[-.219,.141],[-.26,.099],[-.276,.024],[-.258,-.085],
      [-.187,-.153],[-.093,-.135],[-.008,-.081],[.086,-.104],[.151,-.072],[.142,-.037]],
      color,color,-.024,.024);
    solid(b,[[.106,0],[.135,.073],[.051,.078],[-.02,.068],[-.095,.074],[-.113,-.026],
      [-.073,-.079],[.029,-.067],[.091,-.051]],bass?'ink':'ivory','black',.0244,.0266);
    const end=bass?.071:.04;
    b.block('maple',[(nut+end)/2,0,.01],[nut-end,.052,.037]);
    b.block('ebony',[(nut+end)/2,0,.031],[nut-end,.054,.012]);
    b.block('ivory',[nut,0,.038],[.006,.052,.01]);
    const frets=bass?20:22;
    for(let f=1;f<=frets;f++){
      const x=bridge+(nut-bridge)*2**(-f/12);
      b.block('nickel',[x,0,.0378],[.0016,.054,.0016]);
      if([3,5,7,9,12,15,17,19].includes(f))for(const off of f===12?[-.011,.011]:[0])
        b.rod('ivory',[x+.009,off,.037],[x+.009,off,.038],.003,8);
    }
    b.block('maple',[nut+.072,.007,.017],[.15,.058,.027],0,0,.085);
    b.rod('maple',[nut+.138,.013,.003],[nut+.138,.013,.03],.033,15);
    const strings=bass?4:6;
    for(let i=0;i<strings;i++){
      const k=i/(strings-1)-.5, x=nut+.018+i*.12/(strings-1);
      b.rod('chrome',[x,.015,-.004],[x,.015,.041],.005);
      b.rod('nickel',[x,.022,.012],[x,.053,.012],.0026);
      b.block('chrome',[x,.055,.012],[.014,.009,.009]);
      b.block('chrome',[bridge,.063*k,.037],[.025,.009,.013]);
      b.wire(i<2?'chrome':'nickel',[[bridge-.008,.063*k,.044],[nut,.041*k,.043],[x,.015,.036]],bass?.00111:.00073);
    }
    b.block('chrome',[bridge,0,.028],[.038,.079,.009]);
    for(const x of [-.081,bass?.036:.019]) {
      b.block('iron',[x,0,.0295],[.036,.08,.008]);
      for(let n=0;n<2;n++) {
        b.block(n?'ink':'black',[x-.0075+.015*n,0,.034],[.014,.072,.004]);
        for(let i=0;i<strings;i++){
          const y=(i/(strings-1)-.5)*.056;
          b.rod('nickel',[x-.0075+.015*n,y,.035],[x-.0075+.015*n,y,.037],.002,6);
        }
      }
    }
    for(const [x,y] of [[-.15,-.097],[-.098,-.077],[-.049,-.059]]){
      b.rod('gold',[x,y,.024],[x,y,.033],.011,14);
      b.rod('ink',[x,y,.033],[x,y,.037],.009,14);
      b.block('ivory',[x,y+.005,.0376],[.0018,.005,.001]);
    }
    b.rod('chrome',[-.24,-.066,.011],[-.273,-.094,.011],.007);
    b.wire('rubber',[[-.273,-.094,.011],[-.291,-.132,-.009],[-.292,-.21,-.071],[-.26,-.236,-.149],[-.22,-.188,-.192],[-.23,-.09,-.206]],.003);
  });
}

export const kitMarks={
  snare:[.213,.65,.367], tom:[-.145,.875,.55], middle:[.146,.829,.55], floor:[-.421,.634,.28],
  hat:[.496,.905,.421],ride:[-.563,1.002,.614],crash:[.467,1.131,.644],
} satisfies Record<string,P3>;
export type Drum=keyof typeof kitMarks;
export const metals=['hat','ride','crash'] as const;
function tripod(b:Build,x:number,z:number,h:number){
  b.rod('chrome',[x,.054,z],[x,h,z],.011);
  b.rod('black',[x,h*.48,z],[x,h*.54,z],.016);
  for(let l=0;l<3;l++){
    const a=l*tau/3;
    b.rod('frame',[x,.235,z],[x+.14*Math.cos(a),.017,z+.14*Math.sin(a)],.009);
  }
}
function shell(b:Build,r:number,h:number,kick=false){
  b.rod('drum',[0,-h,0],[0,0,0],r,24);
  b.rod(kick?'ink':'paper',[0,0,0],[0,.004,0],r*.973,26);
  for(const y of [-h,-.007]) b.rod('chrome',[0,y,0],[0,y+.016,0],r+.004,27);
  b.rod(kick?'velvet':'paper',[0,.009,0],[0,.01,0],r*.946,26);
  for(let i=0;i<8;i++){
    const a=i*tau/8,x=(r+.005)*Math.sin(a),z=(r+.005)*Math.cos(a);
    b.rod('chrome',[x,-h,z],[x,.008,z],.0046,5);
    b.block('nickel',[x,-h*.51,z],[.016,h*.46,.012],a);
  }
}
export const drums=(g:Game)=>model(g,'kit',b=>{
  b.rod('black',[0,.44,0],[0,.5,0],.175,22);
  tripod(b,0,0,.47);
  b.group([0,.259,.764],0,pi*.5,0,()=>shell(b,.254,.451,true));
  b.ring('ivory',[0,.259,.777],.199,.003);
  b.ring('grille',[.105,.178,.777],.048,.006);
  for(const s of [-1,1]){
    b.rod('chrome',[.207*s,.19,.684],[.309*s,.008,.762],.013);
    b.rod('frame',[0,.448,.588],[.144*s,.733,.549],.013);
    b.rod('black',[.253*s,.02,.226],[.253*s,.042,.4],.046);
  }
  b.group([-.421,.624,.28],0,0,0,()=>shell(b,.172,.36));
  for(const x of [-.551,-.293])b.rod('chrome',[x,.008,.29],[x,.514,.29],.008);
  for(const x of [-.145,.146])
    b.group([x,x<0?.866:.82,.55],0,-.25,x*.1,()=>shell(b,x<0?.139:.123,.195));
  b.group([.213,.641,.367],0,-.078,.028,()=>shell(b,.166,.14));
  tripod(b,.213,.367,.556);
  for(const k of metals){
    const [x,y,z]=kitMarks[k];
    tripod(b,x,z,y+.054);
    b.rod('ink',[x,y+.027,z],[x,y+.06,z],.018);
  }
});
export const cymbal=(g:Game,k:typeof metals[number])=>model(g,k,b=>{
  const r=k==='hat'?.159:k==='ride'?.238:.212;
  const finish=k==='ride'?'bronze':'gold';
  b.spin(finish,[0,0,0],[[.008,.026],[.026,.02],[.062,.009],[r,-.004]],0,32);
  b.spin(finish,[0,0,0],[[r,-.004],[r,0],[.068,.013],[.045,.027],[.008,.037]],0,32);
  b.ring('bronze',[0,.004,0],r*.83,.0014,pi*.5);
  if(k==='hat')b.spin('bronze',[0,-.022,0],[[.015,-.02],[r,0],[r,.005],[.015,-.012]],0,28);
});
export const stick=(g:Game)=>model(g,'stick',b=>{
  b.spin('maple',[0,0,0],[[.0005,-.095],[.007,-.094],[.007,.19],[.004,.269],[.006,.275],[.005,.288],[.0005,.29]],0,8);
});

export const keys=(g:Game)=>model(g,'keys',b=>{
  for(const s of [-1,1]){
    b.rod('black',[-.375*s,.02,.448],[.37*s,.854,.448],.027);
    for(const [x,y] of [[s*.375,.026],[s*.37,.83]])b.rod('iron',[x,y,.26],[x,y,.598],.025);
  }
  b.rod('chrome',[0,.426,.419],[0,.426,.486],.04,16);
  b.block('ink',[0,.879,.443],[1.18,.099,.347]);
  b.block('cherry',[0,.927,.546],[1.182,.041,.151]);
  b.block('rubber',[0,.892,.615],[1.12,.068,.016]);
  // Five octaves plus top C. The sharps stop at E/F and B/C.
  for(let i=0;i<36;i++){
    const x=(i-17.5)*.028;
    b.block('ivory',[x,.942,.357],[.0268,.026,.168]);
    if(i<35&&i%7!==2&&i%7!==6)b.block('ink',[x+.014,.971,.398],[.017,.033,.101]);
  }
  for(let j=0;j<17;j++){
    const x=.057*(j-8);
    if(Math.abs(x)<.09)continue;
    b.rod(j%4===0?'ivory':'black',[x,.94,.532],[x,.962,.532],.012);
    b.block(j%3?'led':'amber',[x,.949,.58],[.018,.003,.007]);
  }
  b.block('black',[0,.953,.55],[.162,.012,.083]);
  b.block('cyan',[0,.961,.55],[.13,.004,.055]);
  b.wire('rubber',[[.49,.885,.622],[.488,.841,.652],[.43,.66,.642],[.36,.272,.609],[.41,.014,.61],[.51,.011,.72]]);
});

/** Microphone on a stand for whoever sings behind a guitar. The foot is at the
 * origin, the capsule at the height of the mouth, a hand's breadth behind it. */
export const standMic=(g:Game,h:number)=>model(g,'standmic-'+h.toFixed(2),b=>{
  b.rod('black',[0,0,0],[0,.022,0],.125,24);
  b.rod('chrome',[0,.02,0],[0,h-.2,0],.0095,10);
  b.rod('ink',[0,h*.55,0],[0,h*.55+.07,0],.016,12);
  b.rod('black',[0,h-.23,0],[0,h-.17,0],.017,12);
  b.rod('chrome',[0,h-.2,.02],[0,h-.045,-.2],.0065,8);
  b.rod('ink',[0,h-.06,-.18],[0,h-.012,-.262],.0145,12);
  b.rod('grille',[0,h-.016,-.256],[0,h,-.284],.024,14);
  b.wire('rubber',[[0,h-.06,-.175],[.02,h-.21,-.09],[.014,h-.36,-.004],[.013,h*.5,.012],[.013,.03,.012],[.07,.006,-.16],[.19,.006,-.4]],.0032);
});
export const mic=(g:Game)=>model(g,'mic',b=>{
  b.spin('ink',[0,0,0],[[.001,-.096],[.012,-.09],[.018,.073],[.012,.087],[.001,.09]],0,15);
  b.spin('grille',[0,.091,0],[[.002,-.031],[.026,-.02],[.03,-.001],[.028,.013],[.022,.023],[.009,.031],[.001,.031]],0,18);
  b.rod('chrome',[0,.091,0],[0,.095,0],.031,18);
  b.rod('orange',[0,-.068,0],[0,-.05,0],.014,15);
});
