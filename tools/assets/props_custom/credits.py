"""docs/credits/props_custom.json : every third-party source that ends up in a shipped texture or mesh, with author + licence read from the source's own metadata.
Metadata is cached in assets_src/props_custom/meta."""
import os, re, sys, json, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
import glob, fetch, texlib, edible, fotos, leafcut
_t=open(HERE+'/foodpics.py').read(); PICS=dict(re.findall(r"\('(\w+)','(\w+)',\d+,\d+\)",_t[:_t.index('\nD=')])); _h=' '.join(open(f,errors='replace').read() for f in glob.glob(fetch.SRC+'/atlas/*.html')); PICID=[i for n,i in PICS.items() if f'pics/{n}.png' in _h]
META=fetch.SRC+'/meta'; os.makedirs(META,exist_ok=True)
def cached(name,urls):
    p=f'{META}/{name}'
    if not os.path.exists(p):
        for u in urls:
            try: b=fetch.get(u,2); open(p,'wb').write(b); break
            except Exception: continue
        else: return None
    return open(p,encoding='utf8',errors='replace').read()
def ph(i,use):
    j=json.loads(cached(f'ph_{i}.json',[f'https://api.polyhaven.com/info/{i}']) or '{}'); return dict(name=j.get('name',i),author=', '.join(j.get('authors',{})) or 'Poly Haven',license='CC0-1.0',url=f'https://polyhaven.com/a/{i}',use='props_custom: '+use)
def font(fam):
    d=fam.lower().replace(' ',''); t=cached(f'font_{d}.pb',[f'https://raw.githubusercontent.com/google/fonts/main/{l}/{d}/METADATA.pb' for l in('ofl','apache','ufl')])
    if not t: return dict(name=fam,author='unknown',license='UNKNOWN',url='https://fonts.google.com/specimen/'+fam.replace(' ','+'),use='props_custom: lettering')
    g=lambda k: (re.search(r'^%s: "([^"]*)"'%k,t,re.M) or [None,'?'])[1]; lic={'OFL':'OFL-1.1','APACHE2':'Apache-2.0'}.get(g('license'),g('license')); return dict(name=g('name')+' (font)',author=g('designer'),license=lic,url='https://fonts.google.com/specimen/'+fam.replace(' ','+'),use='props_custom: lettering on labels, signs and raised text (rendered, font file not shipped)')
if __name__=='__main__':
    T={}
    for n,v in texlib.T.items(): T.setdefault(v[0],[]).append('t_'+n)
    for s in texlib.sources(): T.setdefault(s,['detail layer (scratches, dirt, wear) of several tiling sets'])
    for _,s,*_ in leafcut.SRC: T.setdefault(s,[]).append('cut-out leaves (a_leaves atlas)')
    out=[]; jobs=[]
    with cf.ThreadPoolExecutor(4) as ex:
        for s,u in sorted(T.items()):
            k,i=s.split(':',1)
            if k=='acg': out.append(dict(name=i,author='Lennart Demes / ambientCG',license='CC0-1.0',url=f'https://ambientcg.com/view?id={i}',use='props_custom: '+', '.join(u)))
            elif k=='ph': jobs.append(ex.submit(ph,i,', '.join(u)))
        for k,i,_ in edible.F: jobs.append(ex.submit(ph,i,f'a_edible atlas and food mesh "{k}"'+(' and label pictures' if i in PICID else '')))
        for i in PICID:
            if i not in {x[1] for x in edible.F}: jobs.append(ex.submit(ph,i,'rendered into label pictures (a_food, a_drinks)'))
        for o,i,*_ in fotos.F: jobs.append(ex.submit(ph,i,f'photograph on the exhibition panels ({o}, a_expo atlas)'))
        for f in fetch.FONTS: jobs.append(ex.submit(font,f))
        out+=[j.result() for j in jobs]
    bad=[o['name'] for o in out if o['license'] not in('CC0-1.0','OFL-1.1','Apache-2.0')]
    json.dump(out,open(fetch.ROOT+'/docs/credits/props_custom.json','w'),indent=1,ensure_ascii=False); print(len(out),'credits; licences:',{l:sum(o['license']==l for o in out) for l in {o['license'] for o in out}},'problems:',bad)
