// Contact correction for the two human legs of a visible phone model.
// Everything below works in rig metres. The scene root belongs to gameplay.
import { Matrix4, Quaternion, Vector3, MathUtils, type Group } from 'three'

const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3()
const axis = new Vector3(), pole = new Vector3(), goal = new Vector3()
const from = new Vector3(), to = new Vector3(), newKnee = new Vector3()
const rotation = new Quaternion(), change = new Matrix4()
const {clamp,smoothstep} = MathUtils

/** Height of the pavement at a point of the city. The hint tells a bridge from the street below. */
export type Ground = (x: number, z: number, hint: number) => number

// Rotate a rigid segment onto its new direction without changing its twist.
function align(m: Matrix4, start: Vector3) {
  rotation.setFromUnitVectors(from.normalize(),to.normalize())
  m.premultiply(change.makeRotationFromQuaternion(rotation)).setPosition(start)
}

class Plant {
  x = 0
  z = 0
  heelX = 0
  heelZ = 0
  dx = 0
  dz = 0
  bend = 0
  // Height of the pavement under heel and toe, in metres of the rig.
  heelFloor = NaN
  toeFloor = NaN
  down = false
}

export class Footing {
  private left = new Plant()
  private right = new Plant()
  private x = 0
  private z = 0
  private height = NaN
  private lift = 0
  private grade = 0
  private riser = 0
  private remaining = 0
  private stairs = false
  private sin = 0
  private cos = 1
  private width = 1
  private dt = 0
  private stop = 0
  private turning = false
  private fastStop = false
  private ground?: Ground
  private known = false
  private flat = false
  private scale = 1
  private level = 0
  private pace = 0
  private hips = NaN
  /** Feet stand at different heights, also while the body rests. */
  uneven = false

  reset() { this.height = NaN; this.uneven = false }

  begin(root: Group, dt: number, walking: boolean, turning: boolean, ground?: Ground) {
    const p = root.position, scale = root.scale.y
    const x = p.x/scale, z = p.z/scale, y = p.y/scale
    const dx = x-this.x, dz = z-this.z, dy = y-this.height
    const yaw = root.rotation.y
    this.sin = Math.sin(yaw)
    this.cos = Math.cos(yaw)
    this.width = root.scale.x/scale
    this.scale = scale
    this.dt = dt
    this.stop = walking ? 0 : turning ? dt : this.stop+dt
    if (walking || turning) this.turning = turning
    // Never carry a plant through a cut, teleport, hidden actor or jump.
    if (!Number.isFinite(dy) || dt>.1 || Math.abs(dy)>.45 || dx*dx+dz*dz>.49) {
      this.left.down = this.right.down = false
      this.left.bend = this.right.bend = 0
      this.remaining = this.riser = 0
      this.stairs = false
      this.fastStop = false
      this.left.heelFloor = this.right.heelFloor = this.hips = NaN
      this.left.dx = this.left.dz = this.right.dx = this.right.dz = this.grade = this.lift = 0
    } else {
      const travel = dx*this.sin+dz*this.cos
      if (walking) this.fastStop = travel>2.25*dt
      // Estimate rise per metre over the last third of a metre. A riser
      // arrives in one tick, so averaging its instantaneous angle misses it.
      this.remaining -= Math.max(travel,dt*.4)
      if (Math.abs(dy)>.09 && travel>.001) {
        // After two successive steps, carry their grade across the tread.
        this.stairs = this.remaining>0 && dy*this.riser>0
        this.grade = this.stairs ? clamp(dy/.30,-.55,.55) : Math.sign(dy)*.12
        this.remaining = .36
        this.riser = dy
      } else if (!this.stairs || this.remaining<=0 || Math.abs(dy)>.001) {
        this.grade = travel>.001 ?
          clamp(this.grade*(1-Math.min(1,travel/.20))+dy/.20,-.56,.56) : this.grade*Math.exp(-14*dt)
      }
      // A kerb changes the root in one frame. Let the hips follow over
      // several frames. Continuous climbs need no additional vertical lag.
      this.lift = clamp((this.lift-dy+this.grade*travel)*Math.exp(-24*dt),-.14,.14)
    }
    this.x = x
    this.z = z
    this.height = y
    this.ground = ground
    this.known = false
    this.pace = dt > 0 ? Math.min(6,Math.sqrt(dx*dx+dz*dz)/dt) : 0
    if (ground) {
      // Rooms, stages and seats put the body at a height of their own.
      const level = ground(p.x,p.z,p.y)/scale
      this.known = Math.abs(level-y) < .06
      this.level = level
      // Nearly every pavement is flat. One look ahead then does for both feet.
      const a = this.left, b = this.right
      this.flat = this.known && Math.abs(a.heelFloor-level) < .012 && Math.abs(a.toeFloor-level) < .012 &&
        Math.abs(b.heelFloor-level) < .012 && Math.abs(b.toeFloor-level) < .012 &&
        Math.abs(this.under(x+this.sin*.55,z+this.cos*.55)-level) < .012
    }
    if (this.known) {
      // The hips follow the feet, not the riser the root has just jumped.
      const a = this.left, b = this.right
      let want = this.level
      if (a.heelFloor === a.heelFloor && b.heelFloor === b.heelFloor) {
        const l = Math.max(a.heelFloor,a.toeFloor), r = Math.max(b.heelFloor,b.toeFloor)
        want = MathUtils.lerp(Math.min(l,r),Math.max(l,r),.3)
      }
      this.hips = this.hips === this.hips ? this.hips+(want-this.hips)*(1-Math.exp(-(12+4*this.pace)*dt)) : this.level
      this.hips = clamp(this.hips,this.level-.24,this.level+.24)
      this.lift = this.hips-this.level
    } else this.hips = this.left.heelFloor = this.right.heelFloor = NaN
    return this.lift
  }

  /** Pavement at a point of the rig. A wall, a gap or a drop does not count. */
  private under(x: number, z: number) {
    const s = this.scale, y = this.ground!(x*s,z*s,this.height*s)/s
    return Math.abs(y-this.level) < .42 ? y : this.level
  }

  solve(world: Matrix4[], j: number, local: Float32Array) {
    const plant = j === 14 ? this.left : this.right
    const thigh = world[j], shin = world[j+1], foot = world[j+2], toe = world[j+3]
    const m = foot.elements, ball = toe.elements, h = local[3*(j+3)]
    // Roll from heel to toe as the sole tilts. Pin whichever is lower.
    const heel = m[13]+h*(m[1]-.55*m[5]), tip = ball[13]-.0024
    const w = smoothstep(heel-tip,-.012,.012)
    const hx = m[12]+h*(m[0]-.55*m[4]), hz = m[14]+h*(m[2]-.55*m[6])
    // A vertical step changes the reference of the entire body. Do not
    // feed the transient hip offset straight back into knee flexion.
    const c = this.cos, s = this.sin
    const known = this.known
    const low = known ? Math.min(heel,tip)-this.lift :
      Math.min(heel-clamp(this.grade*hz,-.12,.22),
               tip-clamp(this.grade*ball[14],-.12,.25))-this.lift
    const x = this.x+this.width*(c*ball[12]+s*ball[14]), z = this.z+this.width*(-s*ball[12]+c*ball[14])
    const heelX = this.x+this.width*(c*hx+s*hz), heelZ = this.z+this.width*(-s*hx+c*hz)
    const settle = j===14 ? smoothstep(this.stop,0,this.turning ? .165 : .21) :
      smoothstep(this.stop,this.turning ? .145 : .09,.31)
    // A street walker can come to rest in one tick. The trailing foot
    // must clear the ground on its way back under the hips.
    const clear = this.fastStop && this.stop>0 && this.stop<.21 ?
      .095*smoothstep(-ball[14],.01,.28)*smoothstep(this.stop,0,.05)*(1-smoothstep(this.stop,.12,.21)) : 0
    const contact = low+clear < (plant.down ? .024 : .012) && settle < 1
    if (contact && plant.down) {
      // Blend changes of the two contact points, never their absolute
      // positions. The pivot travels along the sole as the foot rolls.
      // A change of stride can move the support foot by 15 cm during
      // the blend. Keep a shorter reach for a pivot over a fixed root.
      const reach = this.turning ? .105 : .16
      plant.dx = clamp(MathUtils.lerp(plant.heelX-heelX,plant.x-x,w),-reach,reach)
      plant.dz = clamp(MathUtils.lerp(plant.heelZ-heelZ,plant.z-z,w),-reach,reach)
    } else {
      const k = Math.exp(-16*this.dt)
      plant.dx *= k
      plant.dz *= k
    }
    plant.down = contact
    plant.x = x+plant.dx
    plant.z = z+plant.dz
    plant.heelX = heelX+plant.dx
    plant.heelZ = heelZ+plant.dz
    const weight = 1-settle
    // The clip walks on a plane. Carry the clearance it gives the sole over
    // to the pavement that is really under heel and toe.
    let step = 0
    if (known) {
      const flat = this.flat
      let h = flat ? this.level : this.under(plant.heelX,plant.heelZ)
      let e = flat ? h : this.under(plant.x,plant.z)
      // Toes over a higher tread stand on it. On the way down half a sole
      // may hang over the edge, then the shoe belongs to the next tread.
      if (e-h > .05 ? contact : h-e > .05 && (contact || ball[14] > .05)) h = e = e > h ? e : this.under((plant.heelX+plant.x)*.5,(plant.heelZ+plant.z)*.5)
      if (!flat && !contact && this.stop === 0) {
        // Rise ahead of a riser rather than through its face.
        const ahead = this.under(plant.x+s*.13,plant.z+c*.13)
        if (ahead-e > .05) { e = ahead; h = Math.max(h,ahead-.06) }
      }
      if (plant.heelFloor !== plant.heelFloor) { plant.heelFloor = h; plant.toeFloor = e }
      const rate = (1.25+.95*this.pace)*this.dt
      plant.heelFloor += clamp(h-plant.heelFloor,-1.3*rate,rate)
      plant.toeFloor += clamp(e-plant.toeFloor,-1.3*rate,rate)
      step = Math.min(heel,tip)-Math.min(heel-plant.heelFloor,tip-plant.toeFloor)-this.level-this.lift
      if (Math.abs(step) < .0005) step = 0
    }
    const dx = weight*(c*plant.dx-s*plant.dz)/this.width, dz = weight*(s*plant.dx+c*plant.dz)/this.width
    // A final small step returns the feet to the stance of the idle pose.
    const dy = step + clear + clamp(-low,0,.22)*weight + Math.min(.04,Math.abs(plant.dx)+Math.abs(plant.dz))*4*settle*weight
    this.uneven = j===14 ? Math.abs(step)>.006 : this.uneven || Math.abs(step)>.006 || Math.abs(this.lift)>.004 && known
    if (dx*dx+dy*dy+dz*dz < .000004 && Math.abs(plant.bend)<.002) return

    hip.setFromMatrixPosition(thigh)
    knee.setFromMatrixPosition(shin)
    ankle.setFromMatrixPosition(foot)
    goal.set(dx,dy,dz).add(ankle)
    axis.subVectors(goal,hip)
    const a = local[(j+1)*3], b = local[(j+2)*3], length = axis.length()
    if (length<.05) return
    axis.multiplyScalar(1/length)
    // The knee gets very sensitive close to full extension. Limit only
    // the *correction* to its bend, so the captured swing keeps its speed.
    const d = Math.min(length,a+b)
    const original = ankle.distanceTo(hip)
    const before = (original*original+a*a-b*b)/(2*original)
    const rest = Math.sqrt(Math.max(0,a*a-before*before))
    const reach = (d*d+a*a-b*b)/(2*d)
    const desired = Math.sqrt(Math.max(0,a*a-reach*reach))-rest
    const limit = this.dt*(clear ? 1.8 : .85+(known ? Math.min(1.6,9*Math.abs(step)) : Math.abs(this.grade)))
    plant.bend += clamp(desired-plant.bend,-limit,limit)
    const bend = clamp(rest+plant.bend,0,Math.min(a,b)-.0001)
    const along = Math.sqrt(a*a-bend*bend)
    goal.copy(hip).addScaledVector(axis,along+Math.sqrt(b*b-bend*bend))
    // The thigh's local +Y is the knee direction of the captured pose.
    // Projecting it is stable even when the original leg is straight.
    pole.setFromMatrixColumn(thigh,1)
    pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    newKnee.copy(hip).addScaledVector(axis,along).addScaledVector(pole,bend)
    from.subVectors(knee,hip)
    to.subVectors(newKnee,hip)
    align(thigh,hip)
    from.subVectors(ankle,knee)
    to.subVectors(goal,newKnee)
    align(shin,newKnee)
    toe.setPosition(from.setFromMatrixPosition(toe).sub(ankle).add(goal))
    foot.setPosition(goal)
  }
}
