import { source } from './source.mjs'

export function poses(arrays, room = false) {
  const sk = source('chars/skeleton.json')
  const human = source('anim/human.gbin')
  const rigs = {}, clips = {}
  function rig(id, data, joints) {
    const n = joints.length
    rigs[id] = { h: data.pelvisHeight, parent: joints.map(j => j.parent) }
    if (room) return
    arrays[id+'Bind'] = new Float32Array(data.invBind.slice(0,n*12))
    arrays[id+'Local'] = new Float32Array(data.t.slice(0,n*3))
  }
  function motion({meta, arr}, name, step) {
    const clip = meta.clips.find(c => c.name === name)
    const frames = Math.ceil(clip.frames/step)
    const sourceJoints = rigs[clip.skeleton].parent.length
    const joints = name.startsWith('m_') ? 26 : sourceJoints
    const stride = joints*4 + 3
    const values = new Int16Array(frames*stride)
    const end = clip.loop ? 0 : 1
    for (let f = 0; f < frames; ++f) {
      const src = Math.round(f*(clip.frames-end)/(frames-end)), o = f*stride
      const r = clip.rotOfs + sourceJoints*4*src
      values.set(arr.rot.subarray(r,r+joints*4),o)
      for (let j=0;j<3;++j) values[o+joints*4+j] = Math.round(8192*arr.pelvis[(src+clip.first)*3+j])
    }
    // Per-axis deltas put mostly static fingers, neck and spine near zero.
    for (let j=values.length-1; j>=stride; --j) values[j] -= values[j-stride]
    arrays[name] = values
    const left = clip.steps?.find(step => step[1] === 'l')?.[0] || 0
    clips[name] = { joints, frames, h: rigs[clip.skeleton].h, dur: clip.dur, speed: clip.speed, left: left/clip.frames }
  }

  for (const sex of ['f','m']) rig(sex,sk.classes[sex],sk.joints.slice(0,54))
  if (room) {
    for (const name of ['m_wave_01','f_wave_01','m_dancing_neutral','f_dancing_neutral','boat_steer','moto_idle','moto_ride']) motion(human,name,2)
    return {clips}
  }
  const animals = source('anim/animals.gbin')
  for (const name of ['jump_start','jump_run','land_soft','punch_r','punch_l','knockdown_b','getup_b']) motion(human,name,1)
  for (const sex of ['f','m']) {
    for (const name of ['walk_neutral','run_neutral','run_fast_01','idle_neutral_01','idle_look_around_01','sit_chair_idle_neutral_01']) motion(human,sex+'_'+name,/idle/.test(name) ? 5 : 1)
  }
  for(const id of ['cat','dog_mestizo']) {
    const skeleton = source('chars/animals/'+id+'.gmdl').meta.models[0].meta.skeleton
    rig(id,skeleton,skeleton.joints)
    for (const name of ['idle','sit','sit_down','sit_up','walk','trot','run',...(id==='cat' ? ['groom','meow'] : ['sniff','sit_wag'])]) {
      motion(animals,id+'_'+name,/^(walk|trot|run)$/.test(name) ? 1 : /^(sit|idle)$/.test(name) ? 4 : 2)
    }
  }
  return { rigs, clips }
}
