import * as T from 'three';
import { D, W, type Design } from './mesh';
import { residentOf, type Resident } from './residents';
import { randomSource, type Style } from './style';

type Pen = CanvasRenderingContext2D;
type Random = () => number;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function paper() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  return canvas.getContext('2d', { alpha: false })!;
}
function rect(g: Pen, fill: string | CanvasGradient, x=0, y=0, w=512, h=256) {
  g.fillStyle = fill; g.fillRect(x,y,w,h);
}
function disc(g: Pen, fill: string, x: number, y: number, r: number) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI*2); g.fillStyle = fill; g.fill();
}
function shape(g: Pen, fill: string, ...pts: number[]) {
  g.beginPath();
  for (let i=0; i<pts.length; i+=2) g.lineTo(pts[i],pts[i+1]);
  g.closePath(); g.fillStyle = fill; g.fill();
}
function type(g: Pen, text: string, x: number, y: number, size: number, color: string, w=465) {
  g.font = '800 '+size+'px "Garua Text", sans-serif';
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, x, y, w);
}

function skyline(g: Pen, rand: Random) {
  const sky = g.createLinearGradient(0,0,0,256);
  sky.addColorStop(0, '#a8cdd7'); sky.addColorStop(.6, '#fde4ba'); sky.addColorStop(1, '#ebf2e8');
  rect(g,sky);
  for (let k=0; k<2; k++) {
    for (let x=-20; x<530;) {
      const w = 20+Math.round(rand()*38), y = 20+Math.round(rand()*90)+k*33;
      const walls = ['#d0cbc3','#f2ddc4','#bebfc0','#e9dfcf'];
      rect(g, walls[Math.floor(rand()*4)],x,y,w,235-y);
      rect(g, '#bdbeb4',x+1,y-4,w-2,4);
      for (let j=y+5; j<222; j+=11) {
        for (let i=x+4; i<x+w-6; i+=9) rect(g, '#7a959f',i,j,6,6);
        if (rand()<.65) rect(g,'#eee7e0',x,j+7,w+2,2);
      }
      x+=w+2;
    }
    rect(g,k ? '#ebfbff50' : '#e4f5ffb7');
  }
  rect(g,'#9cafa6',0,230,512,26);
  for (let x=0; x<555; x+=68) {
    const y = 145+rand()*60;
    rect(g,'#686759',x,y,5,248-y);
    for (let i=0; i<22; i++) disc(g, ['#607d61','#819a75','#708c64'][i%3], x+(rand()-.5)*58, y+(rand()-.5)*45, rand()*18+9);
  }
  rect(g,'#fff9ea5b');
}

function coast(g: Pen, rand: Random, night: boolean) {
  const sky = night ? '#2c525e' : '#f0c180';
  const foam = night ? '#c8ded2' : '#fff2ce';
  rect(g,sky);
  disc(g,night ? '#ffefb0' : '#eb773b',night?145:355,82,48);
  rect(g,night?'#133e47':'#318483',0,137,512,128);
  for (let i=0; i<75; i++) rect(g, '#e8ffeb5c', rand()*510, 138+rand()*118,rand()*56+5,rand()*3+.5);
  if (night) { g.translate(512,0); g.scale(-1,1); }
  shape(g,'#b36541',0,84,226,92,252,135,336,167,220,179,130,212,94,259,0,259);
  shape(g,'#633d31',0,110,132,132,187,168,231,180,85,250,0,261);
  shape(g,'#255b50',0,67,120,82,193,69,241,91,235,99,75,103,0,86);
  for(let y=36; y<80; y+=9) rect(g,y%18===0?foam:'#244951', 133-(y-36)*.13,y,16+(y-36)*.26,9);
  rect(g,foam,131,22,20,16);
  rect(g,'#182f39',127,36,28,4);
  shape(g,'#18353c',125,24,141,12,157,24);
  for (const [x,y] of [[264,39],[286,56],[329,32]]) {
    g.beginPath(); g.moveTo(x-12,y-3);g.quadraticCurveTo(x-4,y-4,x,y+3);
    g.quadraticCurveTo(x+3,y-3,x+11,y-4);g.lineWidth=2;g.strokeStyle=night?foam:'#233d40';g.stroke();
  }
}

function poster(g: Pen, style: Style) {
  rect(g,'#f5e5c5');
  for (let i=0; i<6; i++) {
    disc(g,i%2 ? '#f5e5c5' : '#d87b42',118,160,122-i*14);
    disc(g,i%2 ? '#f5e5c5' : hex(style.accent),384,102,122-i*14);
  }
  rect(g,'#f5e5c5',0,160,256,106);
  rect(g,'#f5e5c5',256,0,256,102);
  rect(g,'#172e30',239,0,30,256);
  for (let x=0; x<5; x++) {
    rect(g,'#307d78',x*39+10,176,18,82);
    rect(g,'#b15433',x*39+313,0,18,85);
  }
}

function menu(g: Pen, s: Style) {
  const ivory = '#f6e7cc';
  rect(g,'#183538');
  g.strokeStyle = '#89a798'; g.lineWidth = 3; g.strokeRect(12,12,488,232);
  type(g,'Menú del día',256,43,37,'#ffc75d');
  const cafe = /cafe|juice|bakery|icecream|breakfast/.test(s.category);
  const dishes = cafe ? ['Café pasado','Jugo de papaya','Pan con queso'] :
    s.category === 'chifa' ? ['Sopa wantán','Arroz chaufa','Tallarín saltado'] :
    ['Causa limeña','Lomo saltado','Arroz con pollo'];
  dishes.forEach((text,i) => {
    type(g,text,192,92+i*53,30,ivory,290);
    type(g,'S/ 8',416,92+i*53,30,ivory);
  });
}

function sheet(g: Pen, r: Resident) {
  rect(g,'#f7efd8'); rect(g,'#c4302a',246,10,20,14);
  type(g,r.note[0],256,62,52,'#b3261e'); type(g,r.note[1],256,136,42,'#27313c'); type(g,r.note[2],256,202,42,'#27313c');
}
function bill(g: Pen, r: Resident, s: Style) {
  rect(g,'#f3e4c3');
  for (let i=0; i<7; i++) shape(g,i%2 ? '#e9b44c' : hex(s.accent),256,300,-90+i*100,-40,-40+i*100,-40);
  rect(g,'#f3e4c3',0,62,512,132); rect(g,'#1d3034',0,66,512,4); rect(g,'#1d3034',0,186,512,4);
  type(g,r.poster[0],256,112,64,'#1d3034',470); type(g,r.poster[1],256,163,28,'#a03c28',470);
}

/** Locally printed signs stay in Spanish. Controls and prompts use the UI language. */
export function art(style: Style) {
  const g = paper(), rand = randomSource(style.seed + 517), resident = residentOf(style);
  for (let i=0; i<8; i++) {
    g.save();
    g.translate(i%2*512,Math.floor(i/2)*256);
    g.beginPath();g.rect(0,0,512,256);g.clip();
    switch (i) {
      case 0:
        if (resident) { sheet(g,resident); break; }
        rect(g,hex(style.accent));
        rect(g,'#f6c26e',33,32,446,4); rect(g,'#f6c26e',33,219,446,4);
        type(g,style.name.toUpperCase(),256,112,69,'#fff1cb',456);
        type(g,'M I R A F L O R E S   ·   L I M A',256,179,21,'#ffe2ac');
        break;
      case 1: skyline(g,rand); break;
      case 2: coast(g,rand,false); break;
      case 3: poster(g,style); break;
      case 4: if (resident) bill(g,resident,style); else menu(g,style); break;
      case 5:
        rect(g, '#12654a');
        shape(g,'#fffadb',235,25,278,25,278,63,315,63,257,107,198,63,235,63);
        type(g,'SALIDA',256,174,105,'#fffadd');
        break;
      case 6: coast(g,rand,true); break;
      case 7:
        rect(g,'#f5e7c6');
        for(let x=0;x<512;x+=64) for(let y=0;y<256;y+=64) {
          shape(g,hex(style.accent),x,y+32,x+32,y,x+64,y+32,x+32,y+64);
          disc(g,'#e1af64',x+32,y+32,14); disc(g,'#c6723f',x,y,15);
        }
        break;
    }
    g.restore();
  }
  const map = new T.CanvasTexture(g.canvas);
  map.flipY = false; map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function carpet(g: Pen, x: number, z: number, w: number, d: number, style: Style) {
  g.save(); g.translate(x-w/2,z-d/2); g.scale(w/300,d/300);
  rect(g,'#eddbb5',0,0,300,300);
  rect(g,hex(style.accent),5,5,290,290);
  g.strokeStyle='#efad68'; g.lineWidth=3;g.strokeRect(12,12,276,276);
  const weave = residentOf(style) ? (style.seed >>> 7) % 3 : 0;
  if (weave === 1) for (let j=0; j<9; j++) {
    rect(g,['#e9af64','#e4d9b6','#c66b47'][j%3],20,24+j*29,260,j%2 ? 7 : 15);
    if (j%2) for (let i=0; i<13; i++) shape(g,'#f3e4c3',22+i*20,46+j*29,32+i*20,33+j*29,42+i*20,46+j*29);
  } else if (weave === 2) for (let i=0; i<5; i++) {
    const q = 124-i*25, c = ['#e4d9b6',hex(style.accent),'#e9af64','#c66b47','#f3e4c3'][i];
    shape(g,c,150-q,150,150,150-q,150+q,150,150,150+q);
    if (i === 0) for (const x of [44,256]) for (const y of [44,256]) shape(g,'#e9af64',x-20,y,x,y-20,x+20,y,x,y+20);
  } else for(let j=0;j<5;j++) for(let i=0;i<5;i++){
    const cx=i*51+48,cy=j*51+48;
    shape(g,(i+j)%2 ? '#e9af64' : '#e4d9b6',cx-22,cy,cx,cy-22,cx+22,cy,cx,cy+22);
    shape(g,hex(style.accent),cx-15,cy,cx,cy-15,cx+15,cy,cx,cy+15);
    shape(g,'#c66b47',cx-9,cy,cx,cy-9,cx+9,cy,cx,cy+9);
  }
  g.restore();
}

/** Bake contact shadows, window light and floor detailing once per entrance.
 * One floor draw replaces all shadow casters and avoids a mobile shadow pass. */
export function floor(plan: Design) {
  const g = paper();
  const s = plan.style, rand = randomSource(s.seed);
  rect(g,s.timber ? '#6a442e' : '#958f84',0,0,1024,1024);
  if (s.timber) {
    for (let x=0; x<1024; x+=21) {
      for (let z=-rand()*170; z<1024; z+=166) {
        rect(g,['#b4855c','#c5966d','#b68a63','#bf8a5e'][Math.floor(rand()*4)],x,z,20.4,165.2);
        for(let i=0; i<13; i++) rect(g,rand()<.5?'#4e2c1a18':'#ffd6a228',x+rand()*19,z+rand()*42,rand()*1.2,rand()*118);
      }
    }
  } else {
    const tiles = s.kind === 'dining' && (s.seed&1) ? ['#e0d8c6','#748e87'] : ['#d8ceba','#d5c9af'];
    for (let i=0; i<16; i++) for (let j=0; j<20; j++)
      rect(g,tiles[(i+j)%2],i*64,j*51.2,63,50.2);
    for(let i=0; i<9500; i++) rect(g,'#40332525',rand()*1024,rand()*1024,rand()*2.6,1.5);
  }
  g.setTransform(512/W,0,0,512/D,512,512);
  if (s.kind === 'home' || s.kind === 'hotel') {
    carpet(g,-2.38*plan.side,1.31,3.62,3.58,s);
    carpet(g,-2.0*plan.side,-3.70,3.12,3.48,s);
  }
  if (s.category === 'church') carpet(g,0,.36,1.68,9.5,s);
  rect(g, '#251c1530',-W,-D,W*2,D*2);
  for(const { x,z } of plan.lamps) {
    const grad = g.createRadialGradient(x,z,0,x,z,2.3);
    grad.addColorStop(0,'#ffde8e47'); grad.addColorStop(1,'#ffc27300');
    rect(g,grad,x-2.3,z-2.3,4.6,4.6);
  }
  g.save();
  g.scale(plan.side,1);
  g.transform(1,.24,0,1,0,0);
  for (let k=0; k<2; k++) {
    const x = -W, z = k*3.75-1.30;
    const grad = g.createLinearGradient(x,0,x+4,0);
    grad.addColorStop(0,'#fff6c75d'); grad.addColorStop(.65,'#fff0bc35'); grad.addColorStop(1,'#fff7b500');
    for(let i=0; i<3; i++) {
      rect(g,grad,x,z+i*.89,1.56,.81);
      rect(g,grad,x+1.65,z+i*.89,2.35,.81);
    }
  }
  g.restore();
  g.fillStyle = '#201507';
  for (const item of plan.obstacles) {
    const { x,z,width:w,depth:d } = item;
    for(let i=0; i<9; i++) {
      const pad = i*.033;
      g.globalAlpha = .105-i*.009;
      g.beginPath();
      g.roundRect(x-w*.5-pad,z-d*.5-pad,w+pad*2,d+pad*2,.05+pad);
      g.fill();
    }
  }
  g.globalAlpha=1;
  for (let i=0; i<4; i++) {
    g.save(); g.rotate(i*Math.PI/2);
    const a = i%2===0 ? D : W;
    const shadow=g.createLinearGradient(0,-a,0,-a+1);
    shadow.addColorStop(0,'#2416059b'); shadow.addColorStop(.35,'#211a102d'); shadow.addColorStop(1,'#19130600');
    rect(g,shadow,-D,-a,2*D,1);g.restore();
  }
  const map = new T.CanvasTexture(g.canvas);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 2;
  const geo = new T.PlaneGeometry(W*2,D*2);
  geo.rotateX(-Math.PI/2);
  return new T.Mesh(geo, new T.MeshBasicMaterial({ map }));
}
