"""doctables.py: refresh the generated tables of docs/formats/textures.md from the manifests, the env files and assets_src/textures/build/validation.json (run validate.py numbers first)."""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from txlib import *
from gbin import read_gbin
import re
P=f'{ROOT}/public/tex'; DOC=f'{ROOT}/docs/formats/textures.md'
f3=lambda v: ' '.join(f'{x:.2f}'.lstrip('0') if x<1 else f'{x:.1f}' for x in v)
def world():
    W=json.load(open(f'{P}/world/manifest.json')); o=[f'{len(W)} materials, {sum(x["bytes"] for x in W)/1e6:.0f} MB. T = tintable (Tm = with tint mask), S = stochastic, h = heightScale in mm.','','| id | name | m | avg albedo | rough | h | flags | what |','|---|---|---|---|---|---|---|---|']
    for x in W: o.append(f'| {x["id"]} | `{x["name"]}` | {x["metres"]:g} | {f3(x["avgAlbedo"])} | {x["avgRough"]:.2f} | {x["heightScale"]*1000:.3g} | {" ".join(k for k in (("Tm" if x["alpha"]=="tint" else "T") if x["tintable"] else "","S" if x["stochastic"] else "","opacity" if x["alpha"]=="opacity" else "") if k)} | {x["desc"]} |')
    return o
def decals():
    D=json.load(open(f'{P}/decals/manifest.json')); o=[f'{len(D)} decals, {sum(x["bytes"] for x in D)/1e6:.0f} MB.','','| id | name | kind | size m | blend | surface | tile / open / rotate | wA wN wR | what |','|---|---|---|---|---|---|---|---|---|']
    for x in D: o.append(f'| {x["id"]} | `{x["name"]}` | {x["kind"]} | {x["size"][0]:g} x {x["size"][1]:g} | {x["blend"]} | {x["surface"]} | {x["tile"] or "-"} / {x["open"] or "-"} / {x["rotate"]}{"" if x["mirror"] else ", no mirror"}{", tintable" if x["tintable"] else ""} | {x["wAlbedo"]:g} {x["wNormal"]:g} {x["wRough"]:g} | {x["desc"]} |')
    return o
def env():
    o=['| file | format | size | mips | channels |','|---|---|---|---|---|']
    for f in sorted(os.listdir(f'{P}/env')):
        m,A=read_gbin(f'{P}/env/{f}')
        if m['kind']!='raw': o.append(f'| `{f}` | arrays dir f32 x3, mag f32, rgba u8 x4 | {m["count"]} stars | - | see below |'); continue
        ex=', '.join(f'{k} {m[k]}' for k in('metres','fps','seconds','maxValue','heightScale','varianceScale') if k in m); o.append(f'| `{f}` | {m["format"]} {m["dimension"]} | {m["width"]} x {m["height"]}{" x "+str(m["layers"]) if m["layers"]>1 else ""} | {m["mips"]} | {m["channels"].replace("|","/")}{" ("+ex+")" if ex else ""} |')
    return o
def hist():
    R=json.load(open(f'{BUILD}/validation.json'))['world']; H=['<.02','<.04','<.08','<.16','<.32','<.48','<.64','<.80','>.80']; o=['| material | mean | p1 | p50 | p99 | rough | slope | '+' | '.join(H)+' |','|'+'---|'*(7+len(H))]
    for r in R: o.append(f'| {r["name"]} | {float(lum(np.array(r["avg"],F)[None])[0]):.3f} | {r["Y"][0]:.3f} | {r["Y"][2]:.3f} | {r["Y"][4]:.3f} | {r["rough"]:.2f} | {r["slope"]:.2f} | '+' | '.join(f'{100*v:.0f}' if v>=.005 else '' for v in r['hist'])+' |')
    return o
if __name__=='__main__':
    s=open(DOC).read()
    for k,f in dict(world=world,decals=decals,env=env,hist=hist).items():
        a,b=f'<!-- auto:{k} -->',f'<!-- /auto:{k} -->'; assert s.count(a)==1 and s.count(b)==1,k; i,j=s.index(a)+len(a),s.index(b); s=s[:i]+'\n'+'\n'.join(f())+'\n'+s[j:]
    open(DOC,'w').write(s); print(DOC,len(s))
