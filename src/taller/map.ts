import {point, type Card} from './card';
import {tinyLima} from './lima';

export const locations:Record<string,[string,string]>={
  kennedy:['Parque Kennedy','Parque Kennedy'],
  wili_front:['Carretilla de Wili','Wili’s cart'],
  hostel:['Hospedaje','Hostel'],
  church:['Iglesia de la Virgen Milagrosa','Virgen Milagrosa church'],
  chess1:['Mesas de ajedrez','Chess tables'],
  radio_kerb:['Radio · Cantuarias','Radio station · Cantuarias'],
  cinema_pardo:['Cine · Av. Pardo','Cinema · Av. Pardo'],
  market_kerb:['Mercado · Paseo de la República','Market · Paseo de la República'],
  huaca_kerb:['Huaca · Gral. Borgoño','Huaca · Gral. Borgoño'],
  faro_door:['Faro La Marina','La Marina lighthouse'],
  para_walk:['Parapuerto','Paragliding park'],
  marea_kerb:['Malecón Cisneros','Malecón Cisneros'],
  villena:['Puente Villena','Villena bridge'],
  plaza_kerb:['Malecón de la Reserva','Malecón de la Reserva'],
  beach_kerb:['Circuito de Playas','Circuito de Playas'],
  pier_gate:['Entrada del muelle','Pier entrance'],
};
export const distance=(a:string,b:string)=>{
  const [x,,z]=point(a), [u,,v]=point(b);
  return Math.round(Math.hypot(u-x,v-z));
};
type BaseMap={
 roads:Array<{p:number[],c:number,w:number}>;areas:Array<{p:number[][],k:string}>;
 labels:number[][];names:string[];sea:number[][][];paths:{p:number[]}[];
 buildingCell:number;buildings:Record<string,number[][]>;
};
export const inks=['#ffd376','#ff765c','#67e5cc','#a8caff','#f7a6c5'];
const letter=(i:number)=>String.fromCharCode(i+64);
type Pin={key:string;x:number;y:number;label:string;idx:number};
export class RouteMap {
  private data?:BaseMap;
  private overview=false;
  private watcher:ResizeObserver;
  private cvs=document.createElement('canvas');
  private pins=document.createElement('div');
  private map:HTMLDivElement;
  private card:Card;
  private selected=0;
  private t:(a:string,b:string)=>string;
  private pick:(key:string)=>void;
  private toggle=document.createElement('button');
  private tiny=document.createElement('a');
  private scale=document.createElement('div');
  private notice=document.createElement('span');
  constructor(map:HTMLDivElement,card:Card,t:(a:string,b:string)=>string,pick:(key:string)=>void){
    this.map=map;this.card=card;this.t=t;this.pick=pick;
    this.pins.className='t-pins';
    this.scale.className='t-scale';
    this.toggle.className='t-wide';
    this.notice.className='t-map-note';
    this.toggle.type='button';
    this.toggle.onclick=()=>{this.overview=!this.overview;this.draw();};
    const credit=document.createElement('a');
    credit.className='t-credit';credit.href='https://www.openstreetmap.org/copyright';
    credit.target='_blank';credit.rel='noreferrer';credit.textContent='© OpenStreetMap contributors · Overture Maps';
    this.tiny.className='t-tiny';this.tiny.textContent='Tiny Lima ↗';
    this.tiny.rel='noopener noreferrer';this.tiny.referrerPolicy='no-referrer';this.tiny.target='_blank';
    this.tiny.hidden=true;
    map.append(this.cvs,this.pins,this.toggle,this.scale,this.notice,credit,this.tiny);
    this.cvs.setAttribute('aria-hidden','true');
    this.watcher=new ResizeObserver(()=>this.draw());
    this.watcher.observe(map);
    this.notice.textContent=t('Cargando calles…','Loading streets…');
    void fetch('/data/map.json').then(r=>{
      if(!r.ok)throw Error('Map unavailable');
      return r.json() as Promise<BaseMap>;
    }).then(({roads,areas,labels,names,sea,paths,buildingCell,buildings})=>{
      this.data={roads,areas,labels,names,sea,paths,buildingCell,buildings};
      this.notice.textContent='';this.draw();
    }).catch(()=>{this.notice.textContent=t('Sin calles de fondo','Street layer unavailable');});
    void document.fonts.ready.then(()=>this.draw());
  }
  update(card:Card,selected:number,t=this.t){
    this.card=card;this.selected=selected;this.t=t;this.draw();
  }
  private draw(){
    const {map,cvs,data,t}=this;
    const w=map.clientWidth,h=map.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    cvs.width=w*dpr;cvs.height=h*dpr;
    const c=cvs.getContext('2d')!;c.scale(dpr,dpr);
    c.fillStyle='#132e3d';c.fillRect(0,0,w,h);
    const single=[this.card.start,...this.card.options.map(o=>o.place)];
    const selected=single[this.selected],url=tinyLima(selected);
    this.tiny.hidden=!url||!data;
    if(url&&data){
      this.tiny.href=url;
      const where=t(...locations[selected]);
      this.tiny.title=t('Ver '+where+' en Tiny Lima (otra pestaña)','See '+where+' in Tiny Lima (new tab)');
      this.tiny.setAttribute('aria-label',this.tiny.title);
    }else this.tiny.removeAttribute('href');
    const keys=[...new Set([...single,...Object.keys(locations)])];
    const ext=(this.overview?keys:single).map(point);
    const xs=ext.map(p=>p[0]),zs=ext.map(p=>p[2]);
    const centerX=(Math.min(...xs)+Math.max(...xs))*.5,centerZ=(Math.min(...zs)+Math.max(...zs))*.5;
    const small=w<500||h<350;
    const vw=Math.max(100,w-(small?98:184)),vh=Math.max(80,h-(small?120:186));
    const zoom=Math.min(vw/Math.max(small?155:190,Math.max(...xs)-Math.min(...xs)),vh/Math.max(100,Math.max(...zs)-Math.min(...zs)));
    const X=(x:number)=>w*.5+(x-centerX)*zoom;
    const Z=(z:number)=>h*.5+7+(z-centerZ)*zoom;
    const trace=(pts:number[])=>{
      c.moveTo(X(pts[0]),Z(pts[1]));
      for(let i=2;i<pts.length;i+=2)c.lineTo(X(pts[i]),Z(pts[i+1]));
    };
    const fill=(poly:number[][],ink:string)=>{
      c.fillStyle=ink;c.beginPath();for(const r of poly){trace(r);c.closePath();}c.fill('evenodd');
    };
    if(data){
      for(const a of data.areas)if(['park','grass','wood','garden','sports_centre'].includes(a.k))fill(a.p,'#1e534e');
      for(const p of data.sea)fill(p,'#246986');
      c.lineJoin='round';c.lineCap='round';
      const groups=[new Path2D(),new Path2D(),new Path2D()];
      const dx=w/(2*zoom)+100,dz=h/(2*zoom)+150;
      const S=data.buildingCell;
      for(let ix=Math.floor((centerX-dx)/S)-1;ix<=Math.floor((centerX+dx)/S)+1;ix++){
        for(let iz=Math.floor((centerZ-dz)/S)-1;iz<=Math.floor((centerZ+dz)/S)+1;iz++){
          const cell=data.buildings[ix+'_'+iz];
          if(!cell||X((ix+1)*S)<-80||Z((iz+1)*S)<-80||X(ix*S)>w+80||Z(iz*S)>h+80)continue;
          for(const b of cell){
            const u=ix*S+b[1]*.1,v=iz*S+b[2]*.1;
            if(Math.abs(u-centerX)>dx||Math.abs(v-centerZ)>dz)continue;
            c.beginPath();c.moveTo(X(u),Z(v));
            for(let j=3;j<b.length;j+=2)c.lineTo(X(ix*S+b[j]*.1),Z(iz*S+b[j+1]*.1));
            c.closePath();c.fillStyle=b[0]>22?'#325468':b[0]>8?'#244759':'#1d3d50';
            c.fill();if(zoom>.45){c.strokeStyle='#142e3e';c.lineWidth=1.3;c.stroke();}
          }
        }
      }
      if(zoom>.25){
        c.strokeStyle='#8cc0b34f';c.lineWidth=Math.max(1,1.2*zoom);c.beginPath();
        for(const {p} of data.paths)trace(p);
        c.stroke();
      }
      for(const {c:k,p} of data.roads){
        let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
        for(let i=0;i<p.length;i+=2){
          minX=Math.min(p[i],minX);maxX=Math.max(p[i],maxX);
          minZ=Math.min(p[i+1],minZ);maxZ=Math.max(p[i+1],maxZ);
        }
        if(minX>centerX+dx||maxX<centerX-dx||minZ>centerZ+dz||maxZ<centerZ-dz)continue;
        const g=groups[k<4?0:k<6?1:2];g.moveTo(X(p[0]),Z(p[1]));
        for(let i=2;i<p.length;i+=2)g.lineTo(X(p[i]),Z(p[i+1]));
      }
      groups.forEach((p,i)=>{
        const width=Math.max(.95+i*.4, Math.min(22,zoom*(4+3*i)));
        c.lineWidth=width+1.3;c.strokeStyle='#0c2432';c.stroke(p);
        c.lineWidth=width;c.strokeStyle=['#264557','#355465','#416379'][i];c.stroke(p);
        if(width>5.5){c.lineWidth=1;c.strokeStyle='#bedce22b';c.setLineDash([4,5]);c.stroke(p);c.setLineDash([]);}
      });
      const labels=new Set<string>(), occupied:number[][]=[];
      c.font='600 11px Studio, sans-serif'; c.textAlign='center';c.textBaseline='middle';c.fillStyle='#abc7d4cc';
      for(const [n,x,z,a,cls] of data.labels){
        const u=X(x),v=Z(z);
        if((cls<4&&zoom<.42)||u<48||u>w-48||v<60||v>h-30||labels.has(data.names[n])||!data.names[n])continue;
        if(occupied.some(([s,t])=>Math.hypot(u-s,v-t)<156))continue;
        occupied.push([u,v]);labels.add(data.names[n]);
        c.save();c.translate(u,v);c.rotate(a>Math.PI*.5?a-Math.PI:a< -Math.PI*.5?a+Math.PI:a);
        c.fillText(data.names[n],0,0,180);c.restore();
      }
    }
    const pins:Pin[]=keys.map(key=>{
      const [x,,z]=point(key),idx=single.indexOf(key);
      return {x:X(x),y:Z(z),idx,key,label:locations[key]?t(...locations[key]):key.replaceAll('_',' ')};
    });
    const start=pins[0];
    for(const pin of pins.filter(p=>p.idx>0).sort((a,b)=>+(a.idx===this.selected)-+(b.idx===this.selected))){
      const active=!this.selected||pin.idx===this.selected;
      const {x,y}=pin;
      c.save();c.lineCap='round';c.beginPath();c.moveTo(start.x,start.y);
      const dx=x-start.x,dz=y-start.y;
      c.quadraticCurveTo(start.x+dx*.5+dz*.19,start.y+dz*.5-dx*.19,x,y);
      c.globalAlpha=active?1:.65;
      c.strokeStyle='#0c2432';c.lineWidth=6;c.stroke();
      c.strokeStyle=inks[pin.idx];c.lineWidth=active?3.2:2.6;c.setLineDash([7,6]);c.stroke();c.restore();
    }
    this.pins.replaceChildren();
    const placed:Pin[]=[];
    for(const pin of pins){
      const {key,label,idx}=pin;
      let {x,y}=pin;
      if(x<15||y<18||x>w-15||y>h-36)continue;
      const btn=document.createElement('button');btn.type='button';
      btn.style.setProperty('--ink',inks[idx]??'#c2dbe3');
      btn.className='t-pin'+(idx<0?' empty':'')+(this.selected===idx?' focus':'');
      if(idx>=0){
        const offset=small?28:39;
        // A handful of landmarks share a block. Draw a fine leader instead of hiding one pin.
        for(let n=1;n<=24&&placed.some(p=>Math.hypot(x-p.x,y-p.y)<offset);n++){
          const a=n*2.4,r=offset*(.75+n*.095);
          x=Math.min(w-24,Math.max(24,pin.x+Math.cos(a)*r));y=Math.min(h-38,Math.max(27,pin.y+Math.sin(a)*r));
        }
        if(pin.x!==x||pin.y!==y){
          c.strokeStyle=inks[idx];c.lineWidth=1.5;c.beginPath();c.moveTo(pin.x,pin.y);c.lineTo(x,y);c.stroke();
        }
      } else if(placed.some(p=>Math.hypot(x-p.x,y-p.y)<(p.idx<0?18:32))) continue;
      placed.push({...pin,x,y});
      btn.style.left=x+'px';btn.style.top=y+'px';
      btn.textContent=idx===0?'★':idx>0?letter(idx):'+';
      btn.title=label;btn.setAttribute('aria-label',t('Elegir ','Choose ')+label);
      btn.onclick=()=>this.pick(key);
      const tag=document.createElement('span');tag.textContent=label;
      if(x<110)tag.className='from-left';
      else if(x>w-110)tag.className='from-right';
      if(y<66)tag.classList.add('below');
      btn.append(tag);this.pins.append(btn);
    }
    const unit=[5,10,20,50,100,200,500,1000].filter(v=>v*zoom<Math.min(w*.28,105)).pop()??5;
    this.scale.style.width=(unit*zoom)+'px';this.scale.textContent=unit+' m';
    this.toggle.setAttribute('aria-pressed',String(this.overview));
    this.toggle.textContent=this.overview?t('Ver mi ruta','My route'):t('Ver más lugares','More places');
  }
}

