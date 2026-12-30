"""Procedural pot materials -> public/tex/veg/pot_*.gtex (512). one repeat = 0.5 m round the girth, 0.5 m high; tiles in u"""
import os, sys, math, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]
import gtex; from leafscan import enc
N=512
def tn(seed,fu,fv,oct=4):
    """tileable value noise (u and v)"""
    r=np.random.default_rng(seed); o=np.zeros((N,N),np.float32); a=1.;t=0
    for i in range(oct):
        u,v=max(1,int(fu*2**i)),max(1,int(fv*2**i)); k=r.normal(0,1,(v,u)).astype(np.float32); k=np.pad(k,2,mode='wrap'); s=cv2.resize(k,((u+4)*N//u,(v+4)*N//v),interpolation=cv2.INTER_CUBIC); y,x=2*N//v,2*N//u; o+=a*s[y:y+N,x:x+N]; t+=a*a; a*=.55
    return o/math.sqrt(t)
def nrm(h,k): gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2; gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2; n=np.stack([-gx*k,gy*k,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); return ((n*.5+.5)*255+.5).astype(np.uint8)
def out(name,c,h,ro,k): b=gtex.make_set(os.path.join(ROOT,'public/tex/veg',f'pot_{name}.gtex'),albedo=(enc(np.clip(c,0,1))*255+.5).astype(np.uint8),normal=nrm(h.astype(np.float32),k),rough=(np.clip(ro,0,1)*255).astype(np.uint8),ao=1.,height=.5,size=N,orm_size=256,extra={'metres':.5,'source':'procedural'}); print('pot',name,round(b/1e6,2),'MB')
def main():
    g=tn(1,3,4); f=tn(2,40,40); r=tn(3,2,60,3); v=tn(4,24,2,3); L=np.clip(g*.55+.35*v-.15,0,1)[...,None]**1.5
    c=np.array([.40,.150,.070])*np.exp(.11*g+.05*f+.012*r+.05*tn(9,9,13))[...,None]; c=c*(1-.55*L)+np.array([.56,.46,.38])*.55*L; d=np.clip(tn(5,6,8)-1.0,0,1)[...,None]; c=c*(1-.6*d)+np.array([.10,.085,.05])*.6*d; out('clay',c,.07*r+.10*f+.25*tn(10,7,11,3),.88+.04*g,3.)
    c=np.array([.74,.72,.68])*np.exp(.02*g)[...,None]; s=np.clip(tn(6,70,70,2)-2.1,0,1)[...,None]; c=c*(1-s)+np.array([.25,.2,.15])*s; st=np.clip(v*.5+.3*g-.5,0,1)[...,None]*.35; c=c*(1-st)+np.array([.40,.35,.27])*st; out('white',c,.3*tn(7,5,5),.20+.10*st[...,0]*2+.03*g,1.6)
    p=np.clip(tn(8,60,60,2)-1.7,0,1); c=np.array([.27,.26,.245])*np.exp(.13*g+.07*f)[...,None]*(1-.5*np.clip(p*2,0,1))[...,None]; st=np.clip(v*.6+.2*g-.35,0,1)[...,None]*.5; c=c*(1-st)+np.array([.12,.11,.09])*st; out('grey',c,.25*f-2.*p,.85+.05*g,4.)
if __name__=='__main__': main()
