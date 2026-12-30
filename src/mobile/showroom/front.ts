import * as T from 'three';
import {Batch,remove} from '../interior/mesh';
import {plaque,rect,shade,stock,texture,lettering as label} from './art';
import type {Bay} from './location';

function glass(){
  return texture(768,768,p=>{
    rect(p,0,0,768,768,'#22303d');
    rect(p,0,181,768,567,shade(p,181,567,'#303752','#bad0df'));
    // A lit merchandise aisle behind the dark aluminium mullions.
    rect(p,52,245,648,405,shade(p,245,405,'#737989','#fff9e6'));
    stock(p,65,302,361,236,10,5,3);
    stock(p,440,292,250,245,6,5,1);
    rect(p,56,539,631,111,shade(p,539,111,'#b8b9bb','#535866'));
    rect(p,93,547,274,13,'#eee6d6');
    for(let i=0;i<8;i++){
      p.strokeStyle='#8e8f8b';p.lineWidth=2;p.beginPath();
      p.moveTo(135+i*70,650);p.lineTo(35+i*93,754);p.stroke();
    }
    for(const cx of [189,466,612]){
      rect(p,cx-2,184,4,63,'#111722');
      p.fillStyle='#101b29';p.beginPath();p.arc(cx,248,29,Math.PI,Math.PI*2);p.fill();
      const g=p.createRadialGradient(cx,253,3,cx,253,64);
      g.addColorStop(0,'#fffac4d4');g.addColorStop(1,'#fffac400');
      rect(p,cx-64,192,128,128,g);
      rect(p,cx-23,248,46,5,'#ffffdb');
    }
    stock(p,319,330,393,340,6,5);
    rect(p,319,666,393,49,shade(p,665,55,'#434656','#2d303d'));
    rect(p,20,182,728,565,shade(p,182,565,'#4c89b654','#386fa209'));
    p.fillStyle='#d2f1ff1f';p.beginPath();p.moveTo(390,184);p.lineTo(557,184);
    p.lineTo(249,743);p.lineTo(76,743);p.closePath();p.fill();
    rect(p,15,182,740,563,shade(p,182,563,'#1523336d','#16233804'));
    // Real-world opening times are printed on the door only. The game
    // collection is always available.
    rect(p,104,359,154,124,'#142440');rect(p,106,361,150,120,'#fff3dc');
    rect(p,106,361,150,32,'#d75325');
    label(p,'HORARIO',181,379,17,140,'#fff3dc');
    label(p,'LUN – SÁB',181,409,11,130);
    label(p,'10:00 – 20:00',181,427,16,137);
    label(p,'DOMINGO',181,448,11,130);
    label(p,'13:00 – 18:00',181,465,16,137);
    plaque(p,0,0,768,174);
  });
}

export function windowDisplay(parent:T.Object3D,site:Bay){
  if(site.lift)return upstairs(parent,site);
  const {width:w,height:h,x,z,angle,y}=site;
  const group=new T.Group();group.name='Zoladi Perú';
  group.position.set(x,y,z);group.rotation.y=angle;
  const frame=new Batch();
  const trim=0x182331,steel=0xb9c7ca;
  for(const i of [-1,1]){
    const side=i*(w/2-.071);
    frame.solid(side,h*.5, .167,.145,h+.03,.37,0x795432);
    frame.solid(side,h*.5, .342,.081,h+.03,.044,0xb78552);
    frame.solid(side-i*.088,h*.395,.228,.049,h*.79,.096,trim);
  }
  const high=h*.76;
  frame.solid(0,h-.019,.18,w+.05,.079,.459,trim);
  frame.solid(0,h-.069,.348,w-.20,.016,.041,0xffecb9);
  frame.solid(0,high,.216,w-.18,.097,.28,trim);
  frame.solid(0,.071,.167,w-.21,.154,.293,trim);
  frame.solid(0,.141,.286,w-.26,.022,.071,steel);
  const divider=-.107*w;
  frame.solid(divider,high*.5,.205,.076,high,.165,trim);
  frame.solid(divider-.032,high*.5,.281,.012,high,.018,steel);
  frame.solid(divider-.165,1.23,.338,.039,.588,.043,steel);
  for(const y of [.98,1.49])frame.solid(divider-.165,y,.278,.036,.035,.118,steel);
  const trimMesh=frame.mesh();
  const face=new T.Mesh(new T.PlaneGeometry(w-.207,h),new T.MeshBasicMaterial({map:glass()}));
  face.material.map!.flipY=true;
  face.position.set(0,h*.5,.261);
  group.add(trimMesh,face);parent.add(group);
  return {dispose(){group.removeFromParent();remove(face);remove(trimMesh);}};
}

/** The shop one floor up: its lit window over the street and its sign, and a second sign over the door to the stairs. No door is drawn where there is none. */
function upstairs(parent:T.Object3D,site:Bay){
  const {width:w,height:h,x,z,angle,y,lift,entrance,doorAngle}=site;
  const group=new T.Group();group.name='Zoladi Perú';
  const map=glass();map.flipY=true;
  const paint=new T.MeshBasicMaterial({map}),faces:T.Mesh[]=[];
  // part of the painted front: u0,u1 from the left, v0,v1 from the bottom
  const part=(wide:number,high:number,uv:[number,number,number,number],at:[number,number,number],yaw:number,out:number)=>{
    const g=new T.PlaneGeometry(wide,high),q=g.attributes.uv;
    for(let i=0;i<q.count;i++)q.setXY(i,uv[0]+q.getX(i)*(uv[1]-uv[0]),uv[2]+q.getY(i)*(uv[3]-uv[2]));
    const m=new T.Mesh(g,paint);
    m.position.set(at[0]+Math.sin(yaw)*out,at[1],at[2]+Math.cos(yaw)*out);m.rotation.y=yaw;
    faces.push(m);group.add(m);
  };
  const base=y+lift;
  part(w-.3,h-.5,[.41,.93,.09,.70],[x,base+.45+(h-.5)/2,z],angle,.29);
  part(w-.3,.8,[0,1,.774,1],[x,base+.02,z],angle,1.02);
  part(1.9,.5,[0,1,.774,1],[entrance.x,y+2.75,entrance.z],doorAngle,.2);
  const frame=new Batch(),trim=0x182331;
  frame.solid(0,h-.03,.2,w-.2,.06,.2,trim);
  frame.solid(0,.43,.2,w-.2,.06,.2,trim);
  for(const i of [-1,0,1])frame.solid(i*(w/2-.13),h/2+.2,.2,.06,h-.46,.2,trim);
  const mesh=frame.mesh();
  mesh.position.set(x,base,z);mesh.rotation.y=angle;
  group.add(mesh);parent.add(group);
  return {dispose(){group.removeFromParent();for(const m of faces)m.geometry.dispose();map.dispose();paint.dispose();remove(mesh);}};
}
