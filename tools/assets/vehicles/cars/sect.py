import sys, importlib, numpy as np
from kernel import *
M = importlib.import_module(sys.argv[1]); B, o = M.body(); z = float(sys.argv[2]); y = np.arange(.16, .56, .02)
P = B.cS.lift(np.stack([0 * y + z, y], 1)); print('bot', float(val(B.bot, np.array(z)))); print(np.round(np.stack([y, P[:, 0]], 1), 3).tolist())
