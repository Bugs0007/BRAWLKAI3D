"""The anatomy under the four finished heroes: a MakeHuman body (CC0, public/bodies, made by tools/export-bodies.py)
fitted to the hero's own skeleton. Every bone segment is turned, stretched and thickened to the hero's sizes and the
results are blended with MakeHuman's own weights, so muscles, collar bones, calves and feet keep their real shapes.

Fit gives the skin (triangles with weights) and `radial` maps: the distance from an axis to the skin, so that clothes,
wraps and painted marks can lie on the real surface.
"""
import json
from pathlib import Path
import numpy as np

BODIES = Path(__file__).resolve().parent.parent / 'public' / 'bodies'
CHILD = {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head'}
for _s in 'lr':
    CHILD.update({f'clavicle_{_s}': f'upperarm_{_s}', f'upperarm_{_s}': f'lowerarm_{_s}', f'lowerarm_{_s}': f'hand_{_s}',
                  f'thigh_{_s}': f'calf_{_s}', f'calf_{_s}': f'foot_{_s}', f'foot_{_s}': f'ball_{_s}'})


def _unit(v):
    return v / max(np.linalg.norm(v), 1e-9)


def _turn(a, b):
    """The smallest rotation from direction a to direction b."""
    a, b = _unit(a), _unit(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


class Fit:
    def __init__(self, name, target, thick, waist=None):
        """target(bone) -> joint of the hero. thick: bone -> scale across the bone, a number or (side, depth)."""
        man = json.loads((BODIES / 'bodies.json').read_text())
        m = man['bodies'][name]
        raw = (BODIES / f'{name}.bin').read_bytes()
        n, ni = m['verts'], m['indices']
        P = np.frombuffer(raw, '<f4', n * 3).reshape(-1, 3).astype(float)
        o = n * 24
        J = np.frombuffer(raw, '<u2', n * 4, o).reshape(-1, 4)
        W = np.frombuffer(raw, '<f4', n * 4, o + n * 8).reshape(-1, 4).astype(float)
        T = np.frombuffer(raw, '<u2', ni, o + n * 24).reshape(-1, 3).astype(int)
        # weld the copies made for the old texture seams
        _, first, weld = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True)
        P, J, W, T = P[first], J[first], W[first], weld.ravel()[T]
        T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
        self.names = man['bones']
        full = np.zeros((len(P), len(self.names)))
        for c in range(4):
            np.add.at(full, (np.arange(len(P)), J[:, c]), W[:, c])
        full /= full.sum(1, keepdims=True)
        src = {b: np.array(v) for b, v in m['bones'].items()}
        dst = {b: np.asarray(target('Head' if b == 'head' else b), float) for b in src}
        out = np.zeros_like(P)
        # the trunk keeps MakeHuman's own depth, moved so that its shoulders meet the hero's
        kd0 = thick.get('spine', 1.0)
        kd0 = kd0[1] if isinstance(kd0, (tuple, list)) else kd0
        z0 = dst['upperarm_l'][2] - src['upperarm_l'][2] * kd0
        # heights of the trunk run evenly from the hips to the shoulders and the neck, whatever the joints of the back do
        ys = np.array([src['pelvis'][1], src['upperarm_l'][1], src['neck_01'][1]])
        yd = np.array([dst['pelvis'][1], dst['upperarm_l'][1], dst['neck_01'][1]])
        if yd[2] - yd[1] < 0.05 or ys[2] - ys[1] < 0.03:
            ys, yd = ys[[0, 2]], yd[[0, 2]]
        low = (yd[1] - yd[0]) / (ys[1] - ys[0])
        level = lambda y: np.where(y < ys[0], yd[0] + (y - ys[0]) * low, np.where(y > ys[-1], yd[-1] + (y - ys[-1]) * low, np.interp(y, ys, yd)))
        for i, b in enumerate(self.names):
            w = full[:, i]
            on = w > 0
            if not on.any():
                continue
            k = thick.get(b, thick.get(b[:-2], thick.get('spine' if b.startswith('spine') else b, 1.0)))
            ks, kd = k if isinstance(k, (tuple, list)) else (k, k)
            c = CHILD.get(b)
            q = P[on] - src[b]
            if c is None:  # head, hands, toes: one size
                r = q * np.array([ks, (ks + kd) / 2, kd])
            else:
                a, d = src[c] - src[b], dst[c] - dst[b]
                R = np.eye(3) if b.startswith(('pelvis', 'spine', 'neck', 'foot')) else _turn(a, d)
                if b.startswith('foot'):
                    r = q * np.array([ks, dst[b][1] / src[b][1], kd])
                elif b.startswith(('pelvis', 'spine', 'neck')):
                    r = q * np.array([ks, d[1] / a[1], kd])
                    zs = src[b][2] * kd0 + z0
                    if b == 'neck_01':  # leans to where the head sits
                        r[:, 2] += (dst['head'][2] - src['head'][2] * kd - (zs - src[b][2] * kd)) * np.clip(q[:, 1] / a[1], 0, 1)
                    r[:, 2] += zs - dst[b][2]
                    if b != 'neck_01':
                        r[:, 1] = level(P[on, 1]) - dst[b][1]
                else:
                    ax = _unit(d)
                    r = q @ R.T
                    l = r @ ax
                    side = r - np.outer(l, ax)
                    r = np.outer(l * np.linalg.norm(d) / np.linalg.norm(a), ax) + side * np.array([ks, ks, kd])
            out[on] += w[on, None] * (dst[b] + r)
        if waist:  # (height, half range, how much narrower)
            y0, h, k = waist
            tr = 1 - sum(full[:, self.names.index(q)] for q in self.names if q.startswith(('upper', 'lower', 'hand')))
            out[:, 0] *= 1 - k * np.exp(-((out[:, 1] - y0) / h) ** 2) * tr
            out[:, 2] *= 1 - 0.35 * k * np.exp(-((out[:, 1] - y0) / h) ** 2) * tr
        self.P, self.T, self.W, self.src_P = out, T, full, P

    def w(self, *names):
        return sum(self.W[:, self.names.index(n)] for n in names)

    def cut(self, keep):
        """Triangles whose corners all pass keep (a mask per vertex). Returns P, T, vertex numbers."""
        T = self.T[keep[self.T].all(1)]
        used, I = np.unique(T, return_inverse=True)
        return self.P[used], I.reshape(-1, 3), used

    def radial(self, centre, along, u, v, rows, ph, mask=None, far=1.0):
        """Distance from the axis to the outermost skin. centre (rows, 3); u, v: unit directions; ph: angles (0 = u, pi/2 = v)."""
        T = self.T if mask is None else self.T[mask[self.T].all(1)]
        a, b, c = self.P[T[:, 0]], self.P[T[:, 1]], self.P[T[:, 2]]
        along = np.asarray(along, float)
        lo = np.minimum(np.minimum(a @ along, b @ along), c @ along)
        hi = np.maximum(np.maximum(a @ along, b @ along), c @ along)
        R = np.full((rows, len(ph)), np.nan)
        dirs = np.cos(ph)[:, None] * u + np.sin(ph)[:, None] * v
        for i in range(rows):
            o = centre[i]
            h = o @ along
            near = (lo <= h) & (hi >= h)
            if not near.any():
                continue
            A, E1, E2 = a[near], b[near] - a[near], c[near] - a[near]
            s = o - A
            q = np.cross(s, E1)
            for k, d in enumerate(dirs):
                p = np.cross(d, E2)
                det = np.einsum('ij,ij->i', E1, p)
                det = np.where(np.abs(det) < 1e-12, 1e-12, det)
                uu = np.einsum('ij,ij->i', s, p) / det
                vv = (q @ d) / det
                t = np.einsum('ij,ij->i', E2, q) / det
                hit = (uu >= -1e-3) & (vv >= -1e-3) & (uu + vv <= 1.001) & (t > 0) & (t < far)
                if hit.any():
                    R[i, k] = t[hit].max()
        return R


def clip(P, T, A, f):
    """Cuts a mesh along f = 0 and keeps f > 0. A: arrays per vertex that are carried along. Returns P, T, A, cut (True on the new edge)."""
    P, T, f = np.asarray(P, float), np.asarray(T), np.asarray(f, float)
    f = np.where(np.abs(f) < 1e-5, 1e-5, f)
    n = len(P)
    pos = f > 0
    k = pos[T].sum(1)
    out = [T[k == 3]]
    mix = T[(k == 1) | (k == 2)]
    new, made = [], {}

    def cut(a, b):
        key = (a, b) if a < b else (b, a)
        if key not in made:
            made[key] = n + len(new)
            new.append(key)
        return made[key]
    F = []
    for t in mix:
        q = pos[t]
        one = q.sum() == 1
        i = int(np.where(q == one)[0][0])
        a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
        ab, ca = cut(a, b), cut(c, a)
        F += [[a, ab, ca]] if one else [[ab, b, c], [ab, c, ca]]
    if F:
        out.append(np.array(F))
    if new:
        e = np.array(new)
        w = (f[e[:, 0]] / (f[e[:, 0]] - f[e[:, 1]]))[:, None]
        lerp = lambda X: np.vstack([X, X[e[:, 0]] * (1 - w) + X[e[:, 1]] * w])
    else:
        lerp = lambda X: X
    T = np.vstack(out)
    P2, A2 = lerp(P), [lerp(np.asarray(x, float)) for x in A]
    edge = np.arange(len(P2)) >= n
    used, I = np.unique(T, return_inverse=True)
    return P2[used], I.reshape(-1, 3), [x[used] for x in A2], edge[used]


def relax(P, T, k=2, hold=None):
    """Smooths a surface: every point goes half way to the middle of its neighbours."""
    E = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
    cnt = np.maximum(np.bincount(E.ravel(), minlength=len(P)), 1)[:, None]
    for _ in range(k):
        s = np.zeros_like(P)
        np.add.at(s, E[:, 0], P[E[:, 1]])
        np.add.at(s, E[:, 1], P[E[:, 0]])
        Q = (P + s / cnt) / 2
        P = Q if hold is None else np.where(hold[:, None], P, Q)
    return P


def fill(R):
    """Holes take the nearest value in their row, then of the next row."""
    R = R.copy()
    n = R.shape[1]
    for r in R:
        bad = np.isnan(r)
        if bad.any() and not bad.all():
            x = np.arange(n)
            good = x[~bad]
            r[bad] = np.interp(x[bad], np.concatenate([good - n, good, good + n]), np.tile(r[~bad], 3))
    rows = np.where(~np.isnan(R).any(1))[0]
    for i in range(len(R)):
        if np.isnan(R[i]).any():
            R[i] = R[rows[np.argmin(np.abs(rows - i))]]
    return R


def blur(R, k=1, wrap=True):
    """Soft average over neighbours: k passes."""
    for _ in range(k):
        a = np.roll(R, 1, 1) + np.roll(R, -1, 1) + 2 * R
        p = np.vstack([R[:1], R, R[-1:]])
        b = p[:-2] + p[2:] + 2 * R
        R = (a + b) / 8
    return R


def tight(R, k=3):
    """Cloth over the body: spans the hollows, rests on the high places."""
    S = R
    for _ in range(k):
        S = np.maximum(R, blur(S, 2))
    return blur(S, 1)
