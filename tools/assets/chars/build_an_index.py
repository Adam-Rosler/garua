#!/usr/bin/env python
"""assets_src/chars/build/animals.json (→ manifest.json `animals`) from the SHIPPED animal models, textures and clips."""
import os, sys, json, glob, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'../../..')); sys.path[:0]=[HERE,os.path.join(ROOT,'tools/common')]; from gbin import read_gbin; PUB=os.path.join(ROOT,'public')
# name: species, mass kg, spawn weight, scale range, {coat: (weight, eye texture, label)}
INFO=dict(
 cat=dict(species='cat',mass=4.2,weight=1.,scale=[.92,1.1],label='gato',coats=dict(gris_atigrado=(3,'verde'),negro=(2.2,'amarillo'),naranja=(2.2,'ambar'),carey=(1.2,'ambar'),blanco=(1.,'azul'),calico=(1.2,'verde'),pardo_blanco=(2.,'amarillo'),milka=(0,'verde'))),
 kitten=dict(species='cat',mass=1.1,weight=.18,scale=[.85,1.2],label='gatito',young=True,coats=dict(gris_atigrado=(3,'verde'),negro=(2,'amarillo'),naranja=(2,'ambar'),milka=(0,'verde'))),
 dog_beagle=dict(species='dog',mass=12,weight=.8,scale=[.94,1.06],label='beagle',leashed=.9,coats=dict(tricolor=(1,))),
 dog_shepherd=dict(species='dog',mass=32,weight=.6,scale=[.95,1.04],label='pastor alemán',leashed=.85,coats=dict(pastor=(1,))),
 dog_mestizo=dict(species='dog',mass=17,weight=2.2,scale=[.86,1.08],label='mestizo',leashed=.35,coats=dict(negro=(1.3,),caramelo=(1.6,),atigrado=(.9,))),
 dog_viringo=dict(species='dog',mass=13,weight=.7,scale=[.88,1.1],label='perro peruano sin pelo',leashed=.8,coats=dict(viringo=(1,))),
 dog_terrier=dict(species='dog',mass=6,weight=1.5,scale=[.92,1.08],label='perrito blanco',leashed=.95,coats=dict(blanco=(1.4,),crema=(.8,))),
 pigeon=dict(species='pigeon',mass=.34,weight=1.,scale=[.94,1.06],label='paloma',flock=[3,30],coats=dict(azul=(3,),oscura=(2,),blanca=(.5,),rojiza=(.8,))),
 sparrow=dict(species='sparrow',mass=.027,weight=1.,scale=[.95,1.05],label='gorrión',flock=[1,8],coats=dict(macho=(1,),hembra=(1.2,))),
 gull=dict(species='gull',mass=.75,weight=1.,scale=[.95,1.05],label='gaviota',flock=[2,40],coats=dict(peruana=(2,),dominicana=(1.6,),juvenil=(1,))),
 vulture=dict(species='vulture',mass=2.0,weight=1.,scale=[.96,1.05],label='gallinazo',flock=[1,12],coats=dict(negro=(1,))),
 pelican=dict(species='pelican',mass=5.8,weight=1.,scale=[.96,1.04],label='pelícano peruano',flock=[3,14],coats=dict(adulto=(2,),juvenil=(1,))),
)
def bird_size(n,bb):
    """folded, standing bird: width, height, length"""
    import an_birds; s=an_birds.SPECS[n]; c,q=np.cos(np.radians(s['stand']*.8)),np.sin(np.radians(s['stand']*.8)); return [round(float(v),3) for v in(max(r[2] for r in s['body'])*2.6,s['eye'][1]*1.07+q*.05*s['eye'][1],(bb[1][2]-bb[0][2])*c)]
def main():
    A=os.path.join(PUB,'anim/animals.gbin'); clips={}
    if os.path.exists(A):
        for c in read_gbin(A)[0]['clips']: clips.setdefault(c['skeleton'],[]).append(c)
    O=[]
    for n,i in INFO.items():
        g=os.path.join(PUB,f'chars/animals/{n}.gmdl')
        if not os.path.exists(g): print('missing',n); continue
        m,a=read_gbin(g); M=m['models'][0]; mt=M['meta']; mats=[x['name'] for x in m['materials']]; C=[]; pre='cat' if n=='kitten' else n
        for c,v in i['coats'].items():
            t={mats[0]:f'tex/chars/animals/{pre}_{c}.gtex'}
            if 'eye' in mats and len(v)>1: t['eye']=f'tex/chars/animals/cat_eye_{v[1]}.gtex'
            for k in mats[1:]:
                if k not in t: t[k]=next((x.get('tex') for x in m['materials'] if x['name']==k),None)
            ok=[x for x in t.values() if x and not os.path.exists(os.path.join(PUB,x))]
            if ok: print('  no texture',ok); continue
            C.append(dict(name=c,weight=v[0],textures=t))
        cl=clips.get(mt.get('anim',n),[]); P=a['pos'].reshape(-1,3); bb=[P.min(0),P.max(0)]
        O.append(dict(name=n,species=i['species'],label=i['label'],rig=mt['rig'],model=f'chars/animals/{n}.gmdl',anim=mt.get('anim',n),mass=i['mass'],weight=i['weight'],scale=i['scale'],shoulderHeight=mt.get('shoulderHeight'),size=bird_size(n,bb) if mt['rig']=='bird' else [round(float(x),3) for x in bb[1]-bb[0]],tris=[l['tris'] for l in M['lods']],materials=mats,coats=C,fur=mt.get('fur'),speeds={c['action']:c['speed'] for c in cl if c['speed']>0},actions=[c['action'] for c in cl],**{k:i[k] for k in('young','leashed','flock') if k in i}))
    json.dump(O,open(os.path.join(ROOT,'assets_src/chars/build/animals.json'),'w'),ensure_ascii=False); print(len(O),'animals',sum(len(x['coats']) for x in O),'coats')
if __name__=='__main__': main()
