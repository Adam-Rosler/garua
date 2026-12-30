/** The blocks of the town that share a material go to the card as one mesh, in every pass. While blocks come and go they are drawn one by one. */
import * as T from 'three';
import { CAST, SEEN, SOLID, type Item } from './materials';

interface Quarter {sign:number;wait:number;item?:Item;skip?:boolean}
const joined=/^ultra-(building|street)-(building|street)$/;

export class Town {
  readonly group=new T.Group();
  private quarters=new Map<T.Material,Quarter>();
  constructor(){this.group.name='Ultra town';this.group.matrixAutoUpdate=false;}
  /** takes the blocks out of `items` and puts the joined ones in */
  join(items:Item[]){
    const found=new Map<T.Material,Item[]>();
    for(const it of items){
      const m=it.mesh;
      if(!it.depth||m.children.length||!m.geometry.index||!joined.test(it.lit.customProgramCacheKey()))continue;
      const l=found.get(it.lit);if(l)l.push(it);else found.set(it.lit,[it]);
    }
    for(const [m,q] of this.quarters)if(!found.has(m)){this.free(q);this.quarters.delete(m);}
    let built=false,taken=false;
    for(const [m,list] of found){
      let sign=list.length;for(const i of list)sign=(sign*31+i.mesh.id)%2147483647;
      let q=this.quarters.get(m);
      if(!q)this.quarters.set(m,q={sign:-1,wait:0});
      if(q.sign!==sign){this.free(q);q.sign=sign;q.wait=0;q.skip=list.length<3;}
      if(!q.item&&!q.skip&&++q.wait>12&&!built){built=true;q.item=this.build(list);q.skip=!q.item;}
      if(!q.item)continue;
      q.item.depth=list[0].depth;
      for(const i of list){i.mesh.layers.mask=0;i.solid=false;i.depth=undefined;}
      items.push(q.item);taken=true;
    }
    if(taken){let n=0;for(const i of items)if(i.mesh.layers.mask)items[n++]=i;items.length=n;}
  }
  private build(list:Item[]):Item|undefined{
    const parts=list.map(i=>i.mesh.geometry),first=parts[0].attributes,names=Object.keys(first);
    let points=0,corners=0;
    for(const g of parts){
      points+=g.attributes.position.count;corners+=g.index!.count;
      if(Object.keys(g.attributes).length!==names.length)return;
      for(const n of names){const a=g.attributes[n] as T.BufferAttribute,b=first[n] as T.BufferAttribute;if(!a?.isBufferAttribute||a.itemSize!==b.itemSize||a.normalized!==b.normalized||a.array.constructor!==b.array.constructor)return;}
    }
    if(list.some(i=>!i.mesh.matrixWorld.equals(still)))return;
    const out=new T.BufferGeometry(),index=points>65535?new Uint32Array(corners):new Uint16Array(corners);
    for(const n of names){
      const b=first[n] as T.BufferAttribute,to=new (b.array.constructor as Float32ArrayConstructor)(points*b.itemSize);let at=0;
      for(const g of parts){const a=(g.attributes[n] as T.BufferAttribute).array;to.set(a as Float32Array,at);at+=a.length;}
      out.setAttribute(n,new T.BufferAttribute(to,b.itemSize,b.normalized));
    }
    let at=0,base=0;
    for(const g of parts){const a=g.index!.array;for(let i=0;i<a.length;i++)index[at++]=a[i]+base;base+=g.attributes.position.count;}
    out.setIndex(new T.BufferAttribute(index,1));
    // the card has its copy: none stays in memory
    for(const a of [...Object.values(out.attributes),out.index!])(a as T.BufferAttribute).onUpload(function(this:T.BufferAttribute){this.array=new (this.array.constructor as Float32ArrayConstructor)(0);});
    out.boundingSphere=new T.Sphere(new T.Vector3(),1e6);
    const {lit,solid}=list[0],mesh=new T.Mesh(out,lit);mesh.name='Ultra quarter';
    mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.castShadow=mesh.receiveShadow=true;
    mesh.layers.mask=1|1<<CAST|1<<SEEN|(solid?1<<SOLID:0);
    this.group.add(mesh);
    return {mesh,lit,depth:list[0].depth,solid};
  }
  private free(q:Quarter){if(q.item){q.item.mesh.geometry.dispose();q.item.mesh.removeFromParent();q.item=undefined;}}
  dispose(){for(const q of this.quarters.values())this.free(q);this.quarters.clear();this.group.removeFromParent();}
}
const still=new T.Matrix4();
