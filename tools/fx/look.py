"""contact sheet helper"""
import numpy as np, cv2
def sheet(imgs, cols, path, scale=1.0, label=True):
    h, w = imgs[0].shape[:2]; rows = -(-len(imgs) // cols); o = np.zeros((rows * h, cols * w, 3), np.uint8)
    for i, m in enumerate(imgs): u = (np.clip(m, 0, 1) * 255 + .5).astype(np.uint8); r, c = divmod(i, cols); o[r * h:r * h + h, c * w:c * w + w] = u
    if scale != 1: o = cv2.resize(o, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    cv2.imwrite(path, o[..., ::-1])
