import * as T from 'three';

export const paints=['#c41c36','#ffbc0e','#57bcd1','#e5ecec','#377cd0','#9c385b','#ff9441','#75a144'];
type Pen=CanvasRenderingContext2D;

export function texture(width:number,height:number,paint:(p:Pen)=>void){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const p=canvas.getContext('2d',{alpha:false})!;
  paint(p);
  const atlas=new T.CanvasTexture(canvas);
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.flipY=false;atlas.anisotropy=3;
  atlas.addEventListener('dispose',()=>{canvas.width=canvas.height=0;});
  return atlas;
}
export function rect(p:Pen,x:number,y:number,w:number,h:number,ink:string|CanvasGradient){
  p.fillStyle=ink;p.fillRect(x,y,w,h);
}
export function shade(p:Pen,y:number,h:number,top:string,bottom:string){
  const g=p.createLinearGradient(0,y,0,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);
  return g;
}
export function lettering(p:Pen,text:string,x:number,y:number,h:number,max:number,ink='#182c55',slant=false){
  p.fillStyle=ink;p.font=(slant?'italic ':'')+'900 '+h+'px Arial,sans-serif';
  p.textBaseline='middle';p.textAlign='center';p.fillText(text,x,y,max);
}
function disc(p:Pen,x:number,y:number,r:number,ink:string){
  p.fillStyle=ink;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill();
}
export function plaque(p:Pen,x:number,y:number,width:number,h:number){
  p.save();p.translate(x,y);p.scale(width/640,h/160);
  rect(p,0,0,640,160,shade(p,0,160,'#fffcec','#ebdbc7'));
  for(let i=0;i<6;i++)rect(p,i*107,147,108,13,['#263660','#f2892e','#e55028'][i%3]);
  lettering(p,'ZOLADI',218,66,84,323,'#172e56',true);
  lettering(p,'Perú',434,68,46,100,'#cc491d',true);
  lettering(p,'M I N I A T U R A S     /     A U T O S   A   E S C A L A',268,119,15,409);
  disc(p,557,79,56,'#ed6727');disc(p,557,79,51,'#1c325c');
  lettering(p,'TIENDA',557,58,15,79,'#fff6dd');
  lettering(p,'30',557,94,46,70,'#fff6dd');
  p.restore();
}

// The illustrated cardboard packs are built from the same silhouettes and
// paint swatches as the freestanding miniatures. No brand artwork or photos.
function model(p:Pen,variant:number){
  const body=paints[variant%paints.length],wagon=variant%3===1,bus=variant%5===2;
  p.save();p.translate(0,7);
  rect(p,6,35,88,6,'#1620335c');
  p.fillStyle=body;p.beginPath();p.moveTo(4,34);p.lineTo(5,18);
  if(bus){p.lineTo(8,0);p.lineTo(88,0);p.lineTo(95,13);}
  else {p.lineTo(wagon?7:20,16);p.lineTo(wagon?10:34,4);p.lineTo(61,4);p.lineTo(75,16);p.lineTo(93,19);}
  p.lineTo(96,34);p.closePath();p.fill();
  const start=bus?11:wagon?13:30;
  rect(p,start,7,bus?74:63-start,bus?12:9,'#14203b');
  rect(p,start+2,8,bus?69:61-start,2,'#99c8dd');
  rect(p,44,6,3,13,body);
  if(bus)for(const n of [27,61,75])rect(p,n,6,2,13,body);
  rect(p,4,22,91,2,'#ffffe7a6');rect(p,4,29,91,5,'#1e233a62');
  rect(p,89,20,6,5,'#fff6c3');
  for(const x of [23,76]){disc(p,x,33,9,'#101621');disc(p,x,33,5,'#dbe4eb');disc(p,x,33,2.4,'#606d85');}
  p.restore();
}
export function pack(p:Pen,x:number,y:number,w:number,h:number,n:number){
  p.save();p.translate(x,y);p.scale(w/120,h/128);
  rect(p,0,0,120,128,'#172238');rect(p,2,1,116,125,shade(p,0,125,n%2?'#34678b':'#163673','#121932'));
  rect(p,4,27,112,46,paints[(n+3)%8]);
  lettering(p,'SERIE  '+String(1+n%9).padStart(2,'0'),60,15,12,91,'#f2f3e2',true);
  p.save();p.translate(8,24);p.scale(1.08,.91);model(p,n);p.restore();
  rect(p,5,73,110,50,shade(p,73,50,'#e8dfc7','#93a1b2'));
  p.translate(10,74);p.scale(1,.9);model(p,n);
  p.restore();
}
export function stock(p:Pen,x:number,y:number,width:number,h:number,cols:number,rows:number,offset=0){
  const w=width/cols,d=h/rows;
  rect(p,x,y,width,h,'#17263a');
  for(let j=0;j<rows;j++){
    rect(p,x,y+j*d,width,d,shade(p,y+j*d,d,'#071a2c','#bdb7a0'));
    for(let i=0;i<cols;i++)pack(p,x+w*(i+.065),y+(j+.05)*d,w*.87,d*.82,(i*7+j*3+offset)%28);
    rect(p,x,y+(j+.91)*d,width,d*.09,'#e1cfae');
    rect(p,x,y+(j+.88)*d,width,d*.03,'#fffcdf');
  }
}
