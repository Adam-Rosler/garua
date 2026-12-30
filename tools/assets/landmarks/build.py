"""python build.py [id ...]   build landmarks (all when empty) and refresh public/data/landmarks.json"""
import sys,os,importlib,subprocess
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
if __name__=='__main__':
    import sites,assemble
    for i in (sys.argv[1:] or [x for x in sites.ORDER if os.path.exists(f'{HERE}/lm_{x}.py')]):
        r=subprocess.run([sys.executable,f'{HERE}/lm_{i}.py']); 
        if r.returncode: print('FAILED',i)
    assemble.main()
