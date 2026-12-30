"""Rewrite existing .gtex files so that small mips come first (see gtex.save_map). Idempotent, atomic. python mipfirst.py public/tex [-n]"""
import sys,os,glob,concurrent.futures as cf; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from gbin import read_gbin,write_gbin
def one(f):
    try: meta,arr=read_gbin(f)
    except Exception as e: return f'BAD {f}: {e}'
    s=sorted(arr.items(),key=lambda e:e[1].size)
    if [k for k,_ in s]==list(arr): return None
    if '-n' in sys.argv: return 'would rewrite '+f
    t=f+'.tmp%d'%os.getpid(); write_gbin(t,meta,dict(s)); os.replace(t,f); return 'rewrote '+f
if __name__=='__main__':
    F=sorted(glob.glob(os.path.join(sys.argv[1],'**/*.gtex'),recursive=True))
    with cf.ProcessPoolExecutor(8) as ex: R=[r for r in ex.map(one,F,chunksize=8) if r]
    bad=[r for r in R if r[:3]=='BAD']; print(len(F),'files',len(R)-len(bad),'changed',len(bad),'bad'); print('\n'.join(bad[:20]))
