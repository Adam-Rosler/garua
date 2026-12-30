"""Rebuild all vegetation.  python build.py [--only id,id] [--from fetch|bark|bake|mips|grade|models|lodfit|far|imp|seen|manifest|check] [-j 3]
fetch (CC0 sources, cached) -> bark/pots -> bake (leaf atlases) -> mips (opacity of the small mips) -> grade (dust, measured colours) -> per species: models (3 LODs) -> lodfit (LOD1/2 matched to LOD0) -> far (LOD3 billboard cloud) -> imp (octahedral pictures)
-> seen (colour from the air) -> manifest, credits, format document -> check.  A species is one chain, the chains run in parallel; GPU steps are repeated when the shared GPU has no memory left."""
import os, sys, time, argparse, subprocess, concurrent.futures as cf
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); import facts
PY=sys.executable; ENV={**os.environ,'OMP_NUM_THREADS':'2','NUMBA_NUM_THREADS':'2','OPENBLAS_NUM_THREADS':'2'}; STEPS=['fetch','bark','bake','mips','grade','models','lodfit','far','imp','seen','manifest','check']
NOFIT={'potted_a','potted_b','potted_c','potted_d','fallen_leaves','grass_blade_patch'}; NOISE=('WARN:','UserWarning','fun(*args','ClusterError','kmeans')
CHAIN=[('models','species.py',lambda i:True),('lodfit','lodfit.py',lambda i:i not in NOFIT),('far','far.py',lambda i:i in facts.IMP),('imp','impostor.py',lambda i:i in facts.IMP)]
def run(*a,tries=1):
    for k in range(tries):
        t=time.time(); r=subprocess.run([PY,os.path.join(HERE,a[0]),*a[1:]],env=ENV,capture_output=True,text=True); o='\n'.join(l for l in (r.stdout+r.stderr).splitlines() if not any(n in l for n in NOISE)); print(o.strip()[-4000:],f'\n[{" ".join(a[:3])} exit {r.returncode} {time.time()-t:.0f} s]',flush=True)
        if not r.returncode: return 0
        if k<tries-1: time.sleep(20+20*k)
    return r.returncode
def main():
    p=argparse.ArgumentParser(); p.add_argument('--only'); p.add_argument('--from',dest='frm',default='bark'); p.add_argument('-j',type=int,default=3); a=p.parse_args(); go=STEPS[STEPS.index(a.frm):]; ids=a.only.split(',') if a.only else sorted(facts.FACTS,key=lambda i:i not in facts.IMP); bad=0
    import atlases, atlases_small; at=[i for i in atlases.ATLAS if not a.only or i in ids or (i=='potted' and any(q.startswith('potted') for q in ids))]
    def chain(i):
        for s,f,ok in CHAIN:
            if s in go and ok(i) and run(f,i,tries=5): print('FAILED',i,s,flush=True); return 1
        return 0
    if 'fetch' in go: bad|=run('fetch.py')
    if 'bark' in go and not a.only: bad|=run('bark.py'); bad|=run('pots.py',tries=3)
    with cf.ThreadPoolExecutor(a.j) as ex:
        if 'bake' in go: bad|=max(ex.map(lambda i:run('bake.py',i,tries=5),at),default=0)
        if 'mips' in go: bad|=max(ex.map(lambda i:run('leafmips.py',i,tries=5),at),default=0)
        if 'grade' in go: bad|=max(ex.map(lambda i:run('grade.py',i),at),default=0)
        if 'imp' in go: bad|=max(ex.map(chain,ids),default=0)
    if 'seen' in go: bad|=run('seen.py',*(ids if a.only else []),tries=5)
    if 'manifest' in go: bad|=run('manifest.py'); bad|=run('credits.py'); bad|=run('doc.py')
    if 'check' in go: bad|=run('check.py')
    print('build','FAILED' if bad else 'complete',flush=True); return bad
if __name__=='__main__': sys.exit(main())
