/** The planters of the landmarks (UTEC in Barranco, the Palace in Lima): real bushes and hanging ivy where the light client has cut-out blocks. */
import * as T from 'three';
import { bushKinds, type Plants } from './kit/plants';

const planters=(marks:T.Object3D[])=>marks.filter(m=>m.userData.green);
/** fetches the bushes, only if this trip has planters */
export async function seeds(marks:T.Object3D[],plants:Plants){if(planters(marks).length)await plants.load(bushKinds);}

export function garden(marks:T.Object3D[],plants:Plants){
  const undo:(()=>void)[]=[],box=new T.Box3(),at=new T.Vector3(),size=new T.Vector3(),turn=new T.Quaternion(),up=new T.Vector3(0,1,0),half=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI);
  for(const mark of planters(marks)){
    const mesh=mark.children.find(o=>o.name.endsWith('-matte')) as T.Mesh|undefined;if(!mesh)continue;
    const old=mesh.geometry,index=old.index!.array,pos=old.attributes.position,col=old.attributes.color,green=mark.userData.green as number[][];
    mark.updateMatrix();
    const measure=(a:number,b:number)=>{box.makeEmpty();for(let i=a;i<b;i++)box.expandByPoint(at.fromBufferAttribute(pos,index[i]));box.getCenter(at);box.getSize(size);};
    const put=(name:string,x:number,y:number,z:number,q:T.Quaternion,s:T.Vector3)=>{const out=plants.put(name,new T.Matrix4().compose(new T.Vector3(x,y,z),q,s).premultiply(mark.matrix));if(out)undo.push(out);};
    green.forEach(([first,hang,end],k)=>{
      measure(first,hang);
      let red=0;for(let i=first;i<hang;i++)red=Math.max(red,col.getX(index[i])-col.getY(index[i]));
      const name=red>.15?'bougainvillea':'shrub_a',n=Math.max(1,Math.round(size.x/.85)),x0=at.x-size.x/2,floor=box.min.y,z=at.z;
      for(let i=0;i<n;i++){
        const r=(j:number)=>{const s=Math.sin(k*41.3+i*17.7+j*7.1)*43758.55;return s-Math.floor(s);};
        const s=size.y*(name==='shrub_a'?.62:.46)*(.75+.5*r(1));
        put(name,x0+size.x*(i+.5+(r(2)-.5)*.5)/n,floor-.04,z+(r(3)-.5)*.2,turn.setFromAxisAngle(up,r(4)*6.283),new T.Vector3(s,s*(.85+.3*r(5)),s));
      }
      if(end>hang){ // ivy grows up a wall: head down it hangs over the edge
        measure(hang,end);const w=size.x/2.9,s=Math.max(w,.3);
        put('ivy_wall',at.x,box.max.y+.12*s,box.max.z-.1,half,new T.Vector3(w*1.08,size.y/2.4,s*.8));
      }
    });
    const keep=new Uint8Array(index.length).fill(1);for(const [a,,b] of green)keep.fill(0,a,b);
    const bare=new T.BufferGeometry();for(const n in old.attributes)bare.setAttribute(n,old.attributes[n]);
    bare.setIndex(Array.from(index).filter((_,i)=>keep[i]));bare.boundingBox=old.boundingBox;bare.boundingSphere=old.boundingSphere;
    // both share their attributes: the card drops the one before it gets the other
    old.dispose();mesh.geometry=bare;undo.push(()=>{bare.dispose();mesh.geometry=old;});
  }
  return ()=>{for(const f of undo)f();undo.length=0;};
}
