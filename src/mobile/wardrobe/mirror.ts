import {loadGBin} from '../../core/gbin';
import type {Lead} from '../story/records';
import type {Look,Part} from './choices';
import {palette} from './palette';

// CPU-only preview of the actual mobile meshes. A second WebGL context can
// evict a running game on iOS. No rendering loop runs while this panel is open.
export async function mirror(canvas:HTMLCanvasElement) {
  const {arr,meta}=await loadGBin('mobile/models/mirror.gbin',5);
  const {width,height}=meta;
  if(width!==320||height!==704||arr.ids.length!==2*width*height)throw Error('Unexpected outfit preview');
  const url=URL.createObjectURL(new Blob([arr.webp],{type:'image/webp'}));
  const image=new Image();
  try{image.src=url;await image.decode();}finally{URL.revokeObjectURL(url);}
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  const original=new Map<Lead,Uint8ClampedArray>();
  for(const [i,id] of (['maca','teo'] as const).entries()){
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(image,-i*width,0);
    original.set(id,ctx.getImageData(0,0,width,height).data);
  }
  const pixels=ctx.createImageData(width,height),out=pixels.data;
  const linear=Float32Array.from({length:256},(_,i)=>Math.pow(i/255,2.2));
  const gamma=Uint8ClampedArray.from({length:4096},(_,i)=>Math.pow(i/4095,1/2.2)*255);
  const {averages}=meta;
  const regions:Uint8Array=arr.ids;
  return (lead:Lead,look:Look,part:Part)=>{
    const values=palette(look,averages[lead].slice(2).map((v:number)=>Math.pow(v,2.2))),base=original.get(lead)!;
    const offset=lead==='maca'?0:width*height;
    out.set(base);
    for(let n=0;n<width*height;n++){
      const zone=regions[n+offset];
      if(!zone)continue;
      const v=values[zone],k=n*4;
      if(v[3]===0&&v[0]===1&&v[1]===1&&v[2]===1)continue;
      const gray=.2126*linear[base[k]]+.7152*linear[base[k+1]]+.0722*linear[base[k+2]];
      const weight=zone===5?v[3]*Math.max(0,Math.min(1,(.34-gray)*6)):v[3];
      for(let c=0;c<3;c++){
        const source=linear[base[k+c]];
        const tint=(zone===5?Math.min(.13,gray):gray)*v[c],bright=Math.max(0,tint-.55);
        const dye=Math.min(tint,.55)+.7*bright/(.7+bright);
        const colour=v[3]===0?source*v[c]:source*(1-weight)+dye*weight;
        out[k+c]=gamma[Math.min(4095,Math.round(colour*4095))];
      }
    }
    ctx.putImageData(pixels,0,0);
    canvas.dataset.lead=lead;
    canvas.dataset.view=part==='hair'||part==='skin'?'portrait':'full';
  };
}
