#!/usr/bin/env python3
"""Builds the hero models in public/models/: one <hero>.glb each, and anims.glb that they share.

Inputs (all CC0, put them in the git-ignored tools/model-cache/, see THIRD-PARTY-NOTICES.md):
  Sakurada_Fumiriya.vrm   VRoid sample model, pixiv: face, hands and skeleton of the men
  Victoria_Rubin.vrm      VRoid sample model, pixiv: face of TIDE
  UAL1_Standard.glb       Universal Animation Library, Quaternius
  UAL2_Standard.glb       Universal Animation Library 2, Quaternius

Only the face, the ears and the hands come from the sample models. The rest is built here: proportions, bodies,
hair, clothes, boots, stones, glowing marks, and the bones that let hair and cloth swing.
The reference for each look is references/heroes/<id>/. Never edit the .glb files by hand.
Needs numpy and Pillow.  Run:  python3 tools/make-heroes.py [hero ...]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from herokit import CLOTH, GLOW, HAIR, ICE, SKIN, Glb, Mesh, V, Writer, bezier, curve, frames, mix, ramp, rgb, smooth, unit, write_hero

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / 'tools' / 'model-cache'
OUT = ROOT / 'public' / 'models'
CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Roll',
         'Hit_Knockback', 'Death01', 'LayToIdle']  # everything else is posed by src/render/char/actor-poses.ts

# VRoid humanoid bone -> the names the animation library uses
NAMES = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'Head'}
for side, s in (('left', 'l'), ('right', 'r')):
    for v, u in (('Shoulder', 'clavicle'), ('UpperArm', 'upperarm'), ('LowerArm', 'lowerarm'), ('Hand', 'hand'),
                 ('UpperLeg', 'thigh'), ('LowerLeg', 'calf'), ('Foot', 'foot'), ('Toes', 'ball')):
        NAMES[side + v] = f'{u}_{s}'
    for v, u in (('Thumb', 'thumb'), ('Index', 'index'), ('Middle', 'middle'), ('Ring', 'ring'), ('Little', 'pinky')):
        for k, seg in enumerate(('Proximal', 'Intermediate', 'Distal')):
            NAMES[side + v + seg] = f'{u}_{k + 1:02d}_{s}'


# ---- animation --------------------------------------------------------------
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(a):
    return a * np.array([-1, -1, -1, 1.0])


def qrot(q, v):
    u, w = q[..., :3], q[..., 3:]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def sample(times, values, t, quat):
    i = np.clip(np.searchsorted(times, t, 'right') - 1, 0, len(times) - 1)
    j = np.minimum(i + 1, len(times) - 1)
    span = np.where(times[j] > times[i], times[j] - times[i], 1)
    f = np.clip((t - times[i]) / span, 0, 1)[:, None]
    a, b = values[i], values[j]
    if quat:
        b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b)
    v = a + (b - a) * f
    return v / np.linalg.norm(v, axis=1, keepdims=True) if quat else v


class Source:
    def __init__(self, g):
        self.g = g
        n = g.j['nodes']
        self.parent = {c: i for i, x in enumerate(n) for c in x.get('children', [])}
        self.order = []

        def walk(i):
            self.order.append(i)
            for c in n[i].get('children', []):
                walk(c)

        for i in range(len(n)):
            if i not in self.parent:
                walk(i)
        self.anims = {a['name']: a for a in g.j['animations']}

    def world(self, name, t):
        """World rotations per node name and world pelvis positions at times t."""
        an = self.anims[name]
        tr = {}
        for ch in an['channels']:
            s = an['samplers'][ch['sampler']]
            times = self.g.acc(s['input']).ravel().astype(np.float64)
            vals = self.g.acc(s['output']).astype(np.float64)
            if s.get('interpolation') == 'CUBICSPLINE':
                vals = vals[1::3]
            tr[(ch['target']['node'], ch['target']['path'])] = (times, vals)
        rot, pos = {}, {}
        for i in self.order:
            x = self.g.j['nodes'][i]
            def get(path, default, quat=False):
                if (i, path) in tr:
                    return sample(*tr[(i, path)], t, quat)
                return np.tile(np.array(default, np.float64), (len(t), 1))
            r = get('rotation', x.get('rotation', [0, 0, 0, 1]), True)
            p = get('translation', x.get('translation', [0, 0, 0]))
            sc = np.array(x.get('scale', [1, 1, 1]), np.float64)
            par = self.parent.get(i)
            if par is None:
                rot[i], pos[i] = (r, sc), p
            else:
                pr, ps = rot[par]
                rot[i], pos[i] = (qmul(pr, r), ps * sc), pos[par] + qrot(pr, p * ps)
        names = {x.get('name'): i for i, x in enumerate(self.g.j['nodes'])}
        return {k: rot[i][0] for k, i in names.items()}, pos[names['pelvis']], names

    def duration(self, name):
        an = self.anims[name]
        return max(float(self.g.acc(s['input']).max()) for s in an['samplers'])



# ---- source models -----------------------------------------------------------
class Model:
    """A VRoid model taken apart: skeleton by bone name, primitives with their own vertices and face shapes."""

    def __init__(self, file):
        g = Glb(CACHE / file)
        j = self.j = g.j
        nodes = self.nodes = j['nodes']
        for h in j['extensions']['VRM']['humanoid']['humanBones']:
            if h['bone'] in NAMES:
                nodes[h['node']]['name'] = NAMES[h['bone']]
        self.parent = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}
        self.index = {x.get('name'): i for i, x in enumerate(nodes)}
        self.world = {n: self.wpos(self.index[n]) for n in NAMES.values() if n in self.index}
        self.prims = []
        for node in nodes:
            if 'mesh' not in node:
                continue
            mesh = j['meshes'][node['mesh']]
            names = [n.split('Fcl_')[-1] for n in (mesh.get('extras') or mesh['primitives'][0].get('extras') or {}).get('targetNames', [])]
            for p in mesh['primitives']:
                m = j['materials'][p['material']]
                if 'HAIR' in m['name'] or 'CLOTH' in m['name']:
                    continue
                at = p['attributes']
                used, I = np.unique(g.acc(p['indices']).astype(np.int64).ravel(), return_inverse=True)
                tex = m['pbrMetallicRoughness'].get('baseColorTexture')
                src = j['textures'][tex['index']]['source'] if tex else None
                self.prims.append({
                    'name': m['name'], 'img': g.image(src) if src is not None else None,
                    'P': g.acc(at['POSITION'])[used].astype(float), 'N': g.acc(at['NORMAL'])[used].astype(float),
                    'UV': g.acc(at['TEXCOORD_0'])[used].astype(float), 'I': I.reshape(-1, 3),
                    'shapes': {n: g.acc(t['POSITION'])[used].astype(float) for n, t in zip(names, p.get('targets', []))},
                    'J': g.acc(at['JOINTS_0'])[used].astype(int), 'W': g.acc(at['WEIGHTS_0'])[used].astype(float),
                    'skin': j['skins'][node['skin']]['joints'],
                })

    def wpos(self, i):
        p = np.zeros(3)
        while i is not None:
            p += np.array(self.nodes[i].get('translation', [0, 0, 0]))
            i = self.parent.get(i)
        return p

    def of(self, *keys):
        return [p for p in self.prims if any(k in p['name'] for k in keys)]


# ---- body ----------------------------------------------------------------------
SIDES = (('l', -1), ('r', 1))
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')


def spow(v, p):
    return np.sign(v) * np.abs(v) ** p


class Hero(Mesh):
    """A body from a table of sizes, and the clothes that fit on it."""

    def __init__(self, src, s, seed=1):
        super().__init__(seed)
        self.src, self.s = src, s
        b, w = self.bone, src.world
        hy, sy = s['hip_y'], s['sh_y']
        b('Root', None, V(0, 0, 0))
        b('pelvis', 'Root', V(0, hy + 0.045, 0.005))
        top = sy - 0.005
        py = hy + 0.045
        b('spine_01', 'pelvis', V(0, py + (top - py) * 0.30, 0.008))
        b('spine_02', 'spine_01', V(0, py + (top - py) * 0.52, 0.0))
        b('spine_03', 'spine_02', V(0, py + (top - py) * 0.74, -0.006))
        b('neck_01', 'spine_03', V(0, s['neck_y'], -0.012))
        b('Head', 'neck_01', V(0, s['head_y'], s.get('head_f', 0.0)))
        for k, sg in SIDES:
            b(f'clavicle_{k}', 'spine_03', V(sg * 0.026, sy + 0.012, 0))
            b(f'upperarm_{k}', f'clavicle_{k}', V(sg * s['sh_x'], sy, 0))
            b(f'lowerarm_{k}', f'upperarm_{k}', V(sg * (s['sh_x'] + s['upper']), sy, 0))
            b(f'hand_{k}', f'lowerarm_{k}', V(sg * (s['sh_x'] + s['upper'] + s['lower']), sy, 0.008))
            h = self.pos(f'hand_{k}')
            for f in FINGERS:
                for n in (1, 2, 3):
                    name = f'{f}_0{n}_{k}'
                    b(name, f'hand_{k}' if n == 1 else f'{f}_0{n - 1}_{k}', h + (w[name] - w[f'hand_{k}']) * s['hand'])
        for k, sg in SIDES:
            b(f'thigh_{k}', 'pelvis', V(sg * s['hip_x'], hy, 0))
            b(f'calf_{k}', f'thigh_{k}', V(sg * s['hip_x'], s['knee_y'], 0.006))
            b(f'foot_{k}', f'calf_{k}', V(sg * s['hip_x'], s['ankle_y'], -0.012))
            b(f'ball_{k}', f'foot_{k}', V(sg * s['hip_x'], s['ankle_y'] * 0.36, s['foot'] * 0.42))
        self.skin = rgb(s['skin'])
        self.hands()

    # surfaces ---------------------------------------------------------------
    def torso(self, y, th, grow=0.0):
        """A point on the trunk. th = 0 in front, + to the hero's right."""
        t = np.array(self.s['torso'], float)
        q = curve(t[:, 0], t[:, 1:], y)
        hw, df, db, cf = q[..., 0], q[..., 1], q[..., 2], q[..., 3]
        s, c = np.sin(th), np.cos(th)
        x = (hw + grow) * spow(s, 0.86)
        f = np.where(c > 0, df + grow, db + grow) * spow(c, 0.86) + cf
        return np.stack(np.broadcast_arrays(x, y, -f), -1)

    def torso_w(self, P):
        """Weights of the trunk by height; the outer shoulders follow the collar bones."""
        names = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01']
        ys = [self.pos(n)[1] for n in names]
        ys = [ys[0] + 0.03, ys[1] + 0.03, ys[2] + 0.03, ys[3] + 0.03, ys[4] + 0.03]
        n = len(P)
        w = np.zeros((n, 200))
        for k, name in enumerate(names):
            hat = np.zeros(5)
            hat[k] = 1
            w[:, self.idx[name]] = np.interp(P[:, 1], ys, hat)
        cl = 0.55 * smooth(0.45, 0.95, np.abs(P[:, 0]) / self.s['sh_x']) * smooth(ys[2], self.s['sh_y'], P[:, 1])
        w *= (1 - cl)[:, None]
        for k, sg in SIDES:
            w[:, self.idx[f'clavicle_{k}']] += np.where(P[:, 0] * sg > 0, cl, 0)
        return w

    def arm(self, sg, t, ph, grow=0.0):
        """A point on the arm. t: 0 shoulder, 1 elbow, 2 wrist. ph = 0 up, pi/2 forward."""
        s = self.s
        a = np.array(s['arm'], float)
        q = curve(a[:, 0], a[:, 1:], t)
        x = s['sh_x'] + np.where(np.asarray(t) < 1, np.asarray(t) * s['upper'], s['upper'] + (np.asarray(t) - 1) * s['lower'])
        y = s['sh_y'] + q[..., 2] + (q[..., 0] + grow) * np.cos(ph)
        f = q[..., 3] + (q[..., 1] + grow) * np.sin(ph) + 0.004 * np.maximum(0, np.asarray(t) - 1)
        return np.stack(np.broadcast_arrays(sg * x, y, -f), -1)

    def arm_w(self, k, t):
        t = np.asarray(t, float)
        up, lo, ha = smooth(-0.30, 0.18, t), smooth(0.86, 1.14, t), smooth(1.90, 2.06, t)
        return self.W(len(t), (f'clavicle_{k}', 1 - up), (f'upperarm_{k}', up * (1 - lo)), (f'lowerarm_{k}', lo * (1 - ha)), (f'hand_{k}', ha))

    def leg(self, sg, t, ph, prof, grow=0.0):
        """A point on the leg. t: 0 hip, 1 knee, 2 ankle. ph = 0 front, + outside. prof rows: (t, rx, rf, out, fwd)"""
        s = self.s
        a = np.array(prof, float)
        q = curve(a[:, 0], a[:, 1:], t)
        t = np.asarray(t, float)
        y = np.where(t < 1, s['hip_y'] + (s['knee_y'] - s['hip_y']) * t, s['knee_y'] + (s['ankle_y'] - s['knee_y']) * (t - 1))
        x = s['hip_x'] + q[..., 2] + (q[..., 0] + grow) * spow(np.sin(ph), 0.9)
        f = q[..., 3] + (q[..., 1] + grow) * spow(np.cos(ph), 0.9)
        return np.stack(np.broadcast_arrays(sg * x, y, -f), -1)

    def leg_w(self, k, t, top=0.0):
        t = np.asarray(t, float)
        th, ca, fo = smooth(-0.25, 0.22, t), smooth(0.80, 1.20, t), smooth(1.90, 2.05, t)
        return self.W(len(t), ('pelvis', 1 - th), (f'thigh_{k}', th * (1 - ca)), (f'calf_{k}', ca * (1 - fo)), (f'foot_{k}', fo))

    # skin ---------------------------------------------------------------------
    def shade(self, k):
        return np.clip(self.skin * np.array([1, 0.94, 0.94]) ** ((1 - k) * 6) * (0.4 + 0.6 * k), 0, 1)

    def hands(self):
        s = self.s
        for k, sg in SIDES:
            p = [q for q in self.src.of('_Body_00') if q['P'][:, 1].min() > 1.3 and np.abs(q['P'][:, 0]).min() > 0.5][0]
            I = p['I'][(p['P'][p['I'], 0] * sg > 0).all(1)]
            used, I = np.unique(I, return_inverse=True)
            w0 = self.src.world
            P = self.pos(f'hand_{k}') + (p['P'][used] - w0[f'hand_{k}']) * s['hand']
            names = [self.src.nodes[p['skin'][j]].get('name') for j in range(len(p['skin']))]
            W = np.zeros((len(P), 200))
            for c in range(4):
                for r, v in enumerate(used):
                    if p['W'][v, c] > 0:
                        W[r, self.idx[names[p['J'][v, c]] if names[p['J'][v, c]] in self.idx else f'hand_{k}']] += p['W'][v, c]
            col = np.broadcast_to(self.skin, P.shape).copy()
            g = s.get('glove')
            d = np.abs(P[:, 0]) - abs(self.pos(f'hand_{k}')[0])
            reach = np.abs(self.pos(f'middle_01_{k}')[0]) - abs(self.pos(f'hand_{k}')[0])
            part = self.add(P, I.reshape(-1, 3), col, W, cls=SKIN, smooth_n=True, orient=False)
            if g is not None:  # a glove without finger tips: a thicker copy of the palm and first joints
                lim = reach * 1.42
                T = I.reshape(-1, 3)
                T = T[(d[T] < lim).all(1)]
                self.add(P + part['S'] * 0.0055, T, rgb(g), W, smooth_n=True, orient=False)
            self.hand_reach = reach

    def arms(self, t1=1.98):
        t = np.array([-0.38, -0.2, 0.0, 0.14, 0.3, 0.46, 0.62, 0.8, 0.93, 1.05, 1.18, 1.34, 1.55, 1.78, t1])
        ph = np.linspace(0, 2 * np.pi, 14, endpoint=False)
        for k, sg in SIDES:
            rings = np.stack([self.arm(sg, tt, ph) for tt in t])
            c = np.broadcast_to(self.skin, rings.shape).copy()
            under = smooth(0.2, 1.0, -np.cos(ph))[None, :, None]
            c = c * (1 - 0.10 * under)
            self.loft(rings, c, self.arm_w(k, t), cls=SKIN, smooth_n=True)

    def neck(self, r, y0=None):
        s = self.s
        ny, hy = s['neck_y'], s['head_y']
        ys = np.array([ny - 0.10, ny - 0.045, ny - 0.012, ny + 0.02, hy + 0.0, hy + 0.05])
        rx = np.array([r * 2.5, r * 1.75, r * 1.22, r, r * 0.97, r * 0.9])
        rf = np.array([r * 1.35, r * 1.2, r * 1.08, r * 1.0, r * 1.0, r * 0.9])
        cf = np.array([-0.0, -0.006, -0.012, -0.012, -0.012, -0.012])
        th = np.linspace(0, 2 * np.pi, 14, endpoint=False)
        rings = np.stack([np.stack([rx[i] * np.sin(th), np.full(14, ys[i]), -(cf[i] + rf[i] * np.cos(th))], -1) for i in range(len(ys))])
        c = np.stack([np.broadcast_to(self.skin * (1 if i < 4 else 0.82), (14, 3)) for i in range(len(ys))])
        w = self.W(len(ys), ('spine_03', [1, 1, .6, .2, 0, 0]), ('neck_01', [0, 0, .4, .8, .5, 0]), ('Head', [0, 0, 0, 0, .5, 1]))
        self.loft(rings, c, w, cls=SKIN, smooth_n=True)

    def chest(self, y0, y1):
        """Bare chest under an open collar."""
        th = np.linspace(-np.pi, np.pi, 18, endpoint=False)
        ys = np.linspace(y0, y1, 7)
        rings = np.stack([self.torso(y, th, -0.004) for y in ys])
        c = np.broadcast_to(self.skin, rings.shape)
        self.loft(rings, c, self.torso_w(rings.reshape(-1, 3)).reshape(len(ys), 18, -1), cls=SKIN, smooth_n=True)

    # clothes ------------------------------------------------------------------
    def vest(self, colour, y0, neckline, grow=0.008, n=22, rows=8, trim=None, trim_w=0.016, jitter=0.05, wrap=None, flat=True, hem=0.8):
        """A sleeveless top. neckline(th) = height of its upper edge. colour(v, th) -> colours."""
        th = np.linspace(-np.pi, np.pi, n, endpoint=False) + np.pi / n
        top = np.array([neckline(t) for t in th])
        v = np.linspace(0, 1, rows) ** 0.9
        rings, cols = [], []
        for i, q in enumerate(v):
            y = y0 + (top - y0) * q
            bump = 0.0022 * np.where((np.arange(n) + i) % 2, 1, -1) * (0 < i < rows - 1)
            rings.append(self.torso(y, th, grow + bump))
            cols.append(colour(np.full(n, q), th))
        inner = self.torso(top - 0.004, th, grow - 0.012)
        rings.append(inner)
        cols.append(cols[-1] * 0.5)
        rings = np.stack(rings)
        W = self.torso_w(rings.reshape(-1, 3)).reshape(rows + 1, n, -1)
        self.loft(rings, np.stack(cols), W, cap=(True, False), jitter=jitter)
        if trim is not None:  # a raised edge along the neckline
            tt = np.linspace(-np.pi, np.pi, n * 2, endpoint=False)
            yy = np.array([neckline(t) for t in tt])
            out = self.torso(yy, tt, grow + 0.008)
            low = self.torso(yy - trim_w, tt, grow + 0.009)
            lin = self.torso(yy - trim_w, tt, grow - 0.004)
            tin = self.torso(yy + 0.002, tt, grow - 0.008)
            self.ringband(np.stack([low, out, tin, lin]), rgb(trim), lambda P: self.torso_w(P))

    def ringband(self, quad, colour, wfn, **kw):
        """A closed band: quad (4, N, 3) are the corners of its cross-section along the loop."""
        q, n = quad.shape[:2]
        P = quad.transpose(1, 0, 2).reshape(-1, 3)
        T = []
        for k in range(n):
            for j in range(q):
                a, b = k * q + j, k * q + (j + 1) % q
                c, d = ((k + 1) % n) * q + j, ((k + 1) % n) * q + (j + 1) % q
                T += [[a, b, d], [a, d, c]]
        C = np.asarray(colour, float)
        if C.ndim == 2 and len(C) == n:
            C = np.repeat(C, q, axis=0)
        T = np.array(T)
        # outward: the band's own section centre decides
        cen = np.repeat(P.reshape(n, q, 3).mean(1), q, axis=0)
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        if np.einsum('ij,ij->i', a - cen[T[:, 0]], np.cross(b - a, c - a)).sum() < 0:
            T = T[:, [0, 2, 1]]
        return self.add(P, T, C, wfn(P), orient=False, **kw)

    def armhole(self, colour, width=0.018, grow=0.012, t=0.02):
        ph = np.linspace(0, 2 * np.pi, 14, endpoint=False)
        dt = width / self.s['upper']
        for k, sg in SIDES:
            q = np.stack([self.arm(sg, t - dt, ph, grow), self.arm(sg, t + dt, ph, grow), self.arm(sg, t + dt, ph, -0.006), self.arm(sg, t - dt, ph, -0.006)])
            self.ringband(q, rgb(colour), lambda P, k=k: self.W(len(P), (f'clavicle_{k}', 0.55), (f'upperarm_{k}', 0.45)))

    def cuff(self, sg, k, t0, t1, colour, grow=0.008, n=12, strips=0, dark=None, slant=0.0, cls=CLOTH, flare=0.0, jitter=0.05):
        """Something around the arm: a bracer, or bandage strips."""
        ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
        if strips:
            edges = np.linspace(t0, t1, strips + 1)
            for i in range(strips):
                a, b = edges[i], edges[i + 1] + (t1 - t0) / strips * 0.16
                sl = slant * (1 if i % 2 else -0.6) * np.sin(ph + i * 1.3)
                g = grow * (1.0 + 0.22 * (i % 2))
                rings = [self.arm(sg, a + sl, ph, g * 0.55), self.arm(sg, a + (b - a) * 0.25 + sl, ph, g * 1.15), self.arm(sg, b - (b - a) * 0.1 + sl, ph, g), self.arm(sg, b + sl, ph, 0.0)]
                c = rgb(colour) * (1 if i % 2 else 0.90)
                cs = np.stack([c * 0.62, c, c, c * 0.8])
                self.loft(np.stack(rings), cs, self.arm_w(k, [a, a, b, b]), jitter=jitter)
        else:
            tt = np.array([t0, t0 + (t1 - t0) * 0.06, (t0 + t1) / 2, t1 - (t1 - t0) * 0.06, t1])
            gg = grow + np.array([-0.4 * grow, 0, 0, flare, flare - 0.4 * grow])
            rings = np.stack([self.arm(sg, tt[i], ph, gg[i]) for i in range(5)])
            self.loft(rings, rgb(colour), self.arm_w(k, tt), cls=cls, jitter=jitter)

    def trousers(self, prof, colour, t_end, folds=0.012, n=10, rows=8, jitter=0.06, y_top=None):
        """Loose trousers: a hip piece and two legs with cloth folds that gather at the end."""
        s = self.s
        t = np.concatenate([[-0.16, -0.02], np.linspace(0.14, t_end, rows)])
        ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
        rng = np.random.default_rng(5)
        for k, sg in SIDES:
            rings, cols = [], []
            for i, tt in enumerate(t):
                near = smooth(0.35, t_end, tt) * (1 - 0.7 * smooth(t_end - 0.12, t_end, tt))
                f = folds * (0.35 + near) * np.where((np.arange(n) + i) % 2, 1, -1) * rng.uniform(0.5, 1.3, n)
                if i == 0:
                    f = f * 0
                off = 0.10 * (0.2 + near) * np.sin(ph * 2 + i * 2.2) * (1 / len(t))
                rings.append(self.leg(sg, np.clip(tt + off, -0.3, t_end + 0.02), ph, prof, f))
                cols.append(colour(np.full(n, tt / t_end), ph) * (1 + np.clip(f / max(folds, 1e-6), -1, 1) * 0.07)[:, None])
            rings = np.stack(rings)
            self.loft(rings, np.stack(cols), self.leg_w(k, t), jitter=jitter)
        # hips
        ph = np.linspace(-np.pi, np.pi, 18, endpoint=False)
        ys = np.array([s['hip_y'] - 0.105, s['hip_y'] - 0.075, s['hip_y'] - 0.03, s['hip_y'] + 0.035, y_top])
        hx = s['hip_x']
        r0 = prof[0][1]
        hw = np.array([0.03, hx * 0.8, hx + r0 * 0.72, hx + r0 * 0.56, np.interp(y_top, *np.array(s['torso'])[:, :2].T) + 0.004])
        fd = np.array([0.05, prof[0][2] * 0.92, prof[0][2] * 1.02, prof[0][2] * 1.0, np.interp(y_top, np.array(s['torso'])[:, 0], np.array(s['torso'])[:, 2]) + 0.006])
        rings = np.stack([np.stack([hw[i] * spow(np.sin(ph), 0.9), np.full(18, ys[i]), -(fd[i] * spow(np.cos(ph), 0.9)) + 0.004], -1) for i in range(5)])
        c = np.stack([colour(np.full(18, max(0, 0.12 - 0.05 * i)), ph) for i in range(5)])
        P = rings.reshape(-1, 3)
        side = 0.45 * smooth(0.02, hx, np.abs(P[:, 0])) * (1 - smooth(s['hip_y'] - 0.02, s['hip_y'] + 0.05, P[:, 1]))
        W = self.W(len(P), ('pelvis', 1 - side), ('thigh_l', np.where(P[:, 0] < 0, side, 0)), ('thigh_r', np.where(P[:, 0] > 0, side, 0)))
        self.loft(rings, c, W.reshape(5, 18, -1), jitter=jitter)

    def shin(self, prof, t0, t1, colour, strips, grow=0.004, slant=0.05, n=11, dark=0.62, jitter=0.05, alt=0.9):
        """Bandage strips around the lower leg."""
        ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
        for k, sg in SIDES:
            edges = np.linspace(t0, t1, strips + 1)
            for i in range(strips):
                a, b = edges[i], edges[i + 1] + (t1 - t0) / strips * 0.18
                sl = slant * (1 if i % 2 else -1) * np.sin(ph + 0.6 + i)
                g = grow + 0.0035 * (i % 2)
                rings = np.stack([self.leg(sg, a + sl, ph, prof, g - 0.006), self.leg(sg, a + (b - a) * 0.2 + sl, ph, prof, g + 0.002), self.leg(sg, b - (b - a) * 0.12 + sl, ph, prof, g), self.leg(sg, b + sl, ph, prof, g - 0.008)])
                c = rgb(colour[i % len(colour)] if isinstance(colour, (list, tuple)) else colour) * (1 if i % 2 else alt)
                self.loft(rings, np.stack([c * dark, c, c, c * 0.8]), self.leg_w(k, [a, a, b, b]), jitter=jitter)

    def legband(self, prof, t0, t1, colour, grow=0.012, n=11, jitter=0.05, tilt=0.0):
        ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
        for k, sg in SIDES:
            sl = tilt * np.sin(ph)
            m = (t0 + t1) / 2
            rings = np.stack([self.leg(sg, t0 + sl, ph, prof, -0.004), self.leg(sg, t0 + sl, ph, prof, grow * 0.75), self.leg(sg, m + sl, ph, prof, grow * 1.1), self.leg(sg, t1 + sl, ph, prof, grow * 0.75), self.leg(sg, t1 + sl, ph, prof, -0.004)])
            c = rgb(colour)
            self.loft(rings, np.stack([c * .6, c * .9, c, c * .85, c * .6]), self.leg_w(k, [t0, t0, m, t1, t1]), jitter=jitter)

    def foot_w(self, k, f):
        toe = smooth(self.s['foot'] * 0.34, self.s['foot'] * 0.52, f)
        return self.W(len(np.atleast_1d(f)), (f'foot_{k}', 1 - toe), (f'ball_{k}', toe))

    def boot(self, colour, sole, width, height, toe_h, cap=None, lift=0.0):
        """A chunky boot: a thick bevelled sole and an angular upper."""
        s, L = self.s, self.s['foot']
        for k, sg in SIDES:
            cx = sg * s['hip_x']
            # outline of the sole, heel to toe
            u = np.array([0.0, 0.10, 0.30, 0.52, 0.74, 0.90, 1.0])
            wo = np.array([0.62, 0.82, 0.80, 0.94, 1.04, 0.86, 0.46]) * width
            wi = np.array([0.62, 0.80, 0.70, 0.80, 0.90, 0.80, 0.46]) * width
            f = -0.30 * L + u * L
            def outline(g, y):
                o = [V(cx + sg * (a + g), y, ff + (g if i == len(u) - 1 else -g if i == 0 else 0)) for i, (a, ff) in enumerate(zip(wo, f))]
                q = [V(cx - sg * (a + g), y, ff + (g if i == len(u) - 1 else -g if i == 0 else 0)) for i, (a, ff) in enumerate(zip(wi, f))]
                return np.array(o + q[::-1])
            th = 0.024
            rings = np.stack([outline(-0.004, 0.0), outline(0.005, 0.006), outline(0.006, th - 0.004), outline(0.0, th)])
            ff = -rings[0, :, 2]
            W = np.stack([self.foot_w(k, ff)] * 4)
            c = rgb(sole)
            self.loft(rings, np.stack([c * .5, c * .85, c, c * .9]), W, jitter=0.04)
            # upper: sections along the foot
            h = np.array([0.72, 0.96, 1.0, 0.74, 0.60, 0.52, 0.30]) * np.array([height, height, height, height, toe_h / 0.6, toe_h / 0.6, toe_h / 0.6])
            m = 10
            a = np.linspace(0, np.pi, m)
            rings, cols = [], []
            for i in range(len(u)):
                sx = np.where(np.cos(a) > 0, wo[i], wi[i]) * 0.98
                y = th - 0.002 + (h[i] - th) * np.sin(a) ** 0.62
                x = cx + sg * sx * spow(np.cos(a), 0.62) * (1 - 0.12 * np.sin(a))
                pull = 0.018 * np.sin(a) * (1 if i == 0 else 0) - 0.02 * np.sin(a) * (1 if i == len(u) - 1 else 0)
                rings.append(np.stack([x, y, -(f[i] + pull)], -1))
                cc = rgb(cap) if cap is not None and i >= 5 else rgb(colour)
                cols.append(np.broadcast_to(cc, (m, 3)) * (0.78 + 0.22 * np.sin(a))[:, None])
            rings = np.stack(rings)
            W = np.stack([np.repeat(self.foot_w(k, [f[i]]), m, 0) for i in range(len(u))])
            self.loft(rings, np.stack(cols), W, jitter=0.06)

    def footstrap(self, f0, f1, height, width, colour, grow=0.006, tilt=0.0, jitter=0.04):
        """A strap across the foot, from sole to sole."""
        s = self.s
        a = np.linspace(-0.12, np.pi + 0.12, 9)
        for k, sg in SIDES:
            cx = sg * s['hip_x']
            rows = []
            for ff in (f0, f1):
                hh = np.interp(ff / s['foot'], [-0.3, -0.1, 0.1, 0.3, 0.5, 0.7], height)
                ww = np.interp(ff / s['foot'], [-0.3, -0.1, 0.1, 0.3, 0.5, 0.7], np.array([.62, .82, .80, .92, 1.0, .5]) * width)
                y = 0.02 + (hh - 0.02) * np.maximum(np.sin(a), -0.1) ** 0.62 if False else 0.02 + (hh - 0.02) * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.62
                x = cx + sg * ww * spow(np.cos(a), 0.62) * (1 - 0.1 * np.sin(a))
                rows.append(np.stack([x, y, -(ff + tilt * np.cos(a))], -1))
            G = np.stack(rows)
            mid = np.array([cx, 0.02, 0])
            N = unit(np.stack([G[..., 0] - cx, G[..., 1] - 0.015, np.zeros(G.shape[:2])], -1))
            G = G + N * grow
            self.sheet(G, grow + 0.004, rgb(colour), np.stack([self.foot_w(k, -G[i, :, 2]) for i in range(2)]), N=N, jitter=jitter)

    def barefoot(self, width, height):
        """A bare foot with five toes."""
        s, L = self.s, self.s['foot']
        for k, sg in SIDES:
            cx = sg * s['hip_x']
            u = np.array([0.0, 0.08, 0.26, 0.46, 0.64, 0.80, 0.86])
            f = -0.30 * L + u * L
            wo = np.array([0.40, 0.66, 0.66, 0.80, 0.98, 0.96, 0.7]) * width
            wi = np.array([0.40, 0.64, 0.56, 0.62, 0.90, 0.96, 0.7]) * width
            h = np.array([0.55, 0.85, 1.0, 0.76, 0.52, 0.36, 0.28]) * height
            m = 12
            a = np.linspace(0, 2 * np.pi, m, endpoint=False)
            rings = []
            for i in range(len(u)):
                sx = np.where(np.cos(a) > 0, wo[i], wi[i])
                y = np.where(np.sin(a) > 0, h[i] * 0.3 + h[i] * 0.7 * np.abs(np.sin(a)) ** 0.8, h[i] * 0.3 - (h[i] * 0.3 - 0.003) * np.abs(np.sin(a)) ** 0.5)
                rings.append(np.stack([cx + sg * sx * spow(np.cos(a), 0.8), y, np.full(m, -f[i])], -1))
            W = np.stack([np.repeat(self.foot_w(k, [q]), m, 0) for q in f])
            self.loft(np.stack(rings), self.skin, W, cls=SKIN, smooth_n=True)
            for j in range(5):  # big toe inside
                o = -0.72 + j * 0.37
                r = (0.30 if j == 0 else 0.205 - 0.012 * j) * width
                c0 = V(cx + sg * o * width * 0.98, r * 0.9, f[-2] - 0.008 - 0.010 * j ** 1.3)
                self.blob(c0, (r, r * 0.92, r * (2.0 if j == 0 else 1.75)), self.skin, self.W(1, (f'ball_{k}', 1)), cls=SKIN)

    def sole(self, colour, width, th):
        """A flat sandal sole."""
        s, L = self.s, self.s['foot']
        for k, sg in SIDES:
            u = np.array([0.0, 0.10, 0.30, 0.52, 0.74, 0.90, 1.0])
            wo, wi = np.array([0.5, 0.78, 0.78, 0.92, 1.06, 0.98, 0.55]) * width, np.array([0.5, 0.76, 0.70, 0.78, 1.0, 1.0, 0.6]) * width
            f = -0.33 * L + u * L * 1.03
            cx = sg * s['hip_x']
            o = lambda g, y: np.array([V(cx + sg * (a + g), y, q) for a, q in zip(wo, f)] + [V(cx - sg * (a + g), y, q) for a, q in zip(wi, f)][::-1])
            r = np.stack([o(-0.003, 0.0), o(0.002, 0.004), o(0.002, th - 0.002), o(-0.002, th)])
            c = rgb(colour)
            self.loft(r, np.stack([c * .6, c * .9, c, c * 1.05]), np.stack([self.foot_w(k, -r[0, :, 2])] * 4))

    def pecs(self):
        """The edge of the chest muscles and the collar bones: soft shapes under the open collar."""
        for k, sg in SIDES:
            p = self.torso(np.array(1.19), np.array(sg * 0.42), -0.026)
            self.blob(p, (0.085, 0.060, 0.045), self.skin, self.W(1, ('spine_03', 0.7), (f'clavicle_{k}', 0.3)), cls=SKIN, n=12, m=7)

    def blob(self, c, r, colour, w, cls=CLOTH, n=8, m=5, smooth_n=True, jitter=0.0):
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        b = np.linspace(-np.pi / 2, np.pi / 2, m + 2)[1:-1]
        rings = np.stack([np.asarray(c) + np.stack([r[0] * np.cos(q) * np.cos(a), np.full(n, r[1] * np.sin(q)), r[2] * np.cos(q) * np.sin(a)], -1) for q in b])
        self.loft(rings, colour, np.repeat(w, m, 0), cls=cls, smooth_n=smooth_n, jitter=jitter)

    def belt(self, y, h, colour, grow=0.016, n=20, tilt=0.0, bulge=0.006, folds=0, jitter=0.05, thick=0.02):
        """A band around the waist."""
        th = np.linspace(-np.pi, np.pi, n, endpoint=False)
        off = tilt * np.cos(th)
        rows = max(2, folds + 1)
        v = np.linspace(-1, 1, rows * 2 - 1 if folds else 3)
        out = []
        for i, q in enumerate(v):
            b = bulge * (1 - q * q) if not folds else (bulge * 0.7 if i % 2 else -bulge * 0.3)
            out.append(self.torso(y + off + q * h / 2, th, grow + b))
        out = [self.torso(y + off - h / 2, th, grow - thick)] + out + [self.torso(y + off + h / 2, th, grow - thick)]
        rings = np.stack(out)
        c = rgb(colour)
        cs = np.stack([c * .5] + [c * (1.0 if (i % 2 or not folds) else 0.74) for i in range(len(v))] + [c * .6])
        W = self.W(1, ('pelvis', 0.55), ('spine_01', 0.45))
        self.loft(rings, cs, np.repeat(W, len(rings), 0), cap=(False, False), jitter=jitter)

    def slab(self, c, half, rot, colour, w, bevel=0.25, **kw):
        """A bevelled block (knots, buckles). rot: 3x3 columns = right, up, out."""
        x, y, z = half
        b = min(half) * bevel * 2
        ring = lambda sx, sy, d: np.array([[sx - b, -sy, d], [sx, -sy + b, d], [sx, sy - b, d], [sx - b, sy, d], [-sx + b, sy, d], [-sx, sy - b, d], [-sx, -sy + b, d], [-sx + b, -sy, d]])
        rings = np.stack([ring(x - b, y - b, -z), ring(x, y, -z + b), ring(x, y, z - b), ring(x - b, y - b, z)])
        rings = np.asarray(c) + rings @ np.asarray(rot).T
        col = rgb(colour)
        self.loft(rings, np.stack([col * .7, col * .85, col, col * 1.05]), np.repeat(w, 4, 0), **kw)

    def tail(self, name, parent, pts, widths, colour, normal, thick=0.007, segs=3, cols=4, fold=0.006, swallow=0.0, cfg=None, jitter=0.06, cls=CLOTH, edge=None, back=None, rows=None, glow_from=None, w_root=None):
        """A hanging strip of cloth with its own spring bones. pts: Bezier points; colour(v, u) -> colours."""
        rows = rows or segs * 2 + 2
        v = np.linspace(0, 1, rows)
        path = bezier(pts, v)
        joints = bezier(pts, np.linspace(0, 1, segs + 1))
        names = self.chain(name, parent, list(joints), **(cfg or {}))
        t, side, nrm = frames(path, normal)
        u = np.linspace(-1, 1, cols + 1)
        wv = curve(np.linspace(0, 1, len(widths)), widths, v)
        G = np.zeros((rows, cols + 1, 3))
        for i in range(rows):
            z = fold * np.where(np.arange(cols + 1) % 2, 1, -1) * (0.4 + v[i])
            G[i] = path[i] + side[i] * (u * wv[i] / 2)[:, None] + nrm[i] * z[:, None]
        if swallow:  # a pointed (+) or split (-) end
            G[-1] += t[-1] * (swallow * (1 - np.abs(u)) if swallow > 0 else -swallow * (np.abs(u) - 1))[:, None]
        C = np.stack([colour(np.full(cols + 1, q), u) for q in v])
        W = self.along(names, v * segs, w_root or parent)
        if glow_from is not None:
            cls = np.tile(np.repeat(np.where(v >= glow_from, GLOW, cls), cols + 1), 2)
        self.sheet(G, thick, C, W, N=np.broadcast_to(nrm[:, None], G.shape), cls=cls, jitter=jitter, back=back)
        if edge is not None:
            col, ew = edge
            for sgn in (-1, 1):
                line = np.vstack([G[i, 0 if sgn < 0 else -1] for i in range(rows)])
                self.piping(line, nrm, side, ew, thick, col, W, -sgn)
            e = G[-1]
            nn = np.broadcast_to(nrm[-1], e.shape)
            self.piping(e, nn, np.broadcast_to(-t[-1], e.shape), ew, thick, col, np.repeat(W[-1:], len(e), 0), 1)
        return names, G, nrm, W

    def piping(self, line, nrm, inward, width, thick, colour, W, sgn):
        """A raised border on the outside of a panel."""
        line, nrm = np.asarray(line, float), np.asarray(nrm, float)
        inn = np.asarray(inward, float) * sgn
        a = line - inn * 0.002 + nrm * 0.0035
        b = line + inn * width + nrm * 0.0035
        c = line + inn * width - nrm * (thick + 0.0025)
        d = line - inn * 0.002 - nrm * (thick + 0.0025)
        self.loft(np.stack([a, b, c, d], 1), rgb(colour), W, jitter=0.03)

    def rock(self, c, r, colour, w, seed, squash=(1, 1, 1), up=None, light=1.18):
        """A chiselled stone: a rounded lump cut by flat planes, with worn, lighter edges."""
        rng = np.random.default_rng(seed)
        phi = (1 + 5 ** 0.5) / 2
        v = [np.array(p, float) for p in ([-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1])]
        F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
        for _ in range(2):  # subdivide twice
            nf, mid = [], {}
            def m(a, b):
                key = (min(a, b), max(a, b))
                if key not in mid:
                    v.append((unit(v[a]) + unit(v[b])) / 2)
                    mid[key] = len(v) - 1
                return mid[key]
            for a, b, c2 in F:
                x, y, z = m(a, b), m(b, c2), m(c2, a)
                nf += [[a, x, z], [x, b, y], [z, y, c2], [x, y, z]]
            F = nf
        P = unit(np.array(v))
        planes = unit(rng.normal(size=(9, 3)))
        d = rng.uniform(0.62, 0.84, 9)
        cut = np.zeros(len(P), int) - 1
        for i in range(9):
            h = P @ planes[i]
            over = h > d[i]
            P[over] -= np.outer(h[over] - d[i], planes[i])
            cut[over] = i
        P = P * np.asarray(squash) * r
        if up is not None:
            P = P @ np.asarray(up).T
        P = P + np.asarray(c)
        base = rgb(colour)
        T = np.array(F)
        same = (cut[T[:, 0]] == cut[T[:, 1]]) & (cut[T[:, 1]] == cut[T[:, 2]]) & (cut[T[:, 0]] >= 0)
        tone_ = rng.uniform(0.86, 1.08, 9)
        C = np.where(same[:, None], base * tone_[cut[T[:, 0]]][:, None], base * light)
        self.add(P, T, C, np.repeat(w, len(P), 0), facet=0.95)

    # marks -----------------------------------------------------------------------
    def rune(self, pts, surface, wfn, width=0.007, colour=0xffa030, lift=0.003, sub=3, cls=GLOW):
        """A glowing line. pts in the surface's own two parameters."""
        pts = np.asarray(pts, float)
        fine = []
        for a, b in zip(pts[:-1], pts[1:]):
            fine += [a + (b - a) * q for q in np.linspace(0, 1, sub, endpoint=False)]
        fine = np.array(fine + [pts[-1]])
        P = surface(fine[:, 0], fine[:, 1])
        e = 1e-3
        du = surface(fine[:, 0] + e, fine[:, 1]) - P
        dv = surface(fine[:, 0], fine[:, 1] + e) - P
        N = unit(np.cross(du, dv))
        c = P.mean(0)
        N = N * np.sign(np.einsum('ij,ij->i', N, surface(fine[:, 0], fine[:, 1], 0.01) - P))[:, None]
        self.ribbon(P, N, width, lift, colour, wfn(P, fine), cls=cls)

    # head --------------------------------------------------------------------------
    def head(self, eye=(1.2, 1.45), eye_up=0.0, iris=None, white=(250, 246, 242), angry=0.4, tan=(1, 1, 1), brow=None, lash=0x241014, jaw=1.0, marks=None):
        """The face from the sample model: bigger, with bigger painted eyes, own brows and a few face shapes."""
        src, s = self.src, self.s
        h0, h1, k = src.world['Head'], self.pos('Head'), np.array(s['head'], float)
        ir = src.of('EyeIris')[0]
        cen = np.array([ir['P'][ir['P'][:, 0] < 0].mean(0), ir['P'][ir['P'][:, 0] > 0].mean(0)])

        def warp(p):
            p = p.copy()
            for c in cen:
                d = p - c
                far = np.sqrt((d[:, 0] / 0.044) ** 2 + (d[:, 1] / 0.036) ** 2 + (np.maximum(0, d[:, 2] - 0.01) / 0.05) ** 2)
                g = 1 - smooth(0.62, 1.45, far)
                p[:, 0] += d[:, 0] * (eye[0] - 1) * g
                p[:, 1] += (d[:, 1] * (eye[1] - 1) + eye_up) * g
            low = 1 - smooth(h0[1] - 0.05, h0[1] + 0.05, p[:, 1])
            p[:, 0] *= 1 + (jaw - 1) * low
            return h1 + (p - h0) * k

        def find(p, *names):
            for n in names:
                if n in p['shapes']:
                    return p['shapes'][n]
            return np.zeros_like(p['P'])

        self.face_warp = warp
        base = {}
        out = []
        targets = ['blink', 'shout', 'grit', 'hurt']

        def shapes(p):
            z = np.zeros_like(p['P'])
            b = find(p, 'EYE_Angry') * angry + find(p, 'MTH_Up') * 0.35
            blink = find(p, 'EYE_Close') - find(p, 'EYE_Angry') * angry
            shout = find(p, 'MTH_A') * 0.9 + find(p, 'EYE_Angry') * (0.8 - angry)
            grit = find(p, 'MTH_I') * 0.75 + find(p, 'EYE_Angry') * (0.9 - angry)
            hurt = find(p, 'EYE_Joy') * 0.9 + find(p, 'MTH_E') * 0.7 - find(p, 'EYE_Angry') * angry
            p0 = p['P'] + b
            w0 = warp(p0)
            return w0, [warp(p0 + d) - w0 for d in (blink, shout, grit, hurt)]

        def normals(P, I):
            n = np.zeros_like(P)
            fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
            _, weld = np.unique(np.round(P, 5), axis=0, return_inverse=True)
            acc = np.zeros((weld.max() + 1, 3))
            for c in range(3):
                np.add.at(acc, weld.ravel()[I[:, c]], fn)
            return unit(acc[weld.ravel()])

        def join(ps, rects=None):
            P, N, UV, T, M, off = [], [], [], [], [[], [], [], []], 0
            for i, p in enumerate(ps):
                q, d = shapes(p)
                n = normals(q, p['I'])
                if np.einsum('ij,ij->i', n, p['N']).mean() < 0:
                    n = -n
                P.append(q); N.append(n)
                uv = p['UV'].copy()
                if rects:
                    x, y, w, h = rects[i]
                    uv = np.clip(uv, 0.002, 0.998) * [w, h] + [x, y]
                UV.append(uv); T.append(p['I'] + off)
                for c in range(4):
                    M[c].append(d[c])
                off += len(q)
            n = off
            return {'P': np.vstack(P), 'N': np.vstack(N), 'UV': np.vstack(UV), 'T': np.vstack(T), 'W': self.W(n, ('Head', 1.0)), 'morphs': [np.vstack(m) for m in M], 'targets': targets}

        # the skin, painted
        skin = src.of('Face_00_SKIN')
        img = skin[0]['img'].convert('RGB')
        a = np.asarray(img, float)
        ref = a[int(a.shape[0] * 0.62), int(a.shape[1] * 0.5) - 90]
        lum = (a / ref).clip(0, 1.1)
        soft = 1 - (1 - lum) * np.array([0.75, 0.7, 0.7])
        a = np.clip(soft * self.skin * 255, 0, 255)
        img = Image.fromarray(a.astype(np.uint8))
        f = join(skin)
        cen_h = self.pos('Head') + V(0, 0.07 * k[1], -0.01)
        f['N'] = unit(f['N'] * 0.3 + unit((f['P'] - cen_h) * [1, 0.8, 1]) * 0.7)  # a calm, round face shade
        out.append({**f, 'name': 'hero_face', 'img': img, 'alpha': False})
        # eyes: white, iris, lines and mouth share one picture
        A = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
        rects = {}

        def tile(key, im, box):
            A.paste(im.resize(box[2:], Image.LANCZOS), box[:2])
            rects[key] = tuple(q / 1024 for q in box)
        wh = Image.new('RGBA', (512, 256))
        d = ImageDraw.Draw(wh)
        for y in range(256):
            d.line([(0, y), (512, y)], fill=tuple(int(c * (0.66 + 0.34 * smooth(70, 150, y))) for c in white) + (255,))
        tile('white', wh, (0, 0, 512, 256))
        tile('iris', self.paint_iris(ir, iris), (512, 0, 512, 256))
        ink = tuple(int(c * 255) for c in rgb(lash))
        for key, y in (('Eyeline', 256), ('Eyelash', 512)):
            im = src.of(key)[0]['img'].resize((1024, 256), Image.LANCZOS)
            al = im.getchannel('A').filter(ImageFilter.MaxFilter(5)).point(lambda q: 255 if q > 70 else 0)
            q = Image.new('RGBA', im.size, ink + (0,))
            q.putalpha(al.filter(ImageFilter.GaussianBlur(1)))
            tile(key, q, (0, y, 1024, 256))
        tile('Mouth', src.of('Mouth')[0]['img'], (0, 768, 256, 256))
        ps, rs = [], []
        for key, name in (('EyeWhite', 'white'), ('EyeIris', 'iris'), ('Eyeline', 'Eyeline'), ('Eyelash', 'Eyelash'), ('Mouth', 'Mouth')):
            for p in src.of(key):
                ps.append(p)
                rs.append(rects[name])
        out.append({**join(ps, rs), 'name': 'hero_eyes', 'img': A, 'alpha': True})
        self.faces = out
        self.face_T, self.face_P = f['T'], f['P']
        # back of the head
        sc = [p for p in src.of('_Body_00') if p['P'][:, 1].min() > h0[1] - 0.02][0]
        self.add(warp(sc['P']), sc['I'], self.skin, self.W(len(sc['P']), ('Head', 1.0)), cls=SKIN, smooth_n=True, orient=False)
        # inside: closes the view through the open back of the face
        c0 = self.pos('Head') + V(0, 0.045 * k[1], 0.012)
        self.blob(c0, (0.074 * k[0], 0.074 * k[1], 0.070 * k[2]), self.skin * 0.8, self.W(1, ('Head', 1.0)), cls=SKIN, n=12, m=7)
        if brow is not None:
            self.brows(src.of('Brow')[0], warp, find, angry, *brow)

    def paint_iris(self, ir, c):
        """c: (dark, mid, light, glow, slit)."""
        W, H = 1024, 512
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        src = ir['img'].resize((W, H)).getchannel('A').point(lambda v: 255 if v > 90 else 0)
        half = [src.crop((0, 0, W // 2, H)).getbbox(), src.crop((W // 2, 0, W, H)).getbbox()]
        for i, b in enumerate(half):
            x0, x1 = b[0] + i * W // 2, b[2] + i * W // 2
            y0, y1 = b[1], b[3]
            cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
            ys, xs = np.mgrid[0:H, 0:W]
            r = np.sqrt(((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2)
            v = (ys - y0) / (y1 - y0)
            col = ramp([(0, c[0]), (0.36, c[0]), (0.42, c[1]), (0.66, c[1]), (0.72, c[2]), (1, c[2])], v)
            col = np.where((r > 0.84)[..., None], rgb(c[0]) * 0.55, col)
            pup = np.sqrt(((xs - cx) / (rx * 0.36)) ** 2 + ((ys - cy) / (ry * 0.44)) ** 2) < 1
            col = np.where(pup[..., None], rgb(c[0]) * 0.35, col)
            a = np.asarray(im).astype(float).copy()
            on = r <= 1.0
            a[on, :3] = np.clip(col[on] * 255, 0, 255)
            a[on, 3] = 255
            im = Image.fromarray(a.astype(np.uint8))
            d = ImageDraw.Draw(im)
            hx, hy = cx - rx * 0.36, cy - ry * 0.40  # highlights: both eyes lit from the same side
            d.ellipse([hx - rx * 0.27, hy - ry * 0.27, hx + rx * 0.27, hy + ry * 0.27], fill=(255, 255, 255, 255))
            hx, hy = cx + rx * 0.38, cy + ry * 0.42
            d.ellipse([hx - rx * 0.13, hy - ry * 0.13, hx + rx * 0.13, hy + ry * 0.13], fill=(255, 255, 255, 255))
        return im

    def ray(self, x, y, back=False):
        """The face surface at (x, y), seen from the front. Returns points and normals."""
        P, T = self.face_P, self.face_T
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        out, nor = [], []
        for px, py in zip(np.atleast_1d(x), np.atleast_1d(y)):
            v0, v1 = b[:, :2] - a[:, :2], c[:, :2] - a[:, :2]
            v2 = np.array([px, py]) - a[:, :2]
            det = v0[:, 0] * v1[:, 1] - v0[:, 1] * v1[:, 0]
            det = np.where(np.abs(det) < 1e-12, 1e-12, det)
            u = (v2[:, 0] * v1[:, 1] - v2[:, 1] * v1[:, 0]) / det
            v = (v0[:, 0] * v2[:, 1] - v0[:, 1] * v2[:, 0]) / det
            hit = (u > -0.02) & (v > -0.02) & (u + v < 1.02)
            z = a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2])
            z = np.where(hit, z, 9)
            i = int(np.argmin(z))
            n = unit(np.cross(b[i] - a[i], c[i] - a[i]))
            out.append([px, py, z[i] if z[i] < 9 else P[:, 2].min() * 0.8])
            nor.append(n if n[2] < 0 else -n)
        return np.array(out), np.array(nor)

    def brows(self, p, warp, find, angry, colour, thick, tilt, lift=0.0, length=1.0):
        """Thick wedge brows. tilt > 0: inner ends down (fierce)."""
        q = warp(p['P'])
        for sg in (-1, 1):
            m = q[q[:, 0] * sg > 0]
            x0, x1 = np.abs(m[:, 0]).min(), np.abs(m[:, 0]).max()
            yc = m[:, 1].mean() + lift
            u = np.linspace(0, 1, 7)
            x = x0 + 0.001 + (x1 - x0) * length * u
            y = yc + tilt * (u - 0.42) + 0.010 * np.sin(u * np.pi) - 0.012 * u ** 3
            half = thick * np.array([0.78, 1.0, 1.0, 0.92, 0.78, 0.50, 0.08]) / 2
            lo, n0 = self.ray(sg * x, y - half)
            hi, n1 = self.ray(sg * x, y + half)
            n = unit(n0 + n1)
            f = 0.006
            G = np.stack([hi + n * f, (lo + hi) / 2 + n * (f + 0.003), lo + n * f, lo - n * 0.006, hi - n * 0.006], 1)
            self.loft(G, rgb(colour), self.W(7, ('Head', 1.0)), cls=HAIR, ink=False)

    def face_line(self, pts, width, colour, cls=GLOW, lift=0.002, taper=False):
        """A painted or glowing line on the face; pts are (x, y) relative to the eyes' centre height."""
        pts = np.asarray(pts, float)
        P, N = self.ray(pts[:, 0], pts[:, 1])
        self.ribbon(P, N, width, lift, colour, self.W(len(P), ('Head', 1.0)), cls=cls, taper=taper)

    # hair --------------------------------------------------------------------------
    def skull(self, c, r):
        """c: centre relative to the head joint, r: radii (x, y, f), both before the head scale."""
        k = np.array(self.s['head'], float)
        self.sk_c = self.pos('Head') + V(*(np.asarray(c) * k))
        self.sk_r = np.asarray(r) * k

    def on_skull(self, az, el, grow=1.0):
        """az: 0 front, 90 = the hero's right, 180 back. el: 90 = top. Degrees."""
        a, e = np.radians(az), np.radians(el)
        d = np.stack(np.broadcast_arrays(np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)), -1)
        p = d * self.sk_r * grow
        n = unit(d / self.sk_r)
        return self.sk_c + p * [1, 1, -1], n * [1, 1, -1]

    def cap(self, colour, line, grow=1.05, n=28, rows=7, root=None):
        """The hair on the scalp. line(az) = lowest elevation in degrees."""
        az = np.linspace(-180, 180, n, endpoint=False)
        low = np.array([line(a) for a in az])
        rings, cols = [], []
        for i in range(rows):
            v = i / (rows - 1)
            el = 88 + (low - 88) * v
            g = grow * (1 + 0.012 * np.where((np.arange(n) + i) % 2, 1, -1) * (0 < i < rows - 1))
            p, _ = self.on_skull(az, el, 1.0)
            p = self.sk_c + (p - self.sk_c) * np.broadcast_to(g, n)[:, None]
            rings.append(p)
            cols.append(np.broadcast_to(mix(colour, rgb(colour) * 0.72, v), (n, 3)))
        p, _ = self.on_skull(az, low - 3, 0.97)
        rings.append(p)
        cols.append(cols[-1] * 0.7)
        W = self.W(rows + 1, ('Head', 1.0))
        self.loft(np.stack(rings), np.stack(cols), W, cap=(True, False), cls=HAIR, jitter=0.05)

    def clump(self, az, el, aim, length, width, bend=(0, 0, 0), thick=0.5, tone=1.0, tip=None, bone='Head', rows=6, sink=0.92, spread=None, twist=0.0, mid=0.55, blunt=0.0, col=None):
        """One thick, tapered lock of hair. aim and bend: (right, up, forward)."""
        p0, n0 = self.on_skull(az, el, sink)
        aim = unit(np.array(aim, float)) * [1, 1, -1]
        bend = np.array(bend, float) * [1, 1, -1]
        pts = [p0, p0 + aim * length * mid, p0 + aim * length * 0.92 + bend * length]
        t = np.linspace(0, 1, rows)
        path = bezier(pts, t)
        up = unit(n0 * 0.9 + (path - self.sk_c) * 1.2 / np.linalg.norm(path - self.sk_c, axis=1, keepdims=True))
        tan, side, nrm = frames(path, up)
        w = width / 2 * curve([0, 0.28, 0.62, 1], [0.86, 1.0, 0.70, blunt], t)
        h = w * thick
        tw = np.linspace(0, twist, rows)[:, None]
        sd = side * np.cos(tw) + nrm * np.sin(tw)
        nr = nrm * np.cos(tw) - side * np.sin(tw)
        w, h = w[:, None], h[:, None]
        off = 0.18 * w
        ring = np.stack([path + sd * w, path + sd * w * 0.42 + nr * h * 0.86, path + nr * h * 1.12 - sd * off, path - sd * w * 0.66 + nr * h * 0.62, path - sd * w, path - nr * h * 0.7], 1)
        c = col or self.hair
        base = ramp([(0, c[0]), (0.42, c[1]), (1, c[2])], t) * tone
        if tip is not None:
            base = np.where((t > 0.80)[:, None], rgb(tip), base)
        C = np.repeat(base[:, None], 6, 1) * np.array([0.92, 1.04, 1.12, 1.0, 0.86, 0.66])[None, :, None]
        if isinstance(bone, str):
            W = self.W(rows, (bone, 1.0))
        else:
            W = bone(path, t)
        self.loft(ring, C, W, cls=HAIR, jitter=0.05)
        return path

    def lock(self, az, el, via, to, width, bone='Head', thick=0.4, tone=1.0, col=None, rows=9, grow=1.0, blunt=0.0):
        """A long lock from the scalp through 'via' to the point 'to': (right, up, forward) from the skull centre in metres."""
        p0, _ = self.on_skull(az, el, grow)
        a, b = self.sk_c + np.array(via) * [1, 1, -1], self.sk_c + np.array(to) * [1, 1, -1]
        t = np.linspace(0, 1, rows)
        path = bezier([p0, a, (a + b) / 2 + (a - p0) * 0.15, b], t)
        tan, side, nrm = frames(path, unit((path - self.sk_c) * [1, 0.35, 1] + [0, 0.02, 0]))
        w = (width / 2 * curve([0, 0.3, 0.65, 1], [0.8, 1.0, 0.78, blunt], t))[:, None]
        ring = np.stack([path + side * w, path + side * w * 0.42 + nrm * w * thick * 0.86, path + nrm * w * thick * 1.12 - side * w * 0.18, path - side * w * 0.66 + nrm * w * thick * 0.62, path - side * w, path - nrm * w * thick * 0.7], 1)
        c = col or self.hair
        C = np.repeat((ramp([(0, c[1]), (0.35, c[2]), (1, c[0])], t) * tone)[:, None], 6, 1) * np.array([0.92, 1.04, 1.12, 1.0, 0.86, 0.66])[None, :, None]
        self.loft(ring, C, self.W(rows, (bone, 1.0)) if isinstance(bone, str) else bone(path, t), cls=HAIR, jitter=0.05)

    def mane(self, rows, flow, bone, seed=3, **kw):
        """Rings of locks that overlap like feathers. rows: (el, [az...] or (count, from, to), length, width)."""
        rng = np.random.default_rng(seed)
        for el, az, ln, wd in rows:
            if isinstance(az, tuple):
                n, a0, a1 = az
                az = a0 + (a1 - a0) * (np.arange(n) + 0.5) / n + rng.uniform(-0.28, 0.28, n) * (a1 - a0) / n
            for a in az:
                e = el + rng.uniform(-5, 5)
                aim, bend = flow(a, e)
                self.clump(a, e, np.array(aim) + rng.uniform(-0.12, 0.12, 3), ln * rng.uniform(0.78, 1.32), wd * rng.uniform(0.86, 1.2), bend=bend, bone=bone(a, e), tone=rng.uniform(0.90, 1.08), **kw)

    def hair_bone(self, name, az, el, aim, length, **cfg):
        """A spring for a group of locks. Returns a weight function."""
        p, _ = self.on_skull(az, el, 0.9)
        d = unit(np.array(aim, float)) * [1, 1, -1] * length
        nm = self.chain(name, 'Head', [p, p + d], **{'stiff': 0.55, 'drag': 0.35, 'grav': 0.1, 'limit': 0.35, **cfg})[0]

        def weights(path, t):
            s = 0.85 * smooth(0.1, 0.9, t)
            return self.W(len(t), ('Head', 1 - s), (nm, s))
        return weights
    # shared costume shapes ------------------------------------------------------------
    def coil(self, y, rx, rf, cf, h, w, colour, tilt=0.0, seed=1, n=16, bones=(('spine_03', 0.65), ('neck_01', 0.35)), twist=0.35):
        """A roll of cloth around the neck."""
        rng = np.random.default_rng(seed)
        th = np.linspace(-np.pi, np.pi, n, endpoint=False)
        a = np.linspace(0, 2 * np.pi, 6, endpoint=False) + 0.3
        quad = []
        lump = rng.uniform(0.84, 1.16, n)
        for q in a:
            r = 1 + w * np.cos(q + twist * th) * lump
            quad.append(np.stack([(rx + w * np.cos(q) * lump) * np.sin(th), y + tilt * np.cos(th) + h * np.sin(q + twist * np.sin(th * 2)) * lump, -(cf + (rf + w * np.cos(q) * lump) * np.cos(th))], -1))
        c = np.stack([rgb(colour) * v for v in (1.05 - 0.22 * (np.arange(n) % 2))])
        self.ringband(np.stack(quad), c, lambda P: self.W(len(P), *bones), jitter=0.10)

    def panel(self, name, th, y, length, widths, colour, flare=0.05, grow=0.03, segs=3, root='pelvis', drift=0.0, **kw):
        """Cloth that hangs from the belt at the angle th."""
        p = self.torso(y, th, grow)
        o = V(np.sin(th), 0, np.cos(th))
        s = V(np.cos(th), 0, -np.sin(th))
        pts = [p, p + o * flare * 1.0 + V(0, -length * 0.28, 0) + s * drift * 0.3, p + o * flare * 1.12 + V(0, -length, 0) + s * drift]
        cfg = {'stiff': 0.22, 'drag': 0.28, 'grav': 1.0, 'limit': 1.5, 'hit': 1, **kw.pop('cfg', {})}
        return self.tail(name, root, pts, widths, colour, o, segs=segs, cfg=cfg, **kw)

    def spike(self, p, d, length, width, side, colours, w, cls=CLOTH, bend=(0, 0, 0), rows=4, thick=0.3):
        """A flat tapered tongue (flame, crystal)."""
        p, d, side = np.asarray(p, float), unit(d), unit(side)
        n = unit(np.cross(d, side))
        t = np.linspace(0, 1, rows)
        path = p + d * length * t[:, None] + np.asarray(bend, float) * (t ** 2)[:, None]
        q = (width / 2 * curve([0, 0.3, 1], [0.7, 1, 0.0], t))[:, None]
        ring = np.stack([path + side * q, path + n * q * thick, path - side * q, path - n * q * thick], 1)
        self.loft(ring, ramp([(i / (len(colours) - 1), c) for i, c in enumerate(colours)], t), np.repeat(w, rows, 0), cls=cls, ink=cls != GLOW, jitter=0.06)

    def crystal(self, p, d, length, r, colours, w, n=6, tip=0.35, cls=ICE):
        d = unit(d)
        s = unit(np.cross(d, [0.3, 0.9, 0.2]))
        u = np.cross(s, d)
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        ring = lambda k, q: np.asarray(p) + d * length * k + (np.cos(a)[:, None] * s + np.sin(a)[:, None] * u) * r * q
        self.loft(np.stack([ring(0, 0.7), ring(0.12, 1.0), ring(1 - tip, 0.86), ring(1, 0.04)]), ramp([(0, colours[0]), (1, colours[1])], np.array([0, 0.1, 0.65, 1])), np.repeat(w, 4, 0), cls=cls, jitter=0.10)


def basis(out, up=(0, 1, 0)):
    """Columns: right, up, out."""
    o = unit(out)
    r = unit(np.cross(up, o))
    return np.stack([r, np.cross(o, r), o], 1)


def grad(*stops):
    """A colour along the length, with an optional darker border."""
    st = [(p, rgb(c)) for p, c in stops]
    return lambda v, u: ramp(st, v)


# ---- the heroes (colours and shapes from references/heroes/<id>/) -------------
def ember():
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.79, knee_y=0.43, ankle_y=0.095, sh_y=1.245, sh_x=0.158, neck_y=1.295, head_y=1.372, head_f=0.004, hip_x=0.098,
        upper=0.205, lower=0.20, hand=1.62, foot=0.285, head=(1.46, 1.40, 1.42), skin=0xc8875f, glove=0x33272b,
        torso=[(0.70, .150, .108, .114, 0), (0.85, .144, .100, .106, 0), (0.93, .114, .087, .089, 0), (1.04, .134, .098, .092, 0), (1.14, .156, .112, .102, 0),
               (1.21, .163, .104, .104, 0), (1.262, .152, .076, .088, -.004), (1.298, .098, .056, .072, -.008), (1.34, .058, .050, .056, -.010)],
        arm=[(-0.38, .040, .045, -.012, 0), (-0.1, .056, .054, -.004, 0), (0.12, .059, .056, .002, 0), (0.32, .049, .049, 0, .001), (0.55, .047, .048, 0, .003), (0.85, .037, .037, 0, 0),
             (1.0, .036, .035, 0, -.002), (1.25, .043, .040, 0, .002), (1.6, .035, .032, 0, .002), (2.0, .027, .030, 0, 0)]), seed=11)
    red, orange, dark = rgb(0xa83a24), rgb(0xcf6a2c), rgb(0x3a2b2f)
    h.arms(); h.neck(0.050); h.chest(1.08, 1.285)

    def neckline(t):
        return 1.300 - 0.125 * (1 - smooth(0.0, 0.62, abs(t))) - 0.004 * np.cos(t)
    h.vest(lambda v, th: mix(0x8f2618, red, smooth(0, 0.55, v)) * (1 + 0.10 * np.cos(th * 3 + v * 5))[:, None], 0.86, neckline, grow=0.010, trim=0x4a1a1c, trim_w=0.020)
    h.armhole(0x4a1a1c)
    vs = lambda a, b, g=0.0: h.torso(a, b, 0.013 + g)
    tw = lambda P, _: h.torso_w(P)
    h.rune([(1.20, 0.30), (1.13, 0.02), (1.05, -0.32), (0.96, -0.66)], vs, tw, width=0.036, colour=orange, lift=0.007, cls=CLOTH)
    h.rune([(1.185, -0.28), (1.14, -0.08)], vs, tw, width=0.034, colour=orange * 0.86, lift=0.005, cls=CLOTH)
    # waist: dark wrap, sash with a knot, hanging ends
    h.belt(0.968, 0.050, 0x2c2126, grow=0.013, tilt=0.006)
    h.belt(0.928, 0.052, 0x352930, grow=0.017, tilt=-0.006)
    h.belt(0.893, 0.034, 0xb4451f, grow=0.027, tilt=-0.007, thick=0.03)
    h.belt(0.872, 0.030, 0xc9561f, grow=0.031, tilt=0.004, thick=0.03)
    kp = h.torso(0.885, 0.32, 0.048)
    pel = h.W(1, ('pelvis', 0.7), ('spine_01', 0.3))
    h.slab(kp, (0.034, 0.028, 0.022), basis(V(0.32, 0, 1), (0.25, 1, 0)), 0xd45a22, pel, bevel=0.3, jitter=0.06)
    h.slab(kp + V(-0.032, 0.016, 0.0), (0.026, 0.015, 0.014), basis(V(0.1, 0, 1), (0.9, 1, 0)), 0xb8431c, pel, bevel=0.3, jitter=0.06)
    h.slab(kp + V(0.036, 0.012, -0.006), (0.024, 0.015, 0.014), basis(V(0.6, 0, 1), (-0.7, 1, 0)), 0xb8431c, pel, bevel=0.3, jitter=0.06)
    fire = grad((0, 0xb63c1a), (0.45, 0xd4601c), (1, 0xee8f2c))
    drk = grad((0, 0x2a2024), (1, 0x43353a))
    for sg, nm in ((-1, 'l'), (1, 'r')):
        h.panel(f'sk_{nm}', sg * 1.35, 0.89, 0.33, [0.17, 0.21, 0.17], drk, flare=0.085, grow=0.022, swallow=0.05)
        h.panel(f'sf_{nm}', sg * 0.86, 0.885, 0.29, [0.10, 0.17, 0.15], fire, flare=0.085, grow=0.036, swallow=0.07, drift=sg * 0.05)
        h.panel(f'sb_{nm}', sg * 2.45, 0.885, 0.31, [0.13, 0.18, 0.12], grad((0, 0x8c241a), (0.6, 0xb4301c if sg < 0 else 0xd4601c), (1, 0xd04a20 if sg < 0 else 0xf09a30)), flare=0.075, grow=0.030, swallow=0.08, drift=-sg * 0.03)
    h.panel('tie_a', 0.22, 0.875, 0.27, [0.045, 0.062, 0.058], grad((0, 0x4a3034), (1, 0x36292d)), flare=0.045, grow=0.052, swallow=0.03, cols=2)
    h.panel('tie_b', 0.46, 0.875, 0.20, [0.040, 0.055, 0.050], fire, flare=0.05, grow=0.056, swallow=0.04, cols=2, drift=0.03)
    # legs
    pr = [(-0.3, .078, .086, -.012, 0), (0.0, .088, .098, .000, 0), (0.35, .106, .110, .010, .002), (0.8, .122, .122, .018, .006), (1.05, .132, .130, .020, .006), (1.25, .128, .128, .018, 0), (1.40, .096, .098, .010, -.004), (1.48, .060, .064, 0, -.006)]
    h.trousers(pr, lambda v, ph: mix(0x4a3a3c, 0x33272a, smooth(0.1, 1, v)) * (1 + 0.10 * np.cos(ph))[:, None], 1.46, folds=0.013, y_top=0.93)
    sh = [(1.2, .062, .064, 0, 0), (1.4, .058, .062, 0, -.004), (1.7, .050, .054, 0, -.010), (2.0, .050, .056, 0, -.012)]
    h.legband(sh, 1.40, 1.52, 0xc8421e, grow=0.016)
    h.shin(sh, 1.50, 1.98, (0x3d3236, 0x33292d), 5, grow=0.006)
    h.legband(sh, 1.66, 1.72, 0xb8391c, grow=0.014, tilt=0.03)
    h.boot(0x392d32, 0xc4521f, 0.057, 0.122, 0.066)
    h.footstrap(0.085, 0.118, [.11, .115, .105, .082, .064, .05], 0.058, 0xb8391c)
    h.footstrap(0.015, 0.040, [.11, .118, .112, .082, .064, .05], 0.059, 0x4a3a40)
    # arms: bandage, runes
    for k, sg in SIDES:
        h.cuff(sg, k, 1.50, 2.02, 0xa89682, strips=4, grow=0.008, slant=0.05)
        q = lambda a, b, g=0.0, sg=sg: h.arm(sg, a, b, g)
        aw = lambda P, f, k=k: h.arm_w(k, f[:, 0])
        o = np.pi / 2 + 0.1
        h.rune([(1.05, o + .15), (1.18, o + .85), (1.40, o + .55), (1.44, o - .25), (1.28, o - .55), (1.19, o - .10), (1.30, o + .18)], q, aw, width=0.0085, colour=0xff8420)
        h.rune([(0.98, o - .25), (1.10, o - .75), (1.24, o - .95)], q, aw, width=0.0075, colour=0xff8420)
        # ember cracks on the glove
        hp = h.pos(f'hand_{k}')
        for a0, a1 in (((0.045, .022, .022), (0.105, .026, .006)), ((0.060, .025, -.010), (0.108, .024, -.024))):
            p = np.array([hp + V(sg * a0[0], a0[1] + .009, a0[2]), hp + V(sg * (a0[0] + a1[0]) / 2, a0[1] + .012, (a0[2] + a1[2]) / 2 + .006), hp + V(sg * a1[0], a1[1] + .008, a1[2])])
            h.ribbon(p, np.tile([0, 1.0, 0], (3, 1)), 0.007, 0.002, 0xff8a1f, h.W(3, (f'hand_{k}', 1.0)))
    # scarf with a burning tail
    h.coil(1.292, 0.092, 0.082, -0.004, 0.030, 0.034, 0x5c2026, tilt=-0.012, seed=3)
    h.coil(1.332, 0.078, 0.076, -0.006, 0.026, 0.030, 0x6e272b, tilt=-0.016, seed=4, bones=(('spine_03', 0.35), ('neck_01', 0.65)))
    flame = grad((0, 0x5c2026), (0.3, 0x8e2320), (0.55, 0xc8361c), (0.74, 0xf0701e), (0.88, 0xffa42c), (1, 0xffd860))
    sc = {'stiff': 0.10, 'drag': 0.22, 'grav': 0.55, 'limit': 1.8, 'wind': 1.0}
    p0 = V(0.050, 1.318, -0.085)
    n1, G, nr, W1 = h.tail('scarf', 'spine_03', [p0, p0 + V(0.06, 0.02, -0.16), p0 + V(0.17, -0.10, -0.32), p0 + V(0.24, -0.05, -0.62)], [0.075, 0.125, 0.150, 0.130, 0.075], flame, (0.25, 0.9, 0.35), segs=5, rows=11, fold=0.009, swallow=0.05, cfg=sc, glow_from=0.80)
    n2, G2, nr2, W2 = h.tail('scarfb', 'spine_03', [p0 + V(-0.02, -0.01, 0), p0 + V(0.0, -0.02, -0.12), p0 + V(0.05, -0.16, -0.24), p0 + V(0.09, -0.20, -0.42)], [0.065, 0.10, 0.11, 0.06], flame, (0.1, 0.9, 0.5), segs=4, rows=9, fold=0.008, swallow=0.05, cfg=sc, glow_from=0.86)
    for GG, WW, off in ((G, W1, 0), (G2, W2, 1)):
        R = len(GG)
        for i, (row, col, ln, wd) in enumerate([(R - 1, 0, .11, .040), (R - 1, 2, .15, .050), (R - 1, -1, .10, .036), (R - 3, 0, .10, .034), (R - 2, -1, .09, .034)][:5 - off]):
            d = unit(GG[-1, 2] - GG[-3, 2])
            out = unit(GG[row, col] - GG[row, 2] + 1e-6) if col != 2 else 0 * d
            h.spike(GG[row, col] - d * 0.03, d + out * 0.75, ln, wd, np.cross(d, nr[-1]), [0xff7a1e, 0xffa82e, 0xffe27a], WW[row][None], cls=GLOW, bend=V(0, 0.03, 0))
    # head
    h.head(eye=(1.20, 1.42), eye_up=0.002, iris=(rgb(0x5a1a0c), rgb(0xc2551a), rgb(0xffb03a)), angry=0.75, brow=(0x2a0a0d, 0.0235, 0.036, -0.004, 1.0), jaw=1.04)
    h.hair = (0x54141a, 0x7c1e20, 0x9a2a24)
    h.skull((0, 0.108, 0.0), (0.098, 0.104, 0.110))
    h.cap(0x6a1216, lambda a: 34 - 30 * smooth(28, 70, abs(a)) - 26 * smooth(95, 150, abs(a)))
    tipc = 0xd8481f
    T = h.hair_bone('h_top', 180, 75, (0, 1, -0.4), 0.22)
    B = h.hair_bone('h_back', 180, 15, (0, 0.1, -1), 0.22)
    R = h.hair_bone('h_r', 95, 25, (1, 0.2, -0.3), 0.18)
    L = h.hair_bone('h_l', -95, 25, (-1, 0.2, -0.3), 0.18)
    F = h.hair_bone('h_f', 0, 62, (0, -0.4, 1), 0.16, stiff=0.7, limit=0.22)
    c = h.clump
    def flow(a, e):
        q = np.radians(a)
        out = np.array([np.sin(q), 0, np.cos(q)])
        aim = out * 0.85 + np.array([0, 0.15 + 1.0 * smooth(15, 75, e) - 0.35 * smooth(20, -15, e), -0.45])
        return aim, (0, 0.10 * smooth(-10, 30, e), -0.06)

    def who(a, e):
        return T if e > 56 else B if abs(a) > 128 else R if a > 0 else L
    h.mane([(-18, (5, 118, 242), .130, .084), (2, (6, 104, 256), .150, .096), (22, (6, 80, 280), .165, .106), (42, (6, 62, 298), .170, .110), (62, (5, 40, 320), .170, .112), (80, (4, 45, 315), .165, .108)], flow, who, thick=0.55)
    # key spikes that make the outline
    for az, el, aim, ln, wd, bn, tp in (
            (8, 74, (0.12, 1.0, 0.16), .225, .108, (0.0, 0.02, -0.22), None), (-42, 62, (-0.62, 1.0, 0.10), .200, .100, (-0.10, 0.04, -0.12), None), (50, 60, (0.75, 0.95, 0.05), .200, .100, (0.12, 0.02, -0.12), None),
            (175, 66, (0.05, 0.9, -0.9), .225, .112, (0.0, 0.14, -0.06), None), (-160, 34, (-0.25, 0.30, -1.0), .205, .108, (-0.04, 0.16, 0.02), None), (150, 26, (0.45, 0.15, -1.0), .200, .100, (0.04, 0.16, 0.02), None),
            (-84, 24, (-1.0, 0.10, -0.10), .185, .092, (-0.02, 0.12, -0.05), tipc), (86, 28, (1.0, 0.16, -0.10), .185, .092, (0.02, 0.12, -0.05), None), (-118, 6, (-0.9, -0.12, -0.6), .165, .084, (0, 0.14, 0), tipc)):
        c(az, el, aim, ln, wd, bend=bn, bone=who(az, el), tip=tp, thick=0.6)
    for sg, bn in ((1, R), (-1, L)):  # in front of the ears
        c(sg * 66, 30, (sg * 0.50, -1.0, 0.42), .165, .062, bend=(sg * -0.10, 0, -0.02), bone=bn)
        c(sg * 78, 22, (sg * 0.55, -1.0, 0.10), .130, .056, bend=(sg * -0.08, 0, 0), bone=bn, tone=0.88)
    # fringe: thick points down to the brow
    for az, el, aim, ln, wd, bn in ((2, 50, (0.02, -0.50, 0.72), .170, .070, (0.03, -0.36, -0.16)), (-17, 50, (-0.22, -0.50, 0.72), .172, .072, (0.02, -0.38, -0.16)), (20, 50, (0.28, -0.50, 0.70), .178, .072, (0.0, -0.38, -0.18)),
                                    (-36, 48, (-0.50, -0.50, 0.66), .165, .072, (0.02, -0.36, -0.12)), (38, 48, (0.56, -0.50, 0.62), .165, .072, (-0.02, -0.36, -0.14)), (54, 42, (0.72, -0.55, 0.45), .170, .066, (-0.05, -0.40, 0.0)), (-53, 42, (-0.72, -0.55, 0.45), .165, .066, (0.05, -0.40, 0.0))):
        c(az, el, aim, ln, wd, bend=bn, bone=F, thick=0.40, mid=0.5)
    for az, el, aim, ln, wd, bn in ((-14, 62, (-0.35, 0.10, 1.0), .170, .078, (-0.05, -0.36, -0.06)), (12, 63, (0.30, 0.16, 1.0), .175, .080, (0.08, -0.34, -0.08)), (-34, 60, (-0.75, 0.20, 0.8), .165, .076, (-0.10, -0.26, -0.10)), (36, 60, (0.8, 0.20, 0.75), .165, .076, (0.10, -0.26, -0.10))):
        c(az, el, aim, ln, wd, bend=bn, bone=F, thick=0.5, tone=1.06)
    return h


def gale():
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.80, knee_y=0.435, ankle_y=0.085, sh_y=1.245, sh_x=0.150, neck_y=1.295, head_y=1.375, head_f=0.004, hip_x=0.098,
        upper=0.205, lower=0.205, hand=1.52, foot=0.265, head=(1.45, 1.40, 1.42), skin=0xd0a07c, glove=0x2f4a70,
        torso=[(0.70, .150, .106, .112, 0), (0.85, .142, .098, .104, 0), (0.93, .108, .083, .085, 0), (1.04, .128, .094, .090, 0), (1.14, .148, .106, .098, 0),
               (1.21, .154, .100, .100, 0), (1.262, .144, .074, .086, -.004), (1.298, .094, .056, .070, -.008), (1.34, .058, .050, .056, -.010)],
        arm=[(-0.38, .038, .043, -.012, 0), (-0.1, .052, .050, -.004, 0), (0.12, .054, .051, .002, 0), (0.32, .045, .045, 0, .001), (0.55, .043, .044, 0, .003), (0.85, .034, .034, 0, 0),
             (1.0, .033, .033, 0, -.002), (1.25, .039, .037, 0, .002), (1.6, .032, .030, 0, .002), (2.0, .026, .029, 0, 0)]), seed=21)
    cream, blue, navy, sky = rgb(0xd9d2c4), rgb(0x3f79a8), rgb(0x2a4468), rgb(0x5fa8cc)
    h.arms(); h.neck(0.047); h.chest(1.08, 1.29)
    # navy undershirt with a high neck, cream vest open in front
    h.vest(lambda v, th: mix(0x243a5c, 0x35557f, v), 0.86, lambda t: 1.322 + 0.004 * np.cos(t), grow=0.002, trim=0x4a7fae, trim_w=0.012)

    def openv(t):
        return 1.302 - 0.36 * (1 - smooth(0.10, 0.50, abs(t)))
    h.vest(lambda v, th: mix(0xb9b2a8, cream, smooth(0, .5, v)) * (1 + 0.07 * np.cos(th * 4 + v * 6))[:, None], 0.86, openv, grow=0.015, n=26, trim=0x4f8fbd, trim_w=0.013)
    h.armhole(0x35597f, width=0.012, grow=0.012)
    h.armhole(0xd9d2c4, width=0.012, grow=0.016, t=-0.10)
    # hood: a soft bag on the back and two raised collar wings
    n = 14
    a = np.linspace(-1, 1, n)
    rows, cols = [], []
    for v in np.linspace(0, 1, 7):
        w = 0.128 * np.sin(np.pi * (0.16 + 0.80 * v)) ** 0.7 + 0.02
        y = 1.345 - 0.185 * v ** 1.15
        d = 0.085 + 0.066 * np.sin(np.pi * min(1, v * 1.12)) ** 0.8 + 0.018 * v
        rows.append(np.stack([w * a, y - 0.030 * (1 - a * a) * v + 0.02 * np.abs(a) * (1 - v), (d * (1 - 0.55 * a ** 4) - 0.012 * (np.arange(n) % 2))], -1))
        cols.append(np.broadcast_to(mix(0xe4ddcf, 0xb0aaa4, v), (n, 3)))
    sp = [('spine_03', 0.9), ('neck_01', 0.1)]
    h.sheet(np.stack(rows), 0.045, np.stack(cols), h.W(7, *sp), N=np.broadcast_to([0, 0, 1.0], (7, n, 3)), jitter=0.07)
    for sg in (-1, 1):
        u = np.linspace(0, 1, 6)
        lo = np.stack([sg * (0.050 + 0.075 * np.sin(u * np.pi * 0.62)), 1.268 + 0.052 * u, -(0.092 - 0.185 * u)], -1)
        hi = np.stack([sg * (0.078 + 0.080 * np.sin(u * np.pi * 0.60)), 1.335 + 0.040 * np.sin(u * 2.4) - 0.03 * (1 - u), -(0.104 - 0.20 * u)], -1)
        mi = (lo + hi) / 2 + np.array([sg * 0.012, 0, 0])
        G = np.stack([hi, mi, lo])
        N = unit(np.stack([np.stack([np.full(6, sg * 1.0), np.full(6, -0.35), -(0.8 - 1.6 * u)], -1)] * 3))
        h.sheet(G, 0.013, np.stack([np.broadcast_to(cream * q, (6, 3)) for q in (1.05, 1.0, 0.86)]), h.W(3, *sp), N=N, back=np.broadcast_to(blue, (3, 6, 3)), jitter=0.05)
        h.ribbon(hi + N[0] * 0.002, N[0], 0.014, 0.003, 0x4f8fbd, h.W(6, *sp), cls=CLOTH)
    # sash
    h.belt(0.955, 0.046, 0x2f4e78, grow=0.018, tilt=0.006)
    h.belt(0.918, 0.050, 0x3a6594, grow=0.024, tilt=-0.006, thick=0.03)
    h.belt(0.882, 0.040, 0x2b4870, grow=0.022, tilt=0.005, thick=0.03)
    pel = h.W(1, ('pelvis', 0.6), ('spine_01', 0.4))
    kp = h.torso(0.915, 0.10, 0.040)
    h.slab(kp, (0.026, 0.032, 0.022), basis(V(0.1, 0, 1), (0.1, 1, 0)), 0x4d86b4, pel, bevel=0.3, jitter=0.06)
    h.slab(kp + V(-0.034, 0.010, -0.004), (0.022, 0.016, 0.013), basis(V(-0.3, 0, 1), (0.6, 1, 0)), 0x3a6594, pel, bevel=0.3, jitter=0.06)
    # coat tails: cream outside, blue border, pointed
    fade = grad((0, 0xd9d2c4), (0.55, 0xd5d2cc), (0.80, 0xa9b9cc), (1, 0x6f9cc4))
    cfg = {'stiff': 0.15, 'drag': 0.24, 'grav': 0.8, 'wind': 0.6}
    for sg, nm in ((-1, 'l'), (1, 'r')):
        h.panel(f'co_{nm}', sg * 0.98, 0.885, 0.47, [0.115, 0.185, 0.235, 0.20], fade, flare=0.17, grow=0.026, swallow=0.09, drift=sg * 0.03, edge=(0x4a8ab8, 0.016), cfg=cfg, back=rgb(0x3b6c9c))
        h.panel(f'cs_{nm}', sg * 1.62, 0.885, 0.45, [0.115, 0.17, 0.19, 0.13], grad((0, 0x2f5078), (0.7, 0x3a6a98), (1, 0x4f93be)), flare=0.15, grow=0.018, swallow=0.08, cfg=cfg, drift=-sg * 0.02)
        h.panel(f'cb_{nm}', sg * 2.42, 0.885, 0.50, [0.105, 0.17, 0.21, 0.12], grad((0, 0x356391), (0.6, 0x4583b0), (1, 0x62b0d4)), flare=0.15, grow=0.028, swallow=0.12, cfg=cfg, drift=sg * 0.05)
    nm, G, nr, W = h.panel('tie_a', 0.14, 0.895, 0.36, [0.050, 0.068, 0.080, 0.086], grad((0, 0x2f5078), (0.72, 0x3c6fa0), (1, 0x4f9bc6)), flare=0.075, grow=0.046, swallow=0.05, cols=2, cfg=cfg)
    nm2, G2, nr2, W2 = h.panel('tie_b', 0.40, 0.895, 0.31, [0.050, 0.075, 0.095, 0.080], grad((0, 0x3b6c9c), (0.6, 0x4b8fbb), (1, 0x5fb0d6)), flare=0.085, grow=0.044, swallow=0.05, cols=2, cfg=cfg, drift=0.03)

    def swirl(c, r, turns=1.35, n=12, flip=1, start=0.0):
        a = np.linspace(0, turns * 2 * np.pi, n) * flip + start
        q = np.linspace(0.18, 1, n) * r
        return c[0] + q * np.cos(a), c[1] + q * np.sin(a)
    for GG, NN, WW, rr in ((G2, nr2, W2, 0.026), (G, nr, W, 0.022)):
        i = len(GG) - 2
        x, y = swirl((0, 0), rr)
        side, dn = unit(GG[i, 2] - GG[i, 0]), unit(GG[i + 1, 1] - GG[i, 1])
        P = GG[i, 1] + side * x[:, None] + dn * y[:, None] + NN[i] * 0.004
        h.ribbon(P, np.broadcast_to(NN[i], P.shape), 0.0075, 0.003, 0x7fe6ff, np.repeat(WW[i:i + 1], len(P), 0))
    # shoulder ribbon that floats behind
    p0 = V(0.10, 1.285, -0.095)
    h.tail('rib', 'spine_03', [p0, p0 + V(0.05, 0.02, -0.14), p0 + V(0.16, -0.10, -0.26), p0 + V(0.22, -0.10, -0.46)], [0.045, 0.085, 0.10, 0.085], grad((0, 0x2f5078), (0.5, 0x3f79a8), (1, 0x62aed2)), (0.2, 0.9, 0.35), segs=4, rows=9, fold=0.008, swallow=-0.05,
           cfg={'stiff': 0.10, 'drag': 0.2, 'grav': 0.45, 'limit': 1.8, 'wind': 1.2})
    # legs
    pr = [(-0.3, .078, .086, -.012, 0), (0.0, .088, .098, .000, 0), (0.35, .108, .114, .012, .002), (0.8, .136, .134, .026, .006), (1.05, .148, .142, .030, .006), (1.28, .140, .136, .024, 0), (1.44, .100, .100, .010, -.004), (1.52, .056, .060, 0, -.006)]
    h.trousers(pr, lambda v, ph: mix(0xa39a9a, 0x8c8488, smooth(0.1, 1, v)) * (1 + 0.08 * np.cos(ph))[:, None], 1.50, folds=0.015, y_top=0.93)
    sh = [(1.2, .058, .060, 0, 0), (1.45, .050, .053, 0, -.005), (1.7, .040, .044, 0, -.010), (2.0, .037, .044, 0, -.012), (2.1, .036, .044, 0, -.012)]
    h.legband(sh, 1.46, 1.62, 0xb9b1a8, grow=0.014)
    h.legband(sh, 1.60, 1.66, 0x7fd8ee, grow=0.010, jitter=0)
    ph = np.linspace(0, 2 * np.pi, 11, endpoint=False)
    for k, sg in SIDES:
        t = np.array([1.5, 1.7, 1.85, 2.0, 2.1])
        h.loft(np.stack([h.leg(sg, q, ph, sh, -0.003) for q in t]), h.skin, h.leg_w(k, t), cls=SKIN, smooth_n=True)
    h.shin(sh, 1.66, 1.88, (0x272c3c, 0x323a50), 3, grow=0.004, slant=0.04)
    h.barefoot(0.050, 0.098)
    hs = [.085, .098, .098, .078, .054, .04]
    h.footstrap(0.112, 0.140, hs, 0.052, 0x272c3c, tilt=0.010)
    h.footstrap(0.050, 0.074, hs, 0.052, 0x303850, tilt=-0.028)
    h.footstrap(0.000, 0.022, hs, 0.052, 0x272c3c, tilt=0.022)
    h.footstrap(-0.062, -0.040, hs, 0.050, 0x303850)
    h.sole(0x39435c, 0.054, 0.013)
    # arms
    for k, sg in SIDES:
        h.cuff(sg, k, 1.18, 1.98, 0xc2bab0, strips=6, grow=0.007, slant=0.06)
        h.cuff(sg, k, 1.90, 2.06, 0x2f4a70, grow=0.010)
        q = lambda a, b, g=0.0, sg=sg: h.arm(sg, a, b, 0.012 + g)
        aw = lambda P, f, k=k: h.arm_w(k, f[:, 0])
        x, y = swirl((1.52, np.pi / 2 + 0.1), 1.0)
        h.rune(np.stack([1.52 + (x - 1.52) * 0.16, np.pi / 2 + 0.1 + (y - np.pi / 2 - 0.1) * 0.75], -1), q, aw, width=0.0075, colour=0x7fe6ff, sub=1)
        hp = h.pos(f'hand_{k}')
        a = np.linspace(0, 2 * np.pi, 9)
        P = hp + np.stack([sg * (0.072 + 0.015 * np.cos(a)), np.full(9, 0.0315), -(0.002 + 0.015 * np.sin(a))], -1)
        h.ribbon(P, np.tile([0, 1.0, 0], (9, 1)), 0.006, 0.002, 0x7fe6ff, h.W(9, (f'hand_{k}', 1.0)))
    # head
    h.head(eye=(1.20, 1.46), eye_up=0.002, iris=(rgb(0x1c3252), rgb(0x3f74a8), rgb(0x9fdcf4)), angry=0.7, brow=(0x2b2a38, 0.0225, 0.034, -0.004, 1.0), jaw=1.02)
    ey = h.src.world['Head']
    e0 = h.face_warp(np.array([[0.032, ey[1] + 0.0555, -0.09]]))[0]
    for sg in (-1, 1):
        x, y = swirl((0, 0), 0.0145, flip=-sg)
        h.face_line(np.stack([sg * (e0[0] + 0.024) + x, e0[1] - 0.052 + y], -1), 0.0055, 0x7fe6ff)
    h.hair = (0x7d7a92, 0xaaa7bd, 0xcfcddd)
    h.skull((0, 0.106, 0.0), (0.097, 0.100, 0.108))
    h.cap(0x8a879e, lambda a: 34 - 30 * smooth(28, 70, abs(a)) - 26 * smooth(95, 150, abs(a)))
    T = h.hair_bone('h_top', 180, 75, (0, 0.8, -0.6), 0.18)
    B = h.hair_bone('h_back', 180, 10, (0, -0.1, -1), 0.20)
    R = h.hair_bone('h_r', 95, 25, (1, 0.0, -0.4), 0.16)
    L = h.hair_bone('h_l', -95, 25, (-1, 0.0, -0.4), 0.16)
    F = h.hair_bone('h_f', 0, 60, (0.2, -0.4, 1), 0.16, stiff=0.6, limit=0.28)
    c = h.clump

    def flow(a, e):  # swept back and to the hero's left, ends flick up
        q = np.radians(a)
        out = np.array([np.sin(q), 0, np.cos(q)])
        aim = out * 0.72 + np.array([-0.22, 0.10 + 0.62 * smooth(20, 80, e) - 0.45 * smooth(25, -10, e), -0.75])
        return aim, (-0.05, 0.16, -0.03)

    def who(a, e):
        return T if e > 56 else B if abs(a) > 125 else R if a > 0 else L
    h.mane([(-18, (5, 114, 246), .130, .078), (0, (6, 100, 260), .155, .090), (20, (6, 80, 280), .170, .100), (40, (6, 62, 298), .170, .104), (60, (5, 44, 316), .165, .104), (79, (4, 45, 315), .155, .100)], flow, who, seed=5, thick=0.5)
    for az, el, aim, ln, wd, bn in ((0, 76, (-0.35, 1.0, 0.10), .165, .085, (-0.10, 0.02, -0.16)), (-50, 58, (-0.95, 0.75, 0.0), .165, .082, (-0.06, 0.10, -0.1)), (56, 56, (0.95, 0.60, -0.1), .160, .082, (0.04, 0.14, -0.1)), (170, 60, (0.05, 0.62, -1.0), .180, .092, (0.0, 0.18, 0)),
                                    (-150, 28, (-0.4, 0.1, -1.0), .175, .088, (-0.04, 0.18, 0)), (160, 18, (0.3, -0.05, -1.0), .170, .086, (0.03, 0.18, 0)), (-88, 18, (-1.0, -0.05, -0.3), .150, .076, (-0.02, 0.16, 0)), (88, 20, (1.0, -0.02, -0.3), .150, .076, (0.02, 0.16, 0))):
        c(az, el, aim, ln, wd, bend=bn, bone=who(az, el), thick=0.55)
    for sg, bn in ((1, R), (-1, L)):
        c(sg * 66, 30, (sg * 0.45, -1.0, 0.42), .155, .058, bend=(sg * -0.10, 0, -0.02), bone=bn)
        c(sg * 80, 22, (sg * 0.50, -1.0, 0.10), .135, .056, bend=(sg * -0.08, 0, 0), bone=bn, tone=0.9)
    # fringe: parted on the left, swept to the right
    for az, el, aim, ln, wd, bn in ((-24, 50, (-0.42, -0.46, 0.72), .160, .066, (-0.02, -0.38, -0.16)), (-40, 48, (-0.62, -0.50, 0.60), .165, .068, (0.02, -0.40, -0.10)), (-56, 42, (-0.74, -0.55, 0.42), .160, .062, (0.05, -0.42, 0)),
                                    (-8, 51, (0.06, -0.48, 0.74), .175, .070, (0.10, -0.38, -0.18)), (10, 51, (0.26, -0.48, 0.70), .185, .074, (0.12, -0.38, -0.18)), (28, 50, (0.48, -0.48, 0.64), .180, .074, (0.08, -0.40, -0.16)), (46, 46, (0.66, -0.50, 0.50), .170, .068, (0.0, -0.42, -0.06))):
        c(az, el, aim, ln, wd, bend=bn, bone=F, thick=0.40, mid=0.5)
    for az, el, aim, ln, wd, bn in ((-10, 63, (0.35, 0.10, 1.0), .180, .078, (0.16, -0.34, -0.10)), (14, 63, (0.65, 0.12, 0.9), .175, .078, (0.14, -0.32, -0.12)), (-32, 60, (-0.70, 0.18, 0.8), .160, .074, (-0.10, -0.30, -0.10)), (38, 60, (0.9, 0.18, 0.6), .165, .076, (0.08, -0.26, -0.12))):
        c(az, el, aim, ln, wd, bend=bn, bone=F, thick=0.5, tone=1.05)
    return h


def boulder():
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.80, knee_y=0.44, ankle_y=0.095, sh_y=1.265, sh_x=0.225, neck_y=1.325, head_y=1.392, head_f=0.012, hip_x=0.135,
        upper=0.225, lower=0.215, hand=2.05, foot=0.31, leg_r=0.095, head=(1.30, 1.30, 1.30), skin=0xb27d5b,
        torso=[(0.70, .205, .140, .150, 0), (0.86, .194, .134, .140, 0), (0.94, .168, .123, .123, 0), (1.05, .188, .138, .130, 0), (1.15, .222, .158, .148, 0),
               (1.225, .234, .146, .152, 0), (1.285, .214, .104, .128, -.006), (1.330, .160, .080, .108, -.012), (1.372, .088, .070, .082, -.014)],
        arm=[(-0.38, .066, .074, -.016, 0), (-0.1, .094, .088, -.006, 0), (0.14, .100, .094, .002, 0), (0.34, .082, .080, .002, .001), (0.56, .085, .086, .004, .004), (0.86, .060, .058, 0, 0),
             (1.0, .058, .056, 0, -.002), (1.25, .073, .068, .002, .002), (1.6, .058, .052, 0, .002), (2.0, .040, .046, 0, 0)]), seed=31)
    moss, dark = rgb(0x55682c), rgb(0x3a2a22)
    h.arms(); h.neck(0.072); h.chest(1.02, 1.31)

    def neckline(t):
        return 1.325 - 0.135 * (1 - smooth(0.0, 0.72, abs(t))) - 0.004 * np.cos(t)
    h.vest(lambda v, th: mix(0x3c4a1f, moss, smooth(0, .7, v)) * (1 + 0.11 * np.cos(th * 3 + 1 + v * 4))[:, None], 0.86, neckline, grow=0.012, trim=0x6b8038, trim_w=0.022, n=24)
    h.armhole(0x6b8038, width=0.016, grow=0.010, t=-0.06)
    # belt with a metal buckle
    h.belt(0.955, 0.105, 0x4e3123, grow=0.022, bulge=0.004)
    h.belt(1.003, 0.014, 0x6e4a33, grow=0.030, thick=0.02)
    h.belt(0.907, 0.014, 0x6e4a33, grow=0.030, thick=0.02)
    pel = h.W(1, ('pelvis', 0.55), ('spine_01', 0.45))
    bp = h.torso(0.955, 0.0, 0.030)
    for a in range(4):
        dx, dy = ((0, 0.044), (0, -0.044), (0.050, 0), (-0.050, 0))[a]
        h.slab(bp + V(dx, dy, 0.004), (0.060 if a < 2 else 0.013, 0.013 if a < 2 else 0.056, 0.011), basis(V(0, 0, 1)), 0xb0a080, pel, bevel=0.35, jitter=0.05)
    h.slab(bp + V(-0.012, 0, 0.012), (0.040, 0.008, 0.007), basis(V(0, 0, 1)), 0xc4b492, pel, bevel=0.35)
    green = grad((0, 0x47591f), (0.6, 0x5b7029), (1, 0x6c8433))
    drk = grad((0, 0x33241d), (1, 0x4a372c))
    for sg, nm in ((-1, 'l'), (1, 'r')):
        h.panel(f'sk_{nm}', sg * 1.30, 0.905, 0.30, [0.20, 0.25, 0.20], drk, flare=0.085, grow=0.024, swallow=0.05)
        h.panel(f'sf_{nm}', sg * 0.86, 0.905, 0.34, [0.16, 0.23, 0.17], green, flare=0.095, grow=0.036, swallow=0.08, drift=sg * 0.06)
        h.panel(f'sb_{nm}', sg * 2.40, 0.905, 0.37, [0.19, 0.24, 0.17], green, flare=0.085, grow=0.034, swallow=0.08, drift=-sg * 0.02)
    h.panel('tie_a', 0.16, 0.905, 0.42, [0.070, 0.088, 0.090, 0.075], grad((0, 0x4d6122), (0.7, 0x62792c), (1, 0x74903a)), flare=0.075, grow=0.050, swallow=0.07, cols=2)
    h.panel('tie_b', np.pi, 0.905, 0.42, [0.10, 0.12, 0.11, 0.08], grad((0, 0x47591f), (1, 0x6c8433)), flare=0.08, grow=0.046, swallow=0.07, cols=2)
    # legs
    pr = [(-0.3, .106, .114, -.016, 0), (0.0, .112, .126, .000, 0), (0.35, .130, .140, .012, .004), (0.8, .150, .150, .018, .008), (1.0, .148, .146, .016, .006), (1.14, .118, .118, .008, 0), (1.22, .082, .084, 0, 0)]
    h.trousers(pr, lambda v, ph: mix(0x8d6b3c, 0x7a5a30, smooth(0.1, 1, v)) * (1 + 0.09 * np.cos(ph))[:, None], 1.20, folds=0.016, y_top=0.93)
    sh = [(1.1, .084, .086, 0, 0), (1.3, .076, .080, 0, -.004), (1.65, .062, .066, 0, -.010), (2.0, .058, .066, 0, -.012), (2.1, .056, .066, 0, -.012)]
    h.shin(sh, 1.14, 2.0, (0x3f2d24, 0x5a4435, 0x6d5745), 7, grow=0.006, slant=0.05)
    h.barefoot(0.072, 0.118)
    hs = [.10, .118, .118, .092, .066, .05]
    for f0, f1, cc, tl in ((0.060, 0.092, 0x6d5745, 0.03), (0.020, 0.052, 0x4a362b, -0.03), (-0.045, -0.012, 0x6d5745, 0.0)):
        h.footstrap(f0, f1, hs, 0.074, cc, tilt=tl)
    # stones on the shins
    stone = 0x6e6360
    for k, sg in SIDES:
        cw = h.W(1, (f'calf_{k}', 1.0))
        for i, (t, ph, r, sq) in enumerate(((1.20, 0.05, .066, (0.92, 1.25, 0.72)), (1.50, 0.0, .058, (0.88, 1.35, 0.68)), (1.26, 0.95, .054, (0.80, 1.20, 0.76)), (1.24, -0.95, .050, (0.80, 1.15, 0.76)), (1.56, 0.85, .044, (0.85, 1.25, 0.7)), (1.54, -0.85, .042, (0.85, 1.2, 0.7)), (1.12, 0.5, .040, (1, 0.9, 0.8)))):
            p = h.leg(sg, t, ph, sh, 0.020)
            o = p - h.leg(sg, t, ph, sh, 0.0)
            h.rock(p, r, rgb(stone) * (1.06 - 0.05 * (i % 3)), cw, 100 + i * 7 + (3 if sg > 0 else 0), squash=sq, up=basis(o))
    # shoulder of rock on his right arm
    k, sg = 'r', 1
    aw = h.W(1, ('clavicle_r', 0.35), ('upperarm_r', 0.65))
    for i, (t, ph, r, sq) in enumerate(((0.02, 0.05, .092, (1.05, 0.95, 0.78)), (0.42, 0.15, .078, (0.95, 0.95, 0.8)), (0.14, 1.05, .070, (1.0, 0.9, 0.8)), (0.12, -1.0, .072, (1.0, 0.9, 0.8)), (-0.30, 0.15, .062, (0.9, 0.9, 0.8)), (0.50, 1.0, .052, (0.9, 0.9, 0.8)), (0.48, -0.95, .054, (0.9, 0.9, 0.8)), (0.24, 0.60, .056, (1, 1, 0.8)), (0.68, 0.1, .044, (0.9, 1.0, 0.8)))):
        p = h.arm(sg, t, ph, 0.026)
        o = p - h.arm(sg, t, ph, 0.0)
        h.rock(p, r, rgb(stone) * (1.08 - 0.05 * (i % 3)), aw, 300 + i * 5, squash=sq, up=basis(o, (0.3, 1, 0.2)))
    # arms: leather wraps and runes
    rune = 0x8dff3c
    for k, sg in SIDES:
        h.cuff(sg, k, 1.22, 2.04, 0x42302a, strips=5, grow=0.010, slant=0.05)
        q = lambda a, b, g=0.0, sg=sg: h.arm(sg, a, b, g)
        aw2 = lambda P, f, k=k: h.arm_w(k, f[:, 0])
        o = np.pi / 2 - 0.1
        h.rune([(0.70, o - 1.0), (0.60, o - .35), (0.74, o + .10), (0.60, o + .55), (0.70, o + 1.1)], q, aw2, width=0.012, colour=rune)
        h.rune([(0.84, o - .45), (0.78, o + .10), (0.86, o + .6)], q, aw2, width=0.010, colour=rune)
    vs = lambda a, b, g=0.0: h.torso(1.128 + b, a / 0.19, 0.014 + g)
    tw = lambda P, _: h.torso_w(P)
    # the big rune: a diamond with a hook, and two small ones
    h.rune([(0.0, 0.045), (0.036, 0.008), (0.0, -0.030), (-0.036, 0.008), (0.0, 0.045)], vs, tw, width=0.0125, colour=rune)
    h.rune([(0.0, 0.020), (0.012, 0.008), (0.0, -0.004), (-0.012, 0.008), (0.0, 0.020)], vs, tw, width=0.008, colour=rune)
    h.rune([(0.0, -0.030), (0.018, -0.052), (-0.010, -0.074)], vs, tw, width=0.0115, colour=rune)
    h.rune([(-0.125, 0.052), (-0.098, 0.062), (-0.095, 0.030), (-0.118, 0.012)], vs, tw, width=0.009, colour=rune)
    h.rune([(0.125, 0.052), (0.098, 0.062), (0.095, 0.030), (0.118, 0.012)], vs, tw, width=0.009, colour=rune)
    # head
    h.head(eye=(1.16, 1.26), eye_up=0.001, iris=(rgb(0x2a150c), rgb(0x6a3a1c), rgb(0xb8783a)), angry=0.95, brow=(0x1a0d08, 0.0285, 0.036, -0.006, 1.03), jaw=1.14)
    h.hair = (0x2f1a12, 0x4a2c1e, 0x65402c)
    h.skull((0, 0.106, 0.0), (0.097, 0.100, 0.108))
    h.cap(0x3a2218, lambda a: 38 - 34 * smooth(28, 70, abs(a)) - 26 * smooth(95, 150, abs(a)))
    # headband with a knot and two tails behind
    th = np.linspace(-np.pi, np.pi, 24, endpoint=False)

    def ring(el, g):
        return np.array([h.on_skull(np.degrees(t), el - 8 * np.cos(t) * -1 - 4, g)[0] for t in th])
    h.ringband(np.stack([ring(9, 1.10), ring(16, 1.13), ring(23, 1.10), ring(23, 1.0), ring(9, 1.0)]), rgb(0x5f7a28), lambda P: h.W(len(P), ('Head', 1.0)), jitter=0.06)
    kn = h.on_skull(172, 6, 1.16)[0]
    hw = h.W(1, ('Head', 1.0))
    h.slab(kn, (0.026, 0.020, 0.017), basis(V(0.05, 0, -1), (0.2, 1, 0)), 0x6c8a30, hw, bevel=0.35)
    cfg = {'stiff': 0.10, 'drag': 0.2, 'grav': 0.75, 'limit': 1.6, 'wind': 0.9}
    band = grad((0, 0x55701f), (0.5, 0x6c8a30), (1, 0x7ea03a))
    h.tail('hb_a', 'Head', [kn, kn + V(0.05, 0.02, -0.10), kn + V(0.12, -0.08, -0.17), kn + V(0.15, -0.20, -0.22)], [0.030, 0.055, 0.062, 0.050], band, (0.2, 0.4, -1), segs=3, rows=8, fold=0.006, swallow=0.03, cols=2, cfg=cfg)
    h.tail('hb_b', 'Head', [kn, kn + V(0.02, 0.0, -0.09), kn + V(0.02, -0.14, -0.13), kn + V(0.02, -0.28, -0.15)], [0.030, 0.055, 0.062, 0.050], band, (0, 0.3, -1), segs=3, rows=8, fold=0.006, swallow=0.03, cols=2, cfg=cfg)
    T = h.hair_bone('h_top', 180, 75, (0, 1, -0.4), 0.16)
    B = h.hair_bone('h_back', 180, -5, (0, -0.4, -1), 0.14)
    F = h.hair_bone('h_f', 0, 62, (0, -0.2, 1), 0.14, stiff=0.7, limit=0.22)
    c = h.clump

    def flow(a, e):
        q = np.radians(a)
        out = np.array([np.sin(q), 0, np.cos(q)])
        return out * 0.9 + np.array([0, 0.10 + 1.0 * smooth(25, 75, e) - 0.55 * smooth(20, -10, e), -0.28]), (0, 0.10 * smooth(0, 30, e), -0.05)

    def who(a, e):
        return T if e > 40 else B if abs(a) > 118 else 'Head'
    h.mane([(-18, (7, 112, 248), .085, .066), (-4, (7, 100, 260), .080, .070)], flow, who, seed=8, thick=0.5)
    h.mane([(34, (10, 60, 300), .115, .084), (50, (9, 45, 315), .130, .088), (66, (7, 0, 360), .140, .092), (82, (3, 0, 360), .150, .092)], flow, who, seed=9, thick=0.58)
    for az, el, aim, ln, wd, bn in ((12, 72, (0.20, 1.0, 0.18), .165, .090, (0.0, 0.0, -0.2)), (-46, 58, (-0.75, 0.9, 0.1), .145, .084, (-0.05, 0.05, -0.1)), (60, 52, (0.95, 0.6, 0.0), .145, .084, (0.05, 0.08, -0.1)), (170, 58, (0.1, 0.75, -1.0), .155, .090, (0, 0.12, 0)), (-100, 42, (-1, 0.35, -0.2), .130, .080, (0, 0.10, 0))):
        c(az, el, aim, ln, wd, bend=bn, bone=who(az, el), thick=0.6)
    for sg in (1, -1):
        c(sg * 72, 20, (sg * 0.35, -1.0, 0.30), .110, .054, bend=(sg * -0.06, 0, 0), bone='Head')
        c(sg * 84, 14, (sg * 0.35, -1.0, 0.05), .095, .050, bend=(sg * -0.06, 0, 0), bone='Head', tone=0.9)
    # fringe over the band
    for az, el, aim, ln, wd, bn in ((0, 56, (0.05, -0.28, 0.9), .130, .070, (0.02, -0.36, -0.10)), (-22, 55, (-0.35, -0.28, 0.85), .130, .070, (0.0, -0.36, -0.10)), (22, 55, (0.38, -0.28, 0.85), .135, .070, (0.02, -0.38, -0.10)), (-44, 50, (-0.75, -0.25, 0.7), .130, .068, (-0.02, -0.36, -0.06)), (44, 50, (0.78, -0.25, 0.7), .130, .068, (0.02, -0.36, -0.06)),
                                    (-10, 66, (-0.25, 0.35, 1.0), .135, .076, (-0.05, -0.25, -0.05)), (14, 67, (0.35, 0.40, 1.0), .135, .076, (0.08, -0.22, -0.08))):
        c(az, el, aim, ln, wd, bend=bn, bone=F, thick=0.5)
    return h


def tide():
    h = Hero(Model('Victoria_Rubin.vrm'), dict(
        hip_y=0.77, knee_y=0.42, ankle_y=0.085, sh_y=1.195, sh_x=0.124, neck_y=1.245, head_y=1.325, head_f=0.004, hip_x=0.090,
        upper=0.195, lower=0.195, hand=1.36, foot=0.245, head=(1.34, 1.34, 1.34), skin=0xdcb094,
        torso=[(0.66, .150, .112, .124, 0), (0.81, .140, .104, .114, 0), (0.90, .100, .081, .083, 0), (0.99, .106, .086, .080, 0), (1.09, .124, .112, .086, 0),
               (1.155, .128, .096, .088, 0), (1.207, .116, .066, .076, -.004), (1.243, .078, .050, .062, -.008), (1.285, .050, .045, .050, -.010)],
        arm=[(-0.38, .034, .038, -.010, 0), (-0.1, .045, .044, -.004, 0), (0.12, .046, .044, .001, 0), (0.32, .040, .040, 0, .001), (0.55, .037, .038, 0, .002), (0.85, .031, .031, 0, 0),
             (1.0, .030, .030, 0, -.002), (1.25, .034, .032, 0, .002), (1.6, .028, .026, 0, .002), (2.0, .022, .025, 0, 0)]), seed=41)
    navy, white, slate = rgb(0x262a52), rgb(0xc9d3e0), rgb(0x5f7180)
    h.arms(); h.neck(0.040); h.chest(1.10, 1.24)
    # coat body with a high collar
    cloth = lambda v, th: mix(0x1f2347, 0x2c3160, smooth(0, .8, v)) * (1 + 0.10 * np.cos(th * 3 + v * 3))[:, None]
    h.vest(cloth, 0.80, lambda t: 1.262, grow=0.010, n=22, rows=10)
    th = np.linspace(-np.pi, np.pi, 18, endpoint=False)

    def collar(y, r, dy=0.0):
        cut = 0.035 * (1 - smooth(0.0, 0.30, np.abs(th - 0.12)))
        return np.stack([r * 1.05 * np.sin(th), y - cut * (dy > 0) + 0.010 * -np.cos(th) * (dy > 0), -(-0.012 + r * np.cos(th))], -1)
    nk = lambda P: h.W(len(P), ('neck_01', 0.6), ('spine_03', 0.4))
    h.ringband(np.stack([collar(1.232, 0.064), collar(1.305, 0.066, 1), collar(1.305, 0.056, 1), collar(1.232, 0.052)]), rgb(0x262a52), nk, jitter=0.05)
    h.ringband(np.stack([collar(1.297, 0.0685, 1), collar(1.310, 0.0685, 1), collar(1.310, 0.054, 1), collar(1.297, 0.054, 1)]), white, nk, jitter=0.03)
    vs = lambda a, b, g=0.0: h.torso(a, b, 0.011 + g)
    tw = lambda P, _: h.torso_w(P)
    h.rune([(1.262, 0.16), (1.225, 0.22), (1.185, 0.42), (1.150, 0.34), (1.10, 0.10), (1.00, 0.10), (0.90, 0.10), (0.83, 0.10)], vs, tw, width=0.017, colour=white, lift=0.006, cls=CLOTH, sub=4)
    # sleeves to the elbow
    ph = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    for k, sg in SIDES:
        t = np.array([-0.30, -0.05, 0.16, 0.42, 0.68, 0.92, 1.10, 1.14, 1.10])
        g = np.array([.006, .012, .013, .015, .014, .016, .022, .020, .006])
        cs = np.stack([mix(0x2c3160, 0x20244a, q) for q in np.linspace(0, 1, 9)])
        h.loft(np.stack([h.arm(sg, a, ph, b + 0.0025 * np.where(np.arange(12) % 2, 1, -1) * (0 < i < 7)) for i, (a, b) in enumerate(zip(t, g))]), cs, h.arm_w(k, t), jitter=0.06)
    # the coat below the waist: eight chains of bones carry one skirt, open in front
    nchain, segs = 8, 3
    angs = np.linspace(0.20, 2 * np.pi - 0.20, nchain)
    y0, L = 0.83, 0.40
    flare = lambda v: 0.006 + 0.125 * v ** 0.62
    names = []

    def coat(a, v, g=0.0):
        p = h.torso(np.full(np.shape(a), y0), a, 0.012 + flare(v) + g)
        p[..., 1] -= L * v - 0.03 * v * (np.cos(a) > 0) * 0
        return p
    for i, a in enumerate(angs):
        pts = [coat(np.array([a]), v)[0] for v in np.linspace(0, 1, segs + 1)]
        names.append(h.chain(f'coat{i}', 'pelvis', pts, stiff=0.20, drag=0.26, grav=0.9, limit=1.5, hit=1, ring=i, rings=nchain))
    rows, K = 8, 25
    a = np.linspace(angs[0], angs[-1], K)
    v = np.linspace(0, 1, rows)
    G = np.stack([coat(a, q, 0.007 * np.where((np.arange(K)) % 2, 1, -1) * q) for q in v])
    Wc = np.zeros((rows, K, 200))
    for i, nmz in enumerate(names):
        hat = np.zeros(nchain)
        hat[i] = 1
        Wc += np.interp(a, angs, hat)[None, :, None] * h.along(nmz, v * segs, 'pelvis')[:, None]
    N = unit(np.stack([np.stack([np.sin(a), np.full(K, 0.15), -np.cos(a)], -1)] * rows))
    C = np.stack([np.broadcast_to(mix(0x2a2f5c, 0x1f2347, q), (K, 3)) * (1 + 0.10 * np.where((np.arange(K) + i) % 2, 1, -1))[:, None] for i, q in enumerate(v)])
    h.sheet(G, 0.009, C, Wc, N=N, jitter=0.05, back=np.broadcast_to(rgb(0x161a36), G.shape))
    down = np.broadcast_to([0, 1.0, 0], (K, 3))
    h.piping(G[-1], N[-1], down, 0.020, 0.009, white, Wc[-1], 1)
    for j, s2 in ((0, 1), (K - 1, -1)):
        inn = unit(G[:, j + s2 * 2] - G[:, j])
        h.piping(G[:, j], N[:, j], inn, 0.018, 0.009, white, Wc[:, j], 1)
    # legs
    pr = [(-0.3, .080, .090, -.012, 0), (0.0, .080, .092, .000, 0), (0.35, .092, .100, .006, .002), (0.8, .108, .108, .014, .006), (1.05, .118, .114, .016, .006), (1.28, .112, .110, .012, 0), (1.42, .080, .082, .004, -.004), (1.50, .052, .056, 0, -.006)]
    h.trousers(pr, lambda v, ph: mix(0x5b6b7a, 0x4b5a69, smooth(0.1, 1, v)) * (1 + 0.08 * np.cos(ph))[:, None], 1.48, folds=0.011, y_top=0.84)
    sh = [(1.2, .054, .056, 0, 0), (1.45, .049, .052, 0, -.005), (1.7, .043, .047, 0, -.010), (2.0, .042, .048, 0, -.012), (2.1, .042, .048, 0, -.012)]
    h.legband(sh, 1.45, 1.53, 0x43505e, grow=0.010)
    h.shin(sh, 1.52, 2.02, (0x5f7080, 0x52616f), 5, grow=0.005, slant=0.07)
    h.boot(0x5f625f, 0x3c4148, 0.046, 0.108, 0.056)
    h.footstrap(0.035, 0.060, [.10, .108, .098, .076, .056, .045], 0.047, 0x52616f, tilt=0.02)
    # ice bracers and a ring of drops
    for k, sg in SIDES:
        w = h.W(1, (f'lowerarm_{k}', 1.0))
        ph6 = np.linspace(0, 2 * np.pi, 7, endpoint=False) + 0.2
        t = np.array([1.28, 1.34, 1.62, 1.90, 1.96])
        g = np.array([.010, .024, .018, .012, .004])
        h.loft(np.stack([h.arm(sg, q, ph6 + i * 0.22, b) for i, (q, b) in enumerate(zip(t, g))]), np.stack([rgb(c) for c in (0x6fb8dc, 0xa6e0f2, 0x7cc4e4, 0xb4ecf8, 0x86cce6)]), h.arm_w(k, t), cls=ICE, jitter=0.14)
        for j, (tt, p2, ln, r) in enumerate(((1.36, 1.3, .075, .013), (1.34, 2.6, .060, .011), (1.36, 0.1, .066, .012), (1.40, 4.0, .05, .010))):
            p = h.arm(sg, tt, p2, 0.012)
            o = h.arm(sg, tt, p2, 0.05) - p
            h.crystal(p, unit(o) * 0.55 + np.array([-sg * 1.0, 0, 0]), ln, r, (0x7cc8e8, 0xd4f6ff), w)
    k, sg = 'l', -1
    w = h.W(1, ('lowerarm_l', 1.0))
    c0 = h.arm(sg, 1.66, 0, 0) * [1, 0, 1] + np.array([0, h.s['sh_y'], 0])
    a = np.linspace(0, 2 * np.pi, 22, endpoint=False)
    for tilt, rad in ((0.35, 0.082), (-0.30, 0.090)):
        ax = lambda q: c0 + np.stack([np.sin(q) * rad * tilt, np.cos(q) * rad, np.sin(q) * rad], -1)
        n_ = unit(ax(a) - c0)
        al = np.array([1.0, 0, 0])
        r = 0.0032
        h.ringband(np.stack([ax(a) + n_ * r, ax(a) + al * r, ax(a) - n_ * r, ax(a) - al * r]), rgb(0x79d0f2), lambda P: np.repeat(w, len(P), 0), cls=GLOW, ink=False)
        for q in (0.4, 2.3, 4.1, 5.4):
            h.blob(ax(np.array([q]))[0], (.0095, .0095, .0095), rgb(0xa6e6fa), w, cls=ICE, n=6, m=3)
    # head
    h.head(eye=(1.02, 0.98), eye_up=0.0, iris=(rgb(0x0f3a44), rgb(0x2a8a94), rgb(0x8fe6e0)), angry=0.45, brow=(0x0e2a32, 0.0165, 0.016, 0.0, 1.0), jaw=1.0, lash=0x0d1c26)
    ey = h.src.world['Head']
    e0 = h.face_warp(np.array([[0.034, ey[1] + 0.061, -0.08]]))[0]
    for sg in (-1, 1):  # drops under the eyes
        h.face_line([(sg * (e0[0] + 0.012), e0[1] - 0.045), (sg * (e0[0] + 0.0125), e0[1] - 0.058), (sg * (e0[0] + 0.013), e0[1] - 0.070)], 0.0065, 0xa8f0ff)
        h.face_line([(sg * (e0[0] + 0.026), e0[1] - 0.042), (sg * (e0[0] + 0.0265), e0[1] - 0.053)], 0.005, 0xa8f0ff)
    h.hair = (0x10343a, 0x1b4e55, 0x2a6a70)
    ice = (0x7cc8d6, 0xb4ecf2, 0xe0fbff)
    h.skull((0, 0.112, -0.004), (0.098, 0.106, 0.112))
    c = h.clump
    h.cap(0x164248, lambda a: 40 - 40 * smooth(26, 66, abs(a)) - 44 * smooth(92, 135, abs(a)), grow=1.07)
    # combed back to the tie: long flat locks along the skull
    knot, kn = h.on_skull(180, 58, 1.16)
    HB = 'Head'

    def comb(az, el, wd, tone, col=None):
        """A lock that follows the skull from the hairline to the tie."""
        d0, _ = h.on_skull(az, el, 1.0)
        t = np.linspace(0, 1, 7)
        u0, u1 = unit((d0 - h.sk_c) / h.sk_r), unit((knot - h.sk_c) / h.sk_r)
        om = np.arccos(np.clip(u0 @ u1, -1, 1))
        dirs = (np.sin((1 - t) * om)[:, None] * u0 + np.sin(t * om)[:, None] * u1) / np.sin(om)
        path = h.sk_c + dirs * h.sk_r * (1.055 + 0.055 * np.sin(t * np.pi) + 0.03 * t)[:, None]
        T_, S_, N_ = frames(path, dirs)
        w = (wd / 2 * np.interp(t, [0, 0.35, 1], [0.75, 1, 0.30]))[:, None]
        ring = np.stack([path + S_ * w, path + S_ * w * 0.4 + N_ * w * 0.34, path - S_ * w * 0.3 + N_ * w * 0.42, path - S_ * w, path - N_ * w * 0.5], 1)
        cc = col or h.hair
        C = np.repeat(ramp([(0, cc[1]), (0.4, cc[2]), (1, cc[0])], t)[:, None], 5, 1) * tone * np.array([0.92, 1.05, 1.1, 0.88, 0.7])[None, :, None]
        h.loft(ring, C, h.W(7, ('Head', 1.0)), cls=HAIR, jitter=0.05)
    for i, az in enumerate((-8, 14, 36, 58, 80, 102, 126, 152, 178, -152, -126, -102, -80, -58, -34)):
        el = 41 - 40 * smooth(26, 66, abs(az)) - 40 * smooth(92, 135, abs(az))
        comb(az, el, .088 if abs(az) < 100 else .078, 1.0 if i % 2 else 0.9)
    # the tie and the tail
    h.crystal(knot - kn * 0.012, kn * 0.9 + V(0, 0.3, 0) , 0.036, 0.040, (0x7cc8e8, 0xbfeefa), h.W(1, ('Head', 1.0)), n=8, tip=0.15)
    b = unit(kn + V(0, 0.55, 0))
    p0 = knot + b * 0.012
    pts = [p0, p0 + V(0, 0.075, -0.055), p0 + V(0.0, 0.050, -0.150), p0 + V(0, -0.120, -0.200), p0 + V(0, -0.330, -0.175), p0 + V(0, -0.50, -0.165)]
    sg5 = 6
    joints = bezier(pts, np.linspace(0, 1, sg5 + 1))
    pn = h.chain('pony', 'Head', list(joints), stiff=0.14, drag=0.20, grav=0.7, limit=1.4, wind=0.5, hit=2)

    def lock(dx, dn, w0, tone, end=1.0, col=None, thick=0.62, w1=1.0):
        t = np.linspace(0, end, 11)
        path = bezier(pts, t)
        T_, S_, N_ = frames(path, V(0, 0.4, -1))
        s = np.sin(np.clip(t / end, 0, 1) * np.pi * 0.86 + 0.22)
        path = path + S_ * (dx * s)[:, None] + N_ * (dn * s)[:, None]
        w = (w0 / 2 * curve([0, 0.12, 0.35, 0.7, 1], [0.45, 0.85, 1.0, 0.82 * w1, 0.02], t / end))[:, None]
        ring = np.stack([path + S_ * w, path + S_ * w * 0.45 + N_ * w * thick, path - S_ * w * 0.35 + N_ * w * thick * 1.1, path - S_ * w, path - S_ * w * 0.3 - N_ * w * thick * 0.8, path + S_ * w * 0.4 - N_ * w * thick * 0.7], 1)
        cc = col or h.hair
        C = np.repeat(ramp([(0, cc[0]), (0.3, cc[2]), (0.7, cc[1]), (1, cc[0])], t / end)[:, None], 6, 1) * tone * np.array([.92, 1.05, 1.12, .9, .72, .75])[None, :, None]
        h.loft(ring, C, h.along(pn, t * sg5, 'Head'), cls=HAIR, jitter=0.05)
    lock(0, 0, .120, 1.0)
    lock(0.036, 0.012, .085, 0.92, 0.94)
    lock(-0.036, 0.010, .085, 1.06, 0.90)
    lock(0.020, 0.032, .070, 1.05, 0.84)
    lock(-0.022, -0.028, .075, 0.86, 0.97)
    lock(-0.030, 0.034, .036, 1.0, 0.80, col=ice, thick=0.5)
    # locks that frame the face; the one on her right is ice
    fr = h.hair_bone('h_fr', 40, 40, (0.4, -1, 0.3), 0.22, stiff=0.35, grav=0.3, limit=0.5)
    fl = h.hair_bone('h_fl', -40, 40, (-0.4, -1, 0.3), 0.22, stiff=0.35, grav=0.3, limit=0.5)
    h.lock(10, 60, (0.075, 0.150, 0.165), (0.088, -0.165, 0.128), .066, bone=fr, col=ice)
    h.lock(22, 57, (0.105, 0.120, 0.140), (0.112, -0.190, 0.090), .060, bone=fr, col=ice, tone=0.93)
    h.lock(36, 52, (0.130, 0.100, 0.100), (0.128, -0.205, 0.050), .060, bone=fr)
    h.lock(4, 62, (-0.020, 0.150, 0.175), (-0.092, 0.010, 0.135), .056, bone=fl, rows=7)
    h.lock(-8, 60, (-0.075, 0.150, 0.165), (-0.108, -0.145, 0.118), .066, bone=fl)
    h.lock(-24, 56, (-0.112, 0.115, 0.130), (-0.122, -0.195, 0.080), .062, bone=fl, tone=0.92)
    h.lock(-40, 50, (-0.132, 0.090, 0.090), (-0.130, -0.170, 0.045), .056, bone=fl, tone=1.05)
    return h


def save_anims(m, path):
    """Retarget: VRoid rest rotations are identity, so the target world rotation is the source's change from its T pose.
    The library faces +z and the VRoid model -z: turn the change half a turn about y.
    The pelvis track is its move away from the T pose in leg lengths (hip to ankle), so it fits every hero.
    """
    w = Writer()
    turn = np.array([0, 1, 0, 0], np.float64)
    names = [n for n in ['pelvis', *NAMES.values()] if n in m.world]
    names = list(dict.fromkeys(names))

    def bone_parent(name):
        i = m.parent.get(m.index[name])
        while i is not None and m.nodes[i].get('name') not in m.world:
            i = m.parent.get(i)
        return m.nodes[i]['name'] if i is not None else None

    par = {n: bone_parent(n) for n in names}
    order = []
    while len(order) < len(names):  # parents first
        order += [n for n in names if n not in order and (par[n] is None or par[n] in order)]
    node = {n: k for k, n in enumerate(order)}
    nodes = [{'name': n, **({'children': [node[c] for c in order if par[c] == n]} if any(par[c] == n for c in order) else {})} for n in order]
    srcs = [Source(Glb(CACHE / 'UAL1_Standard.glb')), Source(Glb(CACHE / 'UAL2_Standard.glb'))]
    leg = m.world['thigh_l'][1] - m.world['foot_l'][1]
    anims = []
    for clip in CLIPS:
        src = next(s for s in srcs if clip in s.anims)
        dur = src.duration(clip)
        t = np.arange(0, int(round(dur * 30)) + 1) / 30.0
        rot, pelvis, _ = src.world(clip, t)
        ref_rot, ref_pelvis, _ = src.world('A_TPose', np.zeros(1))
        scale = m.world['pelvis'][1] / ref_pelvis[0][1]
        ti = w.acc(t.astype(np.float32)[:, None], 5126, 'SCALAR', True)
        samplers, channels, tw = [], [], {}
        for name in order:
            i = name
            d = qmul(qmul(turn, qmul(rot[name], qinv(ref_rot[name]))), qinv(turn))
            tw[i] = d
            bp = par[i]
            local = d if bp is None else qmul(qinv(tw[bp]), d)
            for k in range(1, len(local)):  # one sign along the clip
                if np.dot(local[k], local[k - 1]) < 0:
                    local[k] = -local[k]
            samplers.append({'input': ti, 'output': w.acc(np.round(local * 32767), 5122, 'VEC4', norm=True)})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': node[i], 'path': 'rotation'}})
        move = (pelvis - ref_pelvis[0]) * scale / leg
        move[:, [0, 2]] *= -1
        samplers.append({'input': ti, 'output': w.acc(move, 5126, 'VEC3')})
        channels.append({'sampler': len(samplers) - 1, 'target': {'node': node['pelvis'], 'path': 'translation'}})
        anims.append({'name': clip, 'samplers': samplers, 'channels': channels})
    w.save(path, {'scene': 0, 'scenes': [{'nodes': [node['pelvis']]}], 'nodes': nodes, 'animations': anims})




HEROES = {'ember': ember, 'gale': gale, 'boulder': boulder, 'tide': tide}


def main():
    want = [a for a in sys.argv[1:]] or [*HEROES, 'anims']
    for name in want:
        if name == 'anims':
            save_anims(Model('Sakurada_Fumiriya.vrm'), OUT / 'anims.glb')
            continue
        h = HEROES[name]()
        s = h.s
        extras = {'hero': name, 'pelvis': [round(float(v), 4) for v in h.pos('pelvis')], 'leg': [round(s['hip_y'] - s['knee_y'], 4), round(s['knee_y'] - s['ankle_y'], 4)],
                  'arm': [s['upper'], s['lower']], 'ankle': s['ankle_y'], 'radius': s.get('leg_r', 0.075)}
        write_hero(OUT / f'{name}.glb', h, h.faces, extras)


if __name__ == '__main__':
    main()
