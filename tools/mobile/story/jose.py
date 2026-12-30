"""What José wears in the phone atlas: strands for his hair, and a check that survives the small tile."""
import numpy as np
from PIL import Image, ImageFilter


def strands(w):
    """Brown bundles of single hairs, roots at the top. The ends part and stop at different heights."""
    rng = np.random.default_rng(1810)
    hi = w * 2
    x = np.arange(hi) / hi
    y = np.arange(hi)[:, None] / hi
    # Every hair drifts a little sideways and runs beside its neighbour.
    at = x[None] + .012 * np.sin(y * 7 + x[None] * 5) + .005 * np.sin(y * 17 + x[None] * 23)

    def noise(n, rows, seed):
        g = np.random.default_rng(seed).random((rows + 2, n + 3))
        u, v = np.clip(at, 0, 1) * n, np.broadcast_to(y * rows, at.shape)
        i, j = u.astype(int), v.astype(int)
        f, k = u - i, v - j
        return (g[j, i] * (1 - f) + g[j, i + 1] * f) * (1 - k) + (g[j + 1, i] * (1 - f) + g[j + 1, i + 1] * f) * k

    bundle, hair, fine = noise(13, 3, 1), noise(74, 6, 2), noise(210, 11, 3)
    lit = np.clip(.05 + .50 * bundle + .52 * hair + .34 * fine - .18, 0, 1.15)
    dark, mid, light = np.array([17, 10, 7.]), np.array([63, 43, 33.]), np.array([124, 92, 71.])
    t = lit[..., None]
    rgb = np.where(t < .5, dark + (mid - dark) * t * 2, mid + (light - mid) * (t * 2 - 1))
    # Darker at the parting, sun-worn towards the ends.
    rgb *= .22 + .78 * np.clip(y[..., None] / .055, 0, 1) ** .7 + .14 * np.clip((y[..., None] - .5) / .5, 0, 1)
    ends = .80 + .11 * bundle[-1] + .09 * hair[-1] + .05 * (rng.random(hi) - .5)
    alpha = np.where(y < ends[None], 255, 0)
    out = Image.fromarray(np.dstack((rgb.clip(0, 255), alpha)).astype(np.uint8))
    return out.resize((w, w), Image.Resampling.BOX)


def check(tile):
    """The window check of his suit is one texel wide here. Bring it out of the cloth without touching folds."""
    a = np.asarray(tile).astype(np.float32)
    soft = np.asarray(tile.convert('RGB').filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
    cloth = (np.abs(a[..., 3:] - 120) < 2)
    fine = a[..., :3] - soft
    # A light line gains more than a dark crease.
    a[..., :3] += cloth * np.where(fine > 0, fine * 2.6, fine * .5)
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))
