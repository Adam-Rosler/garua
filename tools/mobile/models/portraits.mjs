// Render two title thumbnails from the same adult leads and lighting used by
// the phone game. Requires the regular cast bake and room.mjs. No live server.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {source} from './source.mjs'

const root=resolve(import.meta.dirname,'../../..')
const path=resolve(root,'public/mobile/models')
const cast=source('chars/manifest.json').avatars
for(const name of ['maca','teo'])assert(cast.some(a=>a.name===name&&a.years>=21))
const {outputFiles:[bundle]}=await build({
  stdin:{contents:'import * as three from "three"; import {MobileModels} from "./src/mobile/models"; Object.assign(window,{three,MobileModels})',resolveDir:root},
  format:'iife',platform:'browser',target:'es2022',bundle:true,write:false,
})
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  await page.route('**/*',route=>{
    const {pathname}=new URL(route.request().url())
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Leads</title>'})
    const file=/^\/mobile\/models\/(people\.webp|fleet\.gbin|cast\.gbin|room\.gbin)$/.exec(pathname)?.[1]
    if(!file)return route.abort()
    return route.fulfill({body:readFileSync(resolve(path,file)),contentType:file.endsWith('.webp')?'image/webp':'application/octet-stream'})
  })
  await page.goto('http://127.0.0.1/')
  await page.addScriptTag({content:bundle.text})
  const sprite=await page.evaluate(async()=>{
    const T=window.three,models=new window.MobileModels()
    await models.loadRoom()
    const size=192
    const canvas=document.createElement('canvas')
    canvas.width=2*size;canvas.height=size
    const ctx=canvas.getContext('2d')
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(size*2,size*2,false)
    const scene=new T.Scene()
    const hemi=new T.HemisphereLight(0xf3faff,0xffcdb0,2.3)
    const sun=new T.DirectionalLight(0xffe5ca,3.8)
    const rim=new T.DirectionalLight(0xb8e8ff,4.1)
    sun.position.set(.65,1,1.7);rim.position.set(-1,1.3,-1)
    scene.add(hemi,sun,rim)
    const camera=new T.OrthographicCamera(-.28,.28,.28,-.28,.05,10)
    for(const [i,name] of ['maca','teo'].entries()){
      const human=models.lead(name)
      scene.add(human.root)
      human.root.rotation.y=i ? -.36 : .25
      human.update(.05,0,'idle')
      const height=i?1.615:1.535
      camera.position.set(0,height+.06,2.25)
      camera.lookAt(0,height,.02)
      renderer.render(scene,camera)
      ctx.drawImage(renderer.domElement,i*size,0,size,size)
      human.dispose()
    }
    models.dispose();renderer.dispose()
    return canvas.toDataURL('image/webp',.95)
  })
  assert(sprite.startsWith('data:image/webp;base64,'))
  const data=Buffer.from(sprite.split(',')[1],'base64')
  assert(data.length>3000 && data.length<60*1024)
  writeFileSync(resolve(path,'leads.webp'),data)
  console.log('leads.webp',data.length,'bytes')
} finally {await browser.close()}
