import * as THREE from 'three';
import { assetURL } from '../../core/gbin';
import { ContactLight } from './contact';

export const BASE = 'mobile/world/';

function newTexture() {
  const map = new THREE.Texture();
  map.flipY = false;
  map.anisotropy = 2;
  return map;
}

function image(file: string) {
  const loader=new THREE.ImageLoader();
  return new Promise<HTMLImageElement>((resolve,reject)=>{
    function attempt(i:number) {
      loader.load(assetURL(BASE+file),resolve,undefined,()=>{
        if(i<2)setTimeout(()=>attempt(i+1),360*(i+1)**2);
        else reject(new Error('Missing street texture '+file));
      });
    }
    attempt(0);
  });
}

export function mapTexture(file: string) {
  const map=newTexture();
  void image(file).then(data=>{
    map.image=data;
    map.needsUpdate=true;
  },e=>console.warn('[mobile] Skipping local shadows',e));
  return map;
}

// The mask is in the atlas alpha channel. Grey masonry takes the measured colour of
// the building. Trim and glass retain their own colour, even on brightly painted walls.
const finishShader = /* glsl */`
  vec2 scale = vec2(246.0 / 2048.0);
  vec2 at = (vFinish + vec2(5.0 / 256.0)) / 8.0 + fract(vMapUv) * scale;
  vec2 dx = dFdx(vMapUv) * scale;
  vec2 dy = dFdy(vMapUv) * scale;
  vec4 paint = textureGrad(map, at, clamp(dx, -0.011, 0.011), clamp(dy, -0.011, 0.011));
  vec3 tone = paint.rgb * paint.rgb;
  float tint = smoothstep(0.62, 0.98, paint.a);
  diffuseColor.rgb *= tone * mix(vec3(1.), vColor.rgb * 1.941, tint);
`;
const dusk = /* glsl */`
  float evening = max(0.,climate.x);
  #if NUM_DIR_LIGHTS > 0
    if(climate.x<0.) evening = 1. - smoothstep(.20,1.56,directionalLights[0].color.r);
  #endif
`;
const windowShader = dusk + /* glsl */`
  float glass = 1. - smoothstep(.28, .58, paint.a);
  vec3 viewDir = normalize(vViewPosition);
  float angle = 1. - abs(dot(viewDir, normalize(vNormal)));
  // Each opening gets its own shade and a sheen that follows the camera.
  float room = fract(dot(floor(vMapUv), vec2(.376, .713)) + vFinish.x * .294);
  diffuseColor.rgb *= mix(1., .58 + .82 * room, glass);
  totalEmissiveRadiance += glass * (1. - evening * .83) * (vec3(.022,.041,.055)
    + vec3(.17,.24,.30) * angle * angle
    + vec3(.082,.055,.024) * smoothstep(.89,.97,room));
  float shop = step(5.99,vFinish.y);
  vec3 tungsten = mix(vec3(1.,.52,.24),vec3(1.,.79,.52),room);
  totalEmissiveRadiance += evening * glass * tungsten *
    mix(smoothstep(.63,.68,room) * (.19 + tone.r * 1.68),.058 + tone.r * 1.86,shop);
`;
const streetShader = dusk + /* glsl */`
  float shelter = texture2D(streetShade, vStreet).r;
  vec2 edge = abs(vDetail - .5);
  vec2 stamp = texture2D(contactShade, vDetail).rg * (1. - smoothstep(.33,.50,max(edge.x,edge.y)));
  diffuseColor.rgb *= mix(vec3(1.), vec3(.31,.40,.57), shelter * (1. - evening*.54) * (1. - .44*climate.y));
  diffuseColor.rgb *= mix(vec3(1.), vec3(.25,.31,.39), stamp.r * (1. - evening*.33));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(.54,.32,.15) * stamp.g * evening;
  // A thin film on paved finishes only. Reuse the local light stamps to
  // stretch highlights towards the eye without a reflection render pass.
  if(climate.z>.001 && vFinish.x+vFinish.y*8.<8.5) {
    float graze = 1. - abs(dot(normalize(vNormal),normalize(vViewPosition)));
    float film = mix(.46,1.,smoothstep(.31,.71,tone.r)) * (1.-.30*shelter)*(1.-.4*stamp.r);
    float shine = climate.z*film*(.09+.91*graze*graze);
    diffuseColor.rgb *= 1.-.32*climate.z;
    float lamp = stamp.g*stamp.g;
    if(climate.w>.5 && evening>.05) {
      vec2 away = vDetail - (cameraPosition.xz-localCorner)/96.;
      float strip = textureLod(contactShade,vDetail+away*.93,1.).g;
      lamp += strip*strip*strip*1.35*(1.-smoothstep(.17,.27,max(edge.x,edge.y)));
    }
    vec3 sky = mix(vec3(.046,.058,.068),vec3(.008,.014,.029),evening);
    totalEmissiveRadiance += shine*(sky+evening*lamp*vec3(.86,.48,.20));
  }
`;

// Opaque streets draw before transparent rain. Both passes sample the same
// contact map and the same clock, including on a route outside the city.
function atmosphere(mat: THREE.Material, local?: ContactLight) {
  const fallback = new THREE.Vector4(-1,0,0,0);
  const climate = {value:fallback};
  mat.onBeforeRender = (_renderer, scene) => {
    const u=scene.userData.mobileWeather;
    climate.value=u?.climate.value??fallback;
    if(local && u && !u.haveLamps.value && climate.value.z>.01 && Number.isFinite(local.origin.x)){
      u.haveLamps.value=1;
      u.streetLamp.value=local.map;
      u.lampOrigin.value.copy(local.origin);
    }
  };
  return climate;
}

function surface(map: THREE.Texture, shade?: THREE.Texture, x = 0, z = 0, local?: ContactLight) {
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  const climate = atmosphere(mat,local);
  mat.customProgramCacheKey = () => shade ? 'street' : 'building';
  mat.onBeforeCompile = shader => {
    shader.uniforms.climate=climate;
    const vary = `varying vec2 vFinish;\n` + (shade ? 'varying vec2 vStreet, vDetail;\n' : '');
    shader.vertexShader = vary + 'attribute float finish;\n'
      + (shade ? 'uniform vec2 corner, localCorner;\n' : '') + shader.vertexShader.replace(
        '#include <color_vertex>', `
        vColor = vec4(color * color, 1.);
        vFinish = vec2(mod(finish, 8.), floor(finish / 8.));
        ${shade ? 'vStreet = (position.xz - corner) / 512.; vDetail = (position.xz - localCorner) / 96.;' : ''}
      `);
    shader.fragmentShader = vary + 'uniform vec4 climate;\n'
      + (shade ? 'uniform sampler2D streetShade, contactShade; uniform vec2 localCorner;\n' : '')
      + shader.fragmentShader.replace('#include <map_fragment>', finishShader + (shade ? streetShader : windowShader))
        .replace('#include <color_fragment>', '');
    if (shade) {
      shader.uniforms.streetShade = { value: shade };
      shader.uniforms.contactShade = { value: local!.map };
      shader.uniforms.localCorner = { value: local!.origin };
      shader.uniforms.corner = { value: new THREE.Vector2(x, z) };
    }
  };
  return mat;
}

// Packed model tints are sqrt(linear). Reconstruct them once per vertex. The leaf
// normals point away from the canopy centre on both sides of the twig cards.
function model(map: THREE.Texture, finishes: THREE.Texture, foliage=true) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map, alphaTest: foliage?.31:0 });
  const climate = atmosphere(mat);
  mat.onBeforeCompile = s => {
    s.uniforms.climate=climate;
    s.uniforms.finishes={value:finishes};
    s.vertexShader = 'attribute float skin; varying float vSkin;\n' + s.vertexShader.replace(
      '#include <color_vertex>', 'vColor = vec4(color * color, 1.); vSkin=skin;');
    s.fragmentShader = 'uniform sampler2D finishes; uniform vec4 climate; varying float vSkin;\n'
      + s.fragmentShader.replace('#include <map_fragment>', dusk + /* glsl */`
      float kind = floor(vSkin+.5);
      vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
      // Screen-door fade on nearby leaves and dense canopy cores. Keep every
      // trunk and other object opaque, with no extra transparent draw.
      #ifdef USE_ALPHATEST
      if ((kind==103. || kind==32.) && dot(vViewPosition,vViewPosition)<5.76) {
        float fade = smoothstep(1.10,2.40,length(vViewPosition));
        float pixel = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if (fade<=pixel) discard;
      }
      #endif
      if (kind > 0. && kind < 65.) {
        vec2 tiled = vec2(mod(kind-1.,8.), floor((kind-1.)/8.));
        vec2 at = (tiled + vec2(5./256.))/8. + fract(vMapUv*512.) * (246./2048.);
        vec3 texel = textureGrad(finishes,at,clamp(dx*61.5,-.011,.011),clamp(dy*61.5,-.011,.011)).rgb;
        diffuseColor.rgb *= texel * texel * 1.941;
      } else {
        vec4 texel = textureGrad(map,vMapUv,dx,dy);
        diffuseColor *= vec4(texel.rgb*texel.rgb, texel.a);
        if(kind==100.)totalEmissiveRadiance += evening * vec3(1.22,.85,.39);
        if(kind==101.)totalEmissiveRadiance += evening * vec3(.26,.14,.083);
        if(kind==102.)totalEmissiveRadiance += vec3(.03,.65,.21);
      }`)
      // Both sides of a wall or step are drawn, so its light has to come from the side that is seen: many surfaces lie back to back
      // with a turned copy, which showed as dark wedges. Leaves (103) and tree cores (32) keep the normal of their canopy.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal); if (kind!=103. && kind!=32.) normal *= faceDirection;');
  };
  mat.customProgramCacheKey = () => foliage?'street-objects':'opaque-landmark';
  return mat;
}

export class Materials {
  readonly local=new ContactLight();
  private surfaces=newTexture();
  private foliage=newTexture();
  readonly walls=surface(this.surfaces);
  readonly objects=model(this.foliage,this.surfaces);
  // Opaque architecture can reject hidden fragments before sampling textures.
  readonly architecture=model(this.foliage,this.surfaces,false);
  private next?: Promise<void>;

  prepare(_quality?: number) {
    if(this.next)return this.next;
    // Every preset uses the same source images. The smaller copies are only
    // for devices that fail to fetch or decode one of the originals.
    const atlas=(name:string)=>image(name+'.webp').catch(()=>image(name+'-lite.webp'));
    const load=Promise.all([atlas('surfaces'),atlas('foliage')]).then(images=>{
      if(this.next!==load)return;
      [this.surfaces,this.foliage].forEach((map,k)=>{
        map.image=images[k];map.needsUpdate=true;
      });
    });
    this.next=load;
    void load.catch(()=>{if(this.next===load)this.next=undefined;});
    return load;
  }
  street(shade: THREE.Texture, x: number, z: number) { return surface(this.surfaces, shade, x, z, this.local); }
  dispose() {
    this.next=undefined;
    this.walls.dispose(); this.objects.dispose(); this.architecture.dispose(); this.local.map.dispose();
    this.surfaces.dispose(); this.foliage.dispose();
  }
}
