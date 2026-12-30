import { unzipAsset } from '../../common/unzip-asset.mjs';
// From garua: node tools/mobile/story/bake.mjs
// Requires ffmpeg with libmp3lame, Python 3, NumPy and Pillow with BC7/WebP.
// --script-only rebuilds staging and subtitles using previously baked files.
// Never read voice sources from public/.
// Only selected dialogue in the approved, published build gets transcoded.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'

import { campaign } from './campaign.mjs'
import { locations, apron } from './locations.mjs'

const source=name=>JSON.parse(readFileSync('src/game/story/'+name+'.json','utf8'))
const lines=new Map(source('lines').map(line=>[line.id,line]))
const cast=source('cast'), blocks=source('blocks'), places=source('places')
const voiceDir=(process.env.GARUA_PAGES_BASE??'public')+'/audio/voice/'
const out='public/mobile/story/'
const manifest='src/mobile/story/campaign.json'
const actors=new Set([
  'maca','teo','beto','elvira','renzo','tello','chato','wili','rolando','hernando','ursula','cusi',
  'gringo','zoila','paredes','lucho','katy','zubiate','guard1','guard2','valet','nena','anselmo',
  'hilario','noemi','casera','cargador','clerk','bride','elder','cobrador','listener','groom','photographer',
])
const voice=new Set()
for(const key of ['drain_pumps','drain_gate','drain_truck1','drain_truck2']){
  places[key].p[0]+=apron[0]
  places[key].p[2]+=apron[1]
}
const sets=locations(places)
const props=Object.fromEntries(Object.entries(sets).map(([name,scene])=>[name,scene.props]))
function nearby(chapter,step,x,z) {
  const d=p=>Math.hypot(p.x-x,p.z-z)
  const matches=Object.entries(sets).filter(([,s])=>s.chapters.includes(chapter)
    && step>=(s.first??1) && step<=(s.last??Infinity) && d(s.props[0])<88)
  if(matches.length)return matches.sort((a,b)=>d(a[1].props[0])-d(b[1].props[0]))[0][0]
}

function speech(n,ref) {
  if (!ref) return
  return ref.split(' / ').flatMap(part=>{
    const [name,...indices]=part.split(' ')
    const block='m'+String(n).padStart(2,'0')+'_'+name
    assert(indices.length && blocks[block],block)
    return indices.map(index=>{
      const clip=blocks[block][index]
      const line=lines.get(clip)
      assert(line && actors.has(line.who) && line.es && line.en,block+' '+index)
      assert.match(clip,/^m\d\d_[a-z0-9_]+$/)
      assert(statSync(voiceDir+clip+'.ogg').size>1000,clip)
      voice.add(clip)
      return {speaker:cast[line.who].name,text:[line.es,line.en],clip}
    })
  })
}

function pair(label) {
  const text=label.split('|')
  if(text.length===1)text.push(text[0])
  assert(text.length===2 && text.every(s=>s && s===s.trim()),label)
  return text
}

function compile(ending) {
  const items=campaign(ending)
  assert.equal(items.length,19)
  return items.map(({title,brief,reward,steps},i)=>{
    assert(reward>0 && steps.length>=5,title)
    return {
      title:pair(title), brief:pair(brief), reward,
      steps:steps.map(({kind,site,objective,button,speech:ref,actor,radius,choice},index)=>{
        const label=title+' #'+(index+1)
        const [x,,z]=site.site ? places[site.site].p : [site.x,0,site.z]
        assert(Math.abs(x)<3500 && Math.abs(z)<2500,label)
        assert(['use','stop','board','foot','drive','reach'].includes(kind),label)
        assert((kind==='use')===!!button && (!choice||button),label)
        assert(kind==='board' || (radius>=3 && radius<50),label)
        assert(actor==null||actor==='cat'||actor==='dog'||(Number.isInteger(actor)&&actor>=1&&actor<=12),label)
        return {
          x,z,name:pair(site.name),objective:pair(objective),kind,radius,
          use:button && pair(button),actor,prop:nearby(i+1,index+1,x,z),lines:speech(i+1,ref),
          choice:choice&&{title:pair(choice.title),save:pair(choice.save),justice:pair(choice.justice)},
        }
      })
    }
  })
}

const chapters=compile(false), alternate=compile(true)
const justice={}
for(let i=0;i<chapters.length;i++){
  const a=chapters[i], b=alternate[i]
  if(i<17)assert.deepEqual(a,b)
  else {
    assert.equal(a.steps.length,b.steps.length)
    for(const [j,s] of a.steps.entries()){
      assert.deepEqual({...s,lines:null},{...b.steps[j],lines:null})
    }
    justice[i]=b
  }
}
const steps=chapters.flatMap(c=>c.steps)
assert.equal(steps.filter(s=>s.choice).length,1)
console.log(chapters.length,'chapters,',steps.length,'steps,',voice.size,'lines')
const serialized=JSON.stringify({chapters,justice,props})+'\n'
if(process.argv.includes('--check')){
  assert(readFileSync(manifest,'utf8')===serialized,'Run the mobile story bake to refresh the campaign')
  const bank=unzipAsset(readFileSync(out+'evidence.gbin'))
  const {meta}=JSON.parse(bank.subarray(16,16+bank.readUInt32LE(8)))
  assert.equal(readFileSync(out+'evidence.webp').toString('ascii',8,12),'WEBP')
  for(const [name,items] of Object.entries(props)){
    assert(steps.some(s=>s.prop===name),'Unused scene '+name)
    for(const {model,x,z,yaw} of items){
      assert(meta.models[model] && [x,z,yaw].every(Number.isFinite),model)
    }
  }
  for(const name of voice)assert(statSync(out+name+'.mp3').size>1000,name)
} else {
  mkdirSync(out,{recursive:true})
  mkdirSync('src/mobile/story/',{recursive:true})
  const scriptOnly=process.argv.includes('--script-only')
  if(!scriptOnly)execFileSync('python3',['tools/mobile/story/evidence.py'],{stdio:'inherit'})
  let size=0
  for(const name of voice){
    const file=out+name+'.mp3'
    if(!scriptOnly)execFileSync('ffmpeg',[
      '-nostdin','-v','error','-y','-i',voiceDir+name+'.ogg','-map','0:a:0','-map_metadata','-1',
      '-ar','24000','-ac','1','-codec:a','libmp3lame','-b:a','56k',file,
    ])
    size+=statSync(file).size
  }
  writeFileSync(manifest,serialized)
  if(!scriptOnly)for(const file of readdirSync(out)){
    if(/^m\d\d_[a-z0-9_]+\.mp3$/.test(file)&&!voice.has(file.slice(0,-4)))unlinkSync(out+file)
  }
  console.log(size.toLocaleString('en-US'),'bytes of on-demand MP3 audio')
}
