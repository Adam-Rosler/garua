import * as T from 'three';
import {Batch,cylinder,remove} from '../interior/mesh';
import type {Room,Obstacle,Interaction} from '../interior';
import {lettering,plaque,rect,shade,stock,texture} from './art';
import {miniature} from './miniatures';
import './shop.css';

const W=3.46,D=4.92,H=3.5;
const turn=Math.PI/2,blue=0x203457,orange=0xee5d27,white=0xf2e9d9,chrome=0x9ba6ab,wood=0xaa7852;
const spin={x:.99,z:.02};
const cyl=new T.CylinderGeometry(.5,.5,1,48);
const lampshade=new T.CylinderGeometry(.32,.5,1,20);

function graphics(){
  return texture(1024,1024,p=>{
    plaque(p,0,0,512,256);
    rect(p,512,0,512,256,shade(p,0,256,'#22385d','#0f1f3d'));
    lettering(p,'ZOLADI',768,68,92,431,'#ff8140',true);
    lettering(p,'Centro Latino  ·  Tienda 30',768,155,33,454,'#fff3d9');
    lettering(p,'Av. José Pardo 610',768,209,32,422,'#fff3d9');
    stock(p,0,256,512,256,8,4,10);
    stock(p,512,256,512,256,8,4,3);
    rect(p,0,512,512,256,'#152947');rect(p,0,512,512,24,'#ec5c29');
    lettering(p,'RELÁMPAGO',256,625,70,455,'#ffefdd',true);
    lettering(p,'GARÚA    /    COLECCIÓN',256,714,32,424,'#ff8840');
    rect(p,512,512,512,256,'#1c795f');
    lettering(p,'SALIDA',768,634,102,455,'#f2fffc');
    rect(p,0,768,512,256,'#e7dfd4');
    for(let i=0;i<4;i++){
      const left=i*128;
      rect(p,left+1,769,126,254,shade(p,769,254,'#778da1','#ccb592'));
      rect(p,left+14,826,96,68,'#4f5460');
      rect(p,left+14,826,96,11,'#d5744c');
      for(let y=0;y<3;y++)rect(p,left+8,914+y*17,112,2,'#b8ada4');
    }
    rect(p,512,768,512,256,'#fcf0d4');rect(p,512,768,512,59,'#ed652c');
    lettering(p,'HORARIO',768,798,37,426,'#fffcdf');
    lettering(p,'LUN – SÁB    10:00 – 20:00',768,894,33,457);
    lettering(p,'DOMINGO    13:00 – 18:00',768,959,33,457);
  });
}

function tiles(){
  const map=texture(512,512,p=>{
    rect(p,0,0,512,512,'#928b83');
    for(let i=0;i<8;i++)for(let j=0;j<10;j++){
      rect(p,i*64+.68,j*51.2+.5,63.1,50.36,(i+j)%2?'#e4dfd6':'#dfdace');
    }
    for(const x of [95,416]){
      const g=p.createRadialGradient(x,263,0,x,263,128);
      g.addColorStop(0,'#fffce8b0');g.addColorStop(1,'#fffce800');rect(p,x-128,135,256,256,g);
    }
    for(let i=0;i<4;i++){
      p.save();p.translate(256,256);p.rotate(i*turn);
      rect(p,-256,-256,512,100,shade(p,-256,100,'#372e2cbf','#362e2b00'));p.restore();
    }
    p.save();p.translate(256+spin.x*256/W,256+spin.z*256/D);p.scale(1,W/D);
    const g=p.createRadialGradient(0,0,32,0,0,74);
    g.addColorStop(0,'#191422dc');g.addColorStop(1,'#19142200');rect(p,-75,-75,150,150,g);p.restore();
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(W*2,D*2),new T.MeshBasicMaterial({map}));
  mesh.rotation.x=-turn;map.flipY=true;
  return mesh;
}

export function displayRoom(es:boolean):Room{
  const group=new T.Group();group.name='Zoladi Perú';
  const obstacles:Obstacle[]=[],actions:Interaction[]=[];
  const shell=new Batch(),glow=new Batch(),print=new Batch(),floor=tiles(),deck=new Batch();
  const block=(x:number,z:number,width:number,depth:number)=>obstacles.push({x,z,width,depth});
  const see=(x:number,z:number,range:number)=>actions.push({x,z,range,action:'collection',label:es?'Ver colección':'View collection'});
  const top=H-.12;
  shell.solid(0,H+.05,0,W*2,.10,D*2,0xfef5e2);
  for(const side of [-1,1]){
    shell.solid(side*(W+.05),H/2,0,.10,H,2*D,0xf9ebd9);
    shell.solid(0,H/2,side*(D+.05),W*2,H,.10,side===1?white:blue);
    shell.solid(side*W,top,0,.2,.24,2*D,wood);
    shell.solid(0,top,side*D,2*W,.24,.23,wood);
    glow.solid(side*(W-.06),H-.245,0,.065,.016,2*D,0xffdfae);
    for(const z of [-2.85,.1,3.04]){
      const x=side*1.97;
      shell.solid(x,H-.154,z,.016,.32,.016,0x293042);
      shell.solid(x,H-.406,z,.39,.24,.39,0x19243a,0,lampshade);
      glow.solid(x,H-.53,z,.36,.016,.36,0xffedc7,0,cylinder);
    }
  }
  for(const z of [-2.27,2.27]){
    shell.solid(0,H-.032,z,2*W,.058,.17,chrome);
    glow.solid(0,H-.064,z,W*1.88,.011,.094,0xedfbff);
  }
  // Main wall. Each niche has real stock on three shelves, plus recessed
  // LED strips and a printed backing for the rows of smaller blister packs.
  print.card(0,2.82,-D+.08,3.82,.88,0,0);
  for(const side of [-1,1]){
    for(let j=0;j<10;j++)shell.solid(side*(1.98+.135*j),2.81,-D+.032,.084,.9,.095,j%2?wood:0xc98b49);
  }
  block(0,-D+.32,6.52,.64);
  see(0,-D+.41,3.42);
  for(const i of [-1,0,1]){
    const x=i*2.15;
    shell.solid(x,.29,-D+.31,2.11,.58,.62,blue);
    shell.solid(x,.33,-D+.635,2.01,.43,.031,wood);
    shell.solid(x,.33,-D+.65,.44,.018,.043,chrome);
    shell.solid(x,1.38,-D+.051,2.13,1.86,.09,0x1b2a42);
    for(const side of [-1,1])shell.solid(x+side*1.042,1.4,-D+.311,.04,1.85,.618,chrome);
    for(let l=0;l<4;l++){
      const y=.61+l*.564;
      shell.solid(x,y,-D+.321,2.11,.052,.648,l===0?wood:0xa9cbd5);
      glow.solid(x,y-.021,-D+.589,1.93,.016,.058,0xffecaf);
      glow.solid(x,y,-D+.65,2.07,.012,.009,0xfffdee);
      if(l===3)continue;
      if(l===2&&i!==0){print.card(x,y+.279,-D+.102,2.02,.50,0,i>0?2:3);continue;}
      for(const side of [-1,1]){
        miniature(shell,x+side*.48,y+.027,-D+.345,.70,side*.16,(i+1)*9+l*3+(side>0?2:0));
      }
    }
  }
  for(const side of [-1,1])for(const z of [-2.00,1.44]){
    const yaw=-side*turn,x=side*(W-.26);
    block(x,z,.59,3.27);see(x,z,2.24);
    shell.solid(x,.42,z,.52,.84,3.23,blue);
    shell.solid(x-side*.242,.686,z,.062,.035,3.234,orange);
    shell.solid(x-side*.252,.803,z,.062,.046,3.247,chrome);
    shell.solid(x,.877,z,.59,.073,3.28,wood);
    for(const j of [-1,1]){
      shell.solid(x,1.755,z+j*1.63,.485,1.828,.07,blue);
      print.card(x-side*.024,1.774,z+j*.771,1.567,1.626,yaw,side*j>0?3:2);
    }
    for(let j=0;j<=4;j++){
      const y=.94+j*.418;
      shell.solid(x-side*.037,y,z,.386,.023,3.209,0xc1c0b3);
      glow.solid(x-side*.225,y+.015,z,.017,.01,3.22,0xffebb8);
    }
    shell.solid(x,2.677,z,.605,.102,3.282,blue);
    glow.solid(x-side*.218,2.628,z,.073,.019,3.17,0xfaf5e4);
    if(z>0)print.card(x-side*.06,3.02,z,2.208,.462,yaw,0);
  }

  // Glazed door and printed opening hours face into the arcade.
  print.card(0,1.23,D-.04,1.77,2.44,Math.PI,6);
  print.card(0,2.72,D-.081,.77,.33,Math.PI,5);
  print.card(1.97,1.76,D-.082,1.43,.80,Math.PI,1);
  print.card(-1.9,1.75,D-.081,1.36,.73,Math.PI,7);
  for(const x of [-.88,0,.88])shell.solid(x,1.236,D-.079,.063,2.47,.081,blue);
  shell.solid(0,2.46,D-.08,1.83,.087,.09,blue);
  shell.solid(0,.04,D-.08,1.83,.08,.11,blue);
  for(const x of [-.127,.127])shell.solid(x,1.197,D-.14,.042,.516,.067,chrome);
  actions.push({x:0,z:D-.15,range:1.7,action:'exit',label:es?'Salir a la calle':'Go outside'});

  // A low plinth leaves a through aisle on either side. The player starts
  // close enough to inspect it without a precision movement on a small phone.
  const {x,z}=spin;
  block(x,z,1.36,1.36);see(x,z,2.62);
  shell.solid(x,.08,z,1.33,.16,1.33,blue,0,cyl);
  shell.solid(x,.46,z,1.07,.78,1.07,blue,0,cyl);
  shell.solid(x,.512,z+.541,.872,.334,.018,blue);
  shell.solid(x,.839,z,1.38,.124,1.38,orange,0,cyl);
  glow.solid(x,.904,z,1.371,.019,1.371,0xffedd5,0,cyl);
  print.card(x,.512,z+.553,.839,.306,0,4);
  deck.solid(0,.937,0,1.364,.059,1.364,0xecddc2,0,cyl);
  deck.solid(0,.972,0,1.235,.018,1.235,0x253547,0,cyl);
  deck.solid(0,.983,0,1.12,.003,.72,0x182334,.15,cyl);
  deck.solid(0,.986,0,1.046,.003,.642,0x0d1522,.15,cyl);
  miniature(deck,0,.99,0,1.138,.15,0,true);
  const podium=deck.mesh(undefined,true);
  podium.position.set(x,0,z);podium.rotation.y=-.48;
  const still=shell.mesh(undefined,true);
  for(const m of [still,podium])(m.material as T.MeshLambertMaterial).emissive.setHex(0x302d2b);
  group.add(still,glow.mesh(),print.mesh(graphics()),floor,podium);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  return {group,name:group.name,halfWidth:W,halfDepth:D,ready:Promise.resolve(),obstacles,actions,focus:spin,
    update(dt){if(!motion.matches)podium.rotation.y-=dt*.38;},
    dispose(){for(const obj of [...group.children])remove(obj as T.Mesh);}
  };
}
