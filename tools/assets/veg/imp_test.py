"""Tests impostor.wgsl against the real geometry: rows LOD1 | octahedral impostor | billboard cloud LOD3, columns = camera elevation 2,18,40,65,88 deg.
python imp_test.py out.jpg id[:variant] ... [--px 220]     prints silhouette IoU and mean colour difference (LOD0 vs impostor)"""
import sys, os, math, argparse, numpy as np
from gpu import *; import gpu
HERE=os.path.dirname(os.path.abspath(__file__)); IMP=open(os.path.join(HERE,'impostor.wgsl')).read()
FS='''
struct IU{m:Imp,pos:vec4f}; @group(2) @binding(0) var<uniform> q:IU;
struct IO{@builtin(position) pos:vec4f,@location(0) p:vec3f,@location(1) @interpolate(flat) a:vec2f,@location(2) @interpolate(flat) b:vec2f,@location(3) @interpolate(flat) c:vec2f,@location(4) @interpolate(flat) w:vec3f};
@vertex fn vi(@builtin(vertex_index) i:u32)->IO{ let e=f.eye.xyz-q.pos.xyz; var o:IO; let k=vec2f(f32(i&1u)*2.-1.,f32(i>>1u)*2.-1.); o.p=impVertex(q.m,e,k); o.pos=f.vp*vec4f(o.p+q.pos.xyz,1); let r=impFrames(normalize(e-q.m.c)); o.a=r.a; o.b=r.b; o.c=r.c; o.w=r.w; return o; }
@fragment fn fi(i:IO)->@location(0) vec4f{ let e=f.eye.xyz-q.pos.xyz; var alb=vec3f(0); var n=vec3f(0); var o=vec4f(0); var A=0.; let F=array<vec2f,3>(i.a,i.b,i.c); var W=vec3f(i.w);
  if(f.k.x>.5){ let r=fract(52.9829189*fract(dot(i.pos.xy+5.588238*floor(f.k.x)+31.,vec2f(.06711056,.00583715)))); W=select(select(vec3f(0,0,1),vec3f(0,1,0),r<i.w.x+i.w.y),vec3f(1,0,0),r<i.w.x); var KW=array<f32,3>(W.x,W.y,W.z); for(var k=0;k<3;k++){ if(KW[k]<.5){continue;} var u=impUV(q.m,e,i.p,F[k],0.); let dx=dpdx(u.xy); let dy=dpdy(u.xy); if(f.k.y>.5){ let h=textureSampleGrad(tO,smp,u.xy,dx,dy).a*2.-1.; u=impUV(q.m,e,i.p,F[k],h*.8); } let t=textureSampleGrad(tA,smp,u.xy,dx,dy); if(t.a*u.z<.42){discard;} if(f.k.w>4.5){return vec4f(1.);} let o2=textureSampleGrad(tO,smp,u.xy,dx,dy); if(f.k.w>1.5&&f.k.w<2.5){return vec4f(t.rgb*vec3f(.98,.99,.86),1.);} return shade(t.rgb*vec3f(.98,.99,.86),impNormal(F[k],textureSampleGrad(tN,smp,u.xy,dx,dy).xy),o2.r,max(o2.g,.5),max(o2.b,.3),true,i.p+q.pos.xyz,1.); } }
  for(var k=0;k<3;k++){ let u0=impUV(q.m,e,i.p,F[k],0.); let dx=dpdx(u0.xy); let dy=dpdy(u0.xy); let h=textureSampleGrad(tO,smp,u0.xy,dx,dy).a*2.-1.; let u=impUV(q.m,e,i.p,F[k],h*.8); let t=textureSampleGrad(tA,smp,u.xy,dx,dy); let w=W[k]*t.a*u.z; A+=w; alb+=t.rgb*w; n+=impNormal(F[k],textureSampleGrad(tN,smp,u.xy,dx,dy).xy)*w; o+=textureSampleGrad(tO,smp,u.xy,dx,dy)*w; }
  let al=clamp((A-.42)/max(fwidth(A),1e-4)+.5,0.,1.); if(al<=.004){discard;} alb/=A; o/=A; if(f.k.w>4.5){return vec4f(1.,1.,1.,al);} if(f.k.w>1.5&&f.k.w<2.5){return vec4f(alb*vec3f(.98,.99,.86),al);} return shade(alb*vec3f(.98,.99,.86),normalize(n+vec3f(0.,1e-4,0.)),o.r,max(o.g,.5),max(o.b,.3),true,i.p+q.pos.xyz,al); }
'''
class PV(Preview):
    def __init__(s):
        super().__init__(); d=device(); m=shader(gpu.SCENE.replace('@group(1) @binding(0) var<uniform> kk:K;','').replace('kk.w.xyz+kk.r.xyz*i.q.x+kk.u.xyz*i.q.y','vec3f(0,1,0)')+IMP+FS); s.g3=d.create_bind_group_layout(entries=[{'binding':0,'visibility':3,'buffer':{'type':'uniform'}}])
        s.pi=d.create_render_pipeline(layout=d.create_pipeline_layout(bind_group_layouts=[s.g0,s.g1,s.g3]),vertex={'module':m,'entry_point':'vi'},primitive={'topology':'triangle-strip'},depth_stencil={'format':'depth32float','depth_write_enabled':True,'depth_compare':'less'},multisample={'count':4,'alpha_to_coverage_enabled':True},fragment={'module':m,'entry_point':'fi','targets':[{'format':'rgba16float'}]}); s.imps=[]
    def imp(s,id,name,pos):
        t=load_gtex(os.path.join(ROOT,'public/tex/veg',id+'_imp.gtex')); v=t['meta']['imp']['variants'][name]; u=buf(np.array([*v['centre'],v['halfW'],v['halfH'],v['depthRange'],*v['org'],*v['cell'],*v['gutter'],*pos,1],np.float32),BU.UNIFORM); s.imps.append((s._mat({'baseColor':[1,1,1,1],'alphaMode':'mask','shading':'foliage'},t),device().create_bind_group(layout=s.g3,entries=[{'binding':0,'resource':{'buffer':u,'offset':0,'size':64}}])))
    def extra(s,r):
        r.set_pipeline(s.pi)
        for m,b in s.imps: r.set_bind_group(1,m); r.set_bind_group(2,b); r.draw(4)
def main():
    p=argparse.ArgumentParser(); p.add_argument('out'); p.add_argument('ids',nargs='+'); p.add_argument('--px',type=int,default=230); p.add_argument('--dist',type=float,default=260); a=p.parse_args(); pv=PV(); rows=[]
    for s in a.ids:
        id,_,v=s.partition(':'); names=pv.load(os.path.join(ROOT,'public/models/veg',id+'.gmdl')); nm=f'{id}_v{v or 0}'; b=pv.models[nm][0]['bounds']; H=b['max'][1]; R=max(H,b['max'][0]-b['min'][0],b['max'][2]-b['min'][2])*1.08; row=[[],[],[]]; st=[]
        for el,az in((2,20),(18,75),(40,130),(65,200),(88,300)):
            e=math.radians(el); q=math.radians(az); D=np.array([math.sin(q)*math.cos(e),math.sin(e),math.cos(q)*math.cos(e)]); at=np.array([0,H/2,0]); eye=at+D*a.dist; fov=math.degrees(2*math.atan(R/2/a.dist)); im=[]; al=[]
            for k in range(3):
                pv.clear(); pv.imps=[]; 
                if k==1: pv.imp(id,nm,(0,0,0))
                else: pv.add(nm,0 if k==0 else 3)
                for mode,L in((0,im),(2,al)): L.append(pv.render(eye,at,(a.px,a.px),fov=fov,ss=2,mode=mode,extent=R,centre=at,fog=0,sun=(.55,.7,.45)).astype(np.float32))
            bg=al[0][0,0]; M=[np.abs(x-bg).sum(-1)>24 for x in al]; iou=(M[0]&M[1]).sum()/(M[0]|M[1]).sum(); iou3=(M[0]&M[2]).sum()/(M[0]|M[2]).sum(); c=[im[k][M[k]].mean(0) for k in range(3)]; st.append(f'el{el}: IoU {iou:.2f}/{iou3:.2f} cover {M[1].sum()/M[0].sum():.2f}/{M[2].sum()/M[0].sum():.2f} rgb {c[0].astype(int)} {c[1].astype(int)} {c[2].astype(int)}')
            for k in range(3): row[k].append(im[k])
        rows+= [np.concatenate(r,1) for r in row]; print(nm,'(LOD0 | octahedral | billboard cloud)',*st,sep='\n  ')
    save(np.concatenate(rows,0).astype(np.uint8),a.out)
if __name__=='__main__': main()
