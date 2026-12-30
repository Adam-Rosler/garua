import assert from 'node:assert/strict'
import { Walkers } from '../../src/ai/traffic/walkers'
import { Agent, Mode, Why } from '../../src/ai/traffic/agent'
import { Cycle } from '../../src/ai/traffic/cycle'
import { Bridge } from '../../src/ai/traffic/bridge'
import { Drivers, Pilot } from '../../src/ai/traffic/driver'

// Parallel lanes pointing south. At metre 10 the driver's path changes
// reference lane. The front bumper gets there before the front wheels.
function changingLane(s: number) {
  const a = new Agent(), pilot = new Pilot()
  const sim = {
    time: 10,
    g: {
      len: [100, 100],
      project(l: number, x: number, z: number) {
        const lat = -3.3*l - x
        return {s:z, d:Math.abs(lat), lat}
      },
      point(l: number, s: number, out: any, lat: number) {
        return Object.assign(out, { x:-3.3*l - lat, z:s, tx:0, tz:1 })
      },
    },
    seat(a: Agent, s: number) { a.S = s; a.lat = a.off(s) },
    offAt(a: Agent, s: number) { return a.off(s) },
    moveBody() {},
  }
  const v = { pos:[0, 0, s-2.3], speed:4, quat:[0, 0, 0, 1], ctrl:{}, toRail() {} }
  Object.assign(a, {
    veh:v, pilot, mode:Mode.sim, kind:{two:false}, S:s, v:4, of:1, wb:2.6, fx:0, fz:s-1,
    x:0, z:s-2.3, tx:0, tz:1, lane:1, cur:1, side:{l:0, o:0, until:25},
    segs:[{ l:0, o:0, a:0, b:10 }, { l:1, o:0, a:10, b:100 }],
    kn:[10, 10, -3.3, 10, 20, 0],
  })
  const drivers = new Drivers({sim} as any)
  const line = (s: number) => (drivers as any).line(a, s, {})
  const locate = () => (drivers as any).locate(a, pilot)
  return { a, sim, v, drivers, pilot, locate, line }
}

export const tests = {
  'a trapped cyclist backs clear when the car blocking the crossing is waiting for them'() {
    const c = new Agent(), car = new Agent()
    const path = {w:0, dir:1, i:0, lat:.62, to:.62, s:13.5, c:0, go:true, ask:0, turn:-1, hold:.3, back:0, think:10}
    Object.assign(c, {kind:{id:'bicycle'}, body:{hard:true}, path, y:0, v:0, still:3,
      tx:0, tz:1, x:-.62, cx:-.62, z:path.s, cz:path.s, hl:.86, hw:.31, wb:1.02, of:.35})
    Object.assign(car, {block:c.body, v:0, still:2, why:Why.body, y:0})
    const bumper = {a:car, hard:true, y:0, x:-2.62, z:15.28, tx:1, tz:0, hl:2.15, hw:.88}
    const sim = {
      time:4, bodies:[bumper], put() {},
      around(_x:number,_z:number,_r:number,out:Agent[]) { out.length=0; return out.push(car) },
      grid:{query(_x:number,_z:number,_r:number,out:Int32Array) { out[0]=0; return 1 }},
    }
    const cycle = new Cycle({sim, walkers:{n:0}, hazardFor:()=>Infinity} as any)
    cycle.W = {co:[0,1], cross:[10,18], off:[0,2], cum:[0,40], pts:[0,0,0,0,0,40]} as any
    cycle.list.push(c)
    const plan = () => (cycle as any).streets(c,path,cycle.W,40,()=>{})
    plan()
    assert(!path.go && path.back>2)
    for (let i=0; i<280; i++) {
      const last = c.z
      cycle.fixed(1/60)
      assert(last>=c.z && last-c.z<.01, 'walk the bike back at foot speed')
    }
    assert(c.z<11.1 && c.z>10.9)
    bumper.x = -8
    car.block = null
    plan()
    assert(path.go, 'resume crossing after the car passes')
  },
  'riders approaching a divided road choose the near crossing and wait for a free refuge'() {
    // Riding against the stored line direction, the near crossing is
    // 15–23 m and the second crossing is 26–34 m along the path.
    const cycle = new Cycle({sim:{time:4}} as any)
    const W = {co:[0,2], cross:[66,74,77,85]}
    const path = {w:0, dir:-1, s:10, c:-1, go:false}
    const a = Object.assign(new Agent(), {path, L:1.8, hl:.9, v:5})
    const ahead = Object.assign(new Agent(), {path:{w:0, dir:-1, s:24}, hl:.9, v:0})
    cycle.list.push(a as Agent, ahead as Agent)
    const plan = cycle as any
    let brakes = 0
    plan.soon = () => 99
    const assess = () => plan.streets(a,path,W,100,(_d:number, u:number)=>{ if (!u) brakes++ })
    assess()
    assert.equal(path.c,1)
    assert(!path.go && brakes===1, 'queued riders would strand this one across a traffic lane')
    path.s = 13.6
    assess()
    assert(!path.go, 'reaching the kerb must not release a rider into an occupied crossing')
    ahead.path.s = 36
    assess()
    assert(path.go, 'rider should cross once the island clears')
  },
  'a distant rider keeps nearby traffic checking every step at the same elevation'() {
    const a = Object.assign(new Agent(), {y:2, near:false, mode:Mode.drive, moved:0, guard:false})
    const bridge = Object.assign(new Agent(), {y:10, near:false, mode:Mode.drive})
    const parked = Object.assign(new Agent(), {y:2, near:false, mode:Mode.parked})
    const sim = {
      time:5,
      around(_x:number,_z:number,_r:number,out:Agent[]) { out.length=0; return out.push(a,bridge,parked) },
      detail(v:Agent, k:number) { v.near = k === 0 },
    }
    const cycle = new Cycle({sim} as any)
    ;(cycle as any).nearby({cx:3, cz:2, y:2, dist:306})
    assert(a.near && a.guard && a.closeT > sim.time && a.moved===sim.time)
    assert(!bridge.near && !parked.near)
  },
  'a van waiting for a stopped cyclist does not trap that cyclist at the kerb'() {
    const rider = Object.assign(new Agent(), {cx:0, cz:0, v:0, body:{hard:true}})
    const van = Object.assign(new Agent(), {
      cx:-4, cz:0, tx:1, tz:0, hl:2, hw:.9, v:0, v0:9, mode:Mode.drive,
      still:2, why:Why.body, block:rider.body,
    })
    const sim = {time:4, around(_x:number,_z:number,_r:number,out:Agent[]) { out.length=0; return out.push(van) }}
    const walkers = new Walkers({sim, cycle:{list:[rider]}, bridge:{others:()=>[]}} as any)
    walkers.path = () => 3
    walkers.crossAt = () => 2
    assert.equal(walkers.hazard(0,-1,0,7,.9), Infinity)
    sim.time += .5
    van.block = { hard:true }
    assert(Number.isFinite(walkers.hazard(0,-1,0,7,.9)), 'an unrelated stopped vehicle may still pull forward')
    sim.time += .5
    van.block = rider.body
    van.v = 2
    assert(Number.isFinite(walkers.hazard(0,-1,0,7,.9)), 'a moving vehicle has yet to yield')
  },
  'a parked car across a cycle crossing is still an obstacle'() {
    const car = {hard:true, a:{}, x:0, y:0, z:5, tx:1, tz:0, hl:2, hw:.9}
    const sim = {bodies:[car], grid:{query(_x:number,_z:number,_r:number,out:Int32Array) { out[0]=0; return 1 }}}
    const cycle = new Cycle({sim,hazardFor:()=>Infinity} as any)
    const a = new Agent(), path = {w:0, i:0, s:1, lat:.6, dir:1}
    Object.assign(a, {path, kind:{id:'bicycle'}, y:0, dist:10, hw:.31})
    const W = {off:[0,2], cum:[0,10], pts:[0,0,0,0,0,10]}
    const blocked = () => (cycle as any).soon(path, W, 10, 2, 8, a) === 0
    assert(blocked(), 'stopped car ignored by crossing test')
    car.y = 7
    assert(!blocked(), 'traffic on the overpass blocked the crossing below')
    car.y = 0
    car.x = 3
    assert(!blocked(), 'a clear cycle lane should remain open')
  },
  'a bicycle leaving a U-turn rejoins its curved lane without a kinematic jump'() {
    // The tight hook at the south end of the Benavides path. The turn
    // finishes outside the centreline, just beyond its point of inflection.
    const cycle = new Cycle({} as any)
    cycle.W = {
      off:[0,7], cum:[0,1.345,2.373,2.919,3.475,4.511,5.833],
      pts:[-62.979,82.606,335.921,-63.269,82.588,337.234,-63.593,82.574,338.209,
        -63.979,82.574,338.596,-64.437,82.596,338.28,-64.956,82.649,337.383,-65.506,82.724,336.182],
    } as any
    const a = new Agent(), path = {w:0, i:4, s:1.6, lat:2, dir:-1}
    Object.assign(a, {path, wb:1, x:-66.1, y:82.5, z:339.4, tx:.64, tz:.77})
    let far = 0
    for (let i = 0; i < 160; i++) {
      const x = a.x, z = a.z
      path.s += .02
      path.lat = Math.max(.6, path.lat-.016)
      ;(cycle as any).place(a, .02, .02)
      far = Math.max(far, Math.hypot(a.x-x,a.z-z))
    }
    assert(far <= .032, `a bicycle at 1.2 m/s moved ${far} m in one physics tick`)
    const x = a.x, z = a.z
    ;(cycle as any).place(a, 0)
    assert(Math.hypot(a.x-x,a.z-z) < .03, `rider failed to return to the lane: ${Math.hypot(a.x-x,a.z-z)}`)
  },
  'a vehicle knocked into its old lane detects the full error before rejoining'() {
    const { a, pilot, locate } = changingLane(24)
    assert(locate())
    assert.equal(a.S, 24)
    assert(Math.abs(pilot.err + 3.3) < .001, `driver saw ${pilot.err} m of a 3.3 m offset`)
  },
  'rejoining a lane change keeps both sides of the lane boundary continuous'() {
    const { a, drivers, locate, line } = changingLane(10.15)
    assert(locate())
    assert(drivers.rail(a))
    assert(Math.abs(line(a.S-a.of).x-a.fx) < .001)
    assert(Math.abs(line(10.001).x-line(9.999).x) < .001)
  },
  'rejoining mid-turn matches the actual front axle instead of the bumper'() {
    const { a, drivers, locate, line } = changingLane(16)
    a.fx = line(a.S-a.of).x + .22
    assert(locate())
    assert(drivers.rail(a))
    assert(Math.abs(line(a.S-a.of).x-a.fx) < .001)
    assert(Math.abs(line(55).x+3.3) < .001)
  },
  'changing a pass in progress cannot erase the path under the front wheels'() {
    const { a, line } = changingLane(19)
    a.tidy(a.S-a.of-.1)
    const start = a.S+.05, axle = a.S-a.of
    const x0 = line(axle).x, x1 = line(start).x
    a.shift(start, start+6, -1.95)
    assert(Math.abs(line(axle).x-x0) < .001)
    assert(Math.abs(line(start).x-x1) < .001)
    assert(Math.abs(line(start-.001).x-line(start+.001).x) < .001)
  },
  'a broken lane connection cannot shove a car sideways in one tick'() {
    const { a, sim, v } = changingLane(21)
    let taken = false, moved = false
    Object.assign(v, {mode:'rail', setRail(){ moved = true }})
    const bridge = new Bridge({sim, ctx:{}, drivers:{take(){ taken = true }}} as any)
    a.mode = Mode.drive
    a.px = 0
    a.pz = a.z
    a.x = -2.25
    bridge.real.push(a)
    bridge.fixed(1/60)
    assert(taken)
    assert(!moved)
  },
}
