import os   # shared machine: a few threads are faster than 32 contended ones
for k in('NUMBA_NUM_THREADS','OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS'): os.environ.setdefault(k,'6')
os.environ.setdefault('FONTCONFIG_FILE','/dev/null')
