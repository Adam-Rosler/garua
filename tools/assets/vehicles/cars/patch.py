"""tiny exact-replace helper: patch.py file <<< python list of (old,new) pairs"""
import sys, ast
p = sys.argv[1]; s = open(p).read(); ok = 0
for a, b in ast.literal_eval(sys.stdin.read()):
    if s.count(a) < 1: print('MISSING:', a[:100])
    else: s = s.replace(a, b); ok += 1
open(p, 'w').write(s); print(p, ok, 'replaced')
