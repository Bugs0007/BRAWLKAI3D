"""Building blocks for tools/make-heroes.py: glTF reading and writing, skeletons and low-poly shapes.

Directions: x = the hero's right, y = up, the hero looks to -z. Helper V(x, y, f) takes f = forward.
Everything is numpy. There is no randomness without a fixed seed, so a build is repeatable.
"""
import io, json, struct
import numpy as np
from PIL import Image

CLOTH, SKIN, HAIR, GLOW, ICE, METAL = range(6)  # what the shader does with a face
# The alpha of the vertex colour holds the class and the baked light: alpha = (class + 0.05 + 0.9 * light) / 6


# ---- glTF in ------------------------------------------------------------------
class Glb:
    def __init__(self, path):
        b = path.read_bytes()
        n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n])
        self.bin = bytearray(b[20 + n + 8:])

    def acc(self, i):
        a = self.j['accessors'][i]
        dt = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        out = np.zeros((a['count'], n), dt)
        item = np.dtype(dt).itemsize * n
        if 'bufferView' in a:
            v = self.j['bufferViews'][a['bufferView']]
            off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
            stride = v.get('byteStride', item)
            raw = np.frombuffer(self.bin, np.uint8, stride * (a['count'] - 1) + item, off)
            out[:] = np.lib.stride_tricks.as_strided(raw, (a['count'], item), (stride, 1)).copy().view(dt).reshape(a['count'], n)
        if 'sparse' in a:
            s = a['sparse']
            vi, vv = self.j['bufferViews'][s['indices']['bufferView']], self.j['bufferViews'][s['values']['bufferView']]
            idt = {5121: 'u1', 5123: '<u2', 5125: '<u4'}[s['indices']['componentType']]
            idx = np.frombuffer(self.bin, idt, s['count'], vi.get('byteOffset', 0) + s['indices'].get('byteOffset', 0))
            out[idx] = np.frombuffer(self.bin, dt, s['count'] * n, vv.get('byteOffset', 0) + s['values'].get('byteOffset', 0)).reshape(-1, n)
        return out

    def image(self, i):
        v = self.j['bufferViews'][self.j['images'][i]['bufferView']]
        o = v.get('byteOffset', 0)
        return Image.open(io.BytesIO(bytes(self.bin[o:o + v['byteLength']]))).convert('RGBA')


# ---- glTF out -----------------------------------------------------------------
class Writer:
    def __init__(self):
        self.bin, self.views, self.accessors = bytearray(), [], []

    def view(self, data, stride=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if stride:
            v['byteStride'] = stride
        self.views.append(v)
        self.bin.extend(data)
        return len(self.views) - 1

    def acc(self, arr, ctype, typ, minmax=False, norm=False):
        dt = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[ctype]
        arr = np.ascontiguousarray(arr, dt)
        a = {'bufferView': self.view(arr.tobytes()), 'componentType': ctype, 'count': len(arr), 'type': typ}
        if norm:
            a['normalized'] = True
        if minmax:
            a['min'], a['max'] = [float(v) for v in np.atleast_1d(np.min(arr, axis=0))], [float(v) for v in np.atleast_1d(np.max(arr, axis=0))]
        self.accessors.append(a)
        return len(self.accessors) - 1

    def sparse(self, d):
        """A face shape: points that do not move take no space."""
        d = np.asarray(d, '<f4')
        at = np.flatnonzero(np.abs(d).max(1) > 2e-5).astype('<u2')
        if len(at) * 14 > len(d) * 12:
            return self.acc(d, 5126, 'VEC3', True)
        v = d[at]
        self.accessors.append({'componentType': 5126, 'count': len(d), 'type': 'VEC3', 'min': [float(x) for x in np.minimum(0, v.min(0))], 'max': [float(x) for x in np.maximum(0, v.max(0))],
                               'sparse': {'count': len(at), 'indices': {'bufferView': self.view(at.tobytes()), 'componentType': 5123}, 'values': {'bufferView': self.view(v.tobytes())}}})
        return len(self.accessors) - 1

    def save(self, path, g):
        g = {'asset': {'version': '2.0', 'generator': 'brawlkai3d tools/make-heroes.py', 'copyright': 'CC0 sources: VRoid sample models (pixiv), Quaternius animations'},
             **g, 'accessors': self.accessors, 'bufferViews': self.views}
        self.bin.extend(b'\0' * (-len(self.bin) % 4))
        g['buffers'] = [{'byteLength': len(self.bin)}]
        js = json.dumps(g, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(self.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js
                         + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))
        print('wrote', path.name, f'{path.stat().st_size / 1e6:.2f} MB')


# ---- maths --------------------------------------------------------------------
def V(x, y, f):
    return np.array([x, y, -f], float)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(xs, ys, x):
    """Smooth interpolation through points (monotone cubic). ys may have columns."""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    if ys.ndim > 1:
        return np.stack([curve(xs, ys[:, k], x) for k in range(ys.shape[1])], -1)
    x = np.clip(np.asarray(x, float), xs[0], xs[-1])
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.zeros(len(xs))
    if len(xs) == 2:
        m[:] = d[0]
    else:
        same = d[:-1] * d[1:] > 0
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
        with np.errstate(divide='ignore', invalid='ignore'):
            m[1:-1] = np.where(same, (w1 + w2) / (w1 / d[:-1] + w2 / d[1:]), 0)
        m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, len(xs) - 2)
    t = (x - xs[i]) / h[i]
    return ((1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * h[i] * m[i + 1])


def rgb(h):
    if isinstance(h, (int, np.integer)):
        return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], float) / 255
    return np.asarray(h, float)


def mix(a, b, t):
    a, b, t = rgb(a), rgb(b), np.asarray(t, float)
    return a + (b - a) * (t[..., None] if t.ndim else t)


def ramp(stops, t):
    """stops: [(position, colour)]"""
    xs = [s[0] for s in stops]
    cs = np.array([rgb(s[1]) for s in stops])
    t = np.asarray(t, float)
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)


def bezier(pts, t):
    """A Bezier curve through control points of any count."""
    p = [np.asarray(q, float)[None] for q in pts]
    t = np.asarray(t, float)[:, None]
    while len(p) > 1:
        p = [a + (b - a) * t for a, b in zip(p[:-1], p[1:])]
    return np.broadcast_to(p[0], (len(t), p[0].shape[-1])).copy()


def frames(path, up):
    """Tangent, side and normal along a path. up: rough outward direction (one or one per point)."""
    path = np.asarray(path, float)
    t = np.gradient(path, axis=0)
    t = unit(t)
    up = np.broadcast_to(np.asarray(up, float), path.shape)
    s = unit(np.cross(t, up))
    n = unit(np.cross(s, t))
    return t, s, n


def corner_normals(weld, fn, cos):
    """A normal per triangle corner: the average of the faces around the point that turn away less than the crease angle."""
    n = len(weld)
    face = np.repeat(np.arange(n // 3), 3)
    u = unit(fn)
    order = np.argsort(weld, kind='stable')
    w = weld[order]
    start = np.r_[0, np.where(np.diff(w))[0] + 1]
    size = np.diff(np.r_[start, n])
    out = np.zeros((n, 3))
    for m in np.unique(size):  # all points with m corners at once
        idx = order[start[size == m][:, None] + np.arange(m)]
        f = face[idx]
        d = np.einsum('gik,gjk->gij', u[f], u[f]) > cos
        area = np.sqrt(np.linalg.norm(fn[f], axis=-1))[..., None]
        out[idx] = np.einsum('gij,gjk->gik', d.astype(float), u[f] * area)
    return unit(out)


# ---- the mesh being built -----------------------------------------------------
class Mesh:
    """Collects closed low-poly pieces. Every vertex has a colour, a class and bone weights."""

    def __init__(self, seed=1):
        self.bones, self.idx = [], {}       # name -> row
        self.parts = []
        self.rng = np.random.default_rng(seed)

    # skeleton: [{name, parent, pos, extras}]
    def bone(self, name, parent, pos, extras=None):
        self.idx[name] = len(self.bones)
        self.bones.append({'name': name, 'parent': parent, 'pos': np.asarray(pos, float), 'extras': extras})
        return name

    def pos(self, name):
        return self.bones[self.idx[name]]['pos'].copy()

    def chain(self, name, parent, pts, **cfg):
        """A row of spring bones through pts. The last point is the free end."""
        names = []
        for k in range(len(pts) - 1):
            ex = dict(cfg, chain=name, i=k)
            if k == len(pts) - 2:
                ex['tail'] = [round(float(v), 4) for v in np.asarray(pts[-1], float) - np.asarray(pts[-2], float)]
            names.append(self.bone(f'spr_{name}_{k}', parent if k == 0 else names[-1], pts[k], {'spring': ex}))
        return names

    def W(self, n, *pairs):
        """Weight rows: pairs of (bone, weight or array)."""
        w = np.zeros((n, 200))
        for b, v in pairs:
            w[:, self.idx[b]] += v
        return w

    def along(self, names, s, root=None):
        """Weights along a chain: s = 0 at its first joint, len(names) at its end. root takes over before 0.35."""
        s = np.asarray(s, float)
        w = np.zeros((len(s), 200))
        c = np.clip(s - 0.5, 0, len(names) - 1)
        lo = np.floor(c).astype(int)
        hi = np.minimum(lo + 1, len(names) - 1)
        f = c - lo
        for k in range(len(s)):
            w[k, self.idx[names[lo[k]]]] += 1 - f[k]
            w[k, self.idx[names[hi[k]]]] += f[k]
        if root is not None:
            r = 1 - smooth(0.0, 0.7, s)
            w *= (1 - r)[:, None]
            w[:, self.idx[root]] += r
        return w

    def add(self, P, T, C, W, cls=CLOTH, smooth_n=False, jitter=0.0, ink=1.0, orient=True, facet=0.0, crease=48, lw=None, uv=None):
        """P (n,3), T (m,3), C colour per vertex (n,3) or per face (m,3), W (n,bones).
        crease: faces that meet at more than this angle (degrees) keep a hard edge, all others are round. facet: 1 = hard planes.
        ink: width of the outline (0 = none). lw: outline width per vertex. jitter: small changes of tone per face, for stone."""
        P, T, C = np.asarray(P, float), np.asarray(T, int), np.asarray(C, float)
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        keep = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10
        T = T[keep]
        face = len(C) == len(keep) and len(C) != len(P)
        if face:
            C = C[keep]
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        if orient:
            mid = P.mean(0)
            if np.einsum('ij,ij->i', a - mid, np.cross(b - mid, c - mid)).sum() < 0:
                T = T[:, [0, 2, 1]]
                a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        fn = np.cross(b - a, c - a)
        _, weld = np.unique(np.round(P, 5), axis=0, return_inverse=True)
        weld = weld.ravel()
        sn = np.zeros((weld.max() + 1, 3))
        for k in range(3):
            np.add.at(sn, weld[T[:, k]], unit(fn))
        sn = unit(sn)[weld]
        v = T.ravel()
        cc = np.repeat(C, 3, axis=0) if face else (np.broadcast_to(C, P.shape)[v] if C.ndim == 1 else C[v])
        if jitter and facet:
            j = 1 + jitter * (self.rng.random(len(T)) * 2 - 1)
            cc = cc * np.repeat(j, 3)[:, None]
        if smooth_n:
            N = sn[v]
        else:
            N = corner_normals(weld[v], fn, np.cos(np.radians(crease)))
            if facet:
                N = unit(np.repeat(unit(fn), 3, axis=0) * facet + N * (1 - facet))
        width = np.full(len(P), float(ink)) if lw is None else np.asarray(lw, float) * float(ink)
        U = np.zeros((len(P), 2)) if uv is None else np.asarray(uv, float)
        part = {'U': U[v], 'P': P[v], 'N': N, 'S': sn[v] * width[v][:, None], 'C': cc, 'W': W[v], 'T': np.arange(len(v)).reshape(-1, 3)}
        if np.ndim(cls):  # a class per corner: a face glows only when all its corners do
            cl = np.asarray(cls)[T]
            cls = np.repeat(np.where((cl == cl[:, :1]).all(1), cl[:, 0], CLOTH), 3)
        part['cls'], part['ink'] = np.broadcast_to(cls, len(part['P'])), bool(ink)
        self.parts.append(part)
        return part

    def loft(self, rings, C, W, cap=(True, True), closed=True, **kw):
        """Joins rings (R, N, 3) into a tube. C: (R, N, 3), (R, 3) or one colour. W: (R, bones) or (R, N, bones)."""
        R = np.asarray(rings, float)
        r, n = R.shape[:2]
        C = np.asarray(C, float)
        if C.ndim == 1:
            C = np.broadcast_to(C, (r, 3))
        if C.ndim == 2:
            C = np.broadcast_to(C[:, None], (r, n, 3))
        W = np.asarray(W)
        if W.ndim == 2:
            W = np.broadcast_to(W[:, None], (r, n, W.shape[-1]))
        P, Cs, Ws = R.reshape(-1, 3), C.reshape(-1, 3), W.reshape(-1, W.shape[-1])
        T = []
        for i in range(r - 1):
            for k in range(n if closed else n - 1):
                a, b = i * n + k, i * n + (k + 1) % n
                c, d = a + n, b + n
                T += [[a, b, d], [a, d, c]] if (i + k) % 2 else [[a, b, c], [b, d, c]]
        for end, row in ((0, 0), (1, r - 1)):
            if cap[end]:
                m = len(P)
                P = np.vstack([P, R[row].mean(0)])
                Cs = np.vstack([Cs, C[row].mean(0)])
                Ws = np.vstack([Ws, W[row].mean(0)])
                for k in range(n):
                    a, b = row * n + k, row * n + (k + 1) % n
                    T.append([a, m, b] if end == 0 else [a, b, m])
        return self.add(P, T, Cs, Ws, **kw)

    def sheet(self, G, thick, C, W, N=None, back=None, edge=None, **kw):
        """A cloth panel with real thickness. G (R, K, 3) is the outer face; N: outward directions."""
        G = np.asarray(G, float)
        r, k = G.shape[:2]
        if N is None:
            du, dv = np.gradient(G, axis=1), np.gradient(G, axis=0)
            N = unit(np.cross(du, dv))
        else:
            N = np.broadcast_to(np.asarray(N, float), G.shape)
        C = np.broadcast_to(np.asarray(C, float), G.shape)
        B = G - N * thick
        CB = C * 0.72 if back is None else np.broadcast_to(np.asarray(back, float), G.shape)
        W = np.asarray(W)
        if W.ndim == 2:
            W = np.broadcast_to(W[:, None], (r, k, W.shape[-1]))
        P = np.vstack([G.reshape(-1, 3), B.reshape(-1, 3)])
        Cs = np.vstack([C.reshape(-1, 3), CB.reshape(-1, 3)])
        Ws = np.vstack([W.reshape(-1, W.shape[-1])] * 2)
        m = r * k
        T, F = [], []
        for i in range(r - 1):
            for j in range(k - 1):
                a, b, c, d = i * k + j, i * k + j + 1, (i + 1) * k + j, (i + 1) * k + j + 1
                q = [[a, b, d], [a, d, c]] if (i + j) % 2 else [[a, b, c], [b, d, c]]
                T += q + [[t[0] + m, t[2] + m, t[1] + m] for t in q]
        ring = [j for j in range(k)] + [i * k + k - 1 for i in range(1, r)] + [(r - 1) * k + j for j in range(k - 2, -1, -1)] + [i * k for i in range(r - 2, 0, -1)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            T += [[a, a + m, b + m], [a, b + m, b]]
        return self.add(P, T, Cs, Ws, **kw)

    def ribbon(self, pts, normals, width, lift, colour, W, cls=GLOW, taper=False, ink=0.0):
        """A thin raised line on a surface (glowing marks, trims). pts lie on the surface."""
        pts, nn = np.asarray(pts, float), unit(normals)
        t = unit(np.gradient(pts, axis=0))
        side = unit(np.cross(t, nn))
        w = np.full(len(pts), width / 2)
        if taper:
            w = w * np.sin(np.linspace(0.12, 1, len(pts)) * np.pi * 0.5)
        # mitre at corners
        for k in range(1, len(pts) - 1):
            c = np.dot(unit(pts[k] - pts[k - 1]), unit(pts[k + 1] - pts[k]))
            w[k] /= max(0.62, np.sqrt(max(0.0, (1 + c) / 2)))
        top = pts + nn * lift
        rings = np.stack([top - side * w[:, None], top + side * w[:, None], pts + side * w[:, None] * 1.15 - nn * 0.002, pts - side * w[:, None] * 1.15 - nn * 0.002], 1)
        return self.loft(rings, rgb(colour), W, cls=cls, ink=ink)

    # -- output ------------------------------------------------------------------
    def merged(self, faces=()):
        """All parts in one mesh with baked light; equal corners become one vertex."""
        P = np.vstack([p['P'] for p in self.parts])
        N = np.vstack([p['N'] for p in self.parts])
        S = np.vstack([p['S'] for p in self.parts])
        C = np.vstack([p['C'] for p in self.parts])
        cls = np.concatenate([p['cls'] for p in self.parts])
        U = np.vstack([p['U'] for p in self.parts])
        ink = np.concatenate([np.full(len(p['T']), p['ink']) for p in self.parts])
        light = bake_light(P, N, [P.reshape(-1, 3, 3)] + [f['P'][f['T']] for f in faces])
        _, at = np.unique(np.round(P, 4), axis=0, return_inverse=True)
        at = at.ravel()
        for _ in range(2):
            tri = light.reshape(-1, 3).mean(1)
            sm = np.bincount(at, np.repeat(tri, 3)) / np.bincount(at)
            light = light * 0.4 + sm[at] * 0.6
        J, q = top4(np.vstack([p['W'] for p in self.parts]))
        col = np.hstack([np.clip(C, 0, 1) * 255, ((cls + 0.05 + 0.9 * light) / 6 * 255)[:, None]])
        key = np.hstack([np.round(P * 2e4), np.round(N * 60), np.round(S * 60), np.round(col / [3, 3, 3, 1.5]), J, np.round(q / 4), np.round(U * 255)]).astype(np.int32)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        T = inv.ravel().reshape(-1, 3)
        return {'P': P[first], 'N': N[first], 'S': S[first], 'C': np.round(col[first]).astype(np.uint8), 'J': J[first], 'q': q[first], 'U': U[first], 'T': T, 'ink': T[ink]}


def bake_light(P, N, tris, dirs=72, size=224, reach=0.45):
    """How much of the sky and of the bounce light each point sees, 0..1. Depth pictures from many sides, no ray tracing."""
    A = np.vstack(tris)
    # points spread over every triangle, closer than one picture cell
    pts = [A.mean(1)]
    edge = np.linalg.norm(A - np.roll(A, 1, 1), axis=2).max(1)
    lo, hi = A.min((0, 1)) - 0.02, A.max((0, 1)) + 0.02
    span = (hi - lo).max()
    cell = span / size
    for need, m in ((0, 2), (cell * 1.6, 4), (cell * 4, 9), (cell * 9, 20)):
        t = A[edge > need] if need else A
        for i in range(m + 1):
            for j in range(m + 1 - i):
                u, v = i / m, j / m
                pts.append(t[:, 0] * (1 - u - v) + t[:, 1] * u + t[:, 2] * v)
    Q = np.vstack(pts)
    k = np.arange(dirs) + 0.5
    y = 1 - 1.75 * k / dirs  # mostly from above, a little from below
    a = np.pi * (1 + 5 ** 0.5) * k
    D = np.stack([np.cos(a) * np.sqrt(1 - y * y), y, np.sin(a) * np.sqrt(1 - y * y)], 1)
    mid = (lo + hi) / 2
    see, tot = np.zeros(len(P)), np.zeros(len(P))
    X = P + N * 0.009
    for d in D:
        s = unit(np.cross(d, [0.123, 0.456, 0.88]))
        t = np.cross(d, s)
        def uv(p):
            return np.clip(((p - mid) @ np.stack([s, t], 1) / (span * 1.5) + 0.5) * size, 0, size - 1.001)
        c = uv(Q).astype(int)
        depth = np.full((size, size), -9.0)
        np.maximum.at(depth, (c[:, 0], c[:, 1]), Q @ d)
        w = np.clip(N @ d, 0, 1)
        on = w > 0
        g = uv(X[on]) - 0.5
        g0 = np.clip(np.floor(g).astype(int), 0, size - 2)
        f = g - g0
        h = X[on] @ d
        vis = 0
        for i in (0, 1):
            for j in (0, 1):
                over = depth[g0[:, 0] + i, g0[:, 1] + j] - h
                dark = np.where(over > 0.014, np.clip(1.25 - over / reach, 0.25, 1), 0)
                vis = vis + (1 - dark) * np.where(i, f[:, 0], 1 - f[:, 0]) * np.where(j, f[:, 1], 1 - f[:, 1])
        see[on] += vis * w[on]
        tot[on] += w[on]
    light = see / np.maximum(tot, 1e-6)
    # one value per place, so that it runs smoothly over a surface
    _, weld = np.unique(np.hstack([np.round(P, 4), np.round(N * 2)]), axis=0, return_inverse=True)
    weld = weld.ravel()
    n = np.bincount(weld)
    return np.clip((np.bincount(weld, light) / n)[weld], 0, 1)


def top4(W):
    J = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, J, 1)
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    q = np.round(w * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    J = np.where(q > 0, J, 0)
    return J, q.astype(np.uint8)


def write_hero(path, mesh, faces, extras):
    """faces: textured meshes [{name, P, N, UV, T, W, img, morphs:[dP], alpha}]"""
    w = Writer()
    kids = {}
    for b in mesh.bones:
        kids.setdefault(b['parent'], []).append(mesh.idx[b['name']])
    nodes = []
    for b in mesh.bones:
        par = mesh.pos(b['parent']) if b['parent'] else np.zeros(3)
        n = {'name': b['name'], 'translation': [round(float(v), 5) for v in b['pos'] - par]}
        if b['name'] in kids:
            n['children'] = kids[b['name']]
        if b['extras']:
            n['extras'] = b['extras']
        nodes.append(n)
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(nodes), 1, 1))
    for k, b in enumerate(mesh.bones):
        ibm[k, 3, :3] = -b['pos']
    skin = {'joints': list(range(len(nodes))), 'inverseBindMatrices': w.acc(ibm.reshape(-1, 16), 5126, 'MAT4')}
    meshes, mats, images, textures = [], [], [], []
    roots = list(kids[None])

    def put(name, prim, names=None):
        mats.append({'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}})
        prim['material'] = len(mats) - 1
        m = {'primitives': [prim]}
        if names:
            m['extras'] = {'targetNames': names}
        meshes.append(m)
        nodes.append({'name': name, 'mesh': len(meshes) - 1, 'skin': 0})
        roots.append(len(nodes) - 1)
        return mats[-1]

    def pad(n):
        # small normals: one signed byte per axis (KHR_mesh_quantization), padded to four
        d = np.zeros((len(n), 4), np.int8)
        d[:, :3] = np.round(np.clip(n, -1, 1) * 127)
        a = {'bufferView': w.view(d.tobytes(), 4), 'componentType': 5120, 'count': len(n), 'type': 'VEC3', 'normalized': True}
        w.accessors.append(a)
        return len(w.accessors) - 1

    def shared(P, J, q):
        return {'POSITION': w.acc(P, 5126, 'VEC3', True), 'JOINTS_0': w.acc(J, 5121, 'VEC4'), 'WEIGHTS_0': w.acc(q, 5121, 'VEC4', norm=True)}

    def index(T):
        return w.acc(T.reshape(-1, 1), 5125 if T.max() > 65535 else 5123, 'SCALAR')

    m = mesh.merged(faces)
    base = shared(m['P'], m['J'], m['q'])
    col = w.acc(m['C'], 5121, 'VEC4', norm=True)
    d = np.zeros((len(m['U']), 4), np.uint8)
    d[:, :2] = np.round(np.clip(m['U'], 0, 1) * 255)
    w.accessors.append({'bufferView': w.view(d.tobytes(), 4), 'componentType': 5121, 'count': len(d), 'type': 'VEC2', 'normalized': True})
    uvs = len(w.accessors) - 1
    put('hero_body', {'attributes': {**base, 'NORMAL': pad(m['N']), 'COLOR_0': col, 'TEXCOORD_0': uvs}, 'indices': index(m['T'])})
    put('hero_ink', {'attributes': {**base, 'NORMAL': pad(m['S']), 'COLOR_0': col}, 'indices': index(m['ink'])})
    for f in faces:
        at = shared(f['P'], *top4(f['W']))
        at['NORMAL'] = w.acc(f['N'], 5126, 'VEC3')
        at['TEXCOORD_0'] = w.acc(f['UV'], 5126, 'VEC2')
        prim = {'attributes': at, 'indices': index(f['T'])}
        # only the shapes that move something in this mesh, and of each only the points that move
        used = [i for i, d in enumerate(f['morphs']) if np.abs(d).max() > 2e-5]
        prim['targets'] = [{'POSITION': w.sparse(f['morphs'][i])} for i in used]
        mat = put(f['name'], prim, [f['targets'][i] for i in used])
        buf = io.BytesIO()
        if f['alpha']:
            f['img'].save(buf, 'PNG')
            mat.update(alphaMode='MASK', alphaCutoff=0.45)
        else:
            f['img'].convert('RGB').save(buf, 'JPEG', quality=92)
        images.append({'bufferView': w.view(buf.getvalue()), 'mimeType': 'image/png' if f['alpha'] else 'image/jpeg'})
        textures.append({'source': len(images) - 1})
        mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures) - 1}
    print(path.stem, 'triangles', len(m['T']), 'vertices', len(m['P']), '+ face', sum(len(f['T']) for f in faces), 'bones', len(mesh.bones))
    w.save(path, {'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': roots, 'extras': extras}], 'nodes': nodes, 'meshes': meshes, 'skins': [skin], 'materials': mats,
                  'textures': textures, 'images': images})
