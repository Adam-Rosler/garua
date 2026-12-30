import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MobileModels,type MobileCar } from '../mobile/models';

// Compact, three-contact passenger cab. Geometry is built once per livery and
// shared between ambient vehicles, the player's cab and a challenge opponent.
const metal=0xb7b6ab,black=0x181d25,leather=0x332c29,pale=0xffefc4;
const liveries=[0xb52d2c,0x1e72a2,0x179678,0xdd8b21];
class Parts {
  pieces:T.BufferGeometry[]=[];
  put(g:T.BufferGeometry,c:number,x:number,y:number,z:number,rx=0,ry=0,rz=0) {
    if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}
    g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
    g.deleteAttribute('uv');
    const n=g.getAttribute('position').count,rgb=new Float32Array(n*3),color=new T.Color(c);
    for(let i=0;i<n;i++)color.toArray(rgb,3*i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));this.pieces.push(g);
  }
  block(c:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0,rx=0,ry=0,rz=0){
    this.put(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
  }
  tube(c:number,a:number[],b:number[],r:number) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b),mid=start.clone().lerp(end,.5);
    const g=new T.CylinderGeometry(r,r,start.distanceTo(end),7);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize()));
    this.put(g,c,mid.x,mid.y,mid.z);
  }
  finish(){
    const g=mergeGeometries(this.pieces,false)!;
    for(const p of this.pieces)p.dispose();
    this.pieces.length=0;
    return g;
  }
}
// The trip fleet uses a compact seated mesh. Give full-size animated riders
// headroom by extending only the upper frame, glazing and canopy.
export function cab(color:number,extra=0) {
  const b=new Parts();
  // Exposed fork, curved guard, headlights, mirror stalks and tread plates.
  b.block(black,0,.31,-.24,1.22,.15,1.89,.05);
  b.block(color,0,.47,-.38,1.28,.27,1.65,.055);
  b.block(black,0,.52,.25,.62,.22,.74,.04);
  b.block(color,0,.99,.875,.89,.55,.27,.085,-.23);
  b.block(pale,0,1.038,1.024,.81,.062,.044,.015,-.23);
  b.block(black,0,1.18,.91,.83,.088,.095,.025,-.26);
  b.block(0x37555d,0,1.472+extra/2,.795-extra*.15,.87,.52+extra,.036,.015,-.29);
  b.block(metal,0,.843,1.115,.29,.23,.134,.06,-.1);
  b.block(0xfff0bd,0,.858,1.19,.23,.152,.04,.02);
  b.block(color,0,.57,1.054,.235,.111,.63,.046,-.05);
  b.block(black,0,.47,1.30,.23,.086,.21,.023,.48);
  b.block(black,0,.80,-.85,1.18,.2,.45,.07);
  b.block(leather,0,1.058,-1.076,1.12,.52,.126,.04,-.1);
  b.block(black,0,.812,.19,.48,.165,.43,.06);
  b.block(leather,0,.956,.036,.51,.38,.085,.039,-.08);
  // Local-print vinyl canopy, piped seams and roll-down storm flaps.
  b.block(color,0,1.07+extra/2,-1.227,1.31,1.108+extra,.13,.055,-.033);
  b.block(black,0,1.381,-1.309,.934,.417,.039,.016);
  b.block(0x34454a,0,1.385,-1.331,.836,.34,.017);
  b.block(pale,0,1.79+extra,-.224,1.409,.135,2.226,.064);
  b.block(color,0,1.833+extra,-.246,1.363,.092,2.175,.042);
  b.block(black,0,1.692+extra,.854,1.278,.102,.19,.038,-.24);
  b.block(pale,0,1.923+extra,-.1,.498,.133,.179,.035);
  b.block(black,0,1.929+extra,-.008,.365,.058,.006);
  b.block(metal,0,.425,-1.335,1.36,.066,.088,.023);
  b.block(black,0,.727,-1.31,.49,.262,.026);
  b.block(0xffcc57,0,.727,-1.33,.413,.189,.026);
  b.block(0x4d423b,0,.72,-1.346,.29,.052,.008);
  b.block(pale,0,1.055,-1.315,1.24,.085,.019);
  for(const s of [-1,1]){
    b.tube(metal,[s*.078,.24,1.048],[s*.078,1.12,.81],.027);
    b.tube(black,[s*.449,1.095,.93],[s*.492,1.765+extra,.674],.025);
    b.tube(black,[s*.39,1.107,.893],[s*.64,1.298,.862],.013);
    b.block(black,s*.637,1.337,.862,.164,.122,.064,.03,-.04,s*.38);
    b.block(metal,s*.637,1.337,.828,.134,.096,.019,.008,-.04,s*.38);
    b.block(0xff8b16,s*.343,.905,1.056,.139,.073,.053,.016);
    b.block(color,s*.631,.77,-.889,.114,.46,.666,.041);
    b.block(pale,s*.682,.846,-.89,.02,.068,.71);
    b.block(black,s*.587,.68,-.926,.306,.084,.749,.024);
    b.tube(metal,[s*.618,.4,-1.139],[s*.645,1.764+extra,-1.205],.031);
    b.tube(metal,[s*.613,.41,.001],[s*.649,1.76+extra,.05],.025);
    b.tube(black,[s*.631,1.72+extra,.68],[s*.631,1.72+extra,-1.26],.04);
    b.tube(metal,[s*.66,.32,.618],[s*.66,.32,-1.164],.033);
    b.block(color,s*.634,1.352+extra/2,-1.147,.081,.814+extra,.284,.032);
    b.block(color,s*.658,1.655+extra,-.395,.074,.161,1.869,.034);
    b.block(pale,s*.696,1.615+extra,-.395,.01,.04,1.83);
    b.block(black,s*.55,.72,-1.314,.161,.318,.076,.025);
    b.block(0xd83c37,s*.55,.749,-1.36,.126,.187,.034);
    b.block(0xf6aa32,s*.55,.622,-1.36,.126,.059,.034);
  }
  return b.finish();
}
export function wheel(){
  const b=new Parts();
  b.put(new T.TorusGeometry(.195,.059,7,22),black,0,0,0,0,Math.PI/2);
  b.put(new T.CylinderGeometry(.159,.159,.083,20),0x383d46,0,0,0,0,0,Math.PI/2);
  b.put(new T.CylinderGeometry(.059,.059,.147,12),metal,0,0,0,0,0,Math.PI/2);
  for(let i=0;i<5;i++)b.block(metal,0,0,0,.125,.271,.023,0,i*Math.PI/5);
  return b.finish();
}
export function rider() {
  const b=new Parts(),skin=0x965842,shirt=0x334557;
  b.block(shirt,0,1.146,.285,.407,.57,.265,.092,.14);
  b.block(skin,0,1.50,.324,.194,.257,.22,.083);
  b.block(black,0,1.579,.322,.211,.122,.238,.051);
  b.block(black,0,1.522,.442,.21,.04,.029);
  for(const s of [-1,1]){
    b.tube(shirt,[s*.179,1.336,.313],[s*.192,1.123,.516],.064);
    b.tube(skin,[s*.192,1.123,.516],[s*.241,1.139,.759],.045);
    b.tube(0x213349,[s*.102,.901,.28],[s*.201,.836,.529],.081);
    b.tube(0x213349,[s*.201,.836,.529],[s*.2,.605,.525],.073);
  }
  return b.finish();
}
export class Fleet extends MobileModels {
  private shells=new Map<number,T.BufferGeometry>();
  private rim?:T.BufferGeometry;
  private operator?:T.BufferGeometry;
  private paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.12});
  private rubber=new T.MeshLambertMaterial({vertexColors:true});
  private light=new T.BoxGeometry(.118,.12,.022);
  private contact=new T.CircleGeometry(1,28).rotateX(-Math.PI/2);
  private dark=new T.MeshBasicMaterial({color:0x191824,transparent:true,opacity:.35,depthWrite:false});
  car(variant:number):MobileCar {
    if(variant%16!==9)return super.car(variant);
    const color=liveries[(variant>>>4)%liveries.length];
    if(!this.shells.has(color))this.shells.set(color,cab(color));
    this.rim??=wheel();this.operator??=rider();
    const root=new T.Group();root.name='Mototaxi';
    const frame=new T.Group(),shade=new T.Mesh(this.contact,this.dark);
    shade.position.set(0,.022,-.19);shade.scale.set(.85,1,1.53);
    root.add(frame,shade);
    frame.add(new T.Mesh(this.shells.get(color),this.paint));
    const operator=new T.Mesh(this.operator,this.rubber);operator.name='occupant';frame.add(operator);
    const brakeMat=new T.MeshBasicMaterial({color:0xdd180b});
    const lamps=new T.MeshBasicMaterial({color:0xe9ebe3});
    const front=new T.Mesh(this.light,lamps);front.scale.set(1.71,1,1);front.position.set(0,.866,1.22);frame.add(front);
    const tires:T.Mesh[]=[];
    for(const i of [-1,1,0]){
      const t=new T.Mesh(this.rim,this.rubber);
      t.position.set(.582*i,.255,i===0?1.054:-.892);root.add(t);tires.push(t);
      if(i) {
        const l=new T.Mesh(this.light,brakeMat);l.position.set(.55*i,.758,-1.387);frame.add(l);
      }
    }
    let spin=0;
    return {root,length:2.78,width:1.44,update(dt,speed,steer,brake,night){
      spin=(spin+speed*dt/.252)%(Math.PI*2);
      tires.forEach((t,i)=>t.rotation.set(spin,i===2?steer*.5:0,0,'YXZ'));
      frame.rotation.z=T.MathUtils.damp(frame.rotation.z,-steer*Math.min(.049,Math.abs(speed)*.0046),8,dt);
      brakeMat.color.setHex(brake?0xff2216:night?0xc6180c:0x772323);
      lamps.color.setHex(night?0xfff8cc:0xd3d6cd);
    },dispose(){root.removeFromParent();brakeMat.dispose();lamps.dispose();}};
  }
  dispose() {
    super.dispose();
    for(const g of this.shells.values())g.dispose();
    this.rim?.dispose();this.operator?.dispose();this.light.dispose();this.contact.dispose();
    this.paint.dispose();this.rubber.dispose();this.dark.dispose();
  }
}
