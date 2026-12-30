import { Color } from 'three';
import type { LandmarkKit } from './kit';

// Static architectural model for the Centro route. The relief and the tiny
// llama on the helmet are visible from the front on the guide's walking stop.
type XYZ=[number,number,number];
export function buildPlaza(k:LandmarkKit) {
  const stone=0xdbccae,ivory=0xf1ebdd,sand=0xc1a681,grey=0x997c66,basalt=0x69584d,
    cast=0x3d3730,bronze=0x57493a,leaf=0xa47d49,patina=0x596054,shadow=0x302d2c;
  const tau=Math.PI*2;
  // Ellipsoids and tapered, articulated segments. Vertex normals use inverse
  // radii so the sculpted shapes keep their modelling under raking light.
  function oval(c:number,[x,y,z]:XYZ,[rx,ry,rz]:XYZ,tip=0,bank=0,n=7) {
    const p=k.matte,a=p.vertexCount,h=Math.ceil(n*.59);
    const col=new Color(c),ct=Math.cos(tip),st=Math.sin(tip),cb=Math.cos(bank),sb=Math.sin(bank);
    const rotate=(u:number,v:number,w:number):XYZ=>{
      const Y=v*ct-w*st;
      return [u*cb-Y*sb,u*sb+Y*cb,v*st+w*ct];
    };
    for(let j=0;j<=h;j++){
      const q=Math.PI*(j/h-.5),f=Math.cos(q),v=Math.sin(q);
      for(let i=0;i<n;i++){
        const u=f*Math.cos(tau*i/n),w=f*Math.sin(tau*i/n);
        const [X,Y,Z]=rotate(rx*u,ry*v,rz*w);
        p.vertex(x+X,y+Y,z+Z,...rotate(u/rx,v/ry,w/rz),col.r,col.g,col.b,.95+.05*v);
        const A=a+j*n+i,B=a+j*n+(i+1)%n;
        if(j<h){if(j>0)p.tri(A,A+n,B);if(j<h-1)p.tri(B,A+n,B+n);}
      }
    }
  }
  function limb(c:number,a:XYZ,b:XYZ,r:number,s=r,n=7) {
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],h=Math.hypot(x,y,z);
    const d=Math.max(.0001,Math.hypot(x,z));
    const U:XYZ=[z/d,0,-x/d],V:XYZ=[-x*y/d/h,d/h,-z*y/d/h];
    if(!x&&!z){U[0]=1;V[2]=-Math.sign(y);}
    const p=k.matte,o=p.vertexCount,C=new Color(c);
    for(const [q,rad] of [[a,r],[b,s]] as [XYZ,number][]){
      for(let i=0;i<n;i++){
        const t=tau*i/n,l=Math.cos(t),m=Math.sin(t);
        const A=U[0]*l+V[0]*m,B=U[1]*l+V[1]*m,D=U[2]*l+V[2]*m;
        p.vertex(q[0]+rad*A,q[1]+rad*B,q[2]+rad*D,A,B,D,C.r,C.g,C.b);
      }
    }
    for(let i=0;i<n;i++){
      const a=o+i,b=o+(i+1)%n;
      p.tri(a,b,a+n);p.tri(b,b+n,a+n);
      if(i!==0&&i<n-1){p.tri(o,b,a);p.tri(o+n,a+n,b+n);}
    }
  }
  // A low granite base with stepped projections at both ends. Leave a reveal
  // between successive stone courses and darken the lips under the cornices.
  const tier=(y:number,w:number,h:number,d:number,c:number,f=1)=>
    k.box(0,y,0,w,h,d,c,{taperX:f,taperZ:f,aoBot:.8,jitter:.022,skipBottom:true});
  tier(0,10.5,.18,10.4,basalt);
  tier(.18,10.15,.17,10.06,grey);
  tier(.35,9.9,.22,9.77,sand);
  tier(.57,9.16,.16,9.1,basalt);
  tier(.73,9,.32,8.7,grey,.95);
  for(let i=0;i<3;i++)tier(1.05+i*.57,8.55,.562,8.25,i===2?0xab917a:0xa88c75);
  tier(2.75,8.59,.12,8.29,basalt);tier(2.87,8.61,.23,8.31,sand,.89);
  for(let j=0;j<8;j++){
    const w=7.08-j*.228;
    k.box(0,3.09+.756*j,0,w,.757,w-.22,stone,{aoBot:.975,taperX:1-.228/w,taperZ:1-.228/(w-.22),jitter:.013});
  }
  tier(9.13,5.19,.19,4.99,grey,1.04);tier(9.32,5.55,.47,5.36,stone,1.005);
  tier(9.79,5.69,.17,5.53,ivory);tier(9.96,5.6,.5,5.43,stone,.92);
  tier(10.46,5.12,.69,4.99,stone,.68);
  tier(11.15,3.44,.07,3.53,shadow);
  for(const sign of [-1,1]){
    k.box(0,.5,sign*4.47,2.79,1.05,.89,grey);
    k.box(0,1.55,sign*4.28,2.74,1.56,1.04,sand);
    k.box(0,3.11,sign*3.96,2.71,.38,1.34,grey,{taperX:.84,taperZ:.89});
    k.box(0,3.49,sign*3.95,2.4,.165,1.23,ivory);
    k.box(0,1.8,sign*4.817,.95,1.06,.085,shadow);
    oval(bronze,[0,2.33,sign*4.86],[.35,.41,.06]);
    for(const [x,y,w,h]of [[0,.8,.81,.62],[-2.22,1.41,.76,.63],[2.22,1.41,.77,.64]]){
      k.box(x,y,sign*(x===0?4.934:4.15),w,h,.08,cast);
    }
    for(const x of [-1,1]){
      // The two sculptural groups sit on the stone shoulders.
      for(let j=0;j<3;j++){
        const z=sign*(.44+j*.72),X=x*(3.51+j*.04);
        oval(stone,[X,4.48,z],[.45,1.28,.52],(j-1)*.34,.08*x);
        oval(ivory,[X,5.63,z],[.34,.44,.34]);
      }
      for(let i=0;i<6;i++)
        oval(0xe1d7bf,[x*(1.27+i*.22),9.48-i*.16,sign*2.61],[.26,.62,.32],-.13*sign,.67*x);
      oval(ivory,[x*1.78,9.55,sign*2.71],[.39,.94,.41],0,x*.87);
      oval(stone,[x*1.18,10.1,sign*2.78],[.27,.36,.29]);
    }
  }
  // La Patria and the bronze crest. This is a fixed marble relief.
  const robes:[number,number][]=[[.62,0],[.69,.21],[.47,1.54],[.395,1.85],[.46,2.22],[.36,2.49],[.11,2.63]];
  k.lathe(0,3.65,3.86,robes,12,ivory,{flat:true});
  for(let i=-2;i<=2;i++)
    limb(0xf5f1e6,[i*.24,3.78,4.42-.047*i*i],[i*.08,5.75,4.23-.011*i*i],.103,.049,5);
  oval(stone,[0,6.46,3.93],[.235,.31,.25]);
  oval(bronze,[0,6.64,3.88],[.32,.235,.344]);
  for(const s of [-1,1]){
    limb(ivory,[s*.27,6.01,3.86],[s*.69,6.63,3.89],.155,.143);
    limb(ivory,[s*.69,6.63,3.89],[s*.805,7.42,3.56],.131,.103);
    oval(leaf,[s*.298,6.83,3.92],[.077,.23,.071],0,-s*.9);
    for(let i=0;i<6;i++)oval(i%2?patina:leaf,[s*(.89+Math.sin(i*.53)*.128),7.34+i*.3,3.57],[.095,.252,.128],0,(i%2?.73:-.43)*s,6);
  }
  k.box(0,7.42,3.03,1.908,1.662,1.041,stone);
  for(let j=0;j<3;j++)k.box(0,7.81+j*.402,3.557,[1.19,1.58,1.1][j],.07,.028,grey);
  // The wordplay in the route dialogue is about this animal, a very small
  // detail on the original sculpture. Side-on profile for the plaza view.
  oval(leaf,[.012,6.996,4.009],[.203,.096,.079]);
  limb(leaf,[-.142,6.962,4.009],[-.194,7.216,4.009],.077,.044);
  oval(leaf,[-.22,7.218,4.009],[.096,.056,.051]);
  for(const s of [-1,1]){
    limb(leaf,[-.194,7.221,4+s*.03],[-.165,7.344,4+s*.056],.027,.004);
    limb(leaf,[s*.125,6.98,4.015],[s*.106,6.804,4.02],.04,.026);
  }
  // Bronze equestrian silhouette above a rough sloping block. No moving parts.
  for(let i=0;i<5;i++)oval(i%2?grey:stone,[0,11.23,-1.52+i*.765],[1.28-i*.09,.29+.07*i,.722]);
  oval(cast,[0,13.1,-.15],[.671,.84,1.726],-.116,0,12);
  oval(bronze,[0,13.1,-1.14],[.773,.87,.81],0,0,10);
  oval(bronze,[0,13.76,1.226],[.491,1.248,.63],.548,0,10);
  oval(cast,[0,14.427,1.98],[.34,.432,.782],.59,0,10);
  oval(shadow,[0,14.159,2.562],[.277,.232,.308]);
  for(const s of [-1,1]){
    limb(cast,[s*.215,14.63,1.82],[s*.239,15.116,1.703],.1,.017);
    for(const f of [-1,1]){
      const x=s*.428,z=f*1.132;
      const top:XYZ=[x,13,z],joint:XYZ=[x,12.342,z+f*s*.312],hoof:XYZ=[x,11.54+f*.125,z+f*s*.164];
      limb(bronze,top,joint,.259,.136);oval(cast,joint,[.15,.187,.177]);
      limb(cast,joint,hoof,.11,.081);oval(shadow,hoof,[.132,.107,.207]);
    }
    limb(leaf,[s*.338,14.267,2.156],[s*.26,14.57,.631],.031,.027,5);
    limb(cast,[s*.221,14.97,-.133],[s*.258,14.52,.627],.157,.091);
    limb(bronze,[s*.37,14.071,-.23],[s*.677,13.375,.234],.183,.191);
    limb(shadow,[s*.676,13.38,.232],[s*.676,12.653,.072],.152,.121);
    oval(cast,[s*.271,14.11,-.958],[.346,1.414,.365],.934,.157*s);
  }
  limb(shadow,[0,13.62,-1.61],[.15,12.68,-2.05],.22,.13);
  limb(cast,[.15,12.68,-2.05],[.16,11.79,-1.82],.139,.06);
  k.lathe(0,13.683,-.23,[[.58,0],[.343,.64],[.44,1.18],[.346,1.462],[.158,1.511]],10,cast);
  oval(bronze,[0,15.491,-.19],[.254,.352,.249]);
  oval(shadow,[0,15.71,-.231],[.283,.214,.274]);
}
