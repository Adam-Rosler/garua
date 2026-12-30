"""GL (EGL) helpers used by build.py: which materials show back faces, and per-vertex ambient occlusion from many depth maps."""
import numpy as np, moderngl, math, functools
from glview import gl
VS='#version 330\nin vec3 p; in float m; uniform mat4 VP; flat out float M; void main(){ M=m; gl_Position=VP*vec4(p,1); }'
FS='#version 330\nflat in float M; out vec4 O; void main(){ O=vec4(M/255.,gl_FrontFacing?0.:1.,1.,1.); }'
VD='#version 330\nin vec3 p; uniform mat4 VP; void main(){ gl_Position=VP*vec4(p,1); }'
FD='#version 330\nout vec4 O; void main(){ O=vec4(gl_FragCoord.z); }'
@functools.lru_cache(1)
def ctx():
    c=gl(); N=384; M=768; t=c.texture((N,N),4); fb=c.framebuffer([t],c.depth_renderbuffer((N,N))); d=c.texture((M,M),1,dtype='f4'); fd=c.framebuffer([d],c.depth_renderbuffer((M,M))); return c,c.program(vertex_shader=VS,fragment_shader=FS),fb,c.program(vertex_shader=VD,fragment_shader=FD),fd,N,M
def _vp(d,c,r):
    d=np.array(d,float); d/=np.linalg.norm(d); up=np.array([0,1.,0]) if abs(d[1])<.95 else np.array([1.,0,0]); s=np.cross(up,d); s/=np.linalg.norm(s); u=np.cross(d,s); V=np.eye(4); V[0,:3],V[1,:3],V[2,:3]=s,u,d; V[:3,3]=-V[:3,:3]@c; P=np.diag([1/r,1/r,-1/(2*r),1.]); return P@V   # camera looks along -d
def fib(n):
    i=np.arange(n)+.5; y=1-2*i/n; r=np.sqrt(1-y*y); a=math.pi*(1+5**.5)*i; return np.stack([r*np.cos(a),y,r*np.sin(a)],1)
def backfaces(pos,idx,mat,nm,front=False,below=True):
    """-> (front px, back px) per material index over 40 view directions"""
    c,p,fb,_,_,N,_=ctx(); a=np.concatenate([pos[idx].reshape(-1,3),np.repeat(mat,3)[:,None]],1).astype('f4'); b=c.buffer(a.tobytes()); v=c.vertex_array(p,[(b,'3f 1f','p','m')]); lo,hi=pos.min(0),pos.max(0); ce=(lo+hi)/2; r=np.linalg.norm(hi-lo)/2*1.01+1e-6; F=np.zeros((nm,2))
    c.enable(moderngl.DEPTH_TEST); c.disable(moderngl.CULL_FACE); fb.use()
    for d in fib(40):
        if front and d[2]<.05: continue
        if not below and d[1]<-.12: continue
        fb.clear(0,0,0,0); p['VP'].write(_vp(d,ce,r).T.astype('f4').tobytes()); v.render(); im=np.frombuffer(fb.color_attachments[0].read(),np.uint8).reshape(N,N,4); k=im[...,2]>0; m=im[...,0][k]; f=im[...,1][k]>127
        F[:,0]+=np.bincount(m[~f],minlength=nm)[:nm]; F[:,1]+=np.bincount(m[f],minlength=nm)[:nm]
    v.release(); b.release(); return F
def vertex_ao(pos,nrm,opos,oidx,floor=None,two=None,n=160,wall=False):
    """cosine weighted visibility of vertices (pos,nrm) against occluder mesh; floor=y of a ground plane or None; two = bool per vertex: leaf (both sides count)"""
    c,_,_,p,fd,_,M=ctx(); lo,hi=opos.min(0),opos.max(0)
    ce=(lo+hi)/2; r=np.linalg.norm(hi-lo)/2*1.02+1e-6; b=c.buffer(opos.astype('f4').tobytes()); ib=c.buffer(oidx.astype('u4').tobytes()); v=c.vertex_array(p,[(b,'3f','p')],ib); W=np.zeros(len(pos)); A=np.zeros(len(pos)); c.enable(moderngl.DEPTH_TEST); c.disable(moderngl.CULL_FACE); fd.use(); eps=r*.006+.0006; P1=np.c_[pos+nrm*eps*.6,np.ones(len(pos))]
    for d in fib(n):
        w=nrm@d; w=np.where(two,np.abs(w)*.5+.25*np.maximum(w,0)+.15,np.maximum(w,0)) if two is not None else np.maximum(w,0)
        if d[1]<0 and floor is not None: W+=w; A+=w*.22; continue     # light bounced by the ground
        if wall and d[2]<0: W+=w; A+=w*.35; continue
        VP=_vp(d,ce,r); fd.clear(1,1,1,1,depth=1.); p['VP'].write(VP.T.astype('f4').tobytes()); v.render(); z=np.frombuffer(fd.color_attachments[0].read(),np.float32).reshape(M,M); q=P1@VP.T; x=np.clip(((q[:,0]*.5+.5)*M).astype(int),0,M-1); y=np.clip(((q[:,1]*.5+.5)*M).astype(int),0,M-1); Z=q[:,2]*.5+.5; vis=Z<=z[y,x]+eps/(2*r)*1.2
        W+=w; A+=w*np.where(vis,1.,.12)
    v.release(); b.release(); ib.release(); return np.clip(A/np.maximum(W,1e-9),0,1)
