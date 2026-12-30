"""Path traced check of the shipped files.  python blend.py [id ...] [--lod 0] [--samples 80] [--threads 5] [--sheet out.jpg]
Exports LOD0 of all variants with the decoded GTEX maps, renders them in Blender / Cycles in a row beside a 1.75 m figure (blend_scene.py, sun + sky, no post work) and puts the render above the reference photos
(assets_src/veg/ref, only for looking at).  Output: assets_src/veg/build/cycles/<id>.jpg"""
import os, sys, json, argparse, subprocess, tempfile, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
from gbin import read_gbin; from texview import decode; from PIL import Image, ImageDraw; from leafscan import enc; import facts, grade, gtex
OUT=os.path.join(ROOT,'assets_src/veg/build/cycles'); REF=dict(ficus_topiary='ficus',young_tree='ficus',hedge='shrub_a',potted_a='geranium_bed',potted_b='sansevieria',potted_c='palm_areca',potted_d='agave',grass_clump_b='pennisetum',grass_clump_a='weeds',grass_clump_c='weeds')
def export(id,lod,tmp):
    meta,a=read_gbin(f'{ROOT}/public/models/veg/{id}.gmdl'); pos=a['pos'].reshape(-1,3); nrm=a['nrm'].reshape(-1,4)[:,:3]/127.; uv=a['uv'].reshape(-1,2); col=a['col'].reshape(-1,4)/255.; tex={}; J=dict(id=id,models=[]); Z={}
    for k,m in enumerate(meta['models']):
        parts=[]
        for q,p in enumerate(m['lods'][min(lod,len(m['lods'])-1)]['prims']):
            mt=meta['materials'][p['mat']]; s=slice(p['baseVertex'],p['baseVertex']+p['vertexCount']); n=f'm{k}_{q}'; Z.update({n+'_p':pos[s],n+'_n':nrm[s],n+'_u':uv[s],n+'_c':col[s],n+'_i':a['idx'][p['firstIndex']:p['firstIndex']+p['indexCount']].reshape(-1,3).astype(np.int32)}); st=mt.get('set')
            if st and st not in tex:
                b=f"{tmp}/{os.path.basename(st)[:-5]}"
                for c in('albedo','normal','orm'):
                    q=decode(f'{ROOT}/public/{st}',c)
                    if c=='albedo' and mt['veg']=='leaf': q=np.concatenate([(np.clip(enc(grade.tone(gtex._S[q[...,:3]])),0,1)*255+.5).astype(np.uint8),q[...,3:]],2)     # what the renderer makes of the leaf colours
                    Image.fromarray(q).save(f'{b}_{c}.png')
                tex[st]=b
            parts.append(dict(key=n,mat=mt['name'],veg=mt['veg'],tex=tex.get(st),base=mt['baseColor'],rough=mt['roughness'],ns=mt['normalScale']))
        J['models'].append(dict(name=m['name'],min=m['bounds']['min'],max=m['bounds']['max'],parts=parts))
    np.savez(f'{tmp}/{id}.npz',**Z); json.dump(J,open(f'{tmp}/{id}.json','w')); return f'{tmp}/{id}'
def join(id,png):
    r=Image.open(png).convert('RGB'); f=f"{ROOT}/assets_src/veg/ref/{REF.get(id,id)}.jpg"; W=r.width; im=[r]
    if os.path.exists(f): p=Image.open(f).convert('RGB'); p=p.resize((W,p.height*W//p.width)); im.append(p.crop((0,0,W,min(p.height,int(W*.42)))))
    s=Image.new('RGB',(W,sum(i.height for i in im)+8*(len(im)-1)),(255,255,255)); y=0
    for i in im: s.paste(i,(0,y)); y+=i.height+8
    ImageDraw.Draw(s).text((8,6),id,fill=(0,0,0)); s.save(f'{OUT}/{id}.jpg',quality=90)
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('ids',nargs='*'); p.add_argument('--lod',type=int,default=0); p.add_argument('--samples',type=int,default=80); p.add_argument('--threads',type=int,default=5); p.add_argument('--w',type=int,default=1600); a=p.parse_args(); os.makedirs(OUT,exist_ok=True)
    for id in a.ids or list(facts.FACTS):
        with tempfile.TemporaryDirectory(dir=os.environ.get('VEG_TMP',os.path.join(ROOT,'assets_src/veg/build'))) as t:
            b=export(id,a.lod,t); r=subprocess.run(['blender','-b','--factory-startup','-t',str(a.threads),'-P',HERE+'/blend_scene.py','--',b,f'{t}/out.png',str(a.w),str(a.samples),facts.F(id)['kind']],capture_output=True,text=True)
            if not os.path.exists(f'{t}/out.png'): print(id,'FAILED',(r.stdout+r.stderr)[-1500:],flush=True); continue
            join(id,f'{t}/out.png'); print(id,[l for l in r.stdout.splitlines() if l.startswith('VEG')],flush=True)
