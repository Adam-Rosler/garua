"""venv side of the preview: decodes GTEX -> PNG cache, builds shots, calls Blender.
python preview.py <id|path.gmdl> --shots f34,side,rear34,top,int,front --out dir [--res 1600] [--samples 96] [--lod n] [--mode zebra] [--paint r,g,b]"""
import sys, os, json, subprocess, argparse, hashlib, numpy as np
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); from vk.vehicle import ROOT, OUT, read_gbin
SCR=os.environ.get('HV_SCRATCH', os.path.join(ROOT, 'assets_src', 'vehicles', 'preview'))
def decode(setp):
    import texture2ddecoder as td; from PIL import Image
    p=os.path.join(ROOT,'public',setp); 
    if not os.path.exists(p): return {}
    k=hashlib.md5(f'{p}{os.path.getmtime(p)}'.encode()).hexdigest()[:10]; o={}; meta=None; os.makedirs(SCR+'/tex',exist_ok=True)
    for m in('albedo','normal','orm'):
        f=f'{SCR}/tex/{os.path.basename(setp)[:-5]}_{k}_{m}.png'
        if not os.path.exists(f):
            if meta is None: meta,ar=read_gbin(p)
            if m not in meta['maps']: continue
            q=meta['maps'][m]; w,h=q['width'],q['height']; b=ar[f'{m}.0'].tobytes(); raw=(td.decode_bc5 if 'bc5' in q['format'] else td.decode_bc7)(b,w,h); a=np.frombuffer(raw,np.uint8).reshape(h,w,4)[...,[2,1,0,3]].copy()
            if 'bc5' in q['format']: x,y=a[...,0]/127.5-1,a[...,1]/127.5-1; a[...,2]=np.clip(np.sqrt(np.clip(1-x*x-y*y,0,1))*127.5+127.5,0,255); a[...,3]=255
            Image.fromarray(a).save(f,compress_level=1)
        o[m]=f
    return o
def shots_for(b,names,a):
    lo,hi=np.array(b['min']),np.array(b['max']); c=(lo+hi)/2; s=hi-lo; L=max(s[2],s[0]*1.1); D=np.linalg.norm(s)*max(1,min(1.35,(s[1]/max(s[2],s[0])-.45)*1.4+1))
    st=dict(res=[a.res,int(a.res*.5625)],samples=a.samples,lod=a.lod,hdri=f'{HD}/{a.hdri}_2k.hdr',rot=a.rot,strength=a.strength,mode=a.mode,exp=a.exp); out=[]
    if a.paint: st['paint']=[float(x) for x in a.paint.split(',')]
    if a.hide: st['hide']=a.hide.split(',')
    if a.on: st['on']=a.on.split(',')
    eye=max(1.35,min(c[1]*1.05,1.9)) if s[1]>1 else c[1]+s[1]*.5
    P=dict(f34=((c[0]+D*.95,eye,c[2]+D*1.15),c,50),f34r=((c[0]-D*.95,eye,c[2]+D*1.15),c,50),r34=((c[0]-D*.95,eye,c[2]-D*1.15),c,50),r34l=((c[0]+D*.95,eye,c[2]-D*1.15),c,50),side=((c[0]+D*3.2,c[1],c[2]),c,85),sider=((c[0]-D*3.2,c[1],c[2]),c,85),front=((c[0],c[1],c[2]+D*2.6+s[2]*.5),c,85),rear=((c[0],c[1],c[2]-D*2.6-s[2]*.5),c,85),top=((c[0],c[1]+D*2.6,c[2]+.01),c,75),hi34=((c[0]+D*.9,hi[1]+D*.55,c[2]+D*1.0),c,50),low=((c[0]+D*.8,.35,c[2]+D*1.0),c,50))
    for n in names:
        if ':' in n:   # name:x,y,z:tx,ty,tz:lens
            nm,cam,at,le=n.split(':'); cam=[float(x) for x in cam.split(',')]; at=[float(x) for x in at.split(',')]; out.append(dict(st,out=f'{a.out}/{a.tag}{nm}.jpg',cam=cam,at=at,lens=float(le)))
        else: cam,at,le=P[n]; out.append(dict(st,out=f'{a.out}/{a.tag}{n}.jpg',cam=[float(x) for x in cam],at=[float(x) for x in at],lens=le))
    return out
def gpu_free():
    """free GPU memory in MiB (a large number when nvidia-smi is missing)"""
    try: return int(subprocess.run(['nvidia-smi','--query-gpu=memory.free','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=20).stdout.split()[0])
    except Exception: return 1<<20
def run(job,quiet=True):
    """renders the shots; the GPU is shared, so shots lost to an out-of-memory error are retried and finally done on the CPU"""
    import time
    os.makedirs(SCR+'/jobs',exist_ok=True); f=f'{SCR}/jobs/{os.getpid()}.json'; job=dict(job,common=os.path.join(ROOT,'tools/common')); done=[]
    for k in range(5):
        for _ in range(8):     # the GPU is shared: wait a little for memory, else render a smaller picture on the CPU
            if k==4 or gpu_free()>1750: break
            time.sleep(5)
        job['cpu']=k==4 or gpu_free()<=1750
        if job['cpu']: job['shots']=[dict(s,res=[min(1100,s['res'][0]),int(min(1100,s['res'][0])*s['res'][1]/s['res'][0])],samples=min(20,s['samples'])) for s in job['shots']]
        json.dump(job,open(f,'w')); r=subprocess.run(['blender','-b','--factory-startup',*(['-t','8'] if job['cpu'] else []),'-P',os.path.join(H,'render_gmdl.py'),'--',f],capture_output=True,text=True); os.remove(f); out=r.stdout+r.stderr
        done+= [l[9:] for l in r.stdout.splitlines() if l.startswith('RENDERED')]; left=[s for s in job['shots'] if s['out'] not in done]
        if not left: break
        if 'out of GPU memory' not in out and 'ut of memory' not in out and 'Failed to' not in out:
            e='\n'.join(l for l in out.splitlines() if 'Deprecation' not in l and 'use_nodes' not in l and 'HIP' not in l); print(e[-3000:]); break
        job['shots']=left; time.sleep(4+k)
    return done
def texmap(paths):
    t={}
    for p in paths:
        for m in read_gbin(p)[0]['materials']:
            if m['set'] and m['set'] not in t: t[m['set']]=decode(m['set'])
    return t
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('id'); p.add_argument('--shots',default='f34'); p.add_argument('--out',default=SCR+'/shots'); p.add_argument('--tag',default=''); p.add_argument('--res',type=int,default=1600); p.add_argument('--samples',type=int,default=96); p.add_argument('--lod',type=int,default=0); p.add_argument('--mode',default='beauty'); p.add_argument('--paint'); p.add_argument('--hide'); p.add_argument('--on'); p.add_argument('--hdri',default='wide_street_01'); p.add_argument('--rot',type=float,default=0); p.add_argument('--strength',type=float,default=1.0); p.add_argument('--exp',type=float,default=0); p.add_argument('--pose'); a=p.parse_args(); os.makedirs(a.out,exist_ok=True)
    g=a.id if a.id.endswith('.gmdl') else f'{OUT}/{a.id}.gmdl'; a.tag=a.tag or os.path.basename(g)[:-5]+'_'; meta,_=read_gbin(g); sh=shots_for(meta['models'][0]['bounds'],a.shots.split(' ') if ':' in a.shots else a.shots.split(','),a)
    if a.pose:
        for s in sh: s['pose']=json.loads(a.pose)
    print('\n'.join(run(dict(gmdl=g,tex=texmap([g]),shots=sh))))
