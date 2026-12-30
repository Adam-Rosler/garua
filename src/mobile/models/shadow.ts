import * as THREE from 'three'
import type { Motion } from './motion'

const vehicle = `
  vec2 hullSize=anchors[0].xy;
  float shade=.70*hull(vGround,hullSize*vec2(.94,.97),.45);
  float sunShade=.32*hull(vGround-vSun*.55,hullSize,.29)*sun.z;
  vec2 d=vec2(abs(vGround.x),vGround.y);
  float contact=1.-smoothstep(.10,.39,min(length(d-anchors[1].xz),length(d-anchors[2].xz)));
  float occlusion=max(shade,sunShade) + .20*contact;
  // Road wash from the lamps shares this draw and vanishes in sunlight.
  float front=vGround.y-hullSize.y;
  float rear=-vGround.y-hullSize.y;
  float across=abs(d.x-hullSize.x*.67);
  float beam=smoothstep(-.5,.7,front)*(1.-smoothstep(1.,6.,front));
  beam*=1.-smoothstep(.02,1.+.23*max(0.,front),across);
  float tail=smoothstep(-.3,.5,rear)*(1.-smoothstep(.6,1.36,rear));
  tail*=1.-smoothstep(0.,.76,across);
  float wash=(1.-sun.z)*(.48*beam*signals.x+tail*(.12*signals.x+.3*signals.y));
  vec3 glow=vGround.y>0.?vec3(1.,.89,.62):vec3(.95,.018,.006);
  diffuseColor.rgb=mix(diffuseColor.rgb,glow,wash/max(.001,occlusion+wash));
  diffuseColor.a=vFade*max(occlusion,wash);
`
const person = `
  vec2 hip=castToRoad(anchors[0]), head=castToRoad(anchors[1]), chest=castToRoad(anchors[6]);
  vec2 l=castToRoad(anchors[2]), r=castToRoad(anchors[3]);
  float body=max(strip(vGround,hip,chest,.28),strip(vGround,chest,head,.195));
  float legs=max(strip(vGround,hip,l,.16),strip(vGround,hip,r,.16));
  float arms=max(strip(vGround,chest,castToRoad(anchors[4]),.12),strip(vGround,chest,castToRoad(anchors[5]),.12));
  float soft=1.-smoothstep(0.,.62,length(vGround-anchors[0].xz));
  float contact=max(foot(anchors[2],.25),foot(anchors[3],.25));
  diffuseColor.a=vFade*(max(body,max(legs,arms))*.31*sun.z + soft*.27 + contact*.40);
`
const animal = `
  vec2 hip=castToRoad(anchors[0]), head=castToRoad(anchors[1]);
  float body=strip(vGround,hip,head,sizeXZ.x*.062);
  float soft=strip(vGround,anchors[0].xz,anchors[1].xz,sizeXZ.x*.075);
  float contacts=max(max(foot(anchors[2],.12),foot(anchors[3],.12)),max(foot(anchors[4],.12),foot(anchors[5],.12)));
  diffuseColor.a=vFade*(body*.31*sun.z + soft*.28 + contacts*.24);
`

/** Soft projected contact on a local ground plane. One transparent draw per
 * nearby actor, no depth map or extra light passes. */
// Seven camera-facing exhaust puffs share the transparent road-contact draw.
// The car model owns no particle system and distant levels omit this mesh.
export function exhaustPlane() {
  const g = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const pos = Array.from(g.attributes.position.array), index = Array.from(g.index!.array)
  for(let i=1;i<=7;i++){
    const k=i*4
    for(const x of [-1,1])for(const y of [-1,1])pos.push(x,i,y)
    index.push(k,k+2,k+1,k+1,k+2,k+3)
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.deleteAttribute('normal');g.deleteAttribute('uv');g.setIndex(index)
  return g
}

export function shadow(
  plane: THREE.PlaneGeometry, sun: THREE.Vector3, motion?: Motion,
  car?: { width: number; length: number; wheels: number[][] }, signals?: THREE.Vector4, exhaust?: THREE.Vector2,
) {
  const pet = motion?.kind==='cat' || motion?.kind==='dog_mestizo'
  const size = car ? new THREE.Vector2(car.width + 3,car.length + 2.8)
    : motion?.kind==='cat' ? new THREE.Vector2(1.6,2)
    : pet ? new THREE.Vector2(2.6,3)
    : new THREE.Vector2(4.4,5.4)
  const anchors = new Float32Array(21)
  const material = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    polygonOffsetUnits: -2, color: 0x171e28,
  })
  const mesh = new THREE.Mesh(plane, material)
  mesh.name = 'Ground contact'
  mesh.scale.set(size.x,1,size.y)
  mesh.position.y = .018
  mesh.renderOrder = -1
  if (car) {
    anchors.set([car.width*.5,car.length*.5,0,...car.wheels[0],...car.wheels[2]])
  } else if (motion) {
    const ids = pet ? [0,6,22,27,31,35] : [0,5,16,20,9,13,3]
    mesh.onBeforeRender = () => {
      motion.evaluate()
      for (let i = 0; i < ids.length; i++) {
        const m = motion.world[ids[i]].elements
        anchors[i*3] = m[12]
        anchors[i*3+1] = m[13] - mesh.position.y + .018
        anchors[i*3+2] = m[14]
      }
    }
  }
  material.customProgramCacheKey = () => exhaust ? 'exhaust-contact' : car ? 'car-contact' : pet ? 'pet-contact' : 'person-contact'
  material.onBeforeCompile = shader => {
    shader.uniforms.anchors = { value: anchors }
    shader.uniforms.sizeXZ = { value: size }
    shader.uniforms.sun = { value: sun }
    if (signals) shader.uniforms.signals = { value: signals }
    if(exhaust)shader.uniforms.exhaust={value:exhaust}
    const varying = `
      ${exhaust?'varying vec4 puff;uniform vec2 exhaust;':''}
      varying vec2 vGround, vSun;
      varying float vFade;
      uniform vec2 sizeXZ;
      uniform vec3 sun;
      uniform vec4 signals;
    `
    shader.vertexShader = varying + shader.vertexShader
      .replace('#include <begin_vertex>', car ? `
        #include <begin_vertex>
        if (position.z>0. && signals.x>.5 && sun.z<.97) {
          transformed.z+=4.8/sizeXZ.y;
          transformed.x*=1.48;
        }
      ` : '#include <begin_vertex>')
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        ${exhaust?`
        puff=vec4(0.);
        if(position.y>.5){
          float t=fract(exhaust.x+position.y/7.);
          vec3 tail=vec3((-.44+.12*sin(7.*t+position.y)*t)/sizeXZ.x,
                         .25+.48*t*t,(-.5*sizeXZ.y+1.34-t*(.9+1.55*exhaust.y))/sizeXZ.y);
          vec4 eye=modelViewMatrix*vec4(tail,1.);
          eye.xy+=position.xz*(.10+t*.52);
          gl_Position=projectionMatrix*eye;
          puff=vec4(position.xz,exhaust.y*(1.-t)*(1.-t)*smoothstep(0.,.10,t),position.y*2.4+t*1.7);
        }`:''}
        vGround = transformed.xz * sizeXZ;
        vSun = vec2(dot(sun.xy,normalize(modelMatrix[0].xz)),dot(sun.xy,normalize(modelMatrix[2].xz)));
        vFade = 1.-smoothstep(${car ? '20.,27.' : pet ? '5.,9.' : '10.,15.'},length(modelViewMatrix[3].xyz));
      `)
    shader.fragmentShader = varying + `
      uniform vec3 anchors[7];
      float strip(vec2 p,vec2 a,vec2 b,float width) {
        vec2 d=b-a;
        vec2 delta=p-a-d*clamp(dot(p-a,d)/max(.0001,dot(d,d)),0.,1.);
        return 1.-smoothstep(.22,1.,length(delta)/width);
      }
      float hull(vec2 p,vec2 extent,float blur) {
        vec2 d=abs(p)-extent+.28;
        float r=length(max(d,0.))+min(max(d.x,d.y),0.)-.28;
        return 1.-smoothstep(-blur,blur,r);
      }
      float foot(vec3 p, float w) {
        return (1.-smoothstep(.08,.34,p.y)) * (1.-smoothstep(.02,w,length(vGround-p.xz)));
      }
      vec2 castToRoad(vec3 p) { return p.xz + p.y*vSun; }
    ` + shader.fragmentShader.replace('#include <map_fragment>', car ? vehicle+(exhaust?`
        if(puff.z>0.){
          // Billows: two octaves of sines eat into the disc from its rim.
          vec2 w=puff.xy*3.1+puff.w;
          float lumps=sin(w.x+1.7*sin(w.y))*sin(w.y+1.3*sin(w.x+puff.w))*.6+sin(w.x*2.3+w.y*1.1)*sin(w.y*2.7-w.x)*.3;
          float body=1.-smoothstep(.02,1.,dot(puff.xy,puff.xy)*(1.25-.55*lumps));
          diffuseColor=vec4(vec3(.022,.020,.019)*(1.+.5*lumps),vFade*.62*puff.z*body*step(dot(puff.xy,puff.xy),1.));
        }else if(abs(puff.x)+abs(puff.y)>0.)discard;
        `:'') : pet ? animal : person)
  }
  return mesh
}
