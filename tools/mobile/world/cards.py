"""Orthographic raster of a plant LOD. Used only for hand-sized garden plants in
the distance, where full leaf geometry would be subpixel."""
from PIL import Image
import numpy as np


def cards(atlas,origin,models,pos,normals,colors,uvs,indices,layers):
    tex=np.asarray(atlas)
    nv,ni=sum(map(len,pos)),sum(map(len,indices))
    P,N,C,U,I=np.vstack(pos),np.vstack(normals),np.vstack(colors),np.vstack(uvs),np.concatenate(indices)
    surface=np.concatenate(layers)
    plants=[k for k,v in models.items() if v[4] and v[6]<3 and not k.endswith('+')]
    assert len(plants)<=16
    for j,k in enumerate(plants):
        v0,n,i0,m,_,r,h=models[k]
        xyz=P[v0:v0+n]
        width=max(abs(xyz[:,0].min()),xyz[:,0].max())
        px=32+30*xyz[:,0]/width
        py=62-60*xyz[:,1]/h
        points=np.stack((px,py,xyz[:,2]),axis=1)
        image=np.zeros((64,64,4),dtype='u1')
        depth=np.full((64,64),-1.e9)
        for tri in I[i0:i0+m].reshape(-1,3):
            pts=points[tri]
            x0,y0=pts[:,:2].min(0).clip(0,63).astype(int)
            x1,y1=pts[:,:2].max(0).clip(0,63).astype(int)
            b=pts[1]-pts[0];c=pts[2]-pts[0];det=b[0]*c[1]-b[1]*c[0]
            if abs(det)<1.e-5:continue
            iy,ix=np.mgrid[y0:y1+1,x0:x1+1]
            x=ix+.5-pts[0,0];y=iy+.5-pts[0,1]
            u=(x*c[1]-y*c[0])/det;v=(b[0]*y-b[1]*x)/det
            hit=(u>=0)&(v>=0)&(u+v<=1)
            if not hit.any():continue
            u,v=u[hit],v[hit];ix,iy=ix[hit],iy[hit]
            w=np.stack((1-u-v,u,v),axis=1)
            uv=(w@U[tri+v0]*2048).clip(0,2047).astype(int)
            rgba=tex[uv[:,1],uv[:,0]]
            if surface[v0+tri[0]] not in (0,103): rgba[:]=255
            z=w@pts[:,2]
            ok=(rgba[:,3]>90)&(z>depth[iy,ix])
            depth[iy[ok],ix[ok]]=z[ok]
            shade=.76+.24*(1-iy[:,None]/64)
            image[iy[ok],ix[ok],:3]=(rgba[:,:3]*(w@C[tri+v0])*shade).clip(0,255)[ok]
            image[iy[ok],ix[ok],3]=255
        x0=origin[0]+j%4*64;y0=origin[1]+(j//4)*64
        atlas.paste(Image.fromarray(image),(x0,y0))
        u0,u1=(x0+1)/2048,(x0+63)/2048;v0,v1=(y0+1)/2048,(y0+63)/2048
        pos.append(np.asarray([[-width,0,0],[width,0,0],[width,h,0],[-width,h,0],
                               [0,0,-width],[0,0,width],[0,h,width],[0,h,-width]]))
        normals.append(np.tile([0,127,0],(8,1)));colors.append(np.ones((8,3)))
        layers.append(np.full(8,103,dtype='u1'))
        uvs.append(np.asarray([[u0,v1],[u1,v1],[u1,v0],[u0,v0]]*2))
        indices.append(np.array([0,1,2,0,2,3,4,5,6,4,6,7]))
        models[k+'-']=[nv,8,ni,12,1,r,h]
        nv+=8;ni+=12
