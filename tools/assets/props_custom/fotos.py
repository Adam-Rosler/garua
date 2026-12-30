"""Photographs for the outdoor exhibition panels: perspective crops of CC0 Poly Haven HDRIs -> assets_src/props_custom/pics/foto_*.png ; also a table top for the still life and the preview skies.
usage: fotos.py [--scout]   (--scout writes a strip of views of every HDRI to pics/_scout.jpg)"""
import os, sys, json, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); import fetch
H=fetch.SRC+'/hdri'; PICS=fetch.SRC+'/pics'
SKIES=['dikhololo_night','kloofendal_48d_partly_cloudy_puresky','kloofendal_overcast_puresky','photo_studio_loft_hall']      # environments used by render.py
F=[('foto_orilla','ivy_beach_sunrise',52,-1,60),('foto_acantilado','fransmanshoek_hill',250,-4,64)]      # out, hdri, yaw, pitch, horizontal field of view (deg)
def hdri(i,res='1k'):
    p=f'{H}/{i}_{res}.hdr'; os.makedirs(H,exist_ok=True)
    if not os.path.exists(p): open(p,'wb').write(fetch.get(json.loads(fetch.get(f'https://api.polyhaven.com/files/{i}'))['hdri'][res]['hdr']['url']))
    return p
def view(img,yaw,pitch,fov,w,h):
    f=w/2/np.tan(np.radians(fov/2)); x,y=np.meshgrid(np.arange(w)-w/2+.5,np.arange(h)-h/2+.5); d=np.stack([x,-y,np.full_like(x,f)],-1); d/=np.linalg.norm(d,axis=-1,keepdims=True)
    p,q=np.radians(pitch),np.radians(yaw); Y=d[...,1]*np.cos(p)+d[...,2]*np.sin(p); Z=-d[...,1]*np.sin(p)+d[...,2]*np.cos(p); X=d[...,0]*np.cos(q)+Z*np.sin(q); Z=-d[...,0]*np.sin(q)+Z*np.cos(q)
    H_,W_=img.shape[:2]; return cv2.remap(img,((np.arctan2(X,Z)/(2*np.pi)+.5)*W_-.5).astype(np.float32),((.5-np.arcsin(np.clip(Y,-1,1))/np.pi)*H_-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def tone(l,key=.32):
    l=np.maximum(l,0); e=key/np.exp(np.log(l.mean(-1)+1e-4).mean()); x=l*e; x=x*(1+x/9)/(1+x); g=x.mean(-1,keepdims=True); x=np.clip(g+(x-g)*1.18,0,1); return (np.where(x<=.0031308,12.92*x,1.055*x**(1/2.4)-.055)*255+.5).astype(np.uint8)
if __name__=='__main__':
    os.makedirs(PICS,exist_ok=True); [hdri(s) for s in SKIES]
    if '--scout' in sys.argv:
        R=[]
        for _,i,*_r in F: m=cv2.imread(hdri(i,'2k'),cv2.IMREAD_UNCHANGED); R.append(np.hstack([tone(view(m,a,-3,60,300,200)) for a in range(0,360,45)]))
        cv2.imwrite(PICS+'/_scout.jpg',np.vstack(R)); sys.exit()
    for o,i,yaw,pit,fov in F: m=cv2.imread(hdri(i,'2k'),cv2.IMREAD_UNCHANGED); cv2.imwrite(f'{PICS}/{o}.png',cv2.resize(tone(view(m,yaw,pit,fov,1520,1056)),(1012,703),interpolation=cv2.INTER_AREA))
    t=cv2.imread(fetch.ph('rough_wood')['albedo']).astype(np.float32); t=np.rot90(t) if t.shape[0]==t.shape[1] else t; h,w=t.shape[:2]      # table seen at a low angle
    M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),np.float32([[90,0],[922,0],[1200,250],[-188,250]])); t=cv2.warpPerspective(t.copy(),M,(1012,250),flags=cv2.INTER_AREA,borderMode=cv2.BORDER_REFLECT); t*=np.linspace(.42,.9,250)[:,None,None]; cv2.imwrite(PICS+'/mesa.png',np.clip(t*1.2,0,255).astype(np.uint8))
