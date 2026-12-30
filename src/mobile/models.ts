import * as THREE from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { fetchBuf, loadGBin, type GBin } from '../core/gbin'
import { geometry, type MeshBlock } from './models/geometry'
import { carMaterial, personMaterial, streetTexture } from './models/materials'
import { Motion, MotionLibrary, type Action, type Sex } from './models/motion'
import { shadow, exhaustPlane } from './models/shadow'
import { PropBank, type PropId } from './models/props'
import type { Arms, ArmsBank, Held } from './arms'
import type { Own } from '../player/identity'
import { buildOf, isBody, scaleOf } from '../player/own'
import type { Wardrobe } from './wardrobe/choices'
import { Fabrics, SCALP, fabricFromColors, type Fabric } from './wardrobe/paint'
import { hasCustomColors } from './wardrobe/palette'

export interface MobilePerson {
  /** Optional performance rig, already owned by the skinned mesh. */
  readonly motion?: Motion
  root: THREE.Group
  update(dt: number, speed: number, action?: Action, heightAboveGround?: number): void
  /** Weapon in the hand, after `update`. False while there is nothing to see of it. */
  hold?(dt: number, held: Held): boolean
  dispose(): void
}
export interface MobileAnimal {
  root: THREE.Group
  update(dt: number, speed: number, sitting?: boolean): void
  dispose(): void
}
export interface MobileCar {
  root: THREE.Group
  length: number
  width: number
  seat?: number[]
  /** Wheel centres, front pair first. */
  wheels?: number[][]
  roadContact?(angle:number, lean:number):void
  /** Take one wheel off, or put it back with -1. */
  unbolt?(wheel: number): void
  update(dt: number, speed: number, steer: number, brake: boolean, lights: boolean): void
  dispose(): void
}
type Model = { lods: THREE.BufferGeometry[] }
type PersonModel = Model & { name: string; sex: Sex }
type AnimalModel = Model & { name: 'cat' | 'dog_mestizo' }
type CarModel = Model & {
  id: string; width: number; length: number; wheels: number[][]
  limit: number; paints: number[][]; color: number; seat?: number[]
}
type RoomModels = { bin: GBin; atlas: THREE.Texture; teo: PersonModel; cars: Map<string, CarModel> }
type StreetModels = { props: PropBank; moto: CarModel & { pillion: number[] } }
type StoryModels = { bin: GBin; atlas: THREE.Texture; people: Map<string, PersonModel> }
type OwnModel = PersonModel & { atlas: THREE.Texture; regions: THREE.DataTexture; avg: number[]; /** mean brightness of the face */ face: number; /** people drawn with it now */ users: number; /** when it was last wanted */ used: number }
/** A chosen body takes 2.3 MB of graphics memory. In a public room people come and go all evening: those nobody wears any more go, except the last few. */
const SPARE_OWN = 3, REST_OWN = 10000
export interface Part { model:string; fallback:number; coat:number; scale?:number }
/** Grips of the 125 from its driver's seat: half width, height, distance ahead (rider.grips in moto_125.json). */
const grips = new THREE.Vector3(.305,.669,.421)
const extras = { bus: 'bus_costanero', truck: 'truck_carguero', moto: 'moto_400', boat: 'rowboat_motor' } as const
const fullRegionUV = new THREE.Vector2(1, 0)

const path = 'mobile/models/'
const mod = THREE.MathUtils.euclideanModulo

export class MobileModels {
  private readonly actors = new Set<MobilePerson | MobileCar | MobileAnimal>()
  private exhaustPlane?: THREE.PlaneGeometry
  private readonly plane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  private readonly sun = new THREE.Vector3(.625,-.475,1)
  private readonly livery = new THREE.Vector4()
  private animals: AnimalModel[] = []
  private people: PersonModel[] = []
  private cars: CarModel[] = []
  private atlas?: THREE.Texture
  private street?: THREE.Texture
  private motions?: MotionLibrary
  private pending?: Promise<void>
  private room?: RoomModels
  private pendingRoom?: Promise<void>
  private stories?: StoryModels
  private band?: StoryModels
  private wardrobe?:Fabrics
  private looks?:Wardrobe
  private pendingStories?: Promise<void>
  private barrio?: StreetModels
  private pendingBarrio?: Promise<void>
  private armsBank?: ArmsBank
  private makeArms?: typeof Arms
  private pendingArms?: Promise<void>
  private armsRetry = 0
  private readonly owns = new Map<string, OwnModel>()
  private readonly pendingOwn = new Map<string, Promise<OwnModel | undefined>>()
  private pendingWardrobe?: Promise<void>
  private serial = 0
  private generation = 0

  setSun(direction: THREE.Vector3, daylight: number) {
    const k = 1/Math.max(direction.y,Math.hypot(direction.x,direction.z)*.92,.00001)
    this.sun.set(-direction.x*k,-direction.z*k,THREE.MathUtils.clamp(daylight,0,1))
  }

  load(): Promise<void> {
    const epoch = this.generation
    return this.pending ??= this.read(epoch).catch(error => {
      if (epoch === this.generation) this.pending = undefined
      throw error
    })
  }

  get roomReady() { return !!this.room }
  get wardrobeReady() { return !!this.wardrobe }
  ownReady(body: string) { return this.owns.has(body) }

  /** Load a single on-demand custom character body (~65-95 KB) with its atlas and region map. */
  loadOwn(body: string): Promise<OwnModel | undefined> {
    if (!isBody(body)) return Promise.resolve(undefined)
    const ready = this.owns.get(body)
    if (ready) { ready.used = performance.now(); return Promise.resolve(ready) }
    const inflight = this.pendingOwn.get(body)
    if (inflight) return inflight
    const epoch = this.generation
    const job = this.readOwn(body, epoch).finally(() => {
      if (epoch === this.generation) this.pendingOwn.delete(body)
    })
    this.pendingOwn.set(body, job)
    return job
  }

  private async readOwn(body: string, epoch: number): Promise<OwnModel | undefined> {
    const [bin] = await Promise.all([loadGBin(path + 'own/' + body + '.gbin', 4), this.load()])
    if (epoch !== this.generation) return undefined
    const atlas = await this.embeddedAtlas(bin)
    if (epoch !== this.generation) { atlas.dispose(); return undefined }
    const [rw, rh]: [number, number] = bin.meta.regionSize ?? [384, 256]
    if (!bin.arr.regions || bin.arr.regions.length !== rw * rh) {
      atlas.dispose()
      throw Error('Unexpected region map for ' + body)
    }
    const regions = new THREE.DataTexture(bin.arr.regions, rw, rh, THREE.RedFormat)
    regions.magFilter = regions.minFilter = THREE.NearestFilter
    regions.generateMipmaps = false
    regions.needsUpdate = true
    const lods = bin.meta.lods.map((l: MeshBlock) => geometry(bin, l, true))
    const model: OwnModel = {
      name: bin.meta.name ?? body,
      sex: bin.meta.sex === 'f' ? 'f' : 'm',
      lods, atlas, regions,
      avg: Array.isArray(bin.meta.avg) ? bin.meta.avg : [.2, .2, .2, .02],
      face: typeof bin.meta.faceLum === 'number' ? bin.meta.faceLum : .2,
      users: 0, used: performance.now(),
    }
    this.owns.set(body, model)
    this.trimOwns()
    return model
  }

  /** Geometry and pictures of bodies that nobody wears. One that has just arrived waits for its first picture. */
  private trimOwns() {
    const now = performance.now(), idle = [...this.owns].filter(([, m]) => !m.users && now - m.used > REST_OWN).sort((a, b) => b[1].used - a[1].used)
    for (const [body, m] of idle.slice(SPARE_OWN)) { this.owns.delete(body); this.freeOwn(m) }
  }
  private freeOwn(m: OwnModel) { for (const g of m.lods) g.dispose(); m.atlas.dispose(); m.regions.dispose() }

  async loadWardrobe(): Promise<void> {
    if (this.wardrobe) return
    const epoch = this.generation
    return this.pendingWardrobe ??= (async () => {
      const wardrobe = await Fabrics.load()
      if (epoch !== this.generation) { wardrobe.dispose(); return }
      this.wardrobe = wardrobe
    })().catch(error => {
      if (epoch === this.generation) this.pendingWardrobe = undefined
      throw error
    })
  }

  // Fetch the adult-only supporting cast on entering a story or a show.
  // Decode meshes on first appearance, keeping the cached cast out of traffic.
  loadStories() {
    const epoch=this.generation
    return this.pendingStories??=this.readStories(epoch).catch(error=>{
      if(epoch===this.generation)this.pendingStories=undefined
      throw error
    })
  }
  private async readStories(epoch:number) {
    const [bin]=await Promise.all([loadGBin(path+'stories.gbin',4),this.load()])
    if(epoch!==this.generation)return
    const atlas=await this.embeddedAtlas(bin)
    if(epoch!==this.generation){atlas.dispose();return}
    this.stories={bin,atlas,people:new Map()}
  }
  /** The musicians of one concert, fetched on entering it. */
  async loadBand() {
    if(this.band)return
    const epoch=this.generation
    const [bin]=await Promise.all([loadGBin(path+'band.gbin',4),this.load()])
    const atlas=await this.embeddedAtlas(bin)
    if(epoch!==this.generation||this.band){atlas.dispose();return}
    this.band={bin,atlas,people:new Map()}
  }
  private async embeddedAtlas(bin:GBin) {
    const url=URL.createObjectURL(new Blob([bin.arr.atlas],{type:'image/webp'}))
    const atlas=await new THREE.TextureLoader().loadAsync(url).finally(()=>URL.revokeObjectURL(url))
    atlas.flipY=false
    atlas.colorSpace=THREE.SRGBColorSpace
    return atlas
  }
  storyActor(name:string,role:Part,phase=0) {
    let model=this.people.find(p=>p.name===role.model),atlas=this.atlas!
    // The band's pack has the sharper picture, so it goes before the city's.
    for(const cast of [this.stories,this.band]){
      if(!cast||model&&cast===this.stories)continue
      const {people,bin}=cast
      let found=people.get(role.model)
      if(!found){
        const data=bin.meta.people.find(p=>p.name===role.model)
        if(!data)continue
        found={...data,lods:data.lods.map((l:MeshBlock)=>geometry(bin,l,true))}
        people.set(role.model,found!)
      }
      model=found;atlas=cast.atlas
    }
    const actor=this.personModel(model??this.people[role.fallback],atlas,0,phase,role.coat)
    actor.root.name=name
    actor.root.scale.setScalar(role.scale??1)
    return actor
  }

  // Keep the optional taxi out of the initial fleet download.
  private lucero?: CarModel
  get luceroReady() { return !!this.lucero }
  async loadLucero() {
    if (this.lucero) return
    const epoch = this.generation
    const bin = await loadGBin(path+'lucero.gbin', 3)
    if (epoch !== this.generation || this.lucero) return
    const data = bin.meta.cars[0]
    this.lucero = {...data, lods:data.lods.map((l:MeshBlock)=>geometry(bin,l,false))}
  }

  get barrioReady() { return !!this.barrio }

  // Street food, corner life and their gestures: one quarter-megabyte bank,
  // fetched after play has begun. Without it the city is simply quieter.
  loadBarrio(): Promise<void> {
    const epoch = this.generation
    return this.pendingBarrio ??= this.readBarrio(epoch).catch(error => {
      if (epoch === this.generation) this.pendingBarrio = undefined
      throw error
    })
  }
  private async readBarrio(epoch: number) {
    const [bin] = await Promise.all([loadGBin(path+'barrio.gbin',4),this.load()])
    if (epoch !== this.generation) return
    const data = bin.meta.moto
    this.motions!.addClips(bin)
    this.barrio = { props: new PropBank(bin), moto: {...data,lods:data.lods.map((l:MeshBlock)=>geometry(bin,l,false))} }
  }
  prop(id: PropId, coat?: Parameters<PropBank['mesh']>[1]) { return this.barrio!.props.mesh(id, coat) }

  get armsReady() { return !!this.armsBank }
  /** Pistol, stun gun, bat and how they are held: 41 KB, fetched when a hand first reaches for one. */
  loadArms(): Promise<void> {
    const epoch = this.generation
    return this.pendingArms ??= (async () => {
      const [bin, code] = await Promise.all([loadGBin(path+'arms.gbin',4), import('./arms'), this.load()])
      if (epoch !== this.generation) return
      this.motions!.addClips(bin)
      this.makeArms = code.Arms
      this.armsBank = new code.ArmsBank(bin)
    })().catch(error => {
      if (epoch === this.generation) { this.pendingArms = undefined; this.armsRetry = performance.now() + 10000 }
      throw error
    })
  }
  glow(time: number, night: boolean) { this.barrio?.props.update(time,night) }
  bike(seed: number): MobileCar & { pillion: number[] } {
    const { moto } = this.barrio!
    return Object.assign(this.vehicle(moto,1+8*seed,false),{ pillion: moto.pillion })
  }

  /** Optional adult lead, audience emotes and remote rides. A failed
   * request leaves the existing cast and fleet intact. */
  loadRoom(): Promise<void> {
    const epoch = this.generation
    return this.pendingRoom ??= this.readRoom(epoch).catch(error => {
      if (epoch === this.generation) this.pendingRoom = undefined
      throw error
    })
  }

  private async readRoom(epoch: number) {
    const [bin] = await Promise.all([loadGBin(path+'room.gbin',4),this.load()])
    if (epoch !== this.generation) return
    const atlas = await this.embeddedAtlas(bin)
    if (epoch !== this.generation) { atlas.dispose(); return }
    const actor = bin.meta.people.find(p=>p.name==='teo')
    const teo = {...actor,lods:actor.lods.map((l:MeshBlock)=>geometry(bin,l,true))}
    this.motions!.addClips(bin)
    this.room = { bin,atlas,teo,cars:new Map() }
  }

  private async read(epoch: number) {
    const [cast, fleet, atlasBytes] = await Promise.all([
      loadGBin(path+'cast.gbin',10),
      loadGBin(path+'fleet.gbin',10),
      fetchBuf(path+'people.webp',10),
      MeshoptDecoder.ready,
    ])
    if (epoch !== this.generation) return
    const atlasUrl = URL.createObjectURL(new Blob([atlasBytes],{type:'image/webp'}))
    const atlas = await new THREE.TextureLoader().loadAsync(atlasUrl).finally(()=>URL.revokeObjectURL(atlasUrl))
    if (epoch !== this.generation) { atlas.dispose(); return }
    atlas.flipY = false
    atlas.colorSpace = THREE.SRGBColorSpace
    this.atlas = atlas
    this.street = streetTexture()
    this.people = cast.meta.people.map(p => ({
      ...p, lods: p.lods.map((l: MeshBlock) => geometry(cast,l,true)),
    }))
    this.livery.fromArray(cast.meta.livery)
    this.animals = cast.meta.animals.map(p => ({
      ...p, lods: p.lods.map((l: MeshBlock) => geometry(cast,l,true)),
    }))
    this.cars = fleet.meta.cars.map(c => ({
      ...c, lods: c.lods.map((l: MeshBlock) => geometry(fleet,l,false)),
    }))
    this.motions = new MotionLibrary(cast)
  }

  /** Keep geometry and textures shared. Each actor owns only its uniforms,
   * motion state and the draw for its nearby ground contact. */
  private assemble(model: Model, material: THREE.Material, contact: THREE.Mesh, motion?: Motion) {
    const root = new THREE.Group()
    // Only the root moves. The parts inside keep their place, so three.js need
    // not work out ten matrices for each car and person in every frame.
    const still = <O extends THREE.Object3D>(o: O) => { o.matrixAutoUpdate = false; return o }
    const lod = still(new THREE.LOD())
    root.add(lod)
    const farDistance = !motion ? 27 : motion.kind === 'cat' ? 7 : motion.kind === 'dog_mestizo' ? 10 : 15
    model.lods.forEach((g,i) => {
      const mesh = still(new THREE.Mesh(g,material))
      if (motion) mesh.onBeforeRender = () => motion.evaluate()
      const far = model.lods.length > 1 && i === model.lods.length-1
      const layer = still(new THREE.Group())
      layer.add(mesh)
      if (!far) layer.add(i === 0 ? contact : contact.clone())
      lod.addLevel(layer,i === 0 ? 0 : far ? farDistance : 8,.1)
    })
    return root
  }

  person(variant: number): MobilePerson {
    const id = Math.abs(Math.trunc(variant))
    const hero = id === 0
    const model = this.people[hero ? 0 : 1 + (id-1)%(this.people.length-1)]
    const seed = hero ? 0 : (++this.serial*.618034 + id*.17157)%1
    return this.personModel(model,this.atlas!,id,seed)
  }

  lead(name: 'maca' | 'teo'): MobilePerson {
    if (name==='maca') return this.person(0)
    const actor = this.personModel(this.room?.teo ?? this.people[1],this.room?.atlas ?? this.atlas!,0,0)
    actor.root.name = name
    return actor
  }

  // The street crowd always uses standard public avatars. Personal outfits and
  // custom peer colours load the 7 KB region map only when actually needed.
  async dress(looks?:Wardrobe){
    if(!looks){this.looks=undefined;return}
    await this.loadWardrobe()
    this.looks=looks
  }

  private applyScale(root: THREE.Group, body: string, size: number, build: number) {
    const s = scaleOf(body, size)
    const f = buildOf(build)
    const w = 1 + f * (f > 0 ? .08 : .05)
    root.scale.set(s * w, s, s * w)
  }

  avatar(lead: 'maca' | 'teo', own?: Own | null, seed = 0): MobilePerson {
    if (own && own.body !== 'maca' && own.body !== 'teo') {
      const loaded = this.owns.get(own.body)
      if (loaded) {
        const fabric = hasCustomColors(own) ? fabricFromColors(loaded.regions, fullRegionUV, loaded.avg, own, { scalp: SCALP[loaded.name], face: loaded.face }) : undefined
        const actor = this.personModel(loaded, loaded.atlas, 0, seed, undefined, fabric)
        this.applyScale(actor.root, own.body, own.size, own.build)
        loaded.users++
        const leave = actor.dispose
        let gone = false
        actor.dispose = () => {
          leave()
          if (gone) return
          gone = true; loaded.users--; loaded.used = performance.now()
          if (this.owns.has(own.body)) this.trimOwns()
        }
        return actor
      }
      const fallback = this.people.find(p => p.name === own.body)
      const actor = fallback ? this.personModel(fallback, this.atlas!, 0, seed) : this.lead(lead)
      this.applyScale(actor.root, own.body, own.size, own.build)
      return actor
    }
    if (own && (own.body === 'maca' || own.body === 'teo') && hasCustomColors(own) && this.wardrobe && (lead === 'maca' || this.room)) {
      const body = lead === 'maca' ? this.people[0] : this.room!.teo
      const atlas = lead === 'maca' ? this.atlas! : this.room!.atlas
      return this.personModel(body, atlas, 0, seed, undefined, this.wardrobe.colors(lead, own))
    }
    return this.lead(lead)
  }

  player(name:'maca'|'teo', own?: Own | null):MobilePerson{
    if (own) return this.avatar(name, own, 0)
    const look=this.looks?.[name]
    if(!look||!this.wardrobe||name==='teo'&&!this.room)return this.lead(name)
    const body=name==='maca'?this.people[0]:this.room!.teo
    const atlas=name==='maca'?this.atlas!:this.room!.atlas
    return this.personModel(body,atlas,0,0,undefined,this.wardrobe.look(name,look))
  }

  private personModel(model: PersonModel, atlas: THREE.Texture, id: number, seed: number, coat?:number,fabric?:Fabric): MobilePerson {
    const motion = new Motion(this.motions!,model.sex,model.name==='maca' ? 54 : 26,seed)
    const material = personMaterial(atlas,motion,id,coat,fabric)
    const contact = shadow(this.plane,this.sun,motion)
    const root = this.assemble(model,material,contact,motion)
    motion.body = root
    motion.street = !!id
    root.name = model.name
    // Repeated appearances of a story character keep the same height,
    // while the phase of their idle animation can vary.
    if (id) root.scale.setScalar(.955 + mod(id*.618034,1)*.09)
    let arms: Arms | undefined
    const person: MobilePerson = {
      root, motion,
      update(dt,speed,action,heightAboveGround = 0) {
        motion.advance(dt,speed/root.scale.y,action)
        // Riders of the 125 give their seat height, guests on other bikes don't.
        motion.bars = action === 'moto' && heightAboveGround ? (motion.bars ?? new THREE.Vector3()).copy(grips).divide(root.scale) : undefined
        // The mounted rider shares the bike's contact patch.
        contact.material.visible = action !== 'moto'
        contact.position.y = .018 - Math.max(0,heightAboveGround) / root.scale.y
      },
      hold: (dt, held) => {
        if (!arms) {
          if (!this.armsBank) {
            // With empty hands it can wait until the city stands.
            const now = performance.now()
            this.armsRetry ||= held.weapon === 'fists' ? now + 6000 : 1
            if (!this.pendingArms && (now > this.armsRetry)) void this.loadArms().catch(() => {})
            return false
          }
          if (held.weapon === 'fists') return false
          arms = new this.makeArms!(this.armsBank, root, motion)
        }
        arms.update(dt, held)
        return arms.kind !== 'fists'
      },
      dispose: () => {
        if (!this.actors.delete(person)) return
        arms?.dispose()
        root.removeFromParent()
        material.dispose()
        contact.material.dispose()
      },
    }
    this.actors.add(person)
    return person
  }

  animal(kind: 'cat' | 'dog'): MobileAnimal {
    const cat = kind === 'cat'
    const model = this.animals[cat ? 0 : 1]
    const motion = new Motion(this.motions!,model.name,36,++this.serial*.618034)
    const material = personMaterial(this.atlas!,motion,0)
    const contact = shadow(this.plane,this.sun,motion)
    const root = this.assemble(model,material,contact,motion)
    root.name = cat ? 'Milka' : 'Mestizo'
    if (cat) root.scale.setScalar(1.02)
    const animal: MobileAnimal = {
      root,
      update(dt,speed,sitting) {
        motion.advanceAnimal(dt,Math.abs(speed)/root.scale.y,sitting)
      },
      dispose: () => {
        if (!this.actors.delete(animal)) return
        root.removeFromParent()
        material.dispose()
        contact.material.dispose()
      },
    }
    this.actors.add(animal)
    return animal
  }

  car(variant: number): MobileCar {
    const id = Math.abs(Math.trunc(variant))
    if (id === 56 && this.lucero) return this.vehicle(this.lucero, 16, true)
    if (id === 57 && this.barrio) return this.bike(2)
    const index = id === 8 ? 8 : id%8
    return this.vehicle(this.cars[index],id,index===0)
  }

  roomCar(kind: keyof typeof extras, seed: number): MobileCar | undefined {
    if (!this.room) return
    const {bin,cars} = this.room
    let model = cars.get(kind)
    if (!model) {
      const data = bin.meta.cars.find(c=>c.id===extras[kind])
      model = {...data,lods:data.lods.map((l:MeshBlock)=>geometry(bin,l,false))}
      cars.set(kind,model)
    }
    return this.vehicle(model,1+8*(seed%4),false)
  }

  private vehicle(model: CarModel, id: number, taxi: boolean): MobileCar {
    const paints = model.paints
    const choice = (model.color + Math.floor(id/8)*3)%paints.length
    const paint = new THREE.Color().fromArray(paints[choice])
    const plate = taxi ? (id/8%4)*4 : (id%4)*4+1+id%3
    const { material, dynamics, lights, roll, missing } = carMaterial(this.street!,paint,model.wheels,plate,this.atlas!,this.livery,this.sun,
      model.id==='van_rutero' && id%32===7 ? 2 : model.id==='old_sedan' && id%32===6 ? 1 : 0)
    const smoky = model.id==='van_rutero' && id===39 || model.id==='old_sedan' && id%32===6
    const exhaust = smoky ? new THREE.Vector2() : undefined
    const contact = shadow(smoky ? this.exhaustPlane??=exhaustPlane() : this.plane,this.sun,undefined,model,lights,exhaust)
    const root = this.assemble(model,material,contact)
    root.name = model.id
    let lastSpeed = 0
    const car: MobileCar = {
      root, length: model.length, width: model.width, seat: model.seat, wheels: model.wheels,
      unbolt(wheel) { missing.value = wheel+1 },
      update(dt,speed,steer,brake,night) {
        const steering = THREE.MathUtils.clamp(steer,-1,1)
        const damper = 1-Math.exp(-dt*10)
        dynamics.x = mod(dynamics.x + dt*speed/model.wheels[0][1],2*Math.PI)
        dynamics.y = mod(dynamics.y + dt*speed/model.wheels[2][1],2*Math.PI)
        dynamics.z += (steering * model.limit - dynamics.z)*damper
        dynamics.w = (dynamics.w + dt*2.5)%1
        lights.set(+night,+brake,+(speed<-.12),dynamics.w < .5 && Math.abs(steering)>.48 ? Math.sign(steering) : 0)
        const acceleration = THREE.MathUtils.clamp((speed-lastSpeed)/Math.max(.016,dt),-12,12)
        roll.x += (steering*Math.min(.052,speed*speed*.00042) - roll.x)*damper
        roll.y += (acceleration*.0019 - roll.y)*damper
        if(exhaust){
          exhaust.x=(exhaust.x+dt*1.25)%1
          exhaust.y+=((Math.abs(speed)<.2?0:THREE.MathUtils.clamp(.49+acceleration*.15,.1,1))-exhaust.y)*damper
        }
        lastSpeed = speed
      },
      dispose: () => {
        if (!this.actors.delete(car)) return
        root.removeFromParent()
        material.dispose()
        contact.material.dispose()
      },
    }
    if (model.id==='moto_125') {
      // Undo just the stunt and lean in the road plane's local matrix.
      // Each LOD has its own plane. Keep the grade and the original yaw.
      const layers = (root.children[0] as THREE.LOD).levels
      const [,y,z] = model.wheels[2]
      car.roadContact = (angle,lean) => {
        const ca=Math.cos(angle), sa=Math.sin(angle)
        const up=(.018-y)*ca + z*sa + y
        const back=(.018-y)*sa - z*ca + z
        for (const {object} of layers) {
          const plane = object.children[1]
          if (!plane) continue
          plane.position.set(up*Math.sin(lean),up*Math.cos(lean),back)
          plane.rotation.set(angle,0,-lean,'ZXY')
        }
      }
    }
    this.actors.add(car)
    return car
  }

  dispose() {
    this.generation++
    if (this.lucero) for(const g of this.lucero.lods)g.dispose()
    this.lucero=undefined
    for (const actor of this.actors) actor.dispose()
    for (const model of [...this.people,...this.cars,...this.animals]) for (const g of model.lods) g.dispose()
    if (this.room) {
      for (const model of [this.room.teo,...this.room.cars.values()]) for(const g of model.lods)g.dispose()
      this.room.atlas.dispose()
      this.room=undefined
    }
    this.pendingRoom=undefined
    if(this.band){
      for(const model of this.band.people.values())for(const g of model.lods)g.dispose()
      this.band.atlas.dispose()
      this.band=undefined
    }
    if(this.stories){
      for(const model of this.stories.people.values())for(const g of model.lods)g.dispose()
      this.stories.atlas.dispose()
      this.stories=undefined
    }
    this.pendingStories=undefined
    if(this.barrio){
      for(const g of this.barrio.moto.lods)g.dispose()
      this.barrio.props.dispose()
      this.barrio=undefined
    }
    this.pendingBarrio=undefined
    this.armsBank?.dispose()
    this.armsBank=undefined
    this.pendingArms=undefined
    for (const model of this.owns.values()) this.freeOwn(model)
    this.owns.clear()
    this.pendingOwn.clear()
    this.wardrobe?.dispose()
    this.wardrobe=undefined
    this.pendingWardrobe=undefined
    this.animals = []
    this.people = []
    this.cars = []
    this.exhaustPlane?.dispose()
    this.plane.dispose()
    this.atlas?.dispose()
    this.street?.dispose()
    this.street = this.atlas = this.motions = undefined
    this.pending = undefined
  }
}
