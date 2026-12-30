"""ctypes access to meshoptimizer's simplifiers (the PyPI binding lacks argtypes for two of them)"""
import ctypes as C, numpy as np
from meshoptimizer._loader import lib
_u=C.POINTER(C.c_uint); _f=C.POINTER(C.c_float); _b=C.POINTER(C.c_ubyte); z=C.c_size_t
_a=lib.meshopt_simplifyWithAttributes; _a.argtypes=[_u,_u,z,_f,z,z,_f,z,_f,z,_b,z,C.c_float,C.c_uint,_f]; _a.restype=z
_s=lib.meshopt_simplifySloppy
LOCK,SPARSE,ABS,PRUNE=1,2,4,8
def simp(F,P,attr,weights,target_tris,err,opts=0,lock=None):
    """returns (faces, relative error)"""
    i=np.ascontiguousarray(F,np.uint32).ravel(); p=np.ascontiguousarray(P,np.float32); a=np.ascontiguousarray(attr,np.float32); w=np.ascontiguousarray(weights,np.float32); d=np.zeros_like(i); e=C.c_float(0)
    lk=None if lock is None else np.ascontiguousarray(lock,np.uint8)
    n=_a(d.ctypes.data_as(_u),i.ctypes.data_as(_u),len(i),p.ctypes.data_as(_f),len(p),12,a.ctypes.data_as(_f),a.shape[1]*4,w.ctypes.data_as(_f),len(w),None if lk is None else lk.ctypes.data_as(_b),int(target_tris)*3,float(err),int(opts),C.byref(e))
    return d[:n].reshape(-1,3).astype(np.int64),float(e.value)
