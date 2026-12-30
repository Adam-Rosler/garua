"""Contact sheets / close-ups of shipped packs.
prev.py sheet out.jpg [ids|pack:x|mod:x] [--w 300 --cols 6 --az 30 --el 14 --env out|in --lod n]      prev.py lods out.jpg ids     prev.py one out.jpg id [--az --el --dist --lens --w --h]"""
import sys, json, os, subprocess, tempfile, shutil
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from PIL import Image, ImageDraw, ImageFont
import build, kit, fetch
def run_jobs(js,tmp,n=8):
    """render in small Blender processes; falls back to the CPU when the shared GPU has no memory left"""
    for i in range(0,len(js),n):
        for dev in('GPU','CPU','CPU'):
            todo=[j for j in js[i:i+n] if not os.path.exists(j['out'])]
            if not todo: break
            jf=tmp+f'/_jobs{i}.json'; json.dump(todo,open(jf,'w'))
            p=subprocess.run(['blender','-b','--factory-startup','-P',HERE+'/render.py','--',jf],capture_output=True,text=True,env={**os.environ,'RENDER_DEV':dev}); t=p.stdout+p.stderr
            if 'out of GPU memory' in t or 'Out of memory' in t: print('GPU full, using CPU'); continue
            if 'Traceback' in t: print(t[-1800:]); break
def main(a):
    mode,out,*r=a; o={}; ids=[]; i=0
    while i<len(r):
        if r[i].startswith('--'): o[r[i][2:]]=r[i+1]; i+=2
        else: ids.append(r[i]); i+=1
    man={e['id']:e for e in json.load(open(kit.ROOT+'/public/models/props_custom/manifest.json'))}; ids=[x for x in build.select(ids) if x in man]
    f=lambda k,d: float(o.get(k,d)); w=int(f('w',300 if mode!='one' else 1000)); h=int(f('h',w if mode!='one' else 700)); cols=int(f('cols',6)); tmp=tempfile.mkdtemp(dir=os.environ.get('SP')); jobs=[];names=[]
    def job(pid,lod=0,**k):
        m=man[pid]['mount']; j=dict(out=f'{tmp}/{len(jobs):03d}.jpg',w=w,h=h,spp=int(f('spp',32 if mode!='one' else 96)),az=f('az',30),el=f('el',14 if m!='ceiling' else -14),env=o.get('env','out'),lens=f('lens',50),fit=f('fit',1.07),floor=o.get('floor','concrete') if m in('floor','table','handheld') else None,items=[dict(id=pid,lod=lod)]); 
        if o.get('floor')=='none': j['floor']=None
        if 'dist' in o: j['dist']=f('dist',2)
        if 'ty' in o: j['target']=[f('tx',0),f('ty',1),f('tz',0)]
        if 'envrot' in o: j['envrot']=f('envrot',0)
        if 'exposure' in o: j['exposure']=f('exposure',0)
        j.update(k); jobs.append(j)
    if mode=='lods':
        cols=0
        for p in ids:
            n=len(man[p]['lods']); cols=max(cols,n)
        for p in ids:
            for l in range(cols):
                if l<len(man[p]['lods']): job(p,l); names.append(f"{p} L{l} {man[p]['lods'][l]['tris']}")
                else: names.append(None); jobs.append(None)
    else:
        for p in ids: job(p,int(f('lod',0))); names.append(f"{p} {man[p]['lods'][int(f('lod',0))]['tris'] if int(f('lod',0))<len(man[p]['lods']) else ''}")
    js=[j for j in jobs if j]; run_jobs(js,tmp)
    if mode=='one' and len(js)==1: shutil.copy(js[0]['out'],out)
    else:
        rows=(len(jobs)+cols-1)//cols; S=Image.new('RGB',(cols*w,rows*(h+14)),(30,30,30)); d=ImageDraw.Draw(S)
        for i,(j,n) in enumerate(zip(jobs,names)):
            if j and os.path.exists(j['out']): S.paste(Image.open(j['out']),((i%cols)*w,(i//cols)*(h+14))); d.text(((i%cols)*w+3,(i//cols)*(h+14)+h+1),n,fill=(255,230,150))
        S.save(out,quality=87); print(S.size)
    shutil.rmtree(tmp)
if __name__=='__main__': main(sys.argv[1:])
