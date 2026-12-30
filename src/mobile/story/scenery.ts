import * as T from 'three';
import type {SetPiece} from './script';

type XYZ=[number,number,number];
const warm=0xf4b85d,ink=0x25262e,wood=0x834831,ivory=0xffefd1,silver=0xb4bcc0,red=0xa32237;

// Each dressed set is a single small, indexed vertex-colour mesh. None of
// the episode props needs a texture, shadow pass or extra light on the phone.
export class Shape{
  private xyz:number[]=[];
  private rgb:number[]=[];
  private indices:number[]=[];
  private c=new T.Color();
  quad(a:XYZ,b:XYZ,c:XYZ,d:XYZ,color:number){
    const i=this.xyz.length/3;
    this.xyz.push(...a,...b,...c,...d);
    this.c.setHex(color);
    if(color===0xffdd8a||color===0xffef8b||color===0xffb314||color===0xf8262d)this.c.multiplyScalar(4.8);
    for(let n=0;n<4;n++)this.rgb.push(this.c.r,this.c.g,this.c.b);
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    const a=x-w/2,b=x+w/2,c=y-h/2,e=y+h/2,f=z-d/2,g=z+d/2;
    this.quad([a,c,f],[a,e,f],[b,e,f],[b,c,f],color);
    this.quad([a,c,g],[b,c,g],[b,e,g],[a,e,g],color);
    this.quad([a,c,f],[a,c,g],[a,e,g],[a,e,f],color);
    this.quad([b,c,f],[b,e,f],[b,e,g],[b,c,g],color);
    this.quad([a,e,f],[a,e,g],[b,e,g],[b,e,f],color);
    this.quad([a,c,f],[b,c,f],[b,c,g],[a,c,g],color);
  }
  post(x:number,y:number,z:number,r:number,h:number,color:number){
    const p=(i:number,dy:number):XYZ=>[x+r*Math.cos(i*Math.PI/6),y+dy,z+r*Math.sin(i*Math.PI/6)];
    for(let i=0;i<12;i++){
      this.quad(p(i,0),p(i,h),p(i+1,h),p(i+1,0),color);
      this.quad([x,y+h,z],p(i+1,h),p(i,h),[x,y+h,z],color);
    }
  }
  build(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.indices);g.computeVertexNormals();
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x0d0804});
    return new T.Mesh(g,material);
  }
}
export type SetMesh=ReturnType<Shape['build']>;
export function release(mesh?:SetMesh){
  if(!mesh)return;
  mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();
}

export function scenery(piece:SetPiece){
  const s=new Shape(),b=s.box.bind(s),post=s.post.bind(s);
  const stool=(w:number,h:number)=>{
    for(const x of [-1,1])for(const z of [-1,1])b(x*(w*.5-.06),h*.5,z*.245,.073,h,.073,wood);
    b(0,h-.037,0,w,.074,.64,0xcc865b);
    b(0,h-.14,.21,w-.05,.14,.06,wood);
  };
  const book=(x:number,y:number)=>{
    b(x,y+.018,0,.49,.035,.34,0x50342a);
    b(x,y+.048,0,.463,.032,.31,ivory);
    b(x,y+.065,0,.013,.008,.31,wood);
    for(let i=-2;i<=2;i++)for(const side of [-1,1])b(x+side*.117,y+.066,i*.047,.17,.004,.009,i===2?red:ink);
  };
  const crate=(x:number,y:number,z:number)=>{
    b(x,y+.22,z,.72,.44,.47,0xaf7249);
    for(const xx of [-.22,.22])b(x+xx,y+.23,z,.054,.48,.49,ink);
    b(x,y+.26,z+.237,.23,.11,.007,ivory);
    b(x,y+.26,z+.243,.15,.04,.005,red);
  };
  switch(piece){
    case 'ledger':stool(.83,.8);book(0,.8);break;
    case 'desk':
      stool(1.64,.84);book(-.29,.84);
      post(.58,.85,-.06,.12,.03,ink);post(.58,.88,-.06,.017,.53,warm);
      post(.58,1.26,-.06,.17,.17,0x198963);post(.58,1.21,-.06,.12,.055,0xffef8b);
      b(.22,.86,.10,.23,.03,.14,ivory);b(.23,.88,.10,.05,.01,.05,red);
      post(.19,.85,-.11,.042,.085,ink);break;
    case 'podium':
      for(let i=-1;i<=1;i++)b(i*1.6,.045,0,1.59,.09,2,0x704133);
      for(const side of [-1,1]){
        b(side*2.12,1.39,-.85,.1,2.8,.1,warm);
        for(let i=0;i<8;i++)b(side*(2.10-.104*i),1.42,-.78-.06*(i%2),.12,2.75,.12,i%2===0?red:0x7a1e30);
        for(let i=0;i<6;i++)b(side*(2.2-i*.37),.12,.94,.15,.09,.1,warm);
      }
      b(0,2.84,-.8,4.79,.23,.2,red);b(0,2.69,-.8,4.79,.065,.2,warm);
      for(let i=-5;i<=5;i++)b(i*.41,2.86,-.69,.08,.08,.05,0xffdd8a);
      break;
    case 'cart':
      b(0,.62,0,1.43,.66,.73,red);b(0,.79,0,1.49,.074,.78,warm);
      b(0,.98,0,1.6,.09,.88,silver);b(0,1.04,0,1.41,.052,.58,ink);
      for(const x of [-.6,.6]){
        b(x,1.62,-.28,.042,1.34,.042,silver);
        for(const z of [-.29,.29])b(x,.22,z,.23,.43,.11,ink);
      }
      for(let i=-4;i<=4;i++)b(i*.19,2.23,0,.19,.12,1.1,i%2?ivory:red);
      for(let i=-3;i<=3;i++){
        b(i*.17,1.08,.12,.024,.025,.72,ivory);
        for(let j=-1;j<=1;j++)b(i*.17,1.10,j*.14,.103,.086,.113,0x9f4831);
      }
      break;
    case 'blue':case 'green':case 'orange':case 'wing':{
      const col={blue:0x2374c5,green:0x2c9263,orange:0xd86626,wing:0xc61d37}[piece];
      b(0,.32,0,.47,.61,.29,col);b(0,.48,.08,.51,.18,.21,col);
      b(0,.20,.18,.35,.23,.12,ink);
      for(const x of [-.145,.145])b(x,.33,.051,.043,.627,.292,ink);
      b(0,.48,.194,.17,.097,.01,ivory);b(0,.49,.203,.119,.032,.01,col);
      break;
    }
    case 'case':case 'box':case 'lunch':{
      const col=piece==='case'?ink:piece==='lunch'?0x39835a:0x35648f;
      const h=piece==='lunch'?.17:.34;
      stool(.84,.64);b(0,.64+h*.5,0,.55,h,.38,col);
      b(0,.64+h*.77,0,.573,.038,.403,piece==='lunch'?ivory:silver);
      for(const x of [-.17,.17])b(x,.64+h*.74,.208,.044,.06,.022,warm);
      for(const x of [-.09,.09])b(x,.67+h,0,.025,.065,.036,ink);
      b(0,.708+h,0,.207,.019,.036,ink);break;
    }
    case 'cash':crate(-.38,0,0);crate(.38,0,0);crate(0,.48,.065);break;
    case 'radio':
      stool(.81,.76);b(0,.93,0,.54,.34,.23,ink);b(0,1.02,.128,.42,.07,.02,warm);
      for(let i=0;i<4;i++)b(0,.825+i*.035,.126,.43,.011,.013,silver);
      post(.18,1.10,0,.009,.42,silver);break;
    case 'truck':
      // Reinforced crate with a thin reflective side stripe on the truck bed.
      b(0,2.09,-1.24,2.31,2.24,4.76,0x425164);
      b(0,1.53,-1.24,2.34,.16,4.79,warm);
      b(0,1.33,-1.24,2.34,.05,4.79,silver);
      for(const x of [-1.08,0,1.08])b(x,2.08,-3.65,.059,2.21,.056,silver);
      for(const x of [-.91,.91]){
        b(x,1.04,-3.65,.19,.25,.08,0xf8262d);
        b(x,3.1,-3.65,.125,.075,.08,0xffdd8a);
        post(x,3.2,-3.22,.093,.123,0xffb314);
      }
      for(const sign of [-1,1]){
        b(sign*.59,2.42,-3.65,.54,.32,.075,ink);
        for(let n=0;n<3;n++)b(sign*.59,2.31+n*.11,-3.69,.53,.023,.037,silver);
        b(sign*.195,2.03,-3.68,.036,1.75,.063,silver);
        b(sign*.29,1.84,-3.74,.28,.055,.056,ink);
        for(let n=0;n<6;n++)b(sign*1.16,2.07,-3.45+n*.87,.063,2.2,.074,0x84909d);
      }
      break;
    case 'van':return;
  }
  return s.build();
}

export const rooftop={x:-186.8,z:-56.9,w:10.8,d:22};
export function terrace(){
  const {w,d}=rooftop,s=new Shape(),b=s.box.bind(s);
  b(0,-.342,0,w,.68,d,0xa9907f);
  for(let i=-4;i<=4;i++)b(i,0,0,.012,.008,d,0x69544e);
  for(let i=-10;i<=10;i++)b(0,0,i,w,.008,.012,0x69544e);
  for(const sign of [-1,1]){
    b(w*.5*sign,.14,0,.23,.42,d,ivory);
    b(0,.14,d*.5*sign,w,.42,.23,ivory);
    for(let i=-5;i<=5;i++)b(w*.5*sign,.59,i*2,.075,.9,.075,ink);
    for(let i=-2;i<=2;i++)b(i*2,.59,d*.5*sign,.075,.9,.075,ink);
    b(w*.5*sign,1.02,0,.08,.087,d,ink);
    b(0,1.02,d*.5*sign,w,.087,.08,ink);
    b(sign*4,.32,sign*8,1.26,.68,1.28,wood);
    for(const x of [-.34,0,.34])s.post(sign*4+x,.63,sign*8,.25,1.25-Math.abs(x),0x486649);
  }
  b(-3,1.49,8.6,3,3,3.72,0xb96b4e);b(-3,3.08,8.6,3.3,.17,3.92,ivory);
  b(-1.48,1.12,8.6,.06,2.24,1.26,0x427375);b(-1.4,1.07,8.11,.11,.09,.06,warm);
  return s.build();
}
