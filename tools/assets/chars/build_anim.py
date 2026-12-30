#!/usr/bin/env python
"""clips_rb.pkl + clips_auth.pkl -> public/anim/human.gbin (locomotion is foot-locked on the way: footlock.py).  Also measures foot slide / joint limits per clip (assets_src/chars/build/anim_report.json)."""
import os, sys, json, pickle, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'../../..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
import rig, footlock; from rig import IX; from gbin import write_gbin
WORK=os.path.join(ROOT,'assets_src/chars/build')
def world(c):
    """joint positions in clip space incl. root motion, class skeleton"""
    b=rig.bind(c['cls']); F=len(c['rot']); T=np.broadcast_to(b['t'][:54],(F,54,3)).copy(); y=c['root'][:,2]; qy=np.stack([0*y,np.sin(y/2),0*y,np.cos(y/2)],-1); T[:,0]=rig.qrot(qy,c['pelvis'])+np.stack([c['root'][:,0],0*y+(c['rooty'] if c.get('rooty') is not None else 0),c['root'][:,1]],-1); R=c['rot'].astype(float).copy(); R[:,0]=rig.qmul(qy,R[:,0]); return rig.fk(R,T,rig.PAR[:54])
def contacts(c,P):
    """per foot boolean stance track + slide speed statistics"""
    b=rig.bind(c['cls'])['wp']; F=len(P); out={}; sl=[]; ev=[]
    for s in 'lr':
        f,t=P[:,IX[f'foot_{s}']],P[:,IX[f'toe_{s}']]
        def vel(x):
            if c['loop']: e=np.array([c['rootEnd'][0],0,c['rootEnd'][1]]); xx=np.concatenate([x[-1:]-e,x,x[:1]+e])
            else: xx=np.concatenate([x[:1],x,x[-1:]])
            v=(xx[2:]-xx[:-2])*.5*c['fps']; return np.linalg.norm(v[:,[0,2]],axis=1)
        ht=t[:,1]-b[IX[f'toe_{s}']][1]; hf=f[:,1]-b[IX[f'foot_{s}']][1]; vt,vf=vel(t),vel(f); on=((ht<.022)&(vt<max(.55,.22*c['speed'])))|((hf<.022)&(vf<max(.55,.22*c['speed'])))
        o=on.copy()
        for i in range(1,F-1):
            if not on[i] and on[i-1] and on[i+1]: o[i]=True
        # slide = slower one of heel and ball between two successive planted frames
        nx=np.roll(o,-1); e=np.array([c['rootEnd'][0],0,c['rootEnd'][1]]) if c['loop'] else 0; st=lambda x: np.linalg.norm((np.concatenate([x[1:],x[:1]+e])-x)[:,[0,2]],axis=1)*c['fps']; w=o&nx
        if not c['loop']: w[-1]=False
        if w.any(): sl.append(np.minimum(st(t),st(f))[w])
        pr=np.roll(o,1) if c['loop'] else np.r_[True,o[:-1]]; ev+=[[int(i),s] for i in np.nonzero(o&~pr)[0]]; out[s]=o
    sl=np.concatenate(sl) if sl else np.zeros(1); return out,sorted(ev),float(sl.mean()),float(np.percentile(sl,95))
def phase0(c):
    """rotate steady locomotion loops so that frame 0 is the LEFT foot strike (all cycles blend in phase)"""
    if not(c['loop'] and 'loco' in c['tags'] and c['speed']>.2): return
    P,Q=world(c); on,ev,_,_=contacts(c,P); F=len(P); o=on['l']
    if not o.any() or o.all(): return
    # start of the longest left stance
    st=[i for i in range(F) if o[i] and not o[i-1]]; ln=[next(k for k in range(1,F+1) if not o[(i+k)%F]) for i in st]; e=st[int(np.argmax(ln))]
    if e==0: return
    for k in('rot','pelvis'): c[k]=np.roll(c[k],-e,0)
    if c.get('face') is not None: c['face']=np.roll(c['face'],-e,0)
QSTEP=np.array([4]*22+[8]*4+[24]*28)[None,:,None]   # rounding grid per joint (snorm16 units): 0.014 deg body, 0.03 deg twists, 0.08 deg fingers; the format stays i16, the file compresses far better
def quant(q): return (np.round(np.clip(q,-1,1)*32767/QSTEP)*QSTEP).clip(-32767,32767).astype(np.int16)
def calm_arms(c,limit=40.):
    """a few mocap clips flip the forearm within one frame while the elbow is straight: spread that turn over the neighbouring frames"""
    from scipy.ndimage import gaussian_filter1d
    R=c['rot'].astype(float); F=len(R); md='wrap' if c['loop'] else 'nearest'; hit=False
    if F<8: return
    for j in('upperarm_l','forearm_l','hand_l','upperarm_r','forearm_r','hand_r'):
        q=rig.qcont(R[:,IX[j]])
        for _ in range(4):
            d=np.degrees(2*np.arccos(np.clip(np.abs((q[1:]*q[:-1]).sum(-1)),0,1)))
            if d.max()<=limit or (c['loop'] and (q[0]*q[-1]).sum()<0): break
            hot=np.zeros(F); hot[:-1]+=d>limit; hot[1:]+=d>limit; w=np.clip(gaussian_filter1d(hot,1.4,mode=md)*2.2,0,1)[:,None]; g=rig.qnorm(gaussian_filter1d(q,1.6,axis=0,mode=md)); q=rig.qnorm(q*(1-w)+g*w); hit=True
        R[:,IX[j]]=q
    if hit: b=rig.bind(c['cls'])['r']; c['rot']=rig.fill_twists(R,b[:54]); print('calmed',c['name'])
def bodylow(C):
    import mo; bad=[]
    for c in C:
        if 'src' in c or set(c['tags'])&{'water','air','climb','vehicle','paraglider','surf'}: continue
        P,_=world(c); y=np.min([P[:,IX[j],1]-r for j,r in mo.GR.items() if IX[j]<54 and not j.startswith('toe')],0); 
        if y.min()<-.03: bad.append((c['name'],round(float(y.min()),3),int(y.argmin())))
    print('below ground:',sorted(bad,key=lambda x:x[1])[:16])
SETS={'loco_m':{'idle':'m_idle_neutral_01','walk_slow':'m_walk_slow_02','walk':'m_walk_neutral','walk_fast':'m_walk_fast_02','jog':'m_run_slow_01','run':'m_run_neutral','sprint':'sprint_m','start':'m_walk_start','stop':'m_walk_stop','run_start':'m_run_start','run_stop':'m_run_stop'},'loco_f':{'idle':'f_idle_neutral_01','walk_slow':'f_walk_slow_02','walk':'f_walk_neutral','walk_fast':'f_walk_fast_02','jog':'f_run_slow_01','run':'f_run_neutral','sprint':'sprint_f','start':'f_walk_start','stop':'f_walk_stop','run_start':'f_run_start','run_stop':'f_run_stop'}}
def main():
    C=pickle.load(open(os.path.join(WORK,'clips_rb.pkl'),'rb')); f=os.path.join(WORK,'clips_auth.pkl'); C+=pickle.load(open(f,'rb')) if os.path.exists(f) else []
    locked=[]; rots,pel,root,face=[],[],[],[]; first=ro=fo=0; meta=[]; rep={}
    for c in C:
        phase0(c)
        if 'src' in c: calm_arms(c)
        if footlock.eligible(c): lk=footlock.lock(c,world); locked.append((round(lk[0],3),round(lk[1],3),c['name']))
        F=len(c['rot']); q=rig.qnorm(rig.qcont(c['rot'].astype(float))); c['rot']=q; P,Q=world(c); on,ev,s0,s1=contacts(c,P); low=float(min(P[:,IX['toe_l'],1].min(),P[:,IX['toe_r'],1].min(),P[:,IX['foot_l'],1].min(),P[:,IX['foot_r'],1].min()))
        m=dict(name=c['name'],frames=F,fps=c['fps'],dur=round((F if c['loop'] else F-1)/c['fps'],4),loop=c['loop'],speed=round(float(c['speed']),4),dir=c.get('dir',[0,1] if c['speed']>.05 else [0,0]),rootEnd=[round(float(x),4) for x in c['rootEnd']],skeleton=c['cls'],tags=c['tags'],first=first,rotOfs=ro,src='rocketbox' if 'src' in c else 'authored')
        for k in('climb','additive','upperBody','seat','anchor','events','ik','hold','next','prop','note','mask','height','water','hitDist','steer','wheel','crank','ground','board','aimPitch'):
            if k in c: m[k]=c[k]
        if 'seat' in c:   # hip point (middle of the two hip joints) of the settled frames, in root space; seatY = height of the surface sat on
            h=(P[:,IX['thigh_l']]+P[:,IX['thigh_r']])*.5; y=c['root'][:,2]; d=h-np.stack([c['root'][:,0],0*y,c['root'][:,1]],1); h=np.stack([np.cos(y)*d[:,0]-np.sin(y)*d[:,2],d[:,1],np.sin(y)*d[:,0]+np.cos(y)*d[:,2]],1); o=h[:,1]<=h[:,1].min()+.02; m['seat']=[round(float(x),3) for x in h[o].mean(0)]; m['seatY']=round(m['seat'][1]-.09,3)
        if ev and ('loco' in c['tags'] or 'step' in c['tags'] or 'turn' in c['tags']): m['steps']=ev
        rots.append(quant(q).reshape(-1)); pel.append(c['pelvis']); ry=c.get('rooty'); ry=np.zeros(F) if ry is None else ry; ry=np.arange(F)*c['climb']/c['fps'] if 'climb' in c else ry; m['rootEnd']=[m['rootEnd'][0],round(float(ry[-1]) if 'climb' not in c else c['climb']*F/c['fps'],4),m['rootEnd'][1],m['rootEnd'][2]]; root.append(np.stack([c['root'][:,0],ry,c['root'][:,1],c['root'][:,2]],1))
        if c.get('face') is not None: m['faceOfs']=fo; z=c['face'].copy(); z[...,:4]=rig.qnorm(rig.qcont(z[...,:4].astype(float))); face.append((np.round(np.clip(z,-1,1)*32767/8)*8).clip(-32767,32767).astype(np.int16).reshape(-1)); fo+=F*70
        first+=F; ro+=F*54*4; meta.append(m); rep[c['name']]=dict(slide=round(s0,3),slide95=round(s1,3),speed=m['speed'],low=round(low,3),frames=F)
    import auth_extra; by={m['name']:m for m in meta}
    for a,t in auth_extra.ALIAS.items():
        if t in by and a not in by: meta.append(dict(by[t],name=a,alias=t))
    b={k:dict(pelvisHeight=round(float(rig.bind(k)['wp'][0][1]),5)) for k in('m','f')}
    bodylow(C)
    M=dict(kind='anim',version=1,skeleton='chars/skeleton.json',fps=30,joints=rig.NAMES[:54],faceJoints=rig.NAMES[54:],faceRange=.02,skeletons=b,frames=first,sets=SETS,clips=meta)
    rd=lambda a: (np.round(np.concatenate(a)*8192)/8192).astype(np.float32)   # 0.12 mm grid
    A=dict(rot=np.concatenate(rots),pelvis=rd(pel).reshape(-1),root=rd(root).reshape(-1),face=np.concatenate(face) if face else np.zeros(0,np.int16)); n=write_gbin(os.path.join(ROOT,'public/anim/human.gbin'),M,A,gz=True); json.dump(rep,open(os.path.join(WORK,'anim_report.json'),'w')); print(len(C),'clips',first,'frames',round(first/30),'s ->',round(n/1e6,2),'MB')
    names=[m['name'] for m in meta]; assert len(names)==len(set(names)),[n for n in names if names.count(n)>1][:5]; print('missing set refs',[v for s in SETS.values() for v in s.values() if v not in names])
    print('foot-locked',len(locked),'clips; largest corrections (m)',sorted(locked,reverse=True)[:8]); a=[v['slide'] for v in rep.values() if v['speed']>.3]; print('mean slide of moving clips',round(float(np.mean(a)),3),'m/s')
    L=[(k,v['slide'],v['speed']) for k,v in rep.items() if v['speed']>.3]; L.sort(key=lambda x:-x[1]/x[2]); print('worst loco slide (m/s, clip speed)',L[:10])
if __name__=='__main__':
    main(); p=os.path.join(ROOT,'tools/actors/pack_anim.py')     # the runtime streams a packed pair (core.gbin + rest.gbin) made from human.gbin
    if os.path.exists(p): import subprocess; subprocess.run([sys.executable,p],check=False)
