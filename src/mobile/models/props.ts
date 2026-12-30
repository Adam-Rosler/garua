import * as THREE from 'three'
import type { GBin } from '../../core/gbin'
import { LAMP, lampHeader, lampLight } from './lamp'
import { geometry, type MeshBlock } from './geometry'

export type PropId = 'cart_ceviche' | 'cart_anticucho' | 'plate_ceviche' | 'plate_anticucho' | 'skewer_done' | 'thermal_box' |
  'sign_board' | 'takeaway' | 'brush' | 'clown_hat' | 'clown_bow' | 'clown_nose' | 'club_0' | 'club_1' | 'club_2' | 'tip_hat' |
  'flowers_0' | 'flowers_1' | 'flowers_2' | 'bouquet' | 'cardboard_mat' | 'coin_cup' | 'handbag_0' | 'handbag_1' | 'crate' | 'phone' | 'purse' | 'wallet' | 'bandana' | 'cap' |
  'helmet_full' | 'helmet_open' | 'wheel' | 'step' | 'machete' | 'pistol' | 'glove_red_l' | 'glove_red_r' | 'glove_blue_l' | 'glove_blue_r' |
  'cart_emoliente' | 'cart_sanguche' | 'cart_wok' | 'cart_veneno' | 'trike_helado' | 'trike_pan' | 'cart_pescado' | 'stand_own' | 'plate_lomo' | 'plate_chaufa' | 'plate_papas' | 'plate_frito' |
  'hand_roll' | 'hand_burger' | 'hand_cone' | 'hand_pop' | 'hand_bread' | 'picarones_plate' |
  'cart_papa' | 'plate_papa_verde' | 'plate_papa_amarilla' | 'plate_papa_roja' | 'plate_papa_morada' | 'plate_papa_todas'

/** The painted parts of the carts one can own, as baked (square root of the linear colour, 0 to 255), and which of the chosen colours goes there. */
const PAINT: Partial<Record<PropId, Record<string, 'paper' | 'ink' | 'edge'>>> = {
  cart_sanguche: { '193,64,45': 'paper', '233,229,218': 'ink', '156,71,44': 'paper', '208,156,48': 'ink', '230,220,196': 'edge' },
  cart_wok: { '193,64,45': 'paper', '226,167,52': 'ink', '198,63,40': 'paper', '217,156,44': 'ink', '230,220,196': 'edge' },
}
export const coats = PAINT

/** Every street prop shares one lit, vertex coloured material. Coals and stall
 * lamps glow through the same draw, so a cart costs a single call. */
export class PropBank {
  private readonly shapes = new Map<string, THREE.BufferGeometry>()
  private readonly glow = { value: new THREE.Vector2(0, .5) }
  private readonly material = this.finish()
  constructor(readonly bin: GBin) {}

  private finish() {
    const material = new THREE.MeshPhongMaterial({ shininess: 46, specular: 0x33363a, side: THREE.DoubleSide })
    material.customProgramCacheKey = () => 'mobile-street-prop'
    material.onBeforeCompile = shader => {
      shader.uniforms.glow = this.glow
      shader.uniforms.lamp = LAMP
      const varying = 'varying vec3 vFinish; varying float vKind;\n'
      shader.vertexShader = varying + 'attribute vec3 finish; attribute vec2 tag;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish*finish; vKind = tag.x;')
      shader.fragmentShader = varying + 'uniform vec2 glow;\n' + lampHeader + shader.fragmentShader
        .replace('#include <color_fragment>', `
          diffuseColor.rgb *= vFinish;
          if (abs(vKind-2.)<.5) totalEmissiveRadiance += vFinish*vec3(1.7,.62,.22)*glow.y;
          if (abs(vKind-3.)<.5) totalEmissiveRadiance += vec3(1.,.77,.42)*glow.x*1.6;`)
        .replace('#include <lights_phong_fragment>', '#include <lights_phong_fragment>\nmaterial.specularStrength *= vKind>.5&&vKind<1.5 ? 1. : .16;')
        .replace('#include <opaque_fragment>', lampLight + '\n#include <opaque_fragment>')
    }
    return material
  }

  /** Stall lamps after dusk, and coals that breathe. */
  update(time: number, night: boolean) {
    this.glow.value.set(night ? 1 : .12, .55 + .16*Math.sin(time*2.3) + .09*Math.sin(time*7.1))
  }

  /** `coat`: the colours somebody chose for their own cart */
  mesh(id: PropId, coat?: { id: string; paper: string; ink: string; edge: string }) {
    const parts = coat && PAINT[id]
    if (parts) {
      const key = id + ':' + coat.id
      let own = this.shapes.get(key)
      if (!own) {
        own = this.mesh(id).geometry.clone()
        const { array } = own.getAttribute('finish') as THREE.BufferAttribute
        for (let i = 0; i < array.length; i += 3) {
          const part = parts[`${array[i]},${array[i+1]},${array[i+2]}`]
          if (part) new THREE.Color(coat[part]).toArray().forEach((v,k) => { array[i+k] = Math.round(255*Math.sqrt(v)) })
        }
        this.shapes.set(key, own)
      }
      const mesh = new THREE.Mesh(own, this.material)
      mesh.name = id
      return mesh
    }
    let g = this.shapes.get(id)
    if (!g) {
      const block: MeshBlock | undefined = this.bin.meta.props[id]
      // One plate less must not take the whole city down. The tests do insist on every id.
      if (!block) console.error('Missing street prop ' + id)
      this.shapes.set(id, g = block ? geometry(this.bin, block, false) : new THREE.BufferGeometry())
    }
    const mesh = new THREE.Mesh(g, this.material)
    mesh.name = id
    return mesh
  }

  dispose() {
    for (const g of this.shapes.values()) g.dispose()
    this.shapes.clear()
    this.material.dispose()
  }
}
