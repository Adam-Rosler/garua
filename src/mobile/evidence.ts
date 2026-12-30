import * as THREE from 'three'
import { fetchBuf, loadGBin, type GBin } from '../core/gbin'
import type { MobileWorld } from './world'
import type { Beat } from './story'
import type { Pose, Site } from './navigation'
import data from './story/campaign.json'

type Item = { model: string; x: number; z: number; yaw: number }
const locations: Record<string, Item[]> = data.props
const folder = 'mobile/story/'

/** One batch per active location and a single translucent ground pass.
 * The wing and the trail of prints conform to the beach as it slopes into the sea. */
function batch(world: MobileWorld, items: Item[], bank: GBin) {
  const { models } = bank.meta
  const a = bank.arr
  const nv = items.reduce((n,item)=>n+models[item.model][1],0)
  const ni = items.reduce((n,item)=>n+models[item.model][3],0)
  const position = new Float32Array(nv*3)
  const normal = new Int8Array(nv*3)
  const color = new Uint8Array(nv*3)
  const uv = new Uint16Array(nv*2)
  const cue = new Uint8Array(nv)
  const index = new Uint16Array(ni)
  const shade: number[] = [], shadeColor: number[] = [], shadeIndex: number[] = []
  let v=0, i=0
  for (const item of items) {
    const [start,count,first,len,width,depth,drape] = models[item.model]
    const { x,z,yaw } = item
    const c = Math.cos(yaw), s = Math.sin(yaw), h = world.height(x,z)
    color.set(a.rgb.subarray(start*3,(start+count)*3),v*3)
    uv.set(a.uv.subarray(start*2,(start+count)*2),v*2)
    cue.set(a.fx.subarray(start,start+count),v)
    for (let j=first; j<first+len; j++) index[i++] = v+a.idx[j]
    for (let j=start*3; j<(start+count)*3; j+=3) {
      const wx = x+(c*a.p[j]+s*a.p[j+2])/4096
      const wz = z+(c*a.p[j+2]-s*a.p[j])/4096
      const rise = a.p[j+1]/4096
      // Fit feet of the tripods and table to the ground beneath each leg.
      const fit = drape ? 1 : Math.max(0, 1-rise/.14)
      const y = fit ? h+(world.height(wx,wz,h)-h)*fit : h
      const k = 3*v++
      position[k] = wx
      position[k+1] = y+rise+.008
      position[k+2] = wz
      normal[k] = Math.round(c*a.n[j]+s*a.n[j+2])
      normal[k+1] = a.n[j+1]
      normal[k+2] = Math.round(c*a.n[j+2]-s*a.n[j])
    }
    if (!width) continue
    for (let row=0; row<=6; row++) {
      for (let col=0; col<=6; col++) {
        const u=col/3-1, w=row/3-1
        const wx=x+(c*u*width+s*w*depth)*.5, wz=z+(c*w*depth-s*u*width)*.5
        const k=shade.length/3
        shade.push(wx,world.height(wx,wz,h)+.02,wz)
        shadeColor.push(.043,.031,.022,.57*Math.max(0,1-u*u-w*w)**2)
        if (row && col) shadeIndex.push(k-8,k-1,k-7,k-7,k-1,k)
      }
    }
  }
  const form = new THREE.BufferGeometry()
  form.setAttribute('position',new THREE.BufferAttribute(position,3))
  form.setAttribute('normal',new THREE.BufferAttribute(normal,3,true))
  form.setAttribute('color',new THREE.BufferAttribute(color,3,true))
  form.setAttribute('uv',new THREE.BufferAttribute(uv,2,true))
  form.setAttribute('cue',new THREE.BufferAttribute(cue,1))
  form.setIndex(new THREE.BufferAttribute(index,1))
  const contact = new THREE.BufferGeometry()
  contact.setAttribute('position',new THREE.Float32BufferAttribute(shade,3))
  contact.setAttribute('color',new THREE.Float32BufferAttribute(shadeColor,4))
  contact.setIndex(shadeIndex)
  return { form, contact }
}

export class Evidence {
  private clock = { value: 0 }
  private material = new THREE.MeshPhongMaterial({
    vertexColors: true, side: THREE.DoubleSide, specular: 0x161612, shininess: 21,
  })
  private shadow = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  })
  private scene?: { id: string; props: THREE.Mesh; shade: THREE.Mesh }
  private bank?: GBin
  private loading = false
  private retry = 0
  private disposed = false

  constructor(private group: THREE.Group, private world: MobileWorld) {
    this.material.onBeforeCompile = shader => {
      shader.uniforms.stageTime = this.clock
      shader.vertexShader = 'attribute float cue; uniform float stageTime; varying float lamp;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          lamp = 0.;
          if (cue > 1.5) {
            transformed.y += .031*sin(4.*position.x+stageTime*2.8)*cos(2.2*position.z-stageTime);
          } else if (cue > .5) {
            lamp = .86+.58*sin(6.*stageTime+15.*position.x);
          }
        `)
      shader.fragmentShader = 'varying float lamp;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * lamp;
        `)
    }
  }

  private async load() {
    this.loading = true
    try {
      const [bank,imageBytes] = await Promise.all([
        loadGBin(folder+'evidence.gbin'),
        fetchBuf(folder+'evidence.webp'),
      ])
      if (this.disposed) return
      const url = URL.createObjectURL(new Blob([imageBytes],{type:'image/webp'}))
      const map = await new THREE.TextureLoader().loadAsync(url).finally(()=>URL.revokeObjectURL(url))
      if (this.disposed) { map.dispose(); return }
      map.colorSpace = THREE.SRGBColorSpace
      map.flipY = false
      this.material.map = map
      this.bank = bank
    } catch {
      // Interactions remain usable while offline, including at the finale.
      this.retry = 12
    } finally {
      this.loading = false
    }
  }

  update(dt: number, player: Pose, target: Site | null, beat?: Beat) {
    if (this.disposed) return
    this.clock.value += dt
    this.retry -= dt
    const id = target && beat?.prop
    const items = id && locations[id]
    if (!items || Math.hypot(items[0].x-player.x,items[0].z-player.z)>98) {
      if (this.scene) this.clear()
      return
    }
    if (this.scene?.id === id) return
    this.clear()
    if (!this.bank) {
      if (!this.loading && this.retry<=0) void this.load()
      return
    }
    if (!items.every(item=>this.world.ready(item.x,item.z))) return
    const {form,contact} = batch(this.world,items,this.bank)
    const props = new THREE.Mesh(form,this.material)
    const shade = new THREE.Mesh(contact,this.shadow)
    this.group.add(props,shade)
    this.scene = { id, props, shade }
  }

  private clear() {
    if (!this.scene) return
    for (const mesh of [this.scene.props,this.scene.shade]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    this.scene = undefined
  }

  dispose() {
    this.disposed = true
    this.clear()
    this.material.map?.dispose()
    this.material.dispose()
    this.shadow.dispose()
    this.bank = undefined
  }
}
