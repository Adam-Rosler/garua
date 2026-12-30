"""build_all.py [--jobs 3] [--skip-tex] [scripts ...] - rebuilds everything that this folder ships, then checks it and rewrites the documents.
Order: shared texture sets -> every v_*.py (each one writes .gmdl, .json and the painted skins of its vehicles) -> validate.py -> build_docs.py.  Logs: $HV_LOG (default: a new folder in the system temp directory)"""
import sys, os, subprocess, time, glob, argparse, tempfile
H=os.path.dirname(os.path.abspath(__file__)); p=argparse.ArgumentParser(); p.add_argument('--jobs',type=int,default=3); p.add_argument('--skip-tex',action='store_true'); p.add_argument('scripts',nargs='*'); a=p.parse_args(); LOG=os.environ.get('HV_LOG') or tempfile.mkdtemp(prefix='hv_build_'); os.makedirs(LOG,exist_ok=True)
VAN=['ambulance','police_van','delivery_van']; TRK=['truck_carguero','garbage_truck']
todo=[(os.path.basename(f),) for f in (a.scripts or sorted(glob.glob(H+'/v_*.py'))) if os.path.basename(f) not in('v_vans.py','v_trucks.py')]
for s,ids in(('v_vans.py',VAN),('v_trucks.py',TRK)): todo+= [(s,i) for i in ids] if not a.scripts or s in a.scripts else []
def run(cmd,log): return subprocess.Popen([H+'/run.sh',*cmd],stdout=open(log,'w'),stderr=subprocess.STDOUT)
if not a.skip_tex and run(['tex.py'],LOG+'/tex.log').wait(): sys.exit('tex.py failed, see '+LOG+'/tex.log')
act,bad={},[]
while todo or act:
    while todo and len(act)<a.jobs: c=todo.pop(0); act[c]=(run(c,f"{LOG}/{'_'.join(c)}.log"),time.time()); print('start',*c,flush=True)
    time.sleep(1)
    for c,(q,t) in list(act.items()):
        if q.poll() is not None: del act[c]; print('done ' if q.returncode==0 else 'FAILED',*c,f'{time.time()-t:.0f} s',flush=True); bad+= [c] if q.returncode else []
for s in('validate.py','build_docs.py'): r=run([s],f'{LOG}/{s}.log').wait(); print(s,'ok' if r==0 else 'FAILED',flush=True); bad+= [(s,)] if r else []
print('logs in',LOG); sys.exit(1 if bad else 0)
