import { Matrix4, Quaternion, Vector2, Vector3, MathUtils } from 'three'
import type { GBin } from '../../core/gbin'
import { Footing, type Ground } from './footing'

export type Action = 'idle' | 'walk' | 'run' | 'jump' | 'punch' | 'down' | 'sit' | 'wave' | 'dance' | 'moto' | 'boat' | `clip:${string}`
export type Sex = 'f' | 'm'

type RigName = Sex | 'cat' | 'dog_mestizo'
type Rig = { h: number; parent: number[]; local: Float32Array; bind: Matrix4[] }
type Clip = {
  joints: number; frames: number; h: number; dur: number; speed: number; left: number
  values: Float32Array
  loop?: boolean
}

export class MotionLibrary {
  readonly rigs = {} as Record<RigName, Rig>
  readonly clips: Record<string, Clip> = {}

  constructor({ meta, arr }: GBin) {
    for (const key of Object.keys(meta.rigs) as RigName[]) {
      const parent: number[] = meta.rigs[key].parent
      const inv = arr[key+'Bind'] as Float32Array
      const bind = parent.map((_, j) => {
        const m = new Matrix4()
        // The desktop inverse bind matrices are row-major 3x4.
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) m.elements[c*4+r] = inv[j*12+r*4+c]
        return m
      })
      this.rigs[key] = { h: meta.rigs[key].h, parent, local: arr[key+'Local'].slice(), bind }
    }
    this.addClips({meta,arr})
  }

  addClips({meta,arr}: Pick<GBin,'meta' | 'arr'>) {
    for (const [name, clip] of Object.entries(meta.clips as Record<string, Clip>)) {
      const ints = arr[name] as Int16Array
      const stride = clip.joints*4 + 3
      const values = clip.values = new Float32Array(ints.length)
      for (let i = stride; i < ints.length; i++) ints[i] += ints[i-stride]
      for (let i = 0; i < ints.length; i++) values[i] = ints[i] / (i%stride < stride-3 ? 32767 : 8192)
      this.clips[name] = clip
    }
  }
}

const unit = new Vector3(1,1,1)
const t = new Vector3()
const q = new Quaternion()
const swivel = new Quaternion()
const product = new Matrix4()
const smooth = MathUtils.smoothstep

/** Sample rotations locally to keep hands and feet attached during action blends.
 * Only the visible mesh evaluates the rig. The crowd shares all motion data. */
export class Motion {
  readonly matrices: Float32Array
  readonly world: Matrix4[]
  readonly rig: Rig
  /** How far the right and the left hand are closed, 0..1. For bodies without fingers of their own. */
  readonly fist = new Vector2()
  private local: Float32Array
  private last: Float32Array
  private phase: number
  private age = 0
  private state = ''
  private clock = 0
  private fade = 0
  private first = true
  private landing = false
  private speed = 0
  private dirty = true
  private transition?: Clip
  private runningJump = false
  private right = true
  /** Handlebar grips in this actor's space: half width, height, distance ahead. The arms reach for them. */
  bars?: Vector3
  private offset: number
  body?: import('three').Group
  street = false
  /** Set for people who walk through the city: lets each foot find its own step. */
  ground?: Ground
  private facing = NaN
  private stepping = 0
  private previousX = 0
  private previousZ = 0
  private feet?: Footing
  private carry = 0
  private elapsed = 0
  private pace = 0
  private firstClip?: Clip
  private secondClip?: Clip
  private mix = 0

  constructor(private lib: MotionLibrary, readonly kind: RigName, readonly n: number, seed: number) {
    this.rig = lib.rigs[kind]
    this.matrices = new Float32Array(n * 16)
    this.world = Array.from({ length: n }, () => new Matrix4())
    this.local = new Float32Array(n*4 + 3)
    this.last = new Float32Array(this.local.length)
    this.phase = this.offset = seed % 1
  }

  /** The pose is worked out while drawing. Still open: the last frame did not show this actor. */
  get unseen() { return this.dirty }

  advance(dt: number, speed: number, action?: Action) {
    speed = Math.abs(speed)
    // A stick hovering on the walk/run boundary used to restart a frozen
    // crossfade every frame. There is just one travel clock, in strides.
    const request = action ?? (speed < .08 ? 'idle' : 'walk')
    const next = request === 'run' ? 'walk' : request
    if (this.dirty) {
      this.facing = NaN
      this.carry = 0
      this.feet?.reset()
    }
    this.elapsed += dt
    const clips = this.lib.clips
    if (next !== this.state) {
      if (next === 'punch') this.right = !this.right
      if (next === 'jump') this.runningJump = speed > 1.1
      const travelling = next === 'walk'
      const landing = this.state === 'jump'
      this.landing = landing && next === 'idle'
      const stop = this.state === 'walk' && next === 'idle'
      if (travelling) {
        // Break stance with the support foot under the body. Touch down
        // near heel strike. Keep the different phases of a passing crowd.
        if (this.state) this.phase = (this.phase < .5 ? 0 : .5) + (landing ? .94 : .18)
        this.pace = -1
      }
      this.clock = this.state === 'down' ? -.84 : this.landing ? -.16 : 0
      this.last.set(this.local)
      this.state = next
      this.fade = next === 'jump' && this.runningJump ? .135 :
        next === 'punch' || next === 'jump' || this.clock < 0 ? .085 :
        travelling ? (landing ? .14 : .115) : stop ? .21 : .16
      this.age = 0
    }
    this.speed = speed
    this.age += dt
    if (this.clock < 0 && this.clock + dt >= 0) {
      this.last.set(this.local)
      this.age = 0
      this.fade = .12
    }
    this.clock += dt
    if (next === 'walk') {
      // Filter pose selection only. The travelled distance, including the
      // first frame and braking, advances both clips immediately.
      const walk = clips[this.kind+'_walk_neutral'], jog = clips[this.kind+'_run_neutral']
      const run = clips[this.kind+'_run_fast_01']
      const target = smooth(speed,1.65,2.65) + smooth(speed,jog.speed,run.speed)
      const step = MathUtils.clamp(target-this.pace,-7*dt,7*dt)
      this.pace = this.pace<0 || Math.abs(step)<.001 ? target : this.pace+step
      const running = this.pace >= 1
      const a = this.firstClip = running ? jog : walk
      const b = this.secondClip = running ? run : jog
      const weight = this.mix = running ? this.pace-1 : this.pace
      const stride = MathUtils.lerp(a.speed*a.dur,b.speed*b.dur,weight)
      this.phase = (this.phase + dt * Math.min(speed/stride, 2.25)) % 1
    }
    this.dirty = true
  }

  advanceAnimal(dt: number, speed: number, sitting = false) {
    const prefix = this.kind+'_'
    const clips = this.lib.clips
    const walk = clips[prefix+'walk'], trot = clips[prefix+'trot'], run = clips[prefix+'run']
    const next = sitting ? 'sit' : speed < .05 ? 'idle' :
      speed < walk.speed*1.47 ? 'walk' : speed < trot.speed*1.47 ? 'trot' : 'run'
    if (next !== this.state) {
      this.transition = next === 'sit' && this.state ? clips[prefix+'sit_down']
        : this.state === 'sit' && next === 'idle' ? clips[prefix+'sit_up'] : undefined
      this.last.set(this.local)
      this.state = next
      this.fade = .15
      this.age = this.clock = 0
    }
    const c = clips[prefix+next]
    if (c.speed > 0) this.phase = (this.phase + dt*MathUtils.clamp(speed/c.speed,.25,1.65)/c.dur)%1
    this.age += dt
    this.clock += dt
    this.dirty = true
  }

  private animalTarget() {
    const prefix = this.kind+'_'
    const clips = this.lib.clips
    const transition = this.transition
    const c = clips[prefix+(this.state || 'idle')]
    const time = this.clock - (transition?.dur ?? 0)
    if (transition && time < 0) {
      this.sample(transition,this.clock/transition.dur)
      return
    }
    this.sample(c,c.speed > 0 ? this.phase : time/c.dur+this.offset,true)
    if (c.speed) return
    // Alternate a calm resting loop with a gesture specific to the animal.
    const cat = this.kind === 'cat'
    if (cat && this.state !== 'sit') return
    const cycle = time + this.offset*5
    const at = cycle%11 - 6
    const name = cat ? (cycle%22 < 11 ? 'meow' : 'groom') : this.state === 'sit' ? 'sit_wag' : 'sniff'
    const gesture = clips[prefix+name]
    if (at > 0 && at < gesture.dur) {
      this.sample(gesture,at/gesture.dur,false,smooth(at,0,.22)*smooth(gesture.dur-at,0,.22))
    }
  }

  /** Linear interpolation of quaternions on the same hemisphere. The final compose normalizes them. */
  private sample(c: Clip, phase: number, loop = false, weight = 1) {
    const f = loop ? (phase - Math.floor(phase))*c.frames : MathUtils.clamp(phase,0,1)*(c.frames-1)
    const first = Math.floor(f), next = first+1 < c.frames ? first+1 : loop ? 0 : first
    const stride = c.joints*4+3
    const a = first*stride, b = next*stride, k = f-first
    const l = this.local, v = c.values
    for (let i = 0; i < this.n*4; i += 4) {
      const x = a+i, y = b+i
      const sign = v[x]*v[y]+v[x+1]*v[y+1]+v[x+2]*v[y+2]+v[x+3]*v[y+3] < 0 ? -1 : 1
      if (weight === 1) {
        const f = k*sign, g = 1-k
        l[i] = v[x]*g+v[y]*f
        l[i+1] = v[x+1]*g+v[y+1]*f
        l[i+2] = v[x+2]*g+v[y+2]*f
        l[i+3] = v[x+3]*g+v[y+3]*f
        continue
      }
      const w = l[i]*v[x]+l[i+1]*v[x+1]+l[i+2]*v[x+2]+l[i+3]*v[x+3] < 0 ? -weight : weight
      for (let j = 0; j < 4; j++) l[i+j] = l[i+j]*(1-weight)+w*(v[x+j]*(1-k)+v[y+j]*k*sign)
    }
    for (let j=0; j<3; ++j) {
      const d = this.n*4+j, off = c.joints*4+j
      const p = (v[a+off]*(1-k)+v[b+off]*k)*this.rig.h/c.h
      l[d] = MathUtils.lerp(l[d],p,weight)
    }
  }

  private target() {
    const clips = this.lib.clips, s = this.kind
    const time = this.clock, p = this.n*4
    if (time < 0) {
      if (this.landing) this.sample(clips.land_soft,.18+.74*(1+time/.16))
      else {
        this.sample(clips.getup_b, 1+time/.84)
        this.local[p+2] += .69 * time/.84
      }
      return
    }
    switch (this.state) {
      case 'walk': {
        const a = this.firstClip!, b = this.secondClip!
        if (this.mix < 1) this.sample(a,this.phase+a.left,true)
        if (this.mix > 0) this.sample(b,this.phase+b.left,true,this.mix)
        break
      }
      case 'jump': {
        const c = this.runningJump ? clips.jump_run : clips.jump_start
        this.sample(c,MathUtils.lerp(this.runningJump ? .33 : .56,1,smooth(time,0,.39)))
        if (time>.53) this.sample(clips.land_soft, .18 * smooth(time,.7,.8), false, smooth(time,.53,.8))
        break
      }
      case 'punch': {
        const c = this.right ? clips.punch_r : clips.punch_l
        const hit = (this.right ? 8 : 6)/(c.frames-1)
        this.sample(c,time < .22 ? time*hit/.22 : hit + (1-hit)*(time-.22)/.30)
        break
      }
      case 'down': {
        this.sample(clips.knockdown_b,time/1.1)
        this.local[p+1] += (s === 'f' ? .052 : .025)*smooth(time,.48,.61)
        break
      }
      case 'sit': {
        const c = clips[s+'_sit_chair_idle_neutral_01']
        this.sample(c,time/c.dur+this.offset,true)
        break
      }
      case 'wave':
      case 'dance':
      case 'moto':
      case 'boat': {
        const seated = this.state === 'boat' || this.state === 'moto'
        const key = this.state === 'boat' ? 'boat_steer' : this.state === 'moto' ?
          (this.speed > .8 ? 'moto_ride' : 'moto_idle') : s+(this.state === 'dance' ? '_dancing_neutral' : '_wave_01')
        const c = clips[key] ?? clips[s+(seated ? '_sit_chair_idle_neutral_01' : '_idle_neutral_01')]
        this.sample(c,time/c.dur,true)
        break
      }
      default: {
        // A gesture of the street scenes. `$` stands for the actor's rig.
        // Until the optional bank has arrived the actor keeps standing.
        const gesture = this.state.startsWith('clip:') ? clips[this.state.slice(5).replace('$',s)] : undefined
        if (gesture) {
          this.sample(gesture,time/gesture.dur,!!gesture.loop)
          break
        }
        const c = clips[s+'_idle_neutral_01']
        this.sample(c,time/c.dur+this.offset,true)
        const look = clips[s+'_idle_look_around_01']
        const at = (time + this.offset*13)%13 - 6
        if (at > 0 && at < look.dur) this.sample(look,at/look.dur,false,smooth(at,0,.4)*smooth(look.dur-at,0,.45))
      }
    }
  }

  evaluate() {
    if (!this.dirty) return
    this.dirty = false
    if (this.kind === 'cat' || this.kind === 'dog_mestizo') this.animalTarget()
    else this.target()
    const a = this.local, b = this.last, n = this.n
    if (this.first) this.fade = 0
    // Preserve the first visible response, then ease the leg into the
    // running takeoff even if the opposite foot was leading.
    const u = this.fade ? Math.min(1,this.age/this.fade) : 1
    const w = this.state === 'jump' && this.runningJump ? u*(1+u*(1-u)) : u*u*(3-2*u)
    this.first = false
    if (w < 1) {
      for (let j = 0; j < n*4; j+=4) {
        const k = a[j]*b[j]+a[j+1]*b[j+1]+a[j+2]*b[j+2]+a[j+3]*b[j+3] < 0 ? -w : w
        for (let i=j; i<j+4; i++) a[i] = a[i]*k + b[i]*(1-w)
      }
      for (let j=n*4; j<n*4+3; ++j) a[j] = MathUtils.lerp(b[j],a[j],w)
    }
    // A walker can be assigned a wholly new heading in a single tick.
    // Turn the visible pose, leaving its path and the player's aim alone.
    let swivelBy = 0
    let startTurn = false
    if (this.body && this.street && (this.state === 'walk' || this.state === 'idle')) {
      const {x,z} = this.body.position, yaw = this.body.rotation.y
      const dx = x-this.previousX, dz = z-this.previousZ
      const dt = this.elapsed
      if (dt > 0 && dt <= .1 && dx*dx+dz*dz < .49 && Number.isFinite(this.facing)) {
        let turn = yaw-this.facing
        if (Math.abs(turn)>Math.PI) turn = Math.atan2(Math.sin(turn),Math.cos(turn))
        const limit = (9+2*this.speed)*dt
        swivelBy = MathUtils.clamp(turn,-limit,limit)-turn
        // Complete the two staggered steps once. Restarting on every
        // picture would leave a bent knee at the end of the turn.
        this.stepping = this.state === 'walk' ? 0 : this.stepping-dt
        startTurn = this.state === 'idle' && Math.abs(turn)>dt*.8 && this.stepping <= 0
        if (startTurn) this.stepping = .36
      } else this.stepping = 0
      this.previousX = x
      this.previousZ = z
      this.facing = yaw+swivelBy
    } else this.facing = NaN
    const active = this.body && (this.state === 'walk' ||
      this.state === 'idle' && (this.stepping > 0 || (this.age < .32 || this.feet?.uneven) && this.feet))
    const feet = active ? this.feet ??= new Footing() : undefined
    // A jump off a step leaves the height of the hips behind gradually.
    const lift = this.carry = feet ? feet.begin(this.body!,this.elapsed,this.state === 'walk',startTurn,this.ground) : this.ground && Math.abs(this.carry)>.001 ? this.carry*Math.exp(-16*this.elapsed) : 0
    if (!feet) this.feet?.reset()
    this.elapsed = 0
    for (let j=0; j<n; ++j) {
      if (j === 0) { t.fromArray(a,n*4); t.y += lift }
      else t.fromArray(this.rig.local,j*3)
      q.fromArray(a,j*4).normalize()
      if (j === 0 && swivelBy) {
        swivel.set(0,Math.sin(swivelBy*.5),0,Math.cos(swivelBy*.5))
        q.premultiply(swivel)
        t.applyQuaternion(swivel)
      }
      const m = this.world[j].compose(t,q,unit)
      if (j>0) m.premultiply(this.world[this.rig.parent[j]])
      if (feet && j >= 14 && j <= 21) {
        if (j === 17 || j === 21) {
          feet.solve(this.world,j-3,this.rig.local)
          for (let k=j-3;k<=j;k++) product.multiplyMatrices(this.world[k],this.rig.bind[k]).toArray(this.matrices,k*16)
        }
      } else product.multiplyMatrices(m,this.rig.bind[j]).toArray(this.matrices,j*16)
    }
    if (this.bars && this.state === 'moto') this.grip(this.bars)
  }

  /** The riding clip was made for another rider and another bike. Bend
   * shoulder and elbow until both wrists lie behind the grips. */
  private grip(bars: Vector3) {
    for (const arm of [7,11]) {
      const upper = this.world[arm], fore = this.world[arm+1], hand = this.world[arm+2]
      const a = new Vector3().setFromMatrixPosition(upper), e = new Vector3().setFromMatrixPosition(fore), h = new Vector3().setFromMatrixPosition(hand)
      const wrist = new Vector3(arm === 7 ? bars.x : -bars.x,bars.y+.045,bars.z-.062)
      const l1 = a.distanceTo(e), l2 = e.distanceTo(h)
      const line = wrist.clone().sub(a), d = Math.min(line.length(),(l1+l2)*.995)
      line.normalize()
      wrist.copy(a).addScaledVector(line,d)
      // The elbow keeps to the side it was on.
      const bend = e.clone().sub(a); bend.addScaledVector(line,-bend.dot(line)).normalize()
      const along = (l1*l1-l2*l2+d*d)/(2*d)
      const elbow = a.clone().addScaledVector(line,along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)))
      const turn = (from: Vector3, was: Vector3, to: Vector3, now: Vector3) => {
        q.setFromUnitVectors(was.clone().sub(from).normalize(),now.clone().sub(to).normalize())
        return new Matrix4().makeTranslation(to).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(from.clone().negate()))
      }
      const moves = [turn(a,e,a,elbow),turn(e,h,elbow,wrist),new Matrix4().makeTranslation(wrist.clone().sub(h))]
      for (let j=arm; j<this.n; ++j) {
        // Upper arm, forearm or hand: whichever comes first on the way up.
        let k = j
        while (k > arm+2) k = this.rig.parent[k]
        if (k < arm) continue
        product.multiplyMatrices(this.world[j].premultiply(moves[k-arm]),this.rig.bind[j]).toArray(this.matrices,j*16)
      }
    }
  }
}
