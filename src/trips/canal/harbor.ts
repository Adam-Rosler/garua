// An illustrated, fictional port for the cab radio. Only the 2D receiver is
// animated during calls. The 3D city is paused in place, even on a slow phone.
const W=480,H=146;
const ink='#041326',iron='#14293e',blue='#153d55',win='#f6bd75',light='#fdf1b6',sea='#49c5c6';
const tau=Math.PI*2;
export function harbor(layer:HTMLCanvasElement,act:number,broadcast:boolean) {
  layer.width=W;layer.height=H;
  const paper=document.createElement('canvas');paper.width=W;paper.height=H;
  const scene=layer.getContext('2d',{alpha:false}),still=paper.getContext('2d',{alpha:false});
  if(!scene||!still)return ()=>{};
  let c=still,seed=3637+act;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function box(x:number,y:number,w:number,h:number,color:string) {
    c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));
  }
  function ray(x:number,y:number,u:number,v:number,color:string,width=1) {
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
    for(let i=0;i<=n;i++)box(x+i*(u-x)/n,y+i*(v-y)/n,width,width,color);
  }
  function shape(color:string,...p:number[]){
    c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    c.closePath();c.fillStyle=color;c.fill();
  }
  function glow(x:number,y:number,r:number,color:string) {
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  const sky=c.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,'#09122b');sky.addColorStop(.4,act===3?'#914959':'#235276');sky.addColorStop(.68,act===3?'#ffaa6f':'#9ebdb5');
  sky.addColorStop(.685,'#21526a');sky.addColorStop(1,'#06172f');
  c.fillStyle=sky;c.fillRect(0,0,W,H);
  for(let i=0;i<144;i++)box(rand()*W,rand()*64,1,1,rand()>.8?'#bfe7ed':'#8ebfda66');
  const mx=[321,150,375,253][act]??321;
  glow(mx,41,80,act===3?'#ff824dbb':'#73edf772');
  glow(mx,41,32,'#effff682');
  for(let i=-13;i<=13;i++) {
    const w=Math.round(Math.sqrt(176-i*i)); box(mx-w,41+i,w*2,1,act===3?'#ffdb91':'#ecf0ca');
  }
  for(let k=0;k<58;k++) {
    const x=rand()*W,y=21+rand()*49,w=13+rand()*122;
    for(let j=0;j<7;j++)box(x-w*.5+rand()*w*.6,y+rand()*4,w*(.28+rand()*.39),1+rand(),rand()>.6?'#96c2d517':'#203e5511');
  }
  for(let k=0;k<2;k++){
    for(let x=0;x<W;x++)box(x,78+8*k+3*Math.sin(x*.079)+7*Math.sin(x*.021+k)+rand()*2,1,19,k?'#26546b':'#38667d');
  }
  for(let x=0;x<W;x+=3+rand()*6){
    const h=4+rand()*16;
    box(x,100-h,8,h,'#193d50');
    for(let i=0;i<h-4;i+=4)if(rand()>.22)box(x+rand()*5,99-h+i,1,1,rand()>.55?win:'#87b9bf');
  }
  for(let i=0;i<7;i++){
    const x=26+rand()*450;
    glow(x,94,27,'#ff8a431f');glow(x,94,9,'#ffe77c4d');box(x,94,2,2,light);
  }
  function crane(x:number,y:number,s:number,dir:number){
    c.save();c.translate(x,y);c.scale(dir*s,s);
    box(-14,0,40,4,iron);box(-13,3,3,47,iron);box(13,3,3,47,iron);
    for(const i of [-10,11])ray(0,0,i,24,iron,2);
    box(-1,-16,3,24,iron);box(-14,-3,9,5,iron);box(7,4,6,6,ink);box(9,5,2,2,win);
    ray(-16,0,0,-15,iron);ray(0,-15,45,-5,iron);ray(23,0,48,-5,iron,2);
    box(32,-2,1,22,iron);box(37,-3,1,23,iron);box(27,20,16,6,iron);box(0,-17,2,2,'#f78170');c.restore();
  }
  const cranes=[act===1?25:402,act===1?86:448];
  crane(cranes[1],58,.92,-1);crane(cranes[0],64,.8,1);
  if(act===1)crane(437,46,1.28,-1);
  if(act===3)crane(58,62,.87,1);
  for(const [x,y] of [[15,99],[332,98],[455,97]]){
    shape(iron,x-21,y-5,x+22,y-5,x+18,y,x-12,y);box(x+2,y-11,10,7,iron);box(x+4,y-10,2,1,light);
    box(x+6,y-17,1,6,iron);box(x+6,y-17,1,1,win);
  }
  const lx=act===1?304:120;
  if(act!==2) {
    shape(iron,lx-141,103,lx-95,91,lx-52,89,lx+2,78,lx+30,92,lx+53,103);
    for(let i=0;i<12;i++){
      const x=lx-69+rand()*70,y=80-rand()*10;
      box(x,y,16,21,iron);box(x+2,y+3,2,2,win);if(i%2)box(x+9,y+3,3,2,win);
    }
    shape(iron,lx-6,86,lx-4,44,lx+4,44,lx+6,86);
    box(lx+2,48,2,30,'#507277');box(lx-6,45,12,3,ink);box(lx-4,39,8,6,win);
    shape(ink,lx-7,39,lx,33,lx+7,39);box(lx,29,1,6,ink);
    box(lx-2,41,6,2,light);glow(lx,42,12,'#fff1ad82');
    for(let i=0;i<7;i++)box(lx-75+i*8,66,2,26,ink);
    box(lx-77,66,54,2,ink);box(lx-78,76,56,1,ink);
    for(let i=0;i<2;i++) {
      const x=lx-79+52*i;box(x,57,6,32,ink);
      box(x-2,54,10,6,iron);box(x-1,55,8,2,'#ffb679');box(x-3,53,12,2,ink);
    }
  }
  // This texture never changes; water highlights, beacon and wakes move over it.
  for(let n=0;n<600;n++)box(rand()*W,102+rand()*43,2+rand()*15,1,n%3?'#11324d50':'#7ebbc325');
  const waves=Array.from({length:225},(_,k)=>{
    const x=[mx,lx,cranes[0],162,300][k%5],d=rand();
    return [x+(rand()-.5)*(11+64*d),103+40*d,rand()*7+1,rand()*tau];
  });
  c=scene;
  function boat(x:number,y:number,t:number){
    c.save();c.translate(Math.round(x),Math.round(y+1.5*Math.sin(t*2.2)));
    for(let i=0;i<18;i++)box(-45-(i*13+t*22)%87,3+i%5,2+i%8,1,'#a3eddf77');
    shape(ink,-48,-5,32,-5,52,-11,44,0,35,5,-44,5);
    box(-43,-2,82,2,'#9b4d40');box(-34,-17,29,12,iron);
    box(-41,-18,39,2,ink);box(-23,-24,2,7,ink);
    for(let j=0;j<3;j++)box(-32+j*9,-14,6,4,win);
    box(-22,-25,2,2,'#ccfbca');glow(-21,-25,9,'#99ffce5f');
    ray(11,-32,11,-6,ink,2);ray(-17,-18,11,-30,ink);ray(12,-29,39,-7,ink);
    box(5,-23,14,1,ink);box(11,-31,8,4,'#bd5149');box(15,-31,2,4,'#ebe5c5');
    // The passenger holds the aerial above the spray.
    box(-2,-14,5,9,ink);box(-2,-18,4,4,ink);box(2,-17,1,2,win);
    ray(1,-12,6,-14,ink,2);box(6,-20,1,6,ink);
    glow(45,-7,11,'#fff5a684');box(45,-7,2,2,light);
    c.restore();
  }
  function cab(t:number){
    box(0,110,W,36,ink);box(0,115,W,1,'#44616f');
    for(let i=0;i<8;i++)box(12+63*i,132,36,1,'#365462');
    const x=act===1?347:act===2?249:78;
    c.save();c.translate(x,113);
    shape(blue,-63,0,-63,-20,-37,-25,-17,-43,21,-43,43,-23,67,-17,71,0);
    shape('#ebae5e',-61,-7,-61,-18,65,-18,68,-7);
    box(-40,-23,79,2,'#bf6b4a');box(-9,-49,20,6,win);box(-3,-47,8,2,ink);
    shape('#6f8995',-31,-25,-15,-40,-1,-40,-1,-25);
    shape('#9badab',3,-40,18,-40,36,-25,3,-25);
    for(const p of [-12,10]){box(p,-35,6,6,ink);box(p-2,-30,9,5,ink);}
    for(const p of [-38,39]){
      c.fillStyle=ink;c.beginPath();c.arc(p,0,11,0,tau);c.fill();c.fillStyle='#315569';c.beginPath();c.arc(p,0,6,0,tau);c.fill();
    }
    box(-63,-19,7,4,'#e85a42');box(62,-17,8,4,light);
    glow(-60,-17,13,'#ff2c3654');glow(70,-16,21,'#fffabb67');
    shape('#ffe6aa21',69,-16,173,-14,220,12,80,-2);
    for(let j=0;j<12;j++)box(-54+j*10,13+(j%4)*3,3+j%7,1,j%3?'#793e34':'#7e664e');
    if(act===2){
      // Crooked officer and barricade on an invented side street.
      const red=Math.sin(t*7)>0;
      for(let k=0;k<2;k++){
        const color=red===!!k?'#ff4242':'#31b6ff';
        glow(138+11*k,-35,62,color+'63');glow(138+11*k,-35,15,color+'d4');box(136+11*k,-36,9,3,color);
        box(121+14*k,18,17,2,color+'4d');
      }
      box(126,-33,35,15,iron);box(105,-21,82,18,iron);box(107,-16,75,4,'#9bafa6');box(110,-9,11,11,ink);box(160,-9,11,11,ink);
      const lean=Math.round(Math.sin(t*2.8)*1.6);
      ray(94,-38,91,-1,ink,5);ray(94,-32,102,-1,ink,5);box(89,-56,13,30,ink);
      box(89+lean,-64,11,11,ink);box(84+lean,-65,16,3,ink);box(87+lean,-61,2,4,win);
      ray(92,-49,75,-45+lean,ink,4);ray(75,-45+lean,72,-56+lean,ink,3);
      for(let i=0;i<3;i++){box(105+i*29,-12,7,18,iron);box(94+i*28,-18,28,6,i%2?'#ff9a5a':'#eee2bf');}
    }
    c.restore();
  }
  return (t:number,quality:number)=>{
    c.drawImage(paper,0,0);
    if(act!==2) {
      const edge=Math.cos(t*.47)*281;
      shape('#fffcdc22',lx,41,lx+edge,11,lx+edge,66,lx,44);
    }
    for(const [x,y,w,phase] of waves){
      if(Math.sin(phase+t*1.8)<-.3)continue;
      box(x+Math.cos(phase+t)*4,y+Math.sin(phase+t)*2,w,1,Math.sin(phase+t)>.53?'#f6d89f91':'#639ebf94');
    }
    if(act===0||act===1)boat((act===1?216:303)+Math.sin(t*.23)*(act===1?28:47),act===1?122:115,t);
    if(act===1){
      box(250,106,W-250,9,iron);box(248,114,W-248,32,ink);
      for(let x=252;x<W;x+=23)box(x,99,4,11,ink);
    }
    if(act===3) {
      for(let i=0;i<9;i++){
        const x=202+i*27,y=74+6*Math.sin(i*28);
        box(x,y,25,30,iron);box(x+5,y-5,7,7,iron);
        for(let n=0;n<6;n++)if(!broadcast||Math.sin(n*i*.76+t*.24)<.7)
          box(x+4+7*(n%3),y+6+Math.floor(n/3)*7,4,4,broadcast?win:'#45708b');
        if(broadcast)glow(x+5,y+6,22,'#f6724626');
      }
    }
    if(act>0)cab(t);
    const jam=1-quality;
    if(jam>.02){
      for(let i=0;i<65*jam;i++)box((i*227+Math.floor(t*36)*997)%W,(i*983+Math.floor(t*27)*601)%H,2+i%5,1,'#9acbcb49');
      box(0,t*82%145,480,1,'#a0c9ce59');
    }
  };
}

