import * as THREE from 'three'
import { LAMP, lampHeader, lampLight } from './lamp'
import { part } from './parts'
import type { Motion } from './motion'
import type { Fabric } from '../wardrobe/paint'

/** Most bodies here have each hand in one piece. Around a handle or a grip the fingers
 * bend in the shader: everything beyond the knuckles rolls up about the middle of the fist. */
const FIST = `
      uniform vec2 fist;
      uniform mat4 wrist[2];
      void closeHand(inout vec3 p, inout vec3 n) {
        for (int i = 0; i < 2; i++) {
          float k = i == 0 ? fist.x : fist.y;
          if (k < .02 || dot(weights, vec4(equal(joints, vec4(i == 0 ? 13. : 9.)))) < .6) continue;
          vec3 h = (wrist[i] * vec4(p, 1.)).xyz;
          float s = h.x - .082;
          if (s <= 0. || h.z > .037 + s*.12) continue; // palm, or the thumb
          float r = .024 / k, a = min(s / r, 3.9*k), c = cos(a), d = sin(a);
          h = vec3(.082 + d*(r - h.y), r - c*(r - h.y), h.z);
          mat3 w = mat3(wrist[i]);
          vec3 m = w * n;
          n = transpose(w) * vec3(c*m.x - d*m.y, d*m.x + c*m.y, m.z);
          p = transpose(w) * (h - wrist[i][3].xyz);
        }
      }
`

export function personMaterial(map: THREE.Texture, motion: Motion, variant: number,coat?:number,fabric?:Fabric) {
  // Street extras use a shirt mask. Only the local player's optional region
  // map can paint the separate garment, hair and skin swatches.
  const colors = [0x368e91,0xbb6150,0xc9a150,0x5960ad,0x923354,0x3c675d,0x82a5cd]
  const shirt = new THREE.Color(coat??colors[(variant*3)%colors.length])
  const tint = new THREE.Vector4(shirt.r,shirt.g,shirt.b,coat!==undefined?.94:variant > 12 ? .83 : 0)
  const material = new THREE.MeshPhongMaterial({
    map, side: THREE.DoubleSide, specular: 0x141517, shininess: 14,
  })
  material.customProgramCacheKey = () => 'mobile-actor-' + motion.n + (coat!==undefined?'-costume':fabric?'-wardrobe':'')
  material.onBeforeCompile = shader => {
    if(fabric)Object.assign(shader.uniforms,fabric.uniforms)
    shader.uniforms.pose = { value: motion.matrices }
    shader.uniforms.shirt = { value: tint }
    shader.uniforms.lamp = LAMP
    const hands = motion.n === 26
    if (hands) {
      shader.uniforms.fist = { value: motion.fist }
      shader.uniforms.wrist = { value: [motion.rig.bind[13], motion.rig.bind[9]] }
    }
    shader.vertexShader = `
      attribute vec4 joints, weights;
      attribute vec2 tag;
      uniform mat4 pose[${motion.n}];
      varying float vPart;${hands ? FIST : ''}
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vPart = tag.x;
        mat4 skin = pose[int(joints.x)]*weights.x + pose[int(joints.y)]*weights.y
                  + pose[int(joints.z)]*weights.z + pose[int(joints.w)]*weights.w;
        vec3 bodyPoint = position, bodyNormal = normal;
        ${hands ? 'closeHand(bodyPoint, bodyNormal);' : ''}
        vec3 objectNormal = mat3(skin) * bodyNormal;
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed = (skin * vec4(bodyPoint,1.)).xyz;')
    shader.fragmentShader = `
      uniform vec4 shirt;
      ${lampHeader}
      ${fabric?.header??''}
      varying float vPart;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 surface = texture2D(map, vMapUv);
        ${coat!==undefined?`
        if(vPart>4.5&&vPart<6.5) surface=vec4(vPart>5.5?vec3(.96,.52,.10):vec3(.026,.015,.014),1.);
        if(vPart>5.5&&vPart<6.5)totalEmissiveRadiance+=vec3(.24,.13,.033);
        // Long hair: strands end one by one, and its inner side lies in shade.
        if(vPart>6.5){if(surface.a<.5)discard;surface.rgb*=gl_FrontFacing?1.:.42;}`:''}
        if ((abs(vPart-1.) < .5 || abs(vPart-8.) < .5) && surface.a < .34) discard;
        if (abs(vPart-4.) < .5) surface = vec4(.77,.75,.69,1.);
        ${fabric?.fragment??`
        float mask = (1.-step(.5,vPart)) * (1.-smoothstep(.46,1.,surface.a)) * shirt.a;
        float brightness = dot(surface.rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb *= mix(surface.rgb,shirt.rgb * (brightness*2.65+.028),mask);` }
      `)
      .replace('#include <opaque_fragment>', `
        float edge = 1. - max(0.,dot(normal,normalize(vViewPosition)));
        ${coat!==undefined?`
        // Warm bounce on the speaking cast, without adding per-pixel lights
        // or recompiling all city shaders when a night scene begins.
        float keyLight = max(dot(normal, vec3(.369,.537,.759)), 0.);
        outgoingLight += diffuseColor.rgb * (.1+.49*keyLight) * vec3(1.,.8,.7);
        `:''}
        // Hair is thin cards seen edge-on: the same sheen would draw every card as a grey fringe.
        outgoingLight += vec3(.032,.036,.041) * edge*edge*edge * (abs(vPart-1.) < .5 ? .1 : 1.);
        if (abs(vPart-2.) < .5) outgoingLight += diffuseColor.rgb * (.18 + edge*edge*.45);
        if (abs(vPart-3.) < .5) outgoingLight += diffuseColor.rgb * .38;
        ${lampLight}
        #include <opaque_fragment>
      `)
  }
  return material
}

/** Small shared reflection strip and fictional license plates. Keeping them in
 * one sampler avoids a cube render target or any per-car texture allocations. */
export function streetTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const c = canvas.getContext('2d')!
  const sky = c.createLinearGradient(0,0,0,241)
  for (const [at, color] of [[0,'#6497c4'],[.38,'#b4d2e1'],[.5,'#fff1d7'],[.6,'#665c54'],[1,'#383534']] as const) sky.addColorStop(at,color)
  c.fillStyle = sky
  c.fillRect(0,0,512,256)
  // Distant street fronts give a stable horizon to the rolling paint highlights.
  for (let i=0,x=0; x<512; i++) {
    const w = 14 + (i*17%23), h = 12 + (i*31%41)
    c.fillStyle = ['#6c777a','#c6b8a3','#474e56','#a2a7a3','#598299','#cfcec5'][i%6]
    c.fillRect(x,141-h,w, h)
    c.fillStyle = 'rgba(10,24,38,.46)'
    for (let y=142-h; y<138; y+=6) c.fillRect(x+2,y,w-4,3)
    c.fillStyle = '#363839'
    c.fillRect(x,134,w,9)
    x += w + 2 + i%5
  }
  c.textAlign = 'center'
  for (let i=0;i<16;i++) {
    const x = (i%4)*128, y = 256+(i>>2)*64
    c.fillStyle = '#1b2024'
    c.fillRect(x,y,128,64)
    c.fillStyle = i%4 === 0 ? '#f7c839' : '#f9f7e7'
    c.fillRect(x+3,y+3,122,58)
    c.fillStyle = '#d3232b'
    c.fillRect(x+8,y+7,4,6)
    c.fillRect(x+16,y+7,4,6)
    c.fillStyle = '#14222a'
    c.font = 'bold 11px sans-serif'
    c.fillText('P E R Ú',x+64,y+15)
    c.font = 'bold 30px sans-serif'
    c.fillText('A' + (i%9) + 'LUQR'[i%4] + '-' + (157+i*53),x+64,y+46,113)
    c.fillRect(x+9,y+51,110,3)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  texture.wrapS = THREE.RepeatWrapping
  return texture
}

export function carMaterial(
  street: THREE.Texture, paint: THREE.Color, wheels: number[][], plate: number,
  atlas: THREE.Texture, liveryUV: THREE.Vector4, sun: THREE.Vector3, finishStyle=0,
) {
  const dynamics = new THREE.Vector4()
  const lights = new THREE.Vector4()
  const roll = new THREE.Vector2()
  const missing = { value: 0 }
  const plateUV = new THREE.Vector2((plate%4)*.25,.5+(plate>>2)*.125)
  const origins = new Float32Array(wheels.flat())
  const material = new THREE.MeshPhongMaterial({ shininess: 54, specular: 0x404246 })
  material.customProgramCacheKey = () => 'mobile-car'+finishStyle
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      atlas: { value: atlas }, liveryUV: { value: liveryUV }, sun: { value: sun },
      street: { value: street }, paint: { value: paint }, centers: { value: origins },
      dynamics: { value: dynamics }, signals: { value: lights },
      lean: { value: roll }, missing, plateCorner: { value: plateUV },
    })
    const varyings = `
      ${finishStyle ? 'varying vec3 vPanel;' : ''}
      varying vec3 vFinish, vEmission;
      varying float vGlint;
      varying vec3 vDetail;
    `
    shader.vertexShader = varyings + `
      attribute vec3 finish;
      attribute vec2 tag;
      uniform vec3 paint, centers[4];
      uniform vec4 dynamics, signals;
      uniform vec2 lean, plateCorner;
      uniform float missing;
      uniform vec4 liveryUV;
      mat2 rotatePlane(float a) {
        float s = sin(a), c = cos(a);
        return mat2(c,s,-s,c);
      }
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec3 objectNormal = normal;
        vec3 carPosition = position;
        int wheel = int(tag.y)-1;
        if (wheel>=0) {
          vec3 p = centers[wheel];
          carPosition -= p;
          mat2 spin = rotatePlane(wheel<2 ? dynamics.x : dynamics.y);
          carPosition.yz = spin * carPosition.yz;
          objectNormal.yz = spin * objectNormal.yz;
          if (wheel<2) {
            mat2 steering = rotatePlane(-dynamics.z);
            carPosition.xz = steering * carPosition.xz;
            objectNormal.xz = steering * objectNormal.xz;
          }
          carPosition += p;
          // A stolen wheel collapses into its hub.
          if (float(wheel)+1.==missing) carPosition = p;
        } else {
          // Suspension travel affects the chassis, leaving all four tires grounded.
          carPosition.y += lean.x*position.x + lean.y*position.z;
          objectNormal.xz -= lean*objectNormal.y;
        }
        int kind = int(tag.x);
        vFinish = finish * finish;
        vGlint = .012;
        vEmission = vec3(0.);
        vDetail = vec3(0.);
        ${finishStyle ? 'vPanel = position;' : ''}
        if (kind==${part.paint}) { vFinish *= paint; vGlint = .094; }
        if (kind==${part.glass}) vGlint = .22;
        if (kind==${part.gloss}) vGlint = .056;
        if (kind==${part.alloy}) { vFinish *= .51; vGlint = .34; }
        if (kind==${part.plate}) vDetail = vec3(plateCorner + uv*vec2(.25,.125),1.);
        if (kind==${part.livery}) {
          vDetail = vec3(liveryUV.xy + uv*liveryUV.zw,2.);
          vGlint = .052;
        }
        if (kind==${part.head}) {
          vGlint=.16; vEmission=vec3(1.,.91,.73) * (signals.x*2. + .07);
        }
        if (kind==${part.tail}) {
          vGlint=.046; vEmission=vec3(1.,.025,.008) * (signals.x*.36 + signals.y*1.17);
        }
        if (kind==${part.reverse}) vEmission=vec3(1.,.94,.85)*signals.z;
        if (kind==${part.left} || kind==${part.right}) {
          float blink = kind==${part.left} ? signals.w : -signals.w;
          vEmission=vec3(1.,.33,.01) * max(0.,blink);
        }
        if (kind==${part.sign}) vEmission=vec3(1.,.75,.28) * (.23 + .6*signals.x);
        if (kind==${part.red}) vEmission=vec3(2.,.012,.006)*step(.5,dynamics.w);
        if (kind==${part.blue}) vEmission=vec3(.015,.12,2.)*(1.-step(.5,dynamics.w));
      `)
      .replace('#include <begin_vertex>', 'vec3 transformed = carPosition;')
    shader.fragmentShader = varyings + 'uniform sampler2D street, atlas; uniform vec3 paint, sun; uniform vec4 signals;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        diffuseColor.rgb *= vFinish;
        if (vDetail.z>1.5) {
          vec4 logo = texture2D(atlas,vDetail.xy);
          diffuseColor.rgb *= mix(paint,logo.rgb,logo.a);
        } else if (vDetail.z>.5) diffuseColor.rgb *= texture2D(street,vDetail.xy).rgb;
        ${finishStyle===2 ? `
          if (vDetail.z>1.5) {
            float tube = min(abs(vPanel.y-2.025),abs(vPanel.y-.565));
            vec3 hue=vec3(.015,.85,1.);
            if(vPanel.z>2. && vPanel.y>.925 && vPanel.y<1.16){
              float u=(abs(vPanel.x)-.373)/.25;
              float h=vPanel.y-1.033-.042*u;
              float lid=max(abs(h)-.059*(1.-u*u),abs(u)-1.);
              float iris=length(vec2(abs(vPanel.x)-.337,h));
              vec3 ink=iris>.054 && lid<-.014 ? vec3(.98,.92,.82) : iris>.029 && iris<.054 ? hue : vec3(.018);
              diffuseColor.rgb=mix(diffuseColor.rgb,ink,1.-smoothstep(.005,.014,lid));
              tube=min(tube,abs(lid-.017));
            }
            float strip=1.-smoothstep(.01,.023,tube);
            diffuseColor.rgb=mix(diffuseColor.rgb,hue*.57,strip);
            totalEmissiveRadiance+=strip*hue*signals.x*1.65;
          }` : finishStyle===1 ? `
          if (vGlint>.085 && vGlint<.10) {
            float rough=fract(sin(dot(floor(vPanel.zy*vec2(14.,28.)),vec2(3.17,5.13)))*532.);
            if(vPanel.x>.65 && vPanel.z>-.19 && vPanel.z<.82 && vPanel.y<.91)
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.19,.20),.86);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.135,.035,.01),1.-smoothstep(.26,.45,vPanel.y+rough*.16));
          }` : ''}
        totalEmissiveRadiance += vEmission;
      `)
      .replace('#include <lights_phong_fragment>', `
        #include <lights_phong_fragment>
        material.specularStrength *= min(1.,vGlint*7.);
      `)
      .replace('#include <opaque_fragment>', `
        vec3 V = normalize(vViewPosition);
        vec3 r = inverseTransformDirection(reflect(-V,normal),viewMatrix);
        float edge = 1. - clamp(dot(normal,V),0.,1.);
        vec2 streetUv = vec2(atan(r.z,r.x)*.159155+.5,.24-.22*r.y);
        vec3 reflected = texture2D(street,streetUv).rgb;
        float strength = vGlint*(1. + 2.*edge*edge*edge);
        outgoingLight += reflected * strength * mix(.07,1.,sun.z);
        #include <opaque_fragment>
      `)
  }
  return { material, dynamics, lights, roll, missing }
}
