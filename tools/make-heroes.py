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

from herobody import Fit, blur, clip, fill, relax, tight
from herokit import CLOTH, GLOW, HAIR, ICE, METAL, SKIN, Glb, Mesh, V, Writer, bezier, curve, frames, mix, ramp, rgb, smooth, unit, write_hero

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


def mesh_normals(P, T):
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    n = np.zeros_like(P)
    for k in range(3):
        np.add.at(n, T[:, k], f)
    return unit(n)


def spow(v, p):
    return np.sign(v) * np.abs(v) ** p


FACE_SHAPES = ['blinkL', 'blinkR', 'happy', 'wide', 'tightL', 'tightR', 'fierce', 'sad', 'lookX', 'lookY', 'small',
               'open', 'teeth', 'snarl', 'smile', 'laugh', 'frown', 'round', 'blow', 'roar', 'smirk',
               'browUpL', 'browUpR', 'browInL', 'browInR', 'browSad']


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
            b(f'twist_{k}', f'lowerarm_{k}', self.pos(f'lowerarm_{k}') * 0.35 + h * 0.65)  # carries the turn of the hand into the forearm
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
        self.anatomy()
        self.hands()

    # surfaces ---------------------------------------------------------------
    def anatomy(self):
        """Fits the MakeHuman body and measures it: maps of the distance from the middle of the trunk and of the arm to the skin."""
        s = self.s
        f = self.fit = Fit(s['body'], self.pos, s['thick'], s.get('waist'))
        # the neck gets thinner towards the jaw, so that it ends inside the head
        k = smooth(s['neck_y'] - 0.015, s['head_y'] - 0.035, f.P[:, 1]) * np.minimum(1, 2 * f.w('neck_01', 'head'))
        f.P[:, 0] *= 1 - s.get('neck_in', 0.24) * k
        axis = -self.pos('neck_01')[2] - 0.006
        f.P[:, 2] = -(axis + (-f.P[:, 2] - axis) * (1 - s.get('neck_in', 0.24) * k)) + 0.010 * k
        self.TY = np.linspace(s['hip_y'] - 0.12, s['neck_y'] + 0.05, 56)
        self.TP = np.linspace(0, 2 * np.pi, 72, endpoint=False)
        arm = f.w('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r')
        trunk = (arm < 0.35) & (f.w('thigh_l', 'thigh_r') < 0.75) & (f.w('head') < 0.5)
        cz = s.get('trunk_f', 0.0)
        cen = np.stack([np.zeros(56), self.TY, np.full(56, -cz)], -1)
        R = f.radial(cen, [0, 1, 0], np.array([0, 0, -1.0]), np.array([1.0, 0, 0]), 56, self.TP, trunk, far=0.4)
        R = fill(R)
        lim = s['sh_x'] * 1.10  # do not follow the arms out of the shoulders
        R = np.minimum(R, lim / np.maximum(np.abs(np.sin(self.TP)), 0.05))
        R = (R + R[:, (-np.arange(72)) % 72]) / 2
        self.TR, self.TC = blur(R, 1), tight(R, s.get('drape', 3))
        self.trunk_z = cz
        self.AT = np.concatenate([np.linspace(-0.34, 1, 30, endpoint=False), np.linspace(1, 2.02, 28)])
        self.AP = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        x = np.where(self.AT < 1, s['sh_x'] + self.AT * s['upper'], s['sh_x'] + s['upper'] + (self.AT - 1) * s['lower'])
        cen = np.stack([x, np.full(58, s['sh_y']), -0.004 * np.maximum(0, self.AT - 1)], -1)
        side = f.P[:, 0] > 0.02
        limb = f.w('upperarm_r', 'lowerarm_r', 'hand_r', 'clavicle_r', 'spine_03') > 0.5
        R = fill(f.radial(cen, [1, 0, 0], np.array([0, 1.0, 0]), np.array([0, 0, -1.0]), 58, self.AP, side & limb, far=0.16))
        self.AR, self.AC = blur(R, 1), tight(R, 2)

    @staticmethod
    def look_up(R, ys, y, ph):
        """Smooth reading of a map: rows at ys, columns all around."""
        y, ph = np.broadcast_arrays(np.asarray(y, float), np.asarray(ph, float))
        n = R.shape[1]
        i = np.clip(np.searchsorted(ys, y, 'right') - 1, 0, len(ys) - 2)
        f = np.clip((y - ys[i]) / (ys[i + 1] - ys[i]), 0, 1)
        q = (ph / (2 * np.pi) % 1) * n
        j = np.floor(q).astype(int) % n
        g = q - np.floor(q)
        k = (j + 1) % n
        return (R[i, j] * (1 - g) + R[i, k] * g) * (1 - f) + (R[i + 1, j] * (1 - g) + R[i + 1, k] * g) * f

    def torso(self, y, th, grow=0.0, skin=False):
        """A point on the trunk (cloth lies over the hollows, skin=True: the skin itself). th = 0 in front, + to the hero's right.
        th runs like the angle on a box with round corners, so equal steps are about equal widths."""
        y, th = np.broadcast_arrays(np.asarray(y, float), np.asarray(th, float))
        R = self.TR if skin else self.TC
        s, c = np.sin(th), np.cos(th)
        hw = self.look_up(R, self.TY, y, np.pi / 2)
        d = np.where(c > 0, self.look_up(R, self.TY, y, 0.0), self.look_up(R, self.TY, y, np.pi))
        ph = np.arctan2(hw * spow(s, 0.86), d * spow(c, 0.86))
        r = self.look_up(R, self.TY, y, ph) + grow
        return np.stack([r * np.sin(ph), y, -(self.trunk_z + r * np.cos(ph))], -1)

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

    def arm(self, sg, t, ph, grow=0.0, skin=False):
        """A point on the arm. t: 0 shoulder, 1 elbow, 2 wrist. ph = 0 up, pi/2 forward."""
        s = self.s
        t, ph, grow = np.broadcast_arrays(np.asarray(t, float), np.asarray(ph, float), np.asarray(grow, float))
        r = self.look_up(self.AR if skin else self.AC, self.AT, t, ph) + grow
        x = s['sh_x'] + np.where(t < 1, t * s['upper'], s['upper'] + (t - 1) * s['lower'])
        return np.stack([sg * x, s['sh_y'] + r * np.cos(ph), -(0.004 * np.maximum(0, t - 1) + r * np.sin(ph))], -1)

    def arm_w(self, k, t):
        t = np.asarray(t, float)
        up, lo, ha = smooth(-0.30, 0.18, t), smooth(0.86, 1.14, t), smooth(1.93, 2.06, t)
        tw = smooth(1.12, 1.95, t)
        return self.W(len(t), (f'clavicle_{k}', 1 - up), (f'upperarm_{k}', up * (1 - lo)), (f'lowerarm_{k}', lo * (1 - ha) * (1 - tw)), (f'twist_{k}', lo * (1 - ha) * tw), (f'hand_{k}', ha))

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
            I = I.reshape(-1, 3)
            d = np.abs(P[:, 0]) - abs(self.pos(f'hand_{k}')[0])
            reach = np.abs(self.pos(f'middle_01_{k}')[0]) - abs(self.pos(f'hand_{k}')[0])
            # painted: finger tips and knuckles are warmer
            tip = smooth(reach * 1.5, reach * 2.1, d)
            knuckle = np.exp(-((d - reach) / (reach * 0.14)) ** 2) * (P[:, 1] > self.pos(f'hand_{k}')[1])
            col = col * (1 - np.outer(np.maximum(tip * 0.7, knuckle * 0.6), [0.05, 0.16, 0.16]))
            self.add(P, I, col, W, cls=SKIN, smooth_n=True, orient=False, ink=0.75)
            g = s.get('glove')
            if g is not None:  # a glove without finger tips: a thicker copy of the palm and first joints
                T = I[(d[I] < reach * 1.42).all(1)]
                n = mesh_normals(P, I)
                self.shell(P, T, n, 0.0058, rgb(g), W, hem=rgb(s.get('glove_hem', g)))
            self.hand_reach = reach

    def shell(self, P, T, n, thick, colour, W, hem=None, cls=CLOTH, **kw):
        """A layer of cloth over the triangles T of a surface, with a thick edge where it ends."""
        n0 = len(P)
        E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
        key = {(a, b) for a, b in E}
        rim = [(a, b) for a, b in E if (b, a) not in key]
        Q = np.vstack([P + n * thick, P - n * 0.001])
        F = [T] + [np.array([[b, a, a + n0], [b, a + n0, b + n0]]) for a, b in rim]
        C = np.broadcast_to(np.asarray(colour, float), (n0, 3))
        C = np.vstack([C, C * 0.7])
        if hem is not None:
            on = np.unique(np.array(rim).ravel()) if rim else np.array([], int)
            C[on] = hem
        self.add(Q, np.vstack(F), C, np.vstack([W, W]), cls=cls, orient=False, **kw)

    def body_w(self, used, P):
        """Weights of points of the fitted body, in this hero's bones. The forearm turns with the hand."""
        f = self.fit
        W = np.zeros((len(P), 200))
        for i, b in enumerate(f.names):
            W[:, self.idx['Head' if b == 'head' else b]] += f.W[used, i]
        for k, sg in SIDES:
            e, h = abs(self.pos(f'lowerarm_{k}')[0]), abs(self.pos(f'hand_{k}')[0])
            t = smooth(e + (h - e) * 0.10, h - (h - e) * 0.05, P[:, 0] * sg)
            lo, ha = self.idx[f'lowerarm_{k}'], self.idx[f'hand_{k}']
            W[:, self.idx[f'twist_{k}']] = W[:, lo] * t + W[:, ha] * (P[:, 0] * sg < h - 0.01)
            W[:, lo] *= 1 - t
            W[:, ha] *= P[:, 0] * sg >= h - 0.01
        return W

    def flesh(self, keep, tone=None, cuts=()):
        """Skin of the fitted body where keep (a mask per vertex of the fit) is set, with MakeHuman's weights. cuts: functions of the
        points; only places where all are positive stay."""
        P, T, used = self.fit.cut(keep)
        W = self.body_w(used, P)
        for fn in cuts:
            P, T, (W,), _ = clip(P, T, [W], fn(P))
        c = np.broadcast_to(self.skin, P.shape).copy()
        if tone is not None:
            c = c * np.asarray(tone(P))[:, None]
        return self.add(P, T, c, W, cls=SKIN, smooth_n=True, orient=False)

    def garment(self, keep, cuts, grow, colour, soften=2, calm=None, folds=None, trims=(), thick=0.010, cls=CLOTH, crease=60):
        """Cloth cut out of the fitted body itself, so it fits in every pose. keep: mask per vertex of the body.
        cuts: functions of the points, > 0 = cloth; each makes a clean edge. folds(P) -> extra height.
        trims: (index of the cut, width, colour, extra height): a raised band along that edge."""
        P, T, used = self.fit.cut(keep)
        W = self.body_w(used, P)
        n = mesh_normals(P, T)
        Q = relax(P, T, soften)
        # smoothing may sink into the body: come back out
        Q = Q + n * np.maximum(0, np.einsum('ij,ij->i', P - Q, n))[:, None]
        if calm is not None:  # places where the cloth hangs flat over the muscles
            ph = np.arctan2(P[:, 0], -P[:, 2] - self.trunk_z)
            r = self.look_up(blur(tight(self.TR, 10), 4), self.TY, P[:, 1], ph)
            far = np.stack([r * np.sin(ph), P[:, 1], -(self.trunk_z + r * np.cos(ph))], -1)
            k = calm(P)[:, None]
            Q = Q * (1 - k) + far * k
            n = unit(relax(mesh_normals(Q, T), T, 2))
        n = unit(relax(n, T, 1))
        base = [Q, n, W]
        for i, fn in enumerate(cuts):
            Q, T, (n, W), _ = clip(Q, T, [n, W], fn(Q))
        n = unit(n)
        h = grow + (folds(Q) if folds is not None else 0)
        c = np.asarray(colour(Q) if callable(colour) else colour, float)
        self.shell(Q + n * (np.broadcast_to(h, len(Q))[:, None] - thick), T, n, thick, c, W, cls=cls, crease=crease)
        for i, width, col, more in trims:
            Q2, T2, (n2, W2), _ = clip(Q, T, [n, W], width - cuts[i](Q))
            hh = grow + more + (folds(Q2) if folds is not None else 0)
            self.shell(Q2 + unit(n2) * (np.broadcast_to(hh, len(Q2))[:, None] - thick - more), T2, unit(n2), thick + more, rgb(col), W2, cls=cls, crease=crease, ink=0.7)
        return base

    def arms(self, t0=-0.5, t1=1.99, chest=None, cuts=()):
        """Bare arms, and the chest and neck above the height `chest`, in one skin."""
        s, f = self.s, self.fit
        x = np.abs(f.P[:, 0])
        end = s['sh_x'] + s['upper'] + s['lower'] * (t1 - 1)
        limb = (x > s['sh_x'] + t0 * s['upper']) & (x < end) & (f.P[:, 1] > s['sh_y'] - 0.16)
        keep = limb
        if chest is not None:
            y = f.P[:, 1]
            keep = keep | ((y > chest) & (y < np.where(f.P[:, 2] < -0.045, s['head_y'] - 0.012, s['head_y'] + 0.045)) & (x < s['sh_x'] * 1.05))
        self.flesh(keep, cuts=cuts)

    def feet(self, top):
        """Bare feet with toes, up to the height top."""
        f = self.fit
        self.flesh((f.w('foot_l', 'foot_r', 'ball_l', 'ball_r', 'calf_l', 'calf_r') > 0.5) & (f.P[:, 1] < top))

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

    def trousers(self, prof, colour, t_end, folds=0.012, n=32, rows=26, y_top=None, pleats=9, seed=5, seam=None, hem=None, facet=False):
        """Loose trousers: a hip piece and two legs. Long folds hang from the hip and the inner thigh, pleats gather at the hem."""
        s = self.s
        t = np.concatenate([[-0.20, -0.08], np.linspace(0.04, t_end, rows)])
        ph = np.linspace(0, 2 * np.pi, n, endpoint=False)
        rng = np.random.default_rng(seed)
        sharp = lambda x: 1 - 2 * np.abs(np.sin(x / 2)) ** 0.8  # +1 on a ridge line, -1 in the wide valley
        for k, sg in SIDES:
            j1, j2, j3 = rng.uniform(0, 6.28, 3)
            rings, cols = [], []
            for i, tt in enumerate(t):
                g = smooth(0.45, t_end - 0.10, tt) * (1 - 0.75 * smooth(t_end - 0.10, t_end, tt))
                gather = sharp(ph * pleats + j1 + 0.8 * np.sin(ph * 2 + j2)) * g
                hang = sharp(ph * 2 - tt * 3.4 + j3) * smooth(-0.05, 0.3, tt) * (1 - 0.6 * smooth(0.9, t_end, tt))
                knee = sharp((tt - 0.98) * 15 + 1.1 * np.cos(ph)) * np.clip(np.cos(ph + np.pi), 0, 1) * np.exp(-((tt - 0.98) / 0.24) ** 2)
                over = sharp((t_end - tt) * 13 + 0.9 * np.sin(ph * 3 + j2)) * smooth(t_end - 0.5, t_end - 0.18, tt) * (1 - smooth(t_end - 0.10, t_end, tt))
                f = folds * (0.55 * gather + 0.50 * hang + 0.45 * knee + 0.40 * over)
                if facet:
                    v = np.full(n, tt / t_end)
                    f = f * 0.30 + folds * 0.95 * planes(ph / (2 * np.pi) + v * 0.18, v, seed + sg, 8, 5) * smooth(0.0, 0.35, tt) * (1 - 0.6 * smooth(t_end - 0.12, t_end, tt))
                rings.append(self.leg(sg, np.clip(tt, -0.3, t_end + 0.02), ph, prof, f if i > 1 else f * 0))
                c = colour(np.full(n, tt / t_end), ph) * (1 + np.clip(f / max(folds, 1e-6), -1, 1) * 0.10)[:, None]
                if hem is not None and tt > t_end - 0.05:
                    c = np.broadcast_to(rgb(hem), (n, 3))
                cols.append(c)
            rings = np.stack(rings)
            self.loft(rings, np.stack(cols), self.leg_w(k, t))
            if seam is not None:  # the outer seam: a thin raised line
                tt = np.linspace(0.06, t_end - 0.12, 14)
                line = np.stack([np.stack([np.interp(q, t, rings[:, n // 4, c]) for c in range(3)]) for q in tt])
                out = np.stack([np.full(14, float(sg)), np.zeros(14), np.zeros(14)], -1)
                self.ribbon(line, out, 0.011, 0.0035, seam, self.leg_w(k, tt), cls=CLOTH)
        # hips
        m = 32
        ph = np.linspace(-np.pi, np.pi, m, endpoint=False)
        ys = np.array([s['hip_y'] - 0.105, s['hip_y'] - 0.080, s['hip_y'] - 0.045, s['hip_y'] - 0.01, s['hip_y'] + 0.035, (s['hip_y'] + 0.035 + y_top) / 2, y_top])
        hx, r0, d0 = s['hip_x'], prof[0][1], prof[0][2]
        top = self.torso(np.full(m, y_top), ph, 0.004)
        hw = np.array([0.03, hx * 0.72, hx + r0 * 0.62, hx + r0 * 0.74, hx + r0 * 0.66])
        fd = np.array([0.05, d0 * 0.86, d0 * 1.02, d0 * 1.06, d0 * 1.02])
        rings = [np.stack([hw[i] * spow(np.sin(ph), 0.9), np.full(m, ys[i]), -(fd[i] * spow(np.cos(ph), 0.9)) + 0.004], -1) for i in range(5)]
        rings += [(rings[4] + top) / 2 + np.stack([np.sin(ph), 0 * ph, -np.cos(ph)], -1) * 0.006, top]
        rings = np.stack(rings)
        rings[5, :, 1], rings[6, :, 1] = ys[5], ys[6]
        crease = sharp(ph * 7 + 0.6)[None, :, None] * np.array([0, 0, .3, .8, 1, .8, .2])[:, None, None] * folds * 0.35
        rings = rings + crease * np.stack([np.sin(ph), 0 * ph, -np.cos(ph)], -1)[None]
        c = np.stack([colour(np.full(m, max(0, 0.12 - 0.05 * i)), ph) for i in range(7)])
        P = rings.reshape(-1, 3)
        side = 0.45 * smooth(0.02, hx, np.abs(P[:, 0])) * (1 - smooth(s['hip_y'] - 0.02, s['hip_y'] + 0.05, P[:, 1]))
        W = self.W(len(P), ('pelvis', 1 - side), ('thigh_l', np.where(P[:, 0] < 0, side, 0)), ('thigh_r', np.where(P[:, 0] > 0, side, 0)))
        self.loft(rings, c, W.reshape(7, m, -1))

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
        planes = unit(rng.normal(size=(13, 3)))
        d = rng.uniform(0.56, 0.78, 13)
        cut = np.zeros(len(P), int) - 1
        for i in range(13):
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
        tone_ = rng.uniform(0.80, 1.12, 13)
        C = np.where(same[:, None], base * tone_[cut[T[:, 0]]][:, None], base * light)
        self.add(P, T, C, np.repeat(w, len(P), 0), facet=0.95)

    def slate(self, c, w, hgt, deep, up, colour, W, seed):
        """A big flat stone plate: an uneven six-sided outline, bevelled planes and a broken ridge. up: columns right, up, out."""
        r = np.random.default_rng(seed)
        o = np.array([(0.10, 1.0), (0.92, 0.42), (0.80, -0.52), (0.12, -1.0), (-0.78, -0.60), (-0.94, 0.36)]) + r.uniform(-0.12, 0.12, (6, 2))
        o = o * [w / 2, hgt / 2]
        ring = lambda k, z: np.column_stack([o * k, np.full(6, z)])
        P = np.vstack([ring(0.86, -deep * 0.6), ring(1.0, 0.0), ring(0.90, deep * 0.55) + np.column_stack([np.zeros((6, 2)), r.uniform(-0.12, 0.12, 6) * deep]),
                       [[w * r.uniform(-.10, .06), hgt * 0.20, deep * 1.05], [w * r.uniform(-.06, .12), -hgt * 0.16, deep * 0.98]]])
        T = []
        for a in (0, 6):
            for i in range(6):
                j = (i + 1) % 6
                T += [[a + i, a + 6 + i, a + 6 + j], [a + i, a + 6 + j, a + j]]
        e = 12
        T += [[e, 18, e + 1], [e + 1, 18, 19], [e + 1, 19, e + 2], [e + 2, 19, e + 3], [e + 3, 19, e + 4], [e + 4, 19, 18], [e + 4, 18, e + 5], [e + 5, 18, e]]
        T = np.array(T)
        tone = np.repeat(r.uniform(0.84, 1.12, 12), 2)
        tone = np.r_[tone, r.uniform(0.92, 1.16, 8)]
        self.add(np.asarray(c) + P @ np.asarray(up).T, T, rgb(colour) * tone[:, None], np.repeat(W, len(P), 0), facet=1.0)

    # marks -----------------------------------------------------------------------
    def rune(self, pts, surface, wfn, width=0.007, colour=0xffa030, lift=0.003, sub=3, cls=GLOW, rim=None):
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
        if cls == GLOW and rim is not None:
            self.ribbon(P, N, width * 2.1, lift * 0.55, rim, wfn(P, fine), cls=CLOTH)
        self.ribbon(P, N, width, lift, colour, wfn(P, fine), cls=cls)

    # head --------------------------------------------------------------------------
    def head(self, eye=(1.2, 1.45), eye_up=0.0, iris=None, white=(250, 246, 242), angry=0.4, tan=(1, 1, 1), brow=None, lash=0x241014, jaw=1.0, marks=None, chin=0.90):
        """The face from the sample model: bigger, with bigger painted eyes, own brows and a few face shapes."""
        src, s = self.src, self.s
        angry *= 0.45  # the rest face is calm; face.ts makes him angry when he has a reason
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
            y_eye = cen[:, 1].mean() - 0.012
            p[:, 1] += (y_eye - p[:, 1]) * (1 - chin) * smooth(0, 0.045, y_eye - p[:, 1]) * smooth(0.02, -0.02, p[:, 2])
            return h1 + (p - h0) * k

        def find(p, *names):
            for n in names:
                if n in p['shapes']:
                    return p['shapes'][n]
            return np.zeros_like(p['P'])

        self.face_warp = warp
        base = {}
        out = []
        # the muscles of the face, one shape each: src/render/char/face.ts plays them together. L and R are his own left and right.
        # look*: the iris moves (1 = to his left, up; -1 = the other way)
        targets = FACE_SHAPES
        lid = src.of('Eyelash')[0]
        side = {'L': float(np.sign((lid['P'][:, 0] * np.abs(find(lid, 'EYE_Close_L')[:, 1])).sum()))}
        side['R'] = -side['L']
        mouth = src.of('Mouth')[0]
        lip = max(1e-6, float(-find(mouth, 'MTH_A')[:, 1].min()))  # how far the lower lip goes when he opens the mouth
        ym = float(mouth['P'][:, 1].max())
        yc = min(float(q['P'][:, 1].min()) for q in src.of('Face_00_SKIN') if q['P'][:, 1].min() > h0[1] - 0.06)

        def shapes(p):
            X = p['P'][:, 0]
            half = {k: smooth(-0.004, 0.004, X * v) for k, v in side.items()}
            on = lambda n, k: find(p, n) * half[k][:, None]
            fierce = find(p, 'EYE_Angry') * angry
            b = fierce + find(p, 'MTH_Up') * 0.35
            p0 = p['P'] + b
            w0 = warp(p0)

            def jaw(a):
                # the lower jaw turns about a point before the ears: chin and lower lip go down and a little back
                low = np.clip(-find(p, 'MTH_A')[:, 1] / lip, 0, 1)
                w = np.maximum(low, smooth(ym - 0.002, yc + 0.010, p0[:, 1])) if 'SKIN' in p['name'] else low
                hy, hz = ym + 0.034, h0[2] + 0.012
                y, z = p0[:, 1] - hy, p0[:, 2] - hz
                c, n = np.cos(a), np.sin(a)
                return np.stack([np.zeros_like(y), (y * c + z * n - y) * w, (z * c - y * n - z) * w], -1)

            def iris(dx=0.0, dy=0.0, size=1.0):
                if 'EyeIris' not in p['name']:
                    return np.zeros_like(p0)
                d = np.zeros_like(p0)
                for c in cen:
                    m = (p0[:, 0] * c[0]) > 0
                    d[m] = (p0[m] - c) * (size - 1) * [1, 1, 0] + [dx, dy, 0]
                return d
            f = lambda n: find(p, n)

            def corners(a):
                # the ends of the mouth go down: teeth in pain are not a smile
                near = np.exp(-((p0[:, 1] - ym) / 0.013) ** 2) if 'SKIN' in p['name'] else (1.0 if 'Mouth' in p['name'] else 0.0)
                x = np.abs(X) / 0.021
                d = np.zeros_like(p0)
                d[:, 1] = -a * (np.minimum(x, 1.25) ** 2 - 0.30) * near * smooth(2.4, 1.2, x)
                return d
            soft = 1 - 0.35 * half['R']  # nobody has two equal halves
            S = {
                'blinkL': on('EYE_Close', 'L') - fierce * half['L'][:, None], 'blinkR': on('EYE_Close', 'R') - fierce * half['R'][:, None],
                'happy': f('EYE_Joy') - fierce, 'wide': f('EYE_Surprised') * [1, 1, 1] - fierce * 0.6, 'tightL': on('EYE_Joy', 'L') * 0.34 + on('EYE_Close', 'L') * 0.10, 'tightR': on('EYE_Joy', 'R') * 0.34 + on('EYE_Close', 'R') * 0.10, 'fierce': f('EYE_Angry') * (1.9 - angry), 'sad': f('EYE_Sorrow') * 0.9 - fierce,
                'lookX': iris(dx=0.0062 * side['L']), 'lookY': iris(dy=0.0050), 'small': iris(size=0.70),
                'open': f('MTH_A') * 0.95 + jaw(0.10), 'teeth': f('MTH_I') * 1.0 + f('MTH_E') * 0.70 + f('MTH_Down') * 0.35 + f('MTH_A') * 0.16 + jaw(0.02) + corners(0.0095), 'snarl': f('MTH_Angry') * 0.8 + f('MTH_I') * 0.6 + f('MTH_E') * 0.35 + f('MTH_Down') * 0.45 + f('MTH_A') * 0.18 + jaw(0.03) + corners(0.0075), 'smile': f('MTH_Fun') - f('MTH_Up') * 0.2, 'laugh': f('MTH_Joy') * 0.95 + jaw(0.07),
                'frown': f('MTH_Down') * 0.7 + f('MTH_Sorrow') * 0.2 - f('MTH_Up') * 0.35, 'round': f('MTH_O') * 0.72 + jaw(0.05), 'blow': f('MTH_U') * 0.8,
                'roar': f('MTH_A') * 0.85 + f('MTH_Surprised') * 0.5 + f('MTH_E') * 0.6 + jaw(0.20), 'smirk': f('MTH_Fun') * 1.25 * half['R'][:, None] + f('MTH_Down') * 0.12 * half['L'][:, None],
            }
            S['snarl'] = S['snarl'] * soft[:, None]
            if 'Mouth' in p['name']:
                # inside the mouth, by the place in the picture: the upper teeth show, the tongue lies low and far back, nothing pokes through the chin
                u, v = p['UV'][:, 0], p['UV'][:, 1]
                up, down, tongue = (u < 0.4) & (v < 0.25), (u < 0.4) & (v >= 0.25) & (v < 0.5), (u > 0.5) & (v < 0.5)
                for n, k in (('teeth', 0.85), ('open', 0.75), ('roar', 1.3), ('laugh', 0.9), ('round', 0.6), ('snarl', 0.7)):
                    S[n] = S[n] + up[:, None] * V(0, -0.0045 * k, 0) + down[:, None] * V(0, -0.0005, -0.0035 * k) + tongue[:, None] * V(0, -0.0070 * k, -0.0075 * k)
            return w0, [warp(p0 + S[n]) - w0 if n in S else np.zeros_like(w0) for n in targets]

        def normals(P, I):
            n = np.zeros_like(P)
            fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
            _, weld = np.unique(np.round(P, 5), axis=0, return_inverse=True)
            acc = np.zeros((weld.max() + 1, 3))
            for c in range(3):
                np.add.at(acc, weld.ravel()[I[:, c]], fn)
            return unit(acc[weld.ravel()])

        def join(ps, rects=None):
            P, N, UV, T, M, off = [], [], [], [], [[] for _ in targets], 0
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
                for c in range(len(targets)):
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
        yy = np.arange(a.shape[0])[:, None, None] / a.shape[0]
        lines = smooth(0.60, 0.64, yy) * smooth(0.80, 0.77, yy)  # nose and mouth: as clear lines
        soft = np.clip(1 - (1 - lum) * np.array([0.75, 0.7, 0.7]) * (0.45 + 1.3 * lines), 0.12, 1.1)
        a = np.clip(soft * self.skin * 255, 0, 255)
        img = Image.fromarray(a.astype(np.uint8))
        f = join(skin)
        cen_h = self.pos('Head') + V(0, 0.07 * k[1], -0.01)
        f['N'] = unit(f['N'] * 0.3 + unit((f['P'] - cen_h) * [1, 0.8, 1]) * 0.7)  # a calm, round face shade
        e = warp(cen)
        self.eye_at = (float(np.abs(e[:, 0]).mean()), float(e[:, 1].mean()))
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
        mo = np.asarray(src.of('Mouth')[0]['img'].convert('RGB').resize((256, 256), Image.LANCZOS), float)
        yy, xx = np.mgrid[0:256, 0:256] / 256
        mo = np.where((yy > 0.5)[..., None], mo * [0.62, 0.45, 0.48], np.where((xx > 0.5)[..., None], mo * [0.80, 0.62, 0.66], mo * [1.0, 0.975, 0.95]))
        tile('Mouth', Image.fromarray(mo.astype(np.uint8)).convert('RGBA'), (0, 768, 256, 256))
        ps, rs = [], []
        for key, name in (('EyeWhite', 'white'), ('EyeIris', 'iris'), ('Eyeline', 'Eyeline'), ('Eyelash', 'Eyelash'), ('Mouth', 'Mouth')):
            for p in src.of(key):
                ps.append(p)
                rs.append(rects[name])
        out.append({**join(ps, rs), 'name': 'hero_eyes', 'img': A, 'alpha': True})
        self.faces = out
        self.left_side = side['L']
        self.face_T, self.face_P = f['T'], f['P']
        # back of the head
        sc = [p for p in src.of('_Body_00') if p['P'][:, 1].min() > h0[1] - 0.02][0]
        self.add(warp(sc['P']), sc['I'], self.skin, self.W(len(sc['P']), ('Head', 1.0)), cls=SKIN, smooth_n=True, orient=False)
        # inside: closes the view through the open back of the face
        c0 = self.pos('Head') + V(0, 0.045 * k[1], 0.012)
        self.blob(c0, (0.074 * k[0], 0.074 * k[1], 0.070 * k[2]), self.skin * 0.8, self.W(1, ('Head', 1.0)), cls=SKIN, n=12, m=7)
        if brow is not None:
            self.brows(src.of('Brow')[0], warp, find, angry, *brow)

    def finish_face(self):
        """Paints the skin of the face when all hair is there: warm cheeks and ears, a cut shadow under the fringe and the brows,
        shade under the jaw, a small light on the nose."""
        f = self.faces[0]
        img = np.asarray(f['img'], float) / 255
        H = img.shape[0]
        P, N, T, UV = f['P'], f['N'], f['T'], f['UV']
        pos, nor, on = np.zeros((H, H, 3)), np.zeros((H, H, 3)), np.zeros((H, H), bool)
        px = UV * H - 0.5
        for t in T:  # where on the face is every texel?
            q = px[t]
            x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0)
            x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 3, H)
            ys, xs = np.mgrid[y0:y1, x0:x1]
            a, b, c = q
            det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(det) < 1e-9:
                continue
            u = ((xs - a[0]) * (c[1] - a[1]) - (ys - a[1]) * (c[0] - a[0])) / det
            v = ((b[0] - a[0]) * (ys - a[1]) - (b[1] - a[1]) * (xs - a[0])) / det
            m = 2.0 / max(1.0, np.sqrt(abs(det)))
            hit = (u >= -m) & (v >= -m) & (u + v <= 1 + m)
            inside = (u >= 0) & (v >= 0) & (u + v <= 1)
            sel = hit & (inside | ~on[y0:y1, x0:x1])
            w = np.stack([1 - u - v, u, v], -1)[sel]
            pos[y0:y1, x0:x1][sel] = w @ P[t]
            nor[y0:y1, x0:x1][sel] = w @ N[t]
            on[y0:y1, x0:x1] |= hit
        p, n = pos[on], unit(nor[on])
        col = img[on]
        ex, ey = self.eye_at
        x, y = np.abs(p[:, 0]), p[:, 1]
        k = self.s['head'][0] / 1.4
        front = smooth(0.0, 0.45, -n[:, 2])
        def tint(amount, m):
            nonlocal col
            col = col * (1 - amount[:, None] * (1 - np.array(m)))
        paint = self.s.get('face', {})
        tint(np.exp(-(((x - ex * 1.12) / (0.028 * k)) ** 2 + ((y - ey + 0.046 * k) / (0.013 * k)) ** 2)) * paint.get('blush', 0.55), (1.0, 0.80, 0.78))
        tint(smooth(0.105 * k, 0.125 * k, x) * 0.5, (1.0, 0.82, 0.78))  # ears
        nose = P[np.argmin(np.where((P[:, 1] < ey) & (np.abs(P[:, 0]) < 0.02), P[:, 2], 9))]
        tint(np.exp(-(((x) / (0.012 * k)) ** 2 + ((y - nose[1]) / (0.010 * k)) ** 2)) * 0.40, (1.0, 0.82, 0.78))
        tint(smooth(ey - 0.078 * k, ey - 0.110 * k, y) * smooth(0.2, -0.3, n[:, 2] + 0.35 * 0) * 0.0, (0.8, 0.7, 0.7))
        # the shadow of the hair: a depth picture of all hair, seen from a light above the brow
        L = unit(np.array([0.08, 0.62, -0.78]))
        s1 = unit(np.cross(L, [1, 0, 0]))
        s2 = np.cross(L, s1)
        hair = [q for q in self.parts if (q['cls'] == HAIR).any() and not q.get('brow')]
        band = [q for q in self.parts if q.get('casts')]
        A = np.vstack([q['P'][q['T']] for q in hair + band])
        Q = [A.mean(1)]
        for i in range(13):
            for j in range(13 - i):
                Q.append(A[:, 0] * (1 - i / 12 - j / 12) + A[:, 1] * i / 12 + A[:, 2] * j / 12)
        Q = np.vstack(Q)
        size, span = 512, 0.62
        mid = self.sk_c
        cell = lambda q: np.clip((((q - mid) @ np.stack([s1, s2], 1)) / span + 0.5) * size, 0, size - 1)
        depth = np.full((size, size), -9.0)
        c = cell(Q).astype(int)
        np.maximum.at(depth, (c[:, 0], c[:, 1]), Q @ L)
        # close pin holes
        for _ in range(1):
            depth = np.maximum(depth, np.minimum(np.maximum(np.roll(depth, 1, 0), np.roll(depth, 1, 1)), np.maximum(np.roll(depth, -1, 0), np.roll(depth, -1, 1))))
        c = cell(p + n * 0.002).astype(int)
        over = depth[c[:, 0], c[:, 1]] - p @ L
        shade = ((over > 0.006) & (over < 0.12)).astype(float)
        mask = np.zeros((H, H))
        mask[on] = shade
        soft = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(2.2))
        g = smooth(0.35, 0.65, np.asarray(soft, float) / 255)[on]
        tint(g * paint.get('hair_shadow', 0.9), (0.80, 0.58, 0.60))
        # light on the tip of the nose
        d2 = ((p - nose - np.array([-0.0012, 0.0045, 0]) * k) / np.array([0.0030, 0.0034, 0.02]) / k) ** 2
        spot = smooth(1.2, 0.7, d2.sum(1))[:, None] * 0.55
        col = col * (1 - spot) + np.minimum(1, self.skin * 1.5 + 0.1) * spot
        img[on] = col
        img[~on] = self.skin
        f['img'] = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))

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
        thick, tilt = thick * 0.80, tilt * 0.55
        q = warp(p['P'])
        f = self.faces[1]  # the eyes: same picture, same shapes
        k = self.s['head'][1] / 1.4
        # per face shape: inner end up, outer end up, inner ends together, more bow (metres), and which side
        moves = {'browUp': (.010, .011, 0, .003), 'browIn': (-.015, .006, .0035, -.003), 'browSad': (.013, -.008, .002, -.001), 'blink': (-.0014, -.0014, 0, 0), 'wide': (.002, .002, 0, 0), 'happy': (.002, .002, 0, .001), 'tight': (-.002, -.0015, 0, 0), 'fierce': (-.003, .001, .001, 0)}
        left = self.left_side

        def move(name, sg):
            k = name[:-1] if name[-1] in 'LR' else name
            if k not in moves or (name[-1] in 'LR' and sg != (left if name[-1] == 'L' else -left)):
                return None
            return moves[k]
        for sg in (-1, 1):
            m = q[q[:, 0] * sg > 0]
            x0, x1 = np.abs(m[:, 0]).min(), np.abs(m[:, 0]).max()
            yc = m[:, 1].mean() + lift
            u = np.linspace(0, 1, 9)

            def shape(up_in=0.0, up_out=0.0, pinch=0.0, bow=0.0):
                x = x0 + 0.001 + (x1 - x0) * length * u - pinch * k * (1 - u)
                y = yc + tilt * (u - 0.42) + (0.010 + bow * k) * np.sin(u * np.pi) - 0.012 * u ** 3 + k * (up_in * (1 - u) ** 1.3 + up_out * u)
                half = thick * curve([0, .17, .5, .83, 1], [0.46, 0.96, 0.95, 0.55, 0.08], u) / 2
                lo, n0 = self.ray(sg * x, y - half)
                hi, n1 = self.ray(sg * x, y + half)
                n = unit(n0 + n1)
                return np.stack([hi - n * 0.004, hi + n * 0.006, (lo + hi) / 2 + n * 0.009, lo + n * 0.006, lo - n * 0.004], 1).reshape(-1, 3)
            G = shape()
            T = []
            for i in range(8):
                for j in range(4):
                    c = i * 5 + j
                    T += [[c, c + 1, c + 6], [c, c + 6, c + 5]]
            T += [[0, 1, 2], [0, 2, 3], [0, 3, 4]]
            off = len(f['P'])
            f['P'] = np.vstack([f['P'], G])
            f['N'] = np.vstack([f['N'], np.tile([0, 0, -1.0], (len(G), 1))])
            f['UV'] = np.vstack([f['UV'], np.tile([0.75, 0.875], (len(G), 1))])
            f['T'] = np.vstack([f['T'], np.array(T) + off])
            f['W'] = np.vstack([f['W'], self.W(len(G), ('Head', 1.0))])
            for i, name in enumerate(f['targets']):
                mv = move(name, sg)
                f['morphs'][i] = np.vstack([f['morphs'][i], shape(*mv) - G if mv else np.zeros_like(G)])
        ImageDraw.Draw(f['img']).rectangle([512, 768, 1023, 1023], fill=tuple(int(c * 255) for c in rgb(colour)) + (255,))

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

    def cap(self, colour, line, grow=1.05, n=28, rows=7, root=None, top=None):
        """The hair on the scalp. line(az) = lowest elevation in degrees."""
        az = np.linspace(-180, 180, n, endpoint=False)
        low = np.array([line(a) for a in az])
        rings, cols = [], []
        for i in range(rows):
            v = i / (rows - 1)
            el = 88 + (low - 88) * v
            g = (grow if top is None else grow + (top - grow) * smooth(-10, 45, el)) * (1 + 0.012 * np.where((np.arange(n) + i) % 2, 1, -1) * (0 < i < rows - 1))
            p, _ = self.on_skull(az, el, 1.0)
            p = self.sk_c + (p - self.sk_c) * np.broadcast_to(g, n)[:, None]
            rings.append(p)
            cols.append(np.broadcast_to(mix(colour, rgb(colour) * 0.72, v), (n, 3)))
        p, _ = self.on_skull(az, low - 3, 0.97)
        rings.append(p)
        cols.append(cols[-1] * 0.7)
        W = self.W(rows + 1, ('Head', 1.0))
        self.loft(np.stack(rings), np.stack(cols), W, cap=(True, False), cls=HAIR, ink=0.0)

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

    def sweep(self, a0, e0, a1, e1, width, lift=0.03, tip=(0, 0, 0), grow=1.05, thick=0.34, tone=1.0, bone='Head', rows=11, col=None, tipc=None, root=0.55, belly=0.42, start=0.0, roll=0.0, shine=1.0):
        """One lock of anime hair: it follows the scalp from (a0, e0) to (a1, e1) and leaves it towards its tip.
        Angles in degrees (az: 0 front, 90 = the hero's right; el: 90 top). lift: how far the end stands off the scalp.
        tip: extra bend of the free end (right, up, forward) in metres. root, belly: width at the start, and where it is widest."""
        d0, d1 = self.on_skull(a0, e0)[0] - self.sk_c, self.on_skull(a1, e1)[0] - self.sk_c
        u0, u1 = unit(d0 / self.sk_r), unit(d1 / self.sk_r)
        om = np.arccos(np.clip(u0 @ u1, -1, 0.9999))
        t = np.linspace(0, 1, rows)
        v = start + (1 - start) * t
        dirs = (np.sin((1 - v) * om)[:, None] * u0 + np.sin(v * om)[:, None] * u1) / np.sin(om)
        k = float(np.mean(self.sk_r))
        free = smooth(0.35, 1.0, t) ** 1.25
        path = self.sk_c + dirs * self.sk_r * grow + dirs * (lift * t ** 2.0)[:, None] + np.array(tip, float) * [1, 1, -1] * free[:, None]
        # the root dives into the head
        path = path - dirs * (0.020 * (1 - smooth(0, 0.22, t)))[:, None]
        away = unit((path - self.sk_c) / self.sk_r * k)
        tan, side, nrm = frames(path, away)
        w = width / 2 * curve([0, belly * 0.5, belly, 0.74, 0.90, 1], [root, 0.92, 1.0, 0.70, 0.36, 0.0], t)
        w[-1] = 0.0007
        if roll:
            r = (roll * t)[:, None]
            side, nrm = side * np.cos(r) + nrm * np.sin(r), nrm * np.cos(r) - side * np.sin(r)
        h = (np.minimum(w, width * 0.5) * thick * 2 * (0.75 + 0.25 * t))[:, None]
        w = w[:, None]
        arch = 0.16 * w  # the edges curve down to the head
        off = 0.14 * w
        ring = np.stack([path + side * w - nrm * arch, path + side * w * 0.58 + nrm * h * 0.62, path + nrm * h - side * off, path - side * w * 0.62 + nrm * h * 0.56, path - side * w - nrm * arch, path - nrm * h * 0.30 - nrm * arch * 0.5], 1)
        c = col or self.hair
        base = ramp([(0, c[0]), (0.38, c[1]), (0.80, c[2]), (1, c[2])], t) * tone
        if tipc is not None:
            base = np.where((t > 0.74)[:, None], rgb(tipc), base)
        C = np.repeat(base[:, None], 6, 1) * np.array([0.72, 1.0, 1.10, 0.98, 0.66, 0.55])[None, :, None]
        P0 = len(self.parts)
        W = self.W(rows, (bone, 1.0)) if isinstance(bone, str) else bone(path, t)
        lw = np.append(np.repeat(0.35 + 0.65 * (1 - t) ** 0.8, 6), [1.0, 0.3])
        across = np.array([1.0, 0.78, 0.5, 0.22, 0.0, 0.5])
        uv = np.vstack([np.stack([np.repeat(t, 6), np.tile(across, rows)], 1), [[0, 0.5], [1, 0.5]]])
        self.loft(ring, C, W, cls=HAIR, crease=70, lw=lw, uv=uv)
        # shade like one round mass: half of the normal comes from the head's own shape
        q = self.parts[P0]
        ball = unit((q['P'] - self.sk_c) / self.sk_r)
        q['N'] = unit(q['N'] * 0.62 + ball * 0.38 * shine)
        return path

    def leaf(self, root, tip, width, via=None, bone='Head', thick=0.30, tone=1.0, col=None, tipc=None, rows=10, puff=0.16, belly=0.45, base=0.62, face=None, curl=0.0, sink=0.10, ball=0.30, point=1.0):
        """One big designed lock of anime hair. root, tip, via: (right, up, forward) from the middle of the skull in head radii.
        Without via the lock arches over the head and flicks its tip. puff: how far it arches. face: the way its flat side looks."""
        k = float(np.mean(self.sk_r))
        f = np.array([1, 1, -1.0])
        p0, p2 = np.array(root, float), np.array(tip, float)
        n0 = unit(p0)
        t = np.linspace(0, 1, rows)
        if via is None:
            m = p0 * 0.52 + p2 * 0.48
            r = np.linalg.norm(m)
            m = m / max(r, 1e-6) * max(r, min(1.15, (np.linalg.norm(p0) + np.linalg.norm(p2)) / 2)) + n0 * puff
            c = 2 * m - (p0 + p2) / 2
        else:
            c = 2 * np.array(via, float) - (p0 + p2) / 2
        path = bezier([p0, c, p2], t)
        path = path - n0 * (sink * (1 - smooth(0, 0.25, t)))[:, None]
        T = unit(np.gradient(path, axis=0))
        away = unit(path) if face is None else np.broadcast_to(unit(np.array(face, float)), path.shape)
        if face is None:  # a lock that points straight off the head shows its flat side to the front or the back
            up = np.array([0, 0.25, 1.0 if p0[2] > -0.35 else -1.0])
            lose = smooth(0.80, 0.97, np.abs(np.einsum('ij,ij->i', T, away)))[:, None]
            away = unit(away * (1 - lose) + up * lose)
        S = unit(np.cross(T, away))
        N = np.cross(S, T)
        w = width / 2 * curve([0, belly * 0.5, belly, 0.55 + belly * 0.35, 0.86, 1], [base, 0.95, 1.0, 0.62 * point, 0.24 * point, 0.0], t)
        w[-1] = 0.004
        path = path + S * (curl * width * (np.sin(np.pi * np.clip(t * 1.05, 0, 1)) ** 2 - 0.35 * t ** 3))[:, None]
        h = (w * thick * (1.15 - 0.15 * t))[:, None]
        w = w[:, None]
        # outside: two broad planes that meet in an off-centre ridge, and a bevel to thin edges; inside: hollow
        ring = np.stack([path + S * w - N * h * 0.55, path + S * w * 0.66 + N * h * 0.45, path + S * w * 0.10 + N * h * 1.0, path - S * w * 0.55 + N * h * 0.62, path - S * w - N * h * 0.55, path - N * h * 0.35], 1) * f * k + self.sk_c
        c = col or self.hair
        base_c = ramp([(0, c[0]), (0.30, c[1]), (0.75, c[2]), (1, c[2])], t) * tone
        C = np.repeat(base_c[:, None], 6, 1) * np.array([0.82, 0.96, 1.08, 1.0, 0.78, 0.50])[None, :, None]
        if tipc is not None:
            q = smooth(0.50, 0.62, t + np.array([0.0])[0])[:, None, None]
            C = C * (1 - q) + rgb(tipc) * np.array([0.86, 1.0, 1.08, 1.0, 0.82, 0.6])[None, :, None] * q
        at = len(self.parts)
        wpath = path * f * k + self.sk_c
        W = self.W(rows, (bone, 1.0)) if isinstance(bone, str) else bone(wpath, t)
        lw = np.append(np.repeat(0.45 + 0.75 * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1)), 6), [0.6, 0.3])
        across = np.array([1.0, 0.80, 0.5, 0.24, 0.0, 0.5])
        uv = np.vstack([np.stack([np.repeat(t, 6), np.tile(across, rows)], 1), [[0, 0.5], [1, 0.5]]])
        self.loft(ring, C, W, cls=HAIR, crease=34, lw=lw, uv=uv)
        q = self.parts[at]
        q['N'] = unit(q['N'] * (1 - ball) + unit((q['P'] - self.sk_c) / self.sk_r) * ball)

    def lock(self, az, el, via, to, width, bone='Head', thick=0.4, tone=1.0, col=None, rows=9, grow=1.0, blunt=0.0):
        """A long lock from the scalp through 'via' to the point 'to': (right, up, forward) from the skull centre in metres."""
        p0, _ = self.on_skull(az, el, grow)
        k = self.s['head'][0] / 1.31
        a, b = self.sk_c + np.array(via) * [k, k, -k], self.sk_c + np.array(to) * [k * 1.03, k, -k]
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

    def wrap(self, prof, colour, seed=1, n=40, drop=0.018, deep=0.017, bones=None):
        """A scarf wound around the neck: (height, half width, half depth, forward) rows from the bottom outside over the top to the inside.
        Long slanting folds run around it; the front hangs lower than the back."""
        rng = np.random.default_rng(seed)
        th = np.linspace(-np.pi, np.pi, n, endpoint=False)
        j = rng.uniform(0, 6.28, 4)
        rings, cols = [], []
        m = len(prof)
        for i, (y, rx, rf, cf) in enumerate(prof):
            out = 1.0 if i < m - 2 else 0.2
            fold = sharp(th * 2 + i * 1.5 + j[0]) * 0.6 + sharp(th * 3 - i * 1.1 + j[1]) * 0.5
            g = deep * fold * out
            front = np.clip(np.cos(th), 0, 1) ** 2
            rings.append(np.stack([(rx + g) * np.sin(th), y - drop * front + 0.006 * np.sin(th * 2 + i + j[2]) * out + 0.010 * np.clip(-np.cos(th), 0, 1), -(cf + (rf + g + 0.012 * front * out) * np.cos(th))], -1))
            cols.append(np.outer(1 + 0.22 * np.clip(fold, -1, 1), rgb(colour)) * (1.0 if i < m - 2 else 0.6))
        P = np.stack(rings)
        k = smooth(prof[0][0], prof[-3][0], P[..., 1].ravel())
        W = self.W(P.shape[0] * n, ('spine_03', 1 - 0.75 * k), ('neck_01', 0.75 * k))
        self.loft(P, np.stack(cols), W.reshape(m, n, -1), cap=(False, False), crease=38)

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


def sharp(x):
    """A fold: +1 on a sharp ridge, -1 in the wide valley."""
    return 1 - 2 * np.abs(np.sin(np.asarray(x) / 2)) ** 0.8


def planes(u, v, seed, nu=11, nv=7):
    """Heights of a cloth that breaks in flat planes with sharp lines between them, -1..1. u goes around (0..1), v along (0..1)."""
    r = np.random.default_rng(seed)
    g = r.uniform(-0.55, 0.55, (nv + 1, nu)) + 0.45 * np.where((np.arange(nu) + np.arange(nv + 1)[:, None]) % 2, 1, -1)
    x, y = np.asarray(u, float) % 1 * nu, np.clip(np.asarray(v, float), 0, 0.9999) * nv
    x = (x + 0.5 * np.floor(y) * 0) % nu
    i, j = np.floor(x).astype(int) % nu, np.floor(y).astype(int)
    a, b = x - np.floor(x), y - np.floor(y)
    p, q, s, t = g[j, i], g[j, (i + 1) % nu], g[j + 1, i], g[j + 1, (i + 1) % nu]
    one = np.where(a + b < 1, p + (q - p) * a + (s - p) * b, t + (s - t) * (1 - a) + (q - t) * (1 - b))
    two = np.where(a > b, p + (q - p) * a + (t - q) * b, p + (t - s) * a + (s - p) * b)
    return np.where((i + j) % 2, one, two)


def around(P):
    """Angle around the trunk: 0 in front, + to the hero's right."""
    return np.arctan2(P[:, 0], -P[:, 2])


def crown(h, W, tips, bones, width=0.9, seed=4, col=None, **kw):
    """Locks that all grow from one whorl W and end in the given points: (x, y, z[, width factor]). bones(tip) -> weight function."""
    rng = np.random.default_rng(seed)
    W = np.array(W, float)
    for x, y, z, *more in tips:
        t = np.array([x, y, z], float)
        r = unit(unit(t) * 0.58 + unit(W) * 0.42) * 1.0
        o = {**dict(thick=0.55, base=0.95, belly=0.26, sink=0.20, puff=0.06, curl=0.22 * np.sign(x + 0.01)), **kw}
        h.leaf(r, t, width * (more[0] if more else 1.0) * rng.uniform(0.94, 1.06), bone=bones(t), tone=rng.uniform(0.92, 1.05), col=col, **o)


def locks(h, table, **kw):
    """Rows of hair locks: (a0, e0, a1, e1, width, lift, tip, bone[, extra options])."""
    for a0, e0, a1, e1, w, lift, tip, bone, *more in table:
        h.sweep(a0, e0, a1, e1, w, lift, tip, bone=bone, **{**kw, **(more[0] if more else {})})


# ---- the heroes (colours and shapes from references/heroes/<id>/) -------------
def ember():
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.79, knee_y=0.43, ankle_y=0.095, sh_y=1.245, sh_x=0.158, neck_y=1.295, head_y=1.384, head_f=0.004, hip_x=0.098,
        upper=0.205, lower=0.20, hand=1.62, foot=0.285, head=(1.36, 1.30, 1.32), skin=0xc8875f, glove=0x33272b,
        body='male_normal', thick={'spine': (1.14, 1.02), 'pelvis': (1.05, 1.0), 'clavicle': 1.05, 'upperarm': 1.12, 'lowerarm': 1.12, 'neck_01': 0.92}, waist=(0.95, 0.10, 0.20),
        torso=[(0.70, .150, .108, .114, 0), (0.85, .144, .100, .106, 0), (0.93, .114, .087, .089, 0), (1.04, .134, .098, .092, 0), (1.14, .156, .112, .102, 0),
               (1.21, .163, .104, .104, 0), (1.262, .152, .076, .088, -.004), (1.298, .098, .056, .072, -.008), (1.34, .058, .050, .056, -.010)],
        arm=[(-0.38, .040, .045, -.012, 0), (-0.1, .056, .054, -.004, 0), (0.12, .059, .056, .002, 0), (0.32, .049, .049, 0, .001), (0.55, .047, .048, 0, .003), (0.85, .037, .037, 0, 0),
             (1.0, .036, .035, 0, -.002), (1.25, .043, .040, 0, .002), (1.6, .035, .032, 0, .002), (2.0, .027, .030, 0, 0)]), seed=11)
    red, orange, dark = rgb(0xa83a24), rgb(0xcf6a2c), rgb(0x3a2b2f)
    x_ = lambda P: np.abs(P[:, 0])
    neck = lambda P: np.where(P[:, 2] < 0, 1.165 + 1.55 * x_(P), 1.305) - P[:, 1]
    hole = lambda P: np.maximum(0.139 + (1.29 - P[:, 1]) * 0.20 - x_(P), 1.150 - P[:, 1] - 5 * np.maximum(0, x_(P) - 0.166))
    h.arms(chest=1.10, cuts=[lambda P: np.maximum(0.018 - neck(P), 0.018 - hole(P))])
    trunk = (np.abs(h.fit.P[:, 0]) < 0.21) & (h.fit.P[:, 1] > 0.84) & (h.fit.P[:, 1] < 1.36)

    def cloth(P):
        y, th = P[:, 1], around(P)
        c = mix(0x8f2618, red, smooth(0.95, 1.12, y))
        return c * (1 + 0.07 * sharp(th * 8 + 1) * smooth(1.06, 0.95, y))[:, None]

    def wrinkle(P):
        y, th = P[:, 1], around(P)
        return -0.012 * smooth(0.995, 0.965, y) + 0.0045 * sharp(th * 8 + 1) * smooth(1.07, 0.97, y) * smooth(0.95, 0.98, y) + 0.0030 * sharp(y * 95 + 2.2 * np.sin(th * 2)) * smooth(0.16, 0.05, np.abs(y - 1.03)) * np.abs(np.sin(th))
    h.garment(trunk, [neck, hole, lambda P: P[:, 1] - 0.86], 0.011, cloth, soften=3, calm=lambda P: 0.85 * smooth(0.96, 1.04, P[:, 1]) * smooth(1.24, 1.18, P[:, 1]) * (P[:, 2] < 0), folds=wrinkle, trims=[(0, 0.016, 0x4a1a1c, 0.004), (1, 0.014, 0x4a1a1c, 0.004)])
    vs = lambda a, b, g=0.0: h.torso(a, b, 0.013 + g)
    tw = lambda P, _: h.torso_w(P)
    h.rune([(1.225, 0.36), (1.18, 0.16), (1.13, 0.02)], vs, tw, width=0.030, colour=0x8a2a1c, lift=0.004, cls=CLOTH)
    h.rune([(1.245, -0.42), (1.18, -0.17), (1.12, 0.06), (1.05, 0.34), (0.975, 0.64)], vs, tw, width=0.040, colour=orange, lift=0.007, cls=CLOTH)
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
    pr = [(-0.3, .078, .086, -.012, 0), (0.0, .094, .102, .004, 0), (0.35, .120, .122, .020, .002), (0.8, .142, .138, .034, .004), (1.05, .154, .148, .038, .004), (1.24, .150, .146, .034, 0), (1.38, .112, .112, .018, -.004), (1.48, .062, .066, 0, -.006)]
    h.trousers(pr, lambda v, ph: mix(0x4c3c3e, 0x33272a, smooth(0.1, 1, v)) * (1 + 0.06 * np.cos(ph))[:, None], 1.46, folds=0.030, y_top=0.93, seam=0x5d4a4c, facet=True)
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
        h.rune([(1.05, o + .15), (1.18, o + .85), (1.40, o + .55), (1.44, o - .25), (1.28, o - .55), (1.19, o - .10), (1.30, o + .18)], q, aw, width=0.0085, colour=0xffb030, rim=0xd8420c)
        h.rune([(0.98, o - .25), (1.10, o - .75), (1.24, o - .95)], q, aw, width=0.0075, colour=0xffb030, rim=0xd8420c)
        # ember cracks on the glove
        hp = h.pos(f'hand_{k}')
        for a0, a1 in (((0.045, .022, .022), (0.105, .026, .006)), ((0.060, .025, -.010), (0.108, .024, -.024))):
            p = np.array([hp + V(sg * a0[0], a0[1] + .009, a0[2]), hp + V(sg * (a0[0] + a1[0]) / 2, a0[1] + .012, (a0[2] + a1[2]) / 2 + .006), hp + V(sg * a1[0], a1[1] + .008, a1[2])])
            h.ribbon(p, np.tile([0, 1.0, 0], (3, 1)), 0.007, 0.002, 0xff8a1f, h.W(3, (f'hand_{k}', 1.0)))
    # scarf with a burning tail
    h.wrap([(1.262, .128, .112, -.006), (1.285, .134, .118, -.004), (1.322, .116, .104, -.002), (1.318, .104, .094, -.002), (1.345, .110, .102, .000), (1.378, .098, .096, .002), (1.392, .084, .084, .002), (1.372, .074, .074, 0), (1.33, .070, .070, 0)], 0x7a2c30, seed=3, drop=0.026)
    flame = grad((0, 0x5c2026), (0.3, 0x8e2320), (0.55, 0xc8361c), (0.74, 0xf0701e), (0.88, 0xffa42c), (1, 0xffd860))
    sc = {'stiff': 0.10, 'drag': 0.22, 'grav': 0.55, 'limit': 1.8, 'wind': 1.0}
    p0 = V(0.050, 1.318, -0.085)
    n1, G, nr, W1 = h.tail('scarf', 'spine_03', [p0, p0 + V(0.06, 0.02, -0.16), p0 + V(0.17, -0.10, -0.32), p0 + V(0.24, -0.05, -0.62)], [0.075, 0.125, 0.150, 0.130, 0.075], flame, (0.25, 0.9, 0.35), segs=5, rows=11, fold=0.009, swallow=0.05, cfg=sc, glow_from=0.80)
    n2, G2, nr2, W2 = h.tail('scarfb', 'spine_03', [p0 + V(-0.02, -0.01, 0), p0 + V(0.0, -0.02, -0.12), p0 + V(0.05, -0.16, -0.24), p0 + V(0.09, -0.20, -0.42)], [0.065, 0.10, 0.11, 0.06], flame, (0.1, 0.9, 0.5), segs=4, rows=9, fold=0.008, swallow=0.05, cfg=sc, glow_from=0.86)
    for GG, WW, off in ((G, W1, 0), (G2, W2, 1)):
        R = len(GG)
        for i, (row, col, ln, wd) in enumerate([(R - 1, 2, .20, .080), (R - 1, 1, .15, .062), (R - 1, 3, .13, .060), (R - 2, 0, .12, .055), (R - 3, -1, .12, .055)][:5 - off]):
            d = unit(GG[-1, 2] - GG[-3, 2])
            out = unit(GG[row, col] - GG[row, 2] + 1e-6) if col != 2 else 0 * d
            h.spike(GG[row, col] - d * 0.05, d + out * (0.55 if col in (0, -1) else 0.2), ln, wd, np.cross(d, nr[-1]), [0xf0701e, 0xff9a28, 0xffc040, 0xffe27a], WW[row][None], cls=GLOW, bend=V(0, 0.05, 0) + out * 0.03 * (-1) ** i, rows=7)
    # head
    h.head(eye=(1.20, 1.28), eye_up=0.0, iris=(rgb(0x5a1a0c), rgb(0xc2551a), rgb(0xffb03a)), angry=0.9, brow=(0x2a0a0d, 0.021, 0.040, -0.008, 1.0), jaw=1.04)
    h.hair = (0x4c1016, 0x84201f, 0xa92f26)
    h.skull((0, 0.108, 0.0), (0.098, 0.104, 0.110))
    h.cap(0x6a1518, lambda a: 34 - 30 * smooth(28, 62, abs(a)) - 52 * smooth(100, 128, abs(a)), grow=1.06, top=1.26)
    T = h.hair_bone('h_top', 180, 75, (0, 1, -0.4), 0.22)
    B = h.hair_bone('h_back', 180, 15, (0, 0.1, -1), 0.22)
    R = h.hair_bone('h_r', 95, 25, (1, 0.2, -0.3), 0.18)
    L = h.hair_bone('h_l', -95, 25, (-1, 0.2, -0.3), 0.18)
    F = h.hair_bone('h_f', 0, 62, (0, -0.4, 1), 0.16, stiff=0.7, limit=0.22)
    H, lf = 'Head', h.leaf
    # the nape: short dark points under the mass
    for x, y, z in ((0.0, -1.16, -0.92), (0.30, -1.12, -0.88), (-0.30, -1.12, -0.88), (0.58, -1.02, -0.74), (-0.58, -1.02, -0.74), (0.80, -0.84, -0.52), (-0.80, -0.84, -0.52)):
        lf((x * 1.05, -0.15, -1.02 + abs(x) * 0.35), (x, y, z), 0.42, bone=H, tone=0.74, puff=0.03, thick=0.22, base=0.9)
    big = dict(thick=0.62, base=0.95, belly=0.24, sink=0.22)
    # back: broad points that lie over the nape
    for x, y, z, w, tn, cu in ((0.96, -0.62, -1.14, .78, .92, .2), (-0.96, -0.58, -1.14, .78, .92, -.2), (0.46, -0.72, -1.46, .82, .96, .15), (-0.52, -0.76, -1.42, .82, .90, -.15), (0.0, -0.52, -1.64, .82, 1.0, .1)):
        lf((x * 0.6, 0.70, -1.06), (x, y, z), w, bone=B, tone=tn, puff=0.12, curl=cu, **{**big, 'thick': 0.45})
    # sides behind the ears; the burning one on his right
    lf((0.95, 0.50, -0.20), (1.70, -0.34, -0.66), .80, bone=R, puff=0.06, tone=0.92, curl=.25, **big)
    lf((-0.95, 0.50, -0.20), (-1.66, -0.24, -0.60), .80, bone=L, puff=0.06, tone=0.92, curl=-.25, **big)
    lf((0.92, 0.80, -0.20), (2.00, 0.50, -1.02), .92, bone=R, puff=0.02, tipc=0xe05a22, curl=.25, **big)
    lf((-0.94, 0.80, -0.20), (-1.88, 0.60, -0.96), .90, bone=L, puff=0.02, curl=-.25, **big)
    # the crown sweeps from the whorl over the head and stands up in big points
    for a, b_, w, v, bn, tn, cu in (((0.55, 0.80, -0.70), (0.80, 0.50, -1.86), .98, None, B, .96, .2), ((-0.55, 0.80, -0.70), (-0.74, 0.62, -1.84), .98, None, B, .92, -.2), ((0.0, 0.95, -0.75), (0.08, 1.10, -1.96), 1.0, None, B, 1.0, .15),
                                 ((0.60, 0.95, 0.20), (1.82, 1.38, -0.66), 1.02, (1.20, 1.10, -.10), T, .98, .25), ((-0.62, 0.95, 0.20), (-1.62, 1.48, -0.62), 1.0, (-1.14, 1.12, -.10), T, .94, -.25),
                                 ((0.30, 0.98, -0.15), (0.78, 1.98, -1.46), 1.1, (0.56, 1.42, -.62), T, .95, .2), ((-0.36, 0.98, -0.15), (-0.74, 1.84, -1.44), 1.04, (-0.55, 1.38, -.62), T, .92, -.2),
                                 ((0.36, 0.95, 0.55), (1.24, 2.12, -0.46), 1.12, (0.76, 1.42, .22), T, 1.02, .25), ((-0.42, 0.95, 0.55), (-0.92, 1.98, -0.30), .92, (-0.70, 1.38, .26), T, .98, -.2),
                                 ((-0.10, 0.92, 0.62), (0.24, 2.36, -0.24), 1.14, (0.10, 1.52, .36), T, 1.05, .28), ((-0.24, 0.90, 0.85), (-0.42, 1.84, 0.66), .54, (-0.34, 1.36, .84), T, 1.0, -.2)):
        lf(a, b_, w, via=v, bone=bn, tone=tn, curl=cu, **{**big, 'thick': 0.60})
    # in front of the ears
    for sg, bn in ((1, R), (-1, L)):
        lf((sg * 0.88, 0.45, 0.42), (sg * 1.04, -0.62, 0.36), .30, bone=bn, puff=0.05, thick=0.25)
        lf((sg * 0.82, 0.62, 0.30), (sg * 1.30, -0.22, 0.12), .44, bone=bn, puff=0.10)
    # fringe: big leaves that fall from the whorl over his left eye
    wh = lambda x, y, z: (-0.34 + x, 1.05 + y, 0.80 + z)
    fr = dict(thick=0.40, base=0.85, belly=0.36, sink=0.16)
    lf(wh(-.12, -.05, -.10), (-1.46, 0.50, 0.46), .60, bone=L, puff=0.10, **fr)
    lf(wh(-.10, -.02, -.08), (-1.30, -0.14, 0.70), .66, bone=F, puff=0.16, **fr)
    lf(wh(.34, .0, -.12), (1.34, 0.00, 0.62), .76, bone=F, puff=0.18, tone=.96, **fr)
    lf(wh(-.05, .0, 0), (-0.84, -0.20, 1.10), .60, bone=F, puff=0.20, **fr)
    lf(wh(.16, .0, -.02), (0.98, -0.20, 1.00), .74, bone=F, puff=0.24, **fr)
    lf(wh(.10, .0, .02), (0.50, -0.12, 1.24), .56, bone=F, puff=0.22, tone=1.03, **fr)
    lf(wh(.04, .02, .06), (0.02, -0.46, 1.36), .70, bone=F, puff=0.26, tone=1.06, **fr)
    lf(wh(-.10, .10, .02), (-1.06, 1.06, 1.14), .54, bone=T, puff=0.12, **{**fr, 'thick': .5})
    return h


def gale():
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.80, knee_y=0.435, ankle_y=0.085, sh_y=1.245, sh_x=0.150, neck_y=1.295, head_y=1.388, head_f=0.004, hip_x=0.098,
        upper=0.205, lower=0.205, hand=1.52, foot=0.265, head=(1.35, 1.30, 1.32), skin=0xd0a07c, glove=0x2f4a70,
        body='male_slim', thick={'spine': (1.10, 0.98), 'pelvis': (1.05, 0.98), 'clavicle': 1.0, 'upperarm': 1.04, 'lowerarm': 1.04, 'neck_01': 0.88},
        torso=[(0.70, .150, .106, .112, 0), (0.85, .142, .098, .104, 0), (0.93, .108, .083, .085, 0), (1.04, .128, .094, .090, 0), (1.14, .148, .106, .098, 0),
               (1.21, .154, .100, .100, 0), (1.262, .144, .074, .086, -.004), (1.298, .094, .056, .070, -.008), (1.34, .058, .050, .056, -.010)],
        arm=[(-0.38, .038, .043, -.012, 0), (-0.1, .052, .050, -.004, 0), (0.12, .054, .051, .002, 0), (0.32, .045, .045, 0, .001), (0.55, .043, .044, 0, .003), (0.85, .034, .034, 0, 0),
             (1.0, .033, .033, 0, -.002), (1.25, .039, .037, 0, .002), (1.6, .032, .030, 0, .002), (2.0, .026, .029, 0, 0)]), seed=21)
    cream, blue, navy, sky = rgb(0xd9d2c4), rgb(0x3f79a8), rgb(0x2a4468), rgb(0x5fa8cc)
    x_ = lambda P: np.abs(P[:, 0])
    under = lambda P: 1.148 - P[:, 1] - 5 * np.maximum(0, x_(P) - 0.158)
    hole = lambda P: np.maximum(0.134 + (1.29 - P[:, 1]) * 0.20 - x_(P), under(P))
    cap_ = lambda P: np.maximum(0.146 + (1.29 - P[:, 1]) * 0.16 - x_(P), under(P) + 0.004)
    h.arms(chest=1.25, cuts=[lambda P: np.maximum(P[:, 1] - 1.300, 0.018 - hole(P))])
    trunk = (x_(h.fit.P) < 0.20) & (h.fit.P[:, 1] > 0.84) & (h.fit.P[:, 1] < 1.38)
    calm = lambda P: 0.85 * smooth(0.96, 1.04, P[:, 1]) * smooth(1.24, 1.18, P[:, 1]) * (P[:, 2] < 0)
    # navy undershirt with a high neck, cream vest open in front
    h.garment(trunk, [lambda P: 1.324 - P[:, 1], hole, lambda P: P[:, 1] - 0.86], 0.006, lambda P: mix(0x263850, 0x35506f, smooth(0.95, 1.2, P[:, 1])), soften=3, calm=calm, trims=[(0, 0.012, 0x4a7596, 0.003), (1, 0.010, 0x35506f, 0.003)])
    gap = lambda P: np.where(P[:, 2] < 0.01, x_(P) - 0.030 - 0.30 * np.maximum(0, P[:, 1] - 0.98), 1.0)

    def wrinkle(P):
        y, th = P[:, 1], around(P)
        return -0.014 * smooth(0.985, 0.955, y) + 0.0030 * sharp(th * 9 + 1) * smooth(1.07, 0.97, y) * smooth(0.95, 0.98, y) + 0.0028 * sharp(y * 80 + 2.4 * np.sin(th * 2)) * smooth(0.16, 0.05, np.abs(y - 1.04)) * np.abs(np.sin(th))
    h.garment(trunk, [gap, cap_, lambda P: P[:, 1] - 0.86, lambda P: 1.315 - P[:, 1]], 0.017, lambda P: mix(0xb9b2a8, cream, smooth(0.92, 1.08, P[:, 1])) * (1 + 0.07 * sharp(around(P) * 9 + 1) * smooth(1.06, 0.95, P[:, 1]))[:, None],
              soften=4, calm=calm, folds=wrinkle, thick=0.012, trims=[(0, 0.015, 0x4f86ac, 0.006), (1, 0.012, 0xc9c1b4, 0.005)])
    # hood: a soft bag on the back and two raised collar wings
    n, m = 25, 13
    a = np.linspace(-1, 1, n)
    rows, cols = [], []
    for v in np.linspace(0, 1, m):
        w = 0.150 * np.sin(np.pi * (0.20 + 0.76 * v)) ** 0.8 + 0.012
        y = 1.350 - 0.215 * v ** 1.1
        d = 0.094 + 0.070 * np.sin(np.pi * min(1, v * 1.08)) ** 0.8 + 0.020 * v
        # folds hang from the two shoulders and meet in a point on the back
        f = sharp((v * 3.6 - 1.25 * (1 - np.abs(a)) ** 1.4) * 6.0) * np.sin(np.pi * v) ** 0.6
        rows.append(np.stack([w * a, y - 0.055 * (1 - np.abs(a)) ** 1.5 * v + 0.022 * np.abs(a) * (1 - v), d * (1 - 0.55 * np.abs(a) ** 3.2) + 0.008 * f], -1))
        cols.append(mix(0xe4ddcf, 0xb6afa8, v) * (1 + 0.10 * f)[:, None])
    sp = [('spine_03', 0.9), ('neck_01', 0.1)]
    h.sheet(np.stack(rows), 0.045, np.stack(cols), h.W(m, *sp), N=np.broadcast_to([0, 0, 1.0], (m, n, 3)))
    for sg in (-1, 1):  # the standing collar: blue inside, cream outside, it opens to the front
        k = 11
        u = np.linspace(0, 1, k)
        lo = np.stack([sg * (0.046 + 0.084 * np.sin(u * np.pi * 0.60)), 1.262 + 0.060 * u, -(0.100 - 0.180 * u)], -1)
        hi = np.stack([sg * (0.088 + 0.080 * np.sin(u * np.pi * 0.58)), 1.350 + 0.030 * np.sin(u * 2.4) - 0.045 * (1 - u) ** 2, -(0.122 - 0.215 * u)], -1)
        out = unit(np.stack([np.full(k, sg * 1.0), np.full(k, -0.35), -(0.8 - 1.6 * u)], -1))
        G = np.stack([hi, hi * 0.66 + lo * 0.34 + out * 0.012, hi * 0.33 + lo * 0.67 + out * 0.014, lo])
        G[1:3] += out * (0.005 * sharp(u * 17))[None, :, None]
        N = np.stack([out] * 4)
        h.sheet(G, 0.014, np.stack([np.broadcast_to(cream * q, (k, 3)) for q in (1.05, 1.0, 0.93, 0.84)]), h.W(4, *sp), N=N, back=np.broadcast_to(blue, (4, k, 3)))
        h.ribbon(hi + out * 0.002, out, 0.015, 0.004, 0x4f86ac, h.W(k, *sp), cls=CLOTH)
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
        h.panel(f'co_{nm}', sg * 0.98, 0.885, 0.47, [0.115, 0.185, 0.235, 0.20], fade, flare=0.22, grow=0.026, swallow=0.09, drift=sg * 0.03, edge=(0x4a8ab8, 0.016), cfg=cfg, back=rgb(0x3b6c9c))
        h.panel(f'cs_{nm}', sg * 1.62, 0.885, 0.45, [0.115, 0.17, 0.19, 0.13], grad((0, 0x2f5078), (0.7, 0x3a6a98), (1, 0x4f93be)), flare=0.21, grow=0.018, swallow=0.08, cfg=cfg, drift=-sg * 0.02)
        h.panel(f'cb_{nm}', sg * 2.42, 0.885, 0.50, [0.105, 0.17, 0.21, 0.12], grad((0, 0x356391), (0.6, 0x4583b0), (1, 0x62b0d4)), flare=0.19, grow=0.028, swallow=0.12, cfg=cfg, drift=sg * 0.05)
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
    h.trousers(pr, lambda v, ph: mix(0xa39a9a, 0x8c8488, smooth(0.1, 1, v)) * (1 + 0.08 * np.cos(ph))[:, None], 1.50, folds=0.030, y_top=0.93, facet=True)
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
    h.cap(0x8a879e, lambda a: 34 - 30 * smooth(28, 62, abs(a)) - 50 * smooth(100, 128, abs(a)), grow=1.06, top=1.20)
    T = h.hair_bone('h_top', 180, 75, (0, 0.8, -0.6), 0.18)
    B = h.hair_bone('h_back', 180, 10, (0, -0.1, -1), 0.20)
    R = h.hair_bone('h_r', 95, 25, (1, 0.0, -0.4), 0.16)
    L = h.hair_bone('h_l', -95, 25, (-1, 0.0, -0.4), 0.16)
    F = h.hair_bone('h_f', 0, 60, (0.2, -0.4, 1), 0.16, stiff=0.6, limit=0.28)
    who = lambda t: T if t[1] > 0.95 else B if t[2] < -0.75 else R if t[0] > 0 else L
    WH = (-0.35, 1.0, 0.45)
    for x, y, z in ((0.0, -1.10, -0.98), (0.32, -1.06, -0.92), (-0.32, -1.06, -0.92), (0.62, -0.96, -0.78), (-0.62, -0.96, -0.78), (0.84, -0.78, -0.52), (-0.84, -0.78, -0.52)):
        h.leaf((x * 1.05, -0.10, -1.04 + abs(x) * 0.35), (x, y, z), 0.46, tone=0.84, puff=0.04, thick=0.24, base=0.9)
    crown(h, WH, [(0.0, -.46, -1.52), (.55, -.62, -1.34), (-.55, -.62, -1.34), (1.05, -.60, -.96), (-1.05, -.60, -.96), (.34, .36, -1.66), (-.40, .30, -1.64), (.98, .16, -1.40), (-.98, .22, -1.36),
                  (1.60, -.34, -.46), (-1.50, -.34, -.42), (1.84, .40, -.70), (-1.64, .48, -.66)], who, .86)
    crown(h, WH, [(.62, 1.02, -1.42), (-.62, 1.04, -1.36), (.02, 1.32, -1.30), (1.56, 1.08, -.66), (-1.40, 1.14, -.56), (.86, 1.70, -.56), (-.74, 1.70, -.44), (.16, 2.00, -.38)], who, .96, seed=5)
    crown(h, WH, [(1.24, 1.42, .16, .85), (-1.10, 1.34, .26, .75), (.36, 1.80, .24, .9), (-.50, 1.56, .60, .6)], who, .80, seed=6)
    for sg, bn in ((1, R), (-1, L)):
        h.leaf((sg * 0.88, 0.45, 0.42), (sg * 1.05, -0.66, 0.38), .32, bone=bn, puff=0.05, thick=0.25)
        h.leaf((sg * 0.82, 0.62, 0.30), (sg * 1.26, -0.30, 0.16), .46, bone=bn, puff=0.10)
    # fringe: parted over his left eye, swept to the right
    wh = lambda x, y, z: (-0.38 + x, 1.02 + y, 0.78 + z)
    fr = dict(thick=0.40, base=0.85, belly=0.40, sink=0.16, bone=F)
    for r, t, w, pf, tn, cu in ((wh(-.12, -.05, -.12), (-1.38, 0.10, 0.62), .60, .12, .96, -.12), (wh(.42, .02, -.14), (1.44, 0.14, 0.60), .74, .18, .95, .15), (wh(-.06, 0, 0), (-1.02, -0.36, 0.96), .62, .20, 1.0, -.12), (wh(.26, 0, -.04), (1.14, -0.24, 0.92), .74, .24, .98, .18),
                                (wh(.18, 0, .02), (0.70, -0.30, 1.18), .66, .26, 1.03, .18), (wh(-.02, 0, .04), (-0.52, -0.16, 1.24), .46, .20, .97, -.10), (wh(.08, .02, .06), (0.20, -0.30, 1.36), .68, .27, 1.06, .16)):
        h.leaf(r, t, w, puff=pf, tone=tn, curl=cu, **fr)
    return h


def boulder():
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.80, knee_y=0.44, ankle_y=0.095, sh_y=1.265, sh_x=0.225, neck_y=1.325, head_y=1.414, head_f=0.012, hip_x=0.135,
        upper=0.225, lower=0.215, hand=2.05, foot=0.31, leg_r=0.095, head=(1.30, 1.30, 1.30), skin=0xb27d5b, neck_in=0.34,
        body='male_heavy', thick={'spine': (1.32, 1.06), 'pelvis': (1.18, 1.0), 'clavicle': 1.35, 'upperarm': 1.42, 'lowerarm': 1.42, 'neck_01': 1.3}, waist=(0.95, 0.12, 0.17),
        torso=[(0.70, .205, .140, .150, 0), (0.86, .194, .134, .140, 0), (0.94, .168, .123, .123, 0), (1.05, .188, .138, .130, 0), (1.15, .222, .158, .148, 0),
               (1.225, .234, .146, .152, 0), (1.285, .214, .104, .128, -.006), (1.330, .160, .080, .108, -.012), (1.372, .088, .070, .082, -.014)],
        arm=[(-0.38, .066, .074, -.016, 0), (-0.1, .094, .088, -.006, 0), (0.14, .100, .094, .002, 0), (0.34, .082, .080, .002, .001), (0.56, .085, .086, .004, .004), (0.86, .060, .058, 0, 0),
             (1.0, .058, .056, 0, -.002), (1.25, .073, .068, .002, .002), (1.6, .058, .052, 0, .002), (2.0, .040, .046, 0, 0)]), seed=31)
    moss, dark = rgb(0x62662f), rgb(0x3a2a22)
    x_ = lambda P: np.abs(P[:, 0])
    neck = lambda P: np.where(P[:, 2] < 0, 1.180 + 1.15 * x_(P), 1.350) - P[:, 1]
    hole = lambda P: np.maximum(0.196 + (1.31 - P[:, 1]) * 0.16 - x_(P), 1.120 - P[:, 1] - 5 * np.maximum(0, x_(P) - 0.236))
    h.arms(chest=1.12, cuts=[lambda P: np.maximum(0.020 - neck(P), 0.020 - hole(P))])
    trunk = (x_(h.fit.P) < 0.29) & (h.fit.P[:, 1] > 0.84) & (h.fit.P[:, 1] < 1.42)

    def cloth(P):
        y, th = P[:, 1], around(P)
        return mix(0x464a25, moss, smooth(0.95, 1.16, y)) * (1 + 0.09 * planes(th / (2 * np.pi), smooth(0.9, 1.35, y), 7, 9, 5))[:, None]

    def wrinkle(P):
        y, th = P[:, 1], around(P)
        return -0.014 * smooth(1.02, 0.99, y) + 0.0050 * sharp(th * 9 + 1) * smooth(1.10, 1.0, y) * smooth(0.97, 1.0, y) + 0.0045 * sharp(y * 75 + 2.2 * np.sin(th * 2)) * smooth(0.16, 0.05, np.abs(y - 1.05)) * np.abs(np.sin(th))
    h.garment(trunk, [neck, hole, lambda P: P[:, 1] - 0.86], 0.013, cloth, soften=3, calm=lambda P: 0.45 * smooth(0.96, 1.04, P[:, 1]) * smooth(1.26, 1.18, P[:, 1]) * (P[:, 2] < 0), folds=wrinkle, trims=[(0, 0.020, 0x7b8245, 0.005), (1, 0.018, 0x7b8245, 0.005)])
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
    green = grad((0, 0x4c5424), (0.6, 0x606a2e), (1, 0x727d3a))
    drk = grad((0, 0x33241d), (1, 0x4a372c))
    for sg, nm in ((-1, 'l'), (1, 'r')):
        h.panel(f'sk_{nm}', sg * 1.30, 0.905, 0.30, [0.20, 0.25, 0.20], drk, flare=0.085, grow=0.024, swallow=0.05)
        h.panel(f'sf_{nm}', sg * 0.86, 0.905, 0.34, [0.16, 0.23, 0.17], green, flare=0.095, grow=0.036, swallow=0.08, drift=sg * 0.06)
        h.panel(f'sb_{nm}', sg * 2.40, 0.905, 0.37, [0.19, 0.24, 0.17], green, flare=0.085, grow=0.034, swallow=0.08, drift=-sg * 0.02)
    h.panel('tie_a', 0.16, 0.905, 0.42, [0.070, 0.088, 0.090, 0.075], grad((0, 0x525c27), (0.7, 0x687432), (1, 0x7c8a41)), flare=0.075, grow=0.050, swallow=0.07, cols=2)
    h.panel('tie_b', np.pi, 0.905, 0.42, [0.10, 0.12, 0.11, 0.08], grad((0, 0x4c5424), (1, 0x727d3a)), flare=0.08, grow=0.046, swallow=0.07, cols=2)
    # legs
    pr = [(-0.3, .106, .114, -.016, 0), (0.0, .112, .126, .000, 0), (0.35, .130, .140, .012, .004), (0.8, .150, .150, .018, .008), (1.0, .148, .146, .016, .006), (1.14, .118, .118, .008, 0), (1.22, .082, .084, 0, 0)]
    h.trousers(pr, lambda v, ph: mix(0x8d6b3c, 0x7a5a30, smooth(0.1, 1, v)) * (1 + 0.09 * np.cos(ph))[:, None], 1.20, folds=0.030, y_top=0.93, facet=True)
    sh = [(1.1, .084, .086, 0, 0), (1.3, .076, .080, 0, -.004), (1.65, .062, .066, 0, -.010), (2.0, .058, .066, 0, -.012), (2.1, .056, .066, 0, -.012)]
    h.shin(sh, 1.14, 2.0, (0x3f2d24, 0x5a4435, 0x6d5745), 7, grow=0.006, slant=0.05)
    h.barefoot(0.072, 0.118)
    hs = [.10, .118, .118, .092, .066, .05]
    for f0, f1, cc, tl in ((0.060, 0.092, 0x6d5745, 0.03), (0.020, 0.052, 0x4a362b, -0.03), (-0.045, -0.012, 0x6d5745, 0.0)):
        h.footstrap(f0, f1, hs, 0.074, cc, tilt=tl)
    # stones on the shins
    stone = 0x7c6c68
    for k, sg in SIDES:
        cw = h.W(1, (f'calf_{k}', 1.0))
        for i, (t, ph, wd, hg) in enumerate(((1.56, 0.92, .105, .150), (1.58, -0.92, .100, .145), (1.62, 0.0, .118, .165), (1.24, 1.05, .125, .190), (1.24, -1.05, .120, .180), (1.20, 0.0, .150, .235))):
            p = h.leg(sg, t, ph, sh, 0.022 if abs(ph) > 0.5 else 0.032)
            o = p - h.leg(sg, t, ph, sh, 0.0)
            o = unit(o + [0, 0.012 if t < 1.4 else 0.0, 0])
            h.slate(p, wd, hg, 0.036, basis(o), rgb(stone) * (1.06 - 0.05 * (i % 3)), cw, 100 + i * 7 + (3 if sg > 0 else 0))
    # shoulder of rock on his right arm
    k, sg = 'r', 1
    aw = h.W(1, ('clavicle_r', 0.35), ('upperarm_r', 0.65))
    for i, (t, ph, r, sq) in enumerate(((0.05, 0.05, .112, (1.15, 1.0, 0.80)), (0.50, 0.12, .094, (1.05, 1.0, 0.8)), (0.16, 1.10, .092, (1.1, 0.95, 0.82)), (0.14, -1.05, .092, (1.1, 0.95, 0.82)), (-0.36, 0.15, .076, (1.0, 0.95, 0.8)), (0.58, 1.02, .068, (0.95, 1.0, 0.8)), (0.56, -0.95, .068, (0.95, 1.0, 0.8)))):
        p = h.arm(sg, t, ph, 0.022)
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
    vs = lambda a, b, g=0.0: h.torso(1.128 + b, a / 0.19, 0.021 + g)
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
    h.ringband(np.stack([ring(9, 1.10), ring(16, 1.13), ring(23, 1.10), ring(23, 1.0), ring(9, 1.0)]), rgb(0x667430), lambda P: h.W(len(P), ('Head', 1.0)), jitter=0.06)
    kn = h.on_skull(172, 6, 1.16)[0]
    hw = h.W(1, ('Head', 1.0))
    h.slab(kn, (0.026, 0.020, 0.017), basis(V(0.05, 0, -1), (0.2, 1, 0)), 0x728036, hw, bevel=0.35)
    cfg = {'stiff': 0.10, 'drag': 0.2, 'grav': 0.75, 'limit': 1.6, 'wind': 0.9}
    band = grad((0, 0x5a6826), (0.5, 0x728036), (1, 0x889646))
    h.tail('hb_a', 'Head', [kn, kn + V(0.05, 0.02, -0.10), kn + V(0.12, -0.08, -0.17), kn + V(0.15, -0.20, -0.22)], [0.030, 0.055, 0.062, 0.050], band, (0.2, 0.4, -1), segs=3, rows=8, fold=0.006, swallow=0.03, cols=2, cfg=cfg)
    h.tail('hb_b', 'Head', [kn, kn + V(0.02, 0.0, -0.09), kn + V(0.02, -0.14, -0.13), kn + V(0.02, -0.28, -0.15)], [0.030, 0.055, 0.062, 0.050], band, (0, 0.3, -1), segs=3, rows=8, fold=0.006, swallow=0.03, cols=2, cfg=cfg)
    T = h.hair_bone('h_top', 180, 75, (0, 1, -0.4), 0.16)
    B = h.hair_bone('h_back', 180, -5, (0, -0.4, -1), 0.14)
    F = h.hair_bone('h_f', 0, 62, (0, -0.2, 1), 0.14, stiff=0.7, limit=0.22)
    # under the band
    for x, y, z in ((0.0, -.98, -1.16), (.34, -.96, -1.10), (-.34, -.96, -1.10), (.66, -.86, -.92), (-.66, -.86, -.92), (.90, -.66, -.62), (-.90, -.66, -.62)):
        h.leaf((x * 1.02, 0.12, -1.06 + abs(x) * 0.34), (x, y, z), 0.50, bone=B, tone=0.9, puff=0.10, thick=0.36, base=0.95)
    for sg in (1, -1):
        h.leaf((sg * 0.92, 0.22, 0.40), (sg * 1.04, -0.62, 0.40), .32, puff=0.05, thick=0.28)
        h.leaf((sg * 0.96, 0.22, 0.10), (sg * 1.18, -0.24, -0.02), .40, puff=0.06, thick=0.3)
    # the mop above it: short strong points
    top = lambda t: T if t[1] > 0.7 else 'Head'
    WH = (0.10, 1.0, 0.30)
    crown(h, WH, [(0.0, .62, -1.62), (.56, .56, -1.48), (-.56, .60, -1.46), (1.08, .52, -1.06), (-1.08, .54, -1.04), (1.46, .56, -.42), (-1.44, .58, -.40), (1.46, .62, .26, .8), (-1.44, .62, .28, .8)], top, .90, thick=0.7)
    crown(h, WH, [(.30, 1.20, -1.30), (-.34, 1.18, -1.28), (.92, 1.12, -.92), (-.92, 1.10, -.90), (1.58, 1.20, -.26), (-1.50, 1.16, -.26), (1.28, 1.46, .36, .85), (-1.18, 1.42, .38, .85)], top, .92, seed=5, thick=0.7)
    crown(h, WH, [(.78, 1.86, -.60), (-.70, 1.80, -.56), (.10, 2.10, -.40), (.76, 1.84, .24, .9), (-.54, 1.86, .30, .9), (.22, 1.90, .72, .8)], top, .92, seed=6, thick=0.7)
    # fringe over the band
    fr = dict(thick=0.46, base=0.9, belly=0.38, sink=0.12, bone=F)
    for r, t, w, pf, tn, cu in (((.60, .92, .55), (1.32, .22, .78), .62, .20, .95, .2), ((-.60, .92, .55), (-1.20, .10, .82), .62, .20, .95, -.14), ((.36, .98, .66), (.92, -.02, 1.16), .70, .24, 1.0, .22), ((-.36, .98, .66), (-.78, -.02, 1.20), .64, .24, 1.0, -.14),
                                ((-.12, 1.0, .72), (-.22, .06, 1.38), .50, .26, .97, -.14), ((.14, 1.0, .74), (.36, -.16, 1.40), .74, .28, 1.06, .2)):
        h.leaf(r, t, w, puff=pf, tone=tn, curl=cu, **fr)
    return h


def tide():
    h = Hero(Model('Victoria_Rubin.vrm'), dict(
        hip_y=0.77, knee_y=0.42, ankle_y=0.085, sh_y=1.195, sh_x=0.124, neck_y=1.245, head_y=1.352, head_f=0.004, hip_x=0.090,
        upper=0.195, lower=0.195, hand=1.36, foot=0.245, head=(1.32, 1.32, 1.32), skin=0xdcb094, neck_in=0.30,
        body='female_slim', waist=(0.945, 0.085, 0.17), thick={'spine': (1.02, 1.0), 'pelvis': (1.10, 1.02), 'clavicle': 1.0, 'upperarm': 1.06, 'lowerarm': 1.06, 'neck_01': 0.92},
        torso=[(0.66, .150, .112, .124, 0), (0.81, .140, .104, .114, 0), (0.90, .100, .081, .083, 0), (0.99, .106, .086, .080, 0), (1.09, .124, .112, .086, 0),
               (1.155, .128, .096, .088, 0), (1.207, .116, .066, .076, -.004), (1.243, .078, .050, .062, -.008), (1.285, .050, .045, .050, -.010)],
        arm=[(-0.38, .034, .038, -.010, 0), (-0.1, .045, .044, -.004, 0), (0.12, .046, .044, .001, 0), (0.32, .040, .040, 0, .001), (0.55, .037, .038, 0, .002), (0.85, .031, .031, 0, 0),
             (1.0, .030, .030, 0, -.002), (1.25, .034, .032, 0, .002), (1.6, .028, .026, 0, .002), (2.0, .022, .025, 0, 0)]), seed=41)
    navy, white, slate = rgb(0x262a52), rgb(0xc9d3e0), rgb(0x5f7180)
    x_ = lambda P: np.abs(P[:, 0])
    h.arms(t0=0.7, chest=1.20, cuts=[lambda P: np.maximum(P[:, 1] - 1.225, x_(P) - 0.22)])
    # coat body with a high collar
    elbow = h.s['sh_x'] + h.s['upper'] * 1.10
    P0 = h.fit.P
    keep = (x_(P0) < elbow + 0.03) & (P0[:, 1] > 0.76) & (P0[:, 1] < 1.30) & (h.fit.w('head') < 0.3)

    def cloth(P):
        c = mix(0x24273f, 0x2f3354, smooth(0.80, 1.15, P[:, 1]))
        return c * (1 + 0.08 * sharp(around(P) * 7) * smooth(1.02, 0.9, P[:, 1]) * (x_(P) < 0.16))[:, None]

    def wrinkle(P):
        x, y, th = x_(P), P[:, 1], around(P)
        sleeve = smooth(h.s['sh_x'] + 0.02, h.s['sh_x'] + 0.09, x)
        waist = 0.0035 * sharp(th * 7) * smooth(1.02, 0.90, y) + 0.0028 * sharp(y * 90 + 2 * np.sin(th * 2)) * smooth(0.13, 0.04, np.abs(y - 0.97)) * np.abs(np.sin(th))
        a = np.arctan2(P[:, 2], P[:, 1] - h.s['sh_y'])
        return waist * (1 - sleeve) + sleeve * (0.004 + 0.007 * smooth(0.6, 1.1, (x - h.s['sh_x']) / h.s['upper']) + 0.0035 * sharp(x * 105 + 1.3 * np.sin(a)))
    h.garment(keep, [lambda P: 1.262 - P[:, 1] + 9 * np.maximum(0, x_(P) - 0.10), lambda P: elbow - x_(P), lambda P: P[:, 1] - 0.80], 0.010, cloth, soften=3, calm=lambda P: 0.60 * smooth(0.98, 1.03, P[:, 1]) * smooth(1.18, 1.12, P[:, 1]) * (P[:, 2] < 0) * (x_(P) < 0.13), folds=wrinkle, trims=[(1, 0.013, 0xc9d3e0, 0.004)])
    th = np.linspace(-np.pi, np.pi, 18, endpoint=False)

    def collar(y, r, dy=0.0):
        cut = 0.035 * (1 - smooth(0.0, 0.30, np.abs(th - 0.12)))
        return np.stack([r * 1.05 * np.sin(th), y - cut * (dy > 0) + 0.010 * -np.cos(th) * (dy > 0), -(-0.012 + r * np.cos(th))], -1)
    nk = lambda P: h.W(len(P), ('neck_01', 0.6), ('spine_03', 0.4))
    h.ringband(np.stack([collar(1.232, 0.064), collar(1.305, 0.066, 1), collar(1.305, 0.056, 1), collar(1.232, 0.052)]), rgb(0x2a2d4c), nk)
    h.ringband(np.stack([collar(1.297, 0.0685, 1), collar(1.310, 0.0685, 1), collar(1.310, 0.054, 1), collar(1.297, 0.054, 1)]), white, nk, jitter=0.03)
    vs = lambda a, b, g=0.0: h.torso(a, b, 0.011 + g)
    tw = lambda P, _: h.torso_w(P)
    h.rune([(1.262, 0.16), (1.225, 0.22), (1.185, 0.42), (1.150, 0.34), (1.10, 0.10), (1.00, 0.10), (0.90, 0.10), (0.83, 0.10)], vs, tw, width=0.017, colour=white, lift=0.006, cls=CLOTH, sub=4)
    # the coat below the waist: eight chains of bones carry one skirt, open in front
    # shoulder caps: a second layer with a light edge
    sx = h.s['sh_x']
    h.garment(keep, [lambda P: sx + 0.012 + 0.072 * smooth(-0.075, 0.035, P[:, 1] - h.s['sh_y']) - x_(P), lambda P: x_(P) - sx + 0.030, lambda P: P[:, 1] - h.s['sh_y'] + 0.068], 0.021, rgb(0x3a4370), soften=5, trims=[(0, 0.011, 0xc9d3e0, 0.003)])
    nchain, segs = 8, 3
    y0, L = 0.880, 0.46
    flare = lambda v: 0.004 + 0.235 * v ** 0.88
    gap = lambda v: 0.05 + 0.62 * v ** 0.9  # the front opens downwards like a tent
    names = []

    def coat(q, v, g=0.0):
        """q: 0..1 around the body, from edge to edge."""
        a = gap(v) + np.asarray(q, float) * (2 * np.pi - 2 * gap(v))
        p = h.torso(np.full(np.shape(a), y0), a, 0.013 + flare(v) + g)
        p[..., 1] -= L * v
        return p
    qs = np.linspace(0, 1, nchain)
    for i, q in enumerate(qs):
        pts = [coat(np.array([q]), v)[0] for v in np.linspace(0, 1, segs + 1)]
        names.append(h.chain(f'coat{i}', 'pelvis', pts, stiff=0.20, drag=0.26, grav=0.9, limit=1.5, hit=1, ring=i, rings=nchain))
    rows, K = 11, 57
    q = np.linspace(0, 1, K)
    v = np.linspace(0, 1, rows)
    edge = smooth(0, 0.06, q) * smooth(1, 0.94, q)
    wave = lambda z: (0.75 * sharp(q * 2 * np.pi * 9 + 0.8) + 0.25 * sharp(q * 2 * np.pi * 17 + 2 + z)) * edge
    G = np.stack([coat(q, z, 0.017 * wave(z) * z ** 0.8) for z in v])
    Wc = np.zeros((rows, K, 200))
    for i, nmz in enumerate(names):
        hat = np.zeros(nchain)
        hat[i] = 1
        Wc += np.interp(q, qs, hat)[None, :, None] * h.along(nmz, v * segs, 'pelvis')[:, None]
    a = 2 * np.pi * q
    N = unit(np.stack([np.stack([np.sin(a), np.full(K, 0.15), -np.cos(a)], -1)] * rows))
    C = np.stack([np.broadcast_to(mix(0x2c3050, 0x23263f, z), (K, 3)) * (1 + 0.13 * wave(z) * z)[:, None] for z in v])
    h.sheet(G, 0.010, C, Wc, N=N, back=np.broadcast_to(rgb(0x171a2c), G.shape))
    h.piping(G[-1], N[-1], unit(G[-2] - G[-1]), 0.018, 0.010, white, Wc[-1], 1)
    for j, s2 in ((0, 1), (K - 1, -1)):
        inn = unit(G[:, j + s2 * 2] - G[:, j])
        h.piping(G[:, j], N[:, j], inn, 0.016, 0.010, white, Wc[:, j], 1)
    # embroidery: waves along the hem, a thin line above them
    def on_coat(qq, vv, lift):
        x, y = np.clip(qq, 0, 1) * (K - 1.001), np.clip(vv, 0, 1) * (rows - 1.001)
        i, j = np.floor(y).astype(int), np.floor(x).astype(int)
        fy, fx = (y - i)[:, None], (x - j)[:, None]
        g = lambda M: (M[i, j] * (1 - fx) + M[i, j + 1] * fx) * (1 - fy) + (M[i + 1, j] * (1 - fx) + M[i + 1, j + 1] * fx) * fy
        return g(G) + g(N) * lift, g(N), g(Wc)
    qq = np.linspace(0.022, 0.978, 169)
    ph = qq * 14 % 1
    crest = 0.862 - 0.062 * np.sin(np.pi * ph) ** 0.9 * (0.55 + 0.45 * ph)  # waves that lean to one side
    for vv, wd, cc in ((crest, 0.0080, 0x86c6dc), (np.full(169, 0.900), 0.0055, 0x5f9ab8)):
        P, nn, ww = on_coat(qq, vv, 0.001)
        h.ribbon(P, nn, wd, 0.003, cc, ww, cls=CLOTH)
    # the lower layer: a little longer, sea green, with its own light edge
    K2 = 41
    q2, v2 = np.linspace(0.035, 0.965, K2), np.linspace(0.42, 1.10, 5)
    fold = lambda z: 0.014 * sharp(q2 * 2 * np.pi * 7 + 2.4) * z
    G2 = np.stack([coat(q2, z, -0.026 + fold(z)) for z in v2])
    W2 = np.zeros((5, K2, 200))
    for i, nmz in enumerate(names):
        hat = np.zeros(nchain)
        hat[i] = 1
        W2 += np.interp(q2, qs, hat)[None, :, None] * h.along(nmz, np.minimum(v2, 1) * segs, 'pelvis')[:, None]
    N2 = unit(np.stack([np.stack([np.sin(2 * np.pi * q2), np.full(K2, 0.15), -np.cos(2 * np.pi * q2)], -1)] * 5))
    h.sheet(G2, 0.007, np.stack([np.broadcast_to(mix(0x24505e, 0x3f7f8c, z), (K2, 3)) for z in np.linspace(0, 1, 5)]), W2, N=N2, back=np.broadcast_to(rgb(0x1b3a46), G2.shape))
    h.piping(G2[-1], N2[-1], unit(G2[-2] - G2[-1]), 0.010, 0.007, 0x9fd6e2, W2[-1], 1)
    # sash: a wide band with light edges, a gem and two long ends
    h.belt(0.905, 0.070, 0x2f6474, grow=0.022, n=40, bulge=0.003, folds=3, thick=0.03)
    h.belt(0.943, 0.011, 0xc9d3e0, grow=0.027, n=40, thick=0.03)
    h.belt(0.866, 0.011, 0xc9d3e0, grow=0.030, n=40, thick=0.03)
    pel = h.W(1, ('pelvis', 0.55), ('spine_01', 0.45))
    kp = h.torso(0.905, 0.62, 0.036)
    kd = basis(V(np.sin(0.62), 0, np.cos(0.62)), (0.1, 1, 0))
    h.slab(kp, (0.026, 0.032, 0.014), kd, 0x3f7f8c, pel, bevel=0.35)
    h.slab(kp + kd[:, 2] * 0.014, (0.013, 0.018, 0.010), kd, 0x9fe4f6, pel, bevel=0.6, cls=ICE)
    sea = grad((0, 0x2f6474), (0.6, 0x3f7f8c), (0.86, 0x5fa6b4), (1, 0x9fd6e2))
    cfg = {'stiff': 0.12, 'drag': 0.22, 'grav': 0.8, 'wind': 0.7}
    h.panel('sash_a', 0.56, 0.885, 0.44, [0.040, 0.062, 0.074, 0.066], sea, flare=0.115, grow=0.046, swallow=0.05, segs=4, rows=11, cfg=cfg)
    h.panel('sash_b', 0.78, 0.885, 0.31, [0.036, 0.056, 0.064, 0.052], sea, flare=0.120, grow=0.044, swallow=0.05, rows=9, cfg=cfg, drift=0.03)
    # legs
    pr = [(-0.3, .074, .084, -.012, 0), (0.0, .074, .086, -.002, 0), (0.35, .080, .088, .000, .002), (0.8, .092, .094, .004, .004), (1.05, .102, .102, .008, .004), (1.28, .100, .100, .008, 0), (1.42, .076, .078, .003, -.004), (1.50, .052, .056, 0, -.006)]
    h.trousers(pr, lambda v, ph: mix(0x5b6b7a, 0x4b5a69, smooth(0.1, 1, v)) * (1 + 0.08 * np.cos(ph))[:, None], 1.48, folds=0.018, y_top=0.84, facet=True)
    sh = [(1.2, .054, .056, 0, 0), (1.45, .049, .052, 0, -.005), (1.7, .043, .047, 0, -.010), (2.0, .042, .048, 0, -.012), (2.1, .042, .048, 0, -.012)]
    # tall boots with a turned-down cuff, straps and a light sole
    h.shin(sh, 1.50, 2.02, (0x34405a, 0x2c374e), 4, grow=0.009, slant=0.035, n=18)
    h.legband(sh, 1.42, 1.56, 0x3a4370, grow=0.021, n=20, tilt=0.025)
    h.legband(sh, 1.555, 1.585, 0xc9d3e0, grow=0.023, n=20, tilt=0.025)
    h.legband(sh, 1.76, 1.80, 0x5fa6b4, grow=0.017, n=18, tilt=-0.02)
    h.boot(0x34405a, 0xaebccb, 0.045, 0.112, 0.058, cap=0x46567a)
    h.footstrap(0.040, 0.062, [.10, .112, .100, .078, .058, .045], 0.047, 0x5fa6b4, tilt=0.012)
    h.footstrap(-0.012, 0.012, [.10, .112, .106, .078, .058, .045], 0.047, 0x46567a, tilt=-0.012)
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
    h.head(eye=(1.08, 1.04), eye_up=0.0, iris=(rgb(0x0f3a44), rgb(0x2a8a94), rgb(0x8fe6e0)), angry=0.45, brow=(0x0e2a32, 0.0165, 0.016, 0.0, 1.0), jaw=1.0, lash=0x0d1c26)
    ey = h.src.world['Head']
    e0 = h.face_warp(np.array([[0.034, ey[1] + 0.061, -0.08]]))[0]
    for sg in (-1, 1):  # drops under the eyes
        h.face_line([(sg * (e0[0] + 0.012), e0[1] - 0.045), (sg * (e0[0] + 0.0125), e0[1] - 0.058), (sg * (e0[0] + 0.013), e0[1] - 0.070)], 0.0065, 0xa8f0ff)
        h.face_line([(sg * (e0[0] + 0.026), e0[1] - 0.042), (sg * (e0[0] + 0.0265), e0[1] - 0.053)], 0.005, 0xa8f0ff)
    h.hair = (0x10343a, 0x1b4e55, 0x2a6a70)
    ice = (0x7cc8d6, 0xb4ecf2, 0xe0fbff)
    h.skull((0, 0.112, -0.004), (0.098, 0.106, 0.112))
    c = h.clump
    h.cap(0x164248, lambda a: 40 - 40 * smooth(26, 66, abs(a)) - 44 * smooth(92, 135, abs(a)), grow=1.06, top=1.12)
    lf = h.leaf
    knot = np.array([0.0, 1.18, -0.98])  # where the hair is tied, in head radii
    # big locks combed back to the tie, from the nape up
    cb = dict(thick=0.40, base=0.62, belly=0.46, sink=0.06, ball=0.45, rows=11)
    for i, (x, y, z, w, dy) in enumerate(((0.0, -.78, -.86, .64, -.10), (.44, -.74, -.76, .62, -.08), (-.44, -.74, -.76, .62, -.08), (.80, -.42, -.52, .66, -.06), (-.80, -.42, -.52, .66, -.06),
                                         (.96, .02, -.12, .72, -.02), (-.96, .02, -.12, .72, -.02), (.98, .40, .22, .74, .02), (-.98, .40, .22, .74, .02), (.84, .70, .48, .74, .06), (-.84, .70, .48, .74, .06), (.46, .92, .62, .70, .10), (-.46, .92, .62, .70, .10), (.02, .99, .60, .70, .13))):
        p = np.array([x, y, z])
        t = knot + np.array([x * 0.10, dy, 0.0])
        m = p * 0.5 + t * 0.5
        m = unit(m) * max(1.24, np.linalg.norm(m))
        lf(p, t, w, via=m, tone=(1.0, .93, 1.05)[i % 3], curl=0.10 * np.sign(x), **cb)
    ks = h.sk_r.mean()
    f3 = np.array([1, 1, -1.0])
    kn = unit(np.array([0, 0.55, -1.0])) * f3
    kp = knot * f3 * ks + h.sk_c
    hd = h.W(1, ('Head', 1.0))
    h.crystal(kp - kn * 0.016, kn, 0.040, 0.046, (0x7cc8e8, 0xbfeefa), hd, n=10, tip=0.2)
    for sg in (-1, 1):
        h.crystal(kp + V(sg * 0.030, 0.012, 0), V(sg * 0.9, 0.55, -0.1), 0.060, 0.012, (0x7cc8e8, 0xe0fbff), hd)
    # the tail: many big wavy locks on one row of springs
    p0 = kp + kn * 0.012
    pts = [p0, p0 + V(0, 0.085, -0.080), p0 + V(0.0, 0.060, -0.200), p0 + V(0, -0.120, -0.245), p0 + V(0, -0.330, -0.175), p0 + V(0, -0.52, -0.250)]
    sg5 = 7
    joints = bezier(pts, np.linspace(0, 1, sg5 + 1))
    pn = h.chain('pony', 'Head', list(joints), stiff=0.14, drag=0.20, grav=0.7, limit=1.4, wind=0.5, hit=2)

    def strand(dx, dn, w0, tone, end=1.0, col=None, thick=0.55, wave=0.016, phase=0.0, flick=0.0):
        R_ = 15
        t = np.linspace(0, end, R_)
        u = t / end
        path = bezier(pts, t)
        T_, S_, N_ = frames(path, V(0, 0.4, -1))
        fan = np.sin(np.clip(u, 0, 1) * np.pi * 0.80 + 0.20)
        sway = wave * np.sin(2 * np.pi * (u * 1.25 + phase)) * smooth(0.1, 0.5, u) + flick * smooth(0.6, 1, u) ** 2
        path = path + S_ * (dx * 1.2 * fan + sway)[:, None] + N_ * (dn * 1.35 * fan)[:, None]
        T_, S_, N_ = frames(path, N_)
        w = (w0 * 0.62 * curve([0, 0.10, 0.34, 0.66, 0.86, 1], [0.42, 0.80, 1.0, 0.74, 0.34, 0.01], u))[:, None]
        t_ = w * thick
        ring = np.stack([path + S_ * w - N_ * t_ * 0.5, path + S_ * w * 0.62 + N_ * t_ * 0.5, path + S_ * w * 0.08 + N_ * t_, path - S_ * w * 0.58 + N_ * t_ * 0.6, path - S_ * w - N_ * t_ * 0.5, path - N_ * t_ * 0.7], 1)
        cc = col or h.hair
        C = np.repeat(ramp([(0, cc[0]), (0.22, cc[1]), (0.55, cc[2]), (1, cc[2])], u)[:, None], 6, 1) * tone * np.array([.82, .96, 1.10, 1.0, .78, .6])[None, :, None]
        uv = np.vstack([np.stack([np.repeat(u, 6), np.tile([1.0, .8, .5, .24, 0, .5], R_)], 1), [[0, .5], [1, .5]]])
        h.loft(ring, C, h.along(pn, t * sg5, 'Head'), cls=HAIR, crease=40, uv=uv, lw=np.append(np.repeat(0.5 + 0.6 * np.sin(np.pi * u), 6), [0.6, 0.3]))
    strand(0, -.012, .150, .90, 0.92, thick=.7, phase=.1)
    strand(.052, .004, .105, .96, 0.96, phase=.3, flick=.040)
    strand(-.052, .002, .108, 1.02, 0.90, phase=.0, flick=-.045)
    strand(.026, .040, .112, 1.05, 0.84, phase=.55, flick=.030)
    strand(-.030, .042, .104, .97, 1.0, phase=.8, flick=-.022)
    strand(.034, -.036, .100, .88, 0.78, phase=.2, flick=.050)
    strand(-.036, -.034, .100, .92, 0.86, phase=.6, flick=-.040)
    strand(.000, .076, .044, 1.0, 0.88, col=ice, thick=.6, phase=.45, flick=.020)
    strand(-.074, .036, .032, .95, 0.72, col=ice, thick=.6, phase=.15, flick=-.03)
    # curtains from the parting: they swing out past the eyes and in again at the jaw, like running water
    fr = h.hair_bone('h_fr', 40, 40, (0.4, -1, 0.3), 0.22, stiff=0.35, grav=0.3, limit=0.5)
    fl = h.hair_bone('h_fl', -40, 40, (-0.4, -1, 0.3), 0.22, stiff=0.35, grav=0.3, limit=0.5)
    cu = dict(thick=0.40, base=0.55, belly=0.44, sink=0.10, rows=14, ball=0.35, point=1.25)
    lf((.62, .80, .52), (1.10, -1.36, .10), .50, via=(1.22, .10, .52), bone=fr, tone=.90, curl=-.16, **cu)
    lf((-.66, .78, .50), (-1.12, -1.44, .10), .52, via=(-1.22, .08, .50), bone=fl, tone=.90, curl=.16, **cu)
    lf((-.34, .94, .66), (-1.02, -1.02, .62), .60, via=(-1.10, .26, .86), bone=fl, tone=1.0, curl=.16, **cu)
    lf((.36, .94, .66), (1.12, -.62, .62), .46, via=(1.14, .34, .80), bone=fr, tone=.98, curl=-.12, **cu)
    lf((.16, 1.02, .70), (1.02, -1.12, .74), .50, via=(1.00, .40, 1.00), bone=fr, col=ice, curl=-.18, **cu)
    lf((.10, 1.02, .72), (.92, -.36, 1.00), .26, via=(.78, .62, 1.12), bone=fr, col=ice, tone=.94, curl=-.10, **cu)
    lf((-.02, 1.02, .70), (-.98, -.34, .92), .44, via=(-.78, .62, 1.10), bone=fl, tone=1.07, curl=.14, **cu)
    lf((.04, 1.00, .74), (-.30, .16, 1.24), .20, via=(-.22, .80, 1.18), bone=fl, tone=1.0, curl=.16, **cu)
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




def volt():
    """The storm runner: a cropped racing jacket, goggles on the forehead, hair like a discharge, a split tail of lightning."""
    h = Hero(Model('Sakurada_Fumiriya.vrm'), dict(
        hip_y=0.815, knee_y=0.445, ankle_y=0.090, sh_y=1.250, sh_x=0.150, neck_y=1.300, head_y=1.388, head_f=0.004, hip_x=0.094,
        upper=0.205, lower=0.205, hand=1.56, foot=0.275, head=(1.33, 1.29, 1.31), skin=0xd9a07a, glove=0x1d2030,
        body='male_slim', thick={'spine': (1.10, 0.98), 'pelvis': (1.02, 0.96), 'clavicle': 1.0, 'upperarm': 1.04, 'lowerarm': 1.04, 'neck_01': 0.90},
        torso=[(0.70, .146, .104, .110, 0), (0.85, .138, .096, .102, 0), (0.93, .108, .083, .085, 0), (1.04, .130, .095, .091, 0), (1.14, .150, .107, .099, 0),
               (1.21, .156, .101, .101, 0), (1.265, .146, .074, .086, -.004), (1.300, .094, .056, .070, -.008), (1.342, .058, .050, .056, -.010)],
        arm=[(-0.38, .038, .043, -.012, 0), (-0.1, .052, .050, -.004, 0), (0.12, .054, .051, .002, 0), (0.32, .045, .045, 0, .001), (0.55, .043, .044, 0, .003), (0.85, .034, .034, 0, 0),
             (1.0, .033, .033, 0, -.002), (1.25, .039, .037, 0, .002), (1.6, .032, .030, 0, .002), (2.0, .026, .029, 0, 0)]), seed=61)
    ink, coal, sun, arc = rgb(0x1f2233), rgb(0x2b3046), rgb(0xf2b51e), 0x8fe0ff
    x_ = lambda P: np.abs(P[:, 0])
    elbow = h.s['sh_x'] + h.s['upper'] * 1.02
    h.arms(t0=0.7, chest=1.20, cuts=[lambda P: np.maximum(P[:, 1] - 1.255, x_(P) - 0.22)])
    P0 = h.fit.P
    trunk = (x_(P0) < 0.20) & (P0[:, 1] > 0.84) & (P0[:, 1] < 1.38)
    calm = lambda P: 0.85 * smooth(0.96, 1.04, P[:, 1]) * smooth(1.24, 1.18, P[:, 1]) * (P[:, 2] < 0)
    # a light shirt under the open jacket
    h.garment(trunk, [lambda P: 1.300 - P[:, 1], lambda P: 0.170 - x_(P), lambda P: P[:, 1] - 0.86], 0.006, lambda P: mix(0x7f879f, 0xa9b0c4, smooth(0.95, 1.2, P[:, 1])), soften=3, calm=calm, trims=[(0, 0.012, 0x9aa2ba, 0.003)])
    # the jacket: short, open in a V, sleeves to the elbow, a sun stripe down each side
    keep = (x_(P0) < elbow + 0.03) & (P0[:, 1] > 0.92) & (P0[:, 1] < 1.36) & (h.fit.w('head') < 0.3)
    gap = lambda P: np.where(P[:, 2] < 0.01, x_(P) - 0.020 - 0.34 * np.maximum(0, P[:, 1] - 1.03), 1.0)

    def cloth(P):
        x, y = x_(P), P[:, 1]
        c = mix(0x1c1f30, 0x2a2f47, smooth(0.96, 1.22, y))
        side = np.abs(np.abs(around(P)) - 1.45)
        c = np.where(((side < 0.20) & (x < 0.17) & (y < 1.15))[:, None], sun, c)
        t = (x - h.s['sh_x']) / h.s['upper']
        return np.where(((t > 0.44) & (t < 0.62))[:, None], sun, c)

    def wrinkle(P):
        x, y, th = x_(P), P[:, 1], around(P)
        sl = smooth(h.s['sh_x'] + 0.02, h.s['sh_x'] + 0.09, x)
        a = np.arctan2(P[:, 2], P[:, 1] - h.s['sh_y'])
        return (1 - sl) * (0.0030 * sharp(y * 70 + 2.2 * np.sin(th * 2)) * smooth(0.18, 0.05, np.abs(y - 1.06)) + 0.006 * smooth(1.06, 0.99, y)) + sl * (0.005 + 0.009 * smooth(0.5, 1.0, (x - h.s['sh_x']) / h.s['upper']) + 0.0035 * sharp(x * 100 + 1.3 * np.sin(a)))
    h.garment(keep, [gap, lambda P: elbow - x_(P), lambda P: P[:, 1] - 0.985 - 0.03 * np.cos(around(P)), lambda P: 1.318 - P[:, 1] + 9 * np.maximum(0, x_(P) - 0.10)], 0.018, cloth, soften=4, calm=calm, folds=wrinkle, thick=0.013,
              trims=[(0, 0.013, 0xf2b51e, 0.005), (1, 0.016, 0xf2b51e, 0.006), (2, 0.024, 0x14162a, 0.008)])
    # the standing collar: open in front, sun yellow inside
    k = 15
    th = np.linspace(0.62, 2 * np.pi - 0.62, k)
    up = 0.5 - 0.5 * np.cos(th)  # high at the back
    ring = lambda r, y, dy: np.stack([r * 1.08 * np.sin(th), y + dy * (0.55 + 0.45 * up), 0.012 - r * np.cos(th)], -1)
    lo, hi = ring(0.082, 1.292, 0), ring(0.108, 1.300, 0.092)
    N = np.stack([np.stack([np.sin(th), np.full(k, 0.1), -np.cos(th)], -1)] * 4)
    G = np.stack([hi, hi * 0.62 + lo * 0.38, hi * 0.28 + lo * 0.72, lo])
    sp = [('spine_03', 0.75), ('neck_01', 0.25)]
    h.sheet(G, 0.012, np.stack([np.broadcast_to(rgb(c), (k, 3)) for c in (0x343a56, 0x2b3049, 0x23273c, 0x1c1f30)]), h.W(4, *sp), N=N, back=np.broadcast_to(sun, (4, k, 3)))
    h.ribbon(hi + N[0] * 0.002, N[0], 0.014, 0.004, 0xf2b51e, h.W(k, *sp), cls=CLOTH)
    # a bolt on the back and a small one on the chest
    vs = lambda a, b, g=0.0: h.torso(a, b, 0.026 + g)
    tw = lambda P, _: h.torso_w(P)
    h.rune([(1.235, np.pi - 0.40), (1.150, np.pi + 0.10), (1.140, np.pi - 0.28), (1.035, np.pi + 0.30)], vs, tw, width=0.026, colour=arc, lift=0.006, rim=0x2a55c8)
    h.rune([(1.215, 0.62), (1.180, 0.46), (1.172, 0.60), (1.135, 0.42)], vs, tw, width=0.012, colour=arc, lift=0.006, rim=0x2a55c8)
    # belts: two crossed straps, a round capacitor as the buckle
    h.belt(0.925, 0.040, 0x14162a, grow=0.014, tilt=0.012)
    h.belt(0.893, 0.034, 0xd99a14, grow=0.020, tilt=-0.014, thick=0.024)
    h.belt(0.868, 0.026, 0x23273c, grow=0.018, tilt=0.008, thick=0.024)
    pel = h.W(1, ('pelvis', 0.7), ('spine_01', 0.3))
    kp = h.torso(0.897, 0.10, 0.034)
    h.slab(kp, (0.028, 0.028, 0.014), basis(V(0.1, 0, 1), (0.7, 0.7, 0)), 0x343a56, pel, bevel=0.4)
    h.slab(kp + V(0, 0, -0.013), (0.015, 0.015, 0.009), basis(V(0.1, 0, 1), (0.7, 0.7, 0)), 0xbdf0ff, pel, bevel=0.6, cls=GLOW)
    # two tails behind him, cut like lightning
    cfg = {'stiff': 0.13, 'drag': 0.20, 'grav': 0.55, 'wind': 0.9, 'limit': 1.7}
    dark = grad((0, 0x1c1f30), (0.55, 0x262b42), (0.82, 0x6a5420), (1, 0xf2b51e))
    for sg, nm in ((-1, 'l'), (1, 'r')):
        h.panel(f'vt_{nm}', sg * 2.55, 0.885, 0.50, [0.085, 0.135, 0.105, 0.030], dark, flare=0.20, grow=0.026, swallow=0.04, segs=4, rows=11, drift=sg * 0.07, cfg=cfg, edge=(0xf2b51e, 0.012), back=rgb(0xd99a14))
        h.panel(f'vs_{nm}', sg * 1.75, 0.885, 0.27, [0.075, 0.105, 0.060], grad((0, 0x23273c), (0.7, 0x2b3049), (1, 0xd99a14)), flare=0.12, grow=0.022, swallow=0.04, cfg=cfg, edge=(0xd99a14, 0.010))
    # legs: narrow running trousers with a bright seam, high boots with a glowing sole
    pr = [(-0.3, .078, .086, -.012, 0), (0.0, .084, .094, .000, 0), (0.35, .088, .095, .004, .002), (0.8, .086, .088, .006, .004), (1.05, .088, .088, .008, .004), (1.24, .084, .084, .006, 0), (1.36, .082, .084, .004, -.004), (1.46, .058, .062, 0, -.006)]
    h.trousers(pr, lambda v, ph: np.where((np.abs(np.abs(((ph + np.pi) % (2 * np.pi)) - np.pi) - np.pi / 2) < 0.26)[:, None], sun, mix(0x343a52, 0x23273a, smooth(0.1, 1, v)) * (1 + 0.06 * np.cos(ph))[:, None]), 1.42, folds=0.016, y_top=0.93, facet=True)
    sh = [(1.2, .058, .060, 0, 0), (1.4, .056, .060, 0, -.004), (1.7, .050, .054, 0, -.010), (2.0, .049, .055, 0, -.012)]
    h.shin(sh, 1.42, 1.98, (0x23273c, 0x1b1e2f), 3, grow=0.010, slant=0.03, n=16)
    h.legband(sh, 1.36, 1.46, 0xd99a14, grow=0.018, n=16, tilt=0.03)
    h.legband(sh, 1.62, 1.66, 0x9fe6ff, grow=0.017, n=16, jitter=0)
    h.boot(0x23273c, 0xf2b51e, 0.055, 0.124, 0.066, cap=0xe9ecf4)
    h.footstrap(0.062, 0.090, [.11, .117, .106, .082, .064, .05], 0.057, 0xf2b51e, tilt=0.010)
    h.footstrap(0.004, 0.026, [.11, .118, .112, .082, .064, .05], 0.058, 0x343a56)
    # arms: coils that carry the charge
    for k_, sg in SIDES:
        h.cuff(sg, k_, 1.22, 1.96, 0x23273c, grow=0.008, n=14)
        for t0, t1 in ((1.30, 1.36), (1.46, 1.52), (1.62, 1.68)):
            h.cuff(sg, k_, t0, t1, 0x9fe6ff, grow=0.017, n=14, cls=GLOW, jitter=0)
        h.cuff(sg, k_, 1.78, 1.98, 0xd99a14, grow=0.014, n=14)
        h.cuff(sg, k_, 1.93, 2.06, 0x1d2030, grow=0.010)
        q = lambda a, b, g=0.0, sg=sg: h.arm(sg, a, b, 0.002 + g)
        aw = lambda P, f, k_=k_: h.arm_w(k_, f[:, 0])
        hp = h.pos(f'hand_{k_}')
        p = np.array([hp + V(sg * 0.036, 0.034, 0.020), hp + V(sg * 0.070, 0.037, -0.006), hp + V(sg * 0.062, 0.037, 0.010), hp + V(sg * 0.100, 0.034, -0.020)])
        h.ribbon(p, np.tile([0, 1.0, 0], (4, 1)), 0.0075, 0.002, arc, h.W(4, (f'hand_{k_}', 1.0)))
    # head
    h.head(eye=(1.18, 1.36), eye_up=0.001, iris=(rgb(0x15306e), rgb(0x2f7fe0), rgb(0xa8f0ff)), angry=0.75, brow=(0x5a3a08, 0.0215, 0.038, -0.006, 1.0), jaw=1.02)
    ey = h.src.world['Head']
    e0 = h.face_warp(np.array([[0.032, ey[1] + 0.0555, -0.09]]))[0]
    h.face_line([(-(e0[0] + 0.030), e0[1] - 0.030), (-(e0[0] + 0.016), e0[1] - 0.047), (-(e0[0] + 0.027), e0[1] - 0.050), (-(e0[0] + 0.012), e0[1] - 0.070)], 0.0060, 0x9fe6ff)
    h.hair = (0x9a5f08, 0xe7a512, 0xffd94a)
    pale = 0xfff3b0
    h.skull((0, 0.107, 0.0), (0.097, 0.102, 0.109))
    h.cap(0x7a5014, lambda a: 34 - 30 * smooth(28, 62, abs(a)) - 50 * smooth(100, 128, abs(a)), grow=1.05, top=1.18)
    T = h.hair_bone('h_top', 180, 75, (0, 1, -0.4), 0.22)
    B = h.hair_bone('h_back', 180, 15, (0, 0.1, -1), 0.22)
    R = h.hair_bone('h_r', 95, 25, (1, 0.2, -0.3), 0.18)
    L = h.hair_bone('h_l', -95, 25, (-1, 0.2, -0.3), 0.18)
    F = h.hair_bone('h_f', 0, 62, (0, -0.4, 1), 0.16, stiff=0.7, limit=0.22)
    lf = h.leaf
    cut = (0x5a3a10, 0x94641a, 0xc08a20)  # short and dark at the sides and the nape
    for x, y, z in ((0.0, -1.10, -0.94), (0.32, -1.06, -0.88), (-0.32, -1.06, -0.88), (0.62, -0.94, -0.72), (-0.62, -0.94, -0.72), (0.84, -0.72, -0.48), (-0.84, -0.72, -0.48)):
        lf((x * 1.05, -0.10, -1.02 + abs(x) * 0.35), (x, y, z), 0.42, col=cut, puff=0.03, thick=0.20, base=0.9)
    for sg in (1, -1):
        for y, z in ((0.10, -0.62), (0.02, -0.26), (-0.06, 0.10)):
            lf((sg * 0.94, y + 0.42, z), (sg * 1.06, y - 0.42, z - 0.10), 0.44, col=cut, puff=0.03, thick=0.18, base=0.95)
        lf((sg * 0.88, 0.45, 0.42), (sg * 1.02, -0.50, 0.36), .28, col=cut, puff=0.04, thick=0.22)
    # the discharge: hard points that jump up and back, each one kinked
    big = dict(thick=0.60, base=0.95, belly=0.24, sink=0.22)
    for a, tip, w, v, bn, tn, cu in (
            ((0.0, 0.90, -0.80), (0.10, 0.86, -2.10), .96, (-.10, 1.30, -1.36), B, .92, .3), ((0.52, 0.80, -0.72), (1.04, 0.30, -1.86), .86, (.98, .92, -1.10), B, .90, .3), ((-0.52, 0.80, -0.72), (-1.00, 0.42, -1.90), .86, (-.92, 1.00, -1.10), B, .88, -.3),
            ((0.70, 0.86, -0.10), (1.96, 0.94, -1.00), .90, (1.24, 1.26, -.34), R, .95, .3), ((-0.70, 0.86, -0.10), (-1.90, 1.10, -0.92), .90, (-1.20, 1.30, -.30), L, .92, -.3),
            ((0.26, 0.98, -0.30), (0.66, 1.94, -1.76), 1.02, (.30, 1.62, -.80), T, .96, .3), ((-0.30, 0.98, -0.26), (-0.86, 2.02, -1.50), .98, (-.40, 1.60, -.64), T, .94, -.3),
            ((0.50, 0.94, 0.28), (1.50, 1.96, -0.62), .96, (.86, 1.52, .16), T, 1.0, .3), ((-0.46, 0.94, 0.34), (-1.36, 2.10, -0.30), .92, (-.70, 1.50, .30), T, .98, -.3),
            ((0.06, 0.94, 0.52), (0.30, 2.52, -0.34), 1.02, (-.04, 1.70, .46), T, 1.05, .35)):
        lf(a, tip, w, via=v, bone=bn, tone=tn, curl=cu, tipc=pale, **big)
    # a short fringe over the goggles
    fr = dict(thick=0.40, base=0.85, belly=0.36, sink=0.14)
    wh = lambda x, y, z: (-0.10 + x, 1.03 + y, 0.76 + z)
    for r, t, w, bn, tn in ((wh(-.30, -.04, -.10), (-1.24, 0.66, 0.86), .52, L, .96), (wh(.34, -.02, -.12), (1.26, 0.72, 0.80), .54, R, .96), (wh(-.12, 0, 0), (-0.66, 0.74, 1.30), .46, F, 1.0), (wh(.20, 0, 0), (0.74, 0.70, 1.28), .48, F, 1.0), (wh(.04, .02, .04), (0.08, 0.60, 1.46), .42, F, 1.05)):
        lf(r, t, w, bone=bn, tone=tn, puff=0.20, **fr)
    # goggles, pushed up: a dark strap around the head and two lenses
    hd = h.W(1, ('Head', 1.0))
    n = 34
    az = np.linspace(-180, 180, n, endpoint=False)
    el = 21 - 8 * (0.5 - 0.5 * np.cos(np.radians(az)))
    band = lambda g, d: h.on_skull(az, el + d, g)[0]
    h.ringband(np.stack([band(1.16, -5), band(1.16, 5), band(1.08, 6), band(1.08, -6)]), rgb(0x14162a), lambda P: h.W(len(P), ('Head', 1.0)))
    for sg in (-1, 1):
        c, nn = h.on_skull(sg * 20, 20, 1.22)
        b = basis(nn, (0, 1, 0))
        h.slab(c, (0.038, 0.025, 0.016), b, 0xf2b51e, hd, bevel=0.45, jitter=0)
        h.slab(c + nn * 0.010, (0.030, 0.019, 0.011), b, 0x7fd8ff, hd, bevel=0.6, cls=ICE, jitter=0)
    return h


def umbra():
    """The night: a dark bodice, a torn coat with a moon-red lining, a half cape on one shoulder, golden crescents, claws, hair to the hips."""
    h = Hero(Model('Victoria_Rubin.vrm'), dict(
        hip_y=0.80, knee_y=0.435, ankle_y=0.090, sh_y=1.225, sh_x=0.126, neck_y=1.276, head_y=1.384, head_f=0.004, hip_x=0.090,
        upper=0.200, lower=0.200, hand=1.42, foot=0.248, head=(1.30, 1.31, 1.30), skin=0xe2cbd0, glove=0x1a1528, neck_in=0.30,
        body='female_slim', waist=(0.972, 0.085, 0.17), thick={'spine': (1.02, 1.0), 'pelvis': (1.10, 1.02), 'clavicle': 1.0, 'upperarm': 1.04, 'lowerarm': 1.04, 'neck_01': 0.90},
        torso=[(0.68, .150, .112, .124, 0), (0.84, .138, .103, .113, 0), (0.925, .098, .080, .082, 0), (1.015, .106, .086, .080, 0), (1.115, .125, .113, .087, 0),
               (1.18, .129, .097, .088, 0), (1.235, .117, .066, .076, -.004), (1.274, .078, .050, .062, -.008), (1.318, .050, .045, .050, -.010)],
        arm=[(-0.38, .034, .038, -.010, 0), (-0.1, .045, .044, -.004, 0), (0.12, .046, .044, .001, 0), (0.32, .040, .040, 0, .001), (0.55, .037, .038, 0, .002), (0.85, .031, .031, 0, 0),
             (1.0, .030, .030, 0, -.002), (1.25, .034, .032, 0, .002), (1.6, .028, .026, 0, .002), (2.0, .022, .025, 0, 0)]), seed=71)
    night, plum, moon, blood = rgb(0x1d1730), rgb(0x3b2a63), rgb(0xd9b25a), rgb(0x8e2348)
    x_ = lambda P: np.abs(P[:, 0])
    h.arms(chest=1.215, cuts=[lambda P: np.maximum(P[:, 1] - 1.200, x_(P) - 0.128 - 0.12 * np.maximum(0, 1.27 - P[:, 1]))])
    P0 = h.fit.P
    keep = (x_(P0) < 0.21) & (P0[:, 1] > 0.78) & (P0[:, 1] < 1.33) & (h.fit.w('head') < 0.3)

    def cloth(P):
        y, th = P[:, 1], around(P)
        c = mix(0x17122a, 0x2a2147, smooth(0.85, 1.2, y))
        c = np.where(((np.abs(th) < 0.42 - 0.5 * np.maximum(0, y - 1.05)) & (P[:, 2] < 0))[:, None], plum, c)
        return c * (1 + 0.08 * sharp(th * 8) * smooth(1.04, 0.92, y))[:, None]

    def wrinkle(P):
        y, th = P[:, 1], around(P)
        return 0.0030 * sharp(th * 8) * smooth(1.05, 0.93, y) + 0.0026 * sharp(y * 90 + 2 * np.sin(th * 2)) * smooth(0.13, 0.04, np.abs(y - 1.0)) * np.abs(np.sin(th))
    # sleeveless, high at the neck
    h.garment(keep, [lambda P: 1.292 - P[:, 1] + 9 * np.maximum(0, x_(P) - 0.10), lambda P: 0.128 + (1.27 - P[:, 1]) * 0.12 - x_(P), lambda P: P[:, 1] - 0.82], 0.010, cloth, soften=3, calm=lambda P: 0.60 * smooth(1.0, 1.05, P[:, 1]) * smooth(1.20, 1.14, P[:, 1]) * (P[:, 2] < 0) * (x_(P) < 0.13), folds=wrinkle,
              trims=[(1, 0.011, 0xd9b25a, 0.004)])
    th = np.linspace(-np.pi, np.pi, 20, endpoint=False)
    collar = lambda y, r, up=0.0: np.stack([r * 1.05 * np.sin(th), y + up * (0.35 - 0.65 * np.cos(th)), -(-0.012 + r * np.cos(th))], -1)
    nk = lambda P: h.W(len(P), ('neck_01', 0.55), ('spine_03', 0.45))
    h.ringband(np.stack([collar(1.262, 0.064), collar(1.338, 0.074, 0.020), collar(1.338, 0.062, 0.020), collar(1.262, 0.052)]), rgb(0x241b3e), nk)
    h.ringband(np.stack([collar(1.330, 0.0765, 0.020), collar(1.344, 0.0775, 0.020), collar(1.344, 0.060, 0.020), collar(1.330, 0.060, 0.020)]), moon, nk, jitter=0.03)
    vs = lambda a, b, g=0.0: h.torso(a, b, 0.011 + g)
    tw = lambda P, _: h.torso_w(P)
    for sg in (-1, 1):  # golden lines that follow the bodice
        h.rune([(1.235, sg * 0.34), (1.17, sg * 0.58), (1.08, sg * 0.50), (0.99, sg * 0.30), (0.90, sg * 0.36)], vs, tw, width=0.008, colour=moon, lift=0.004, cls=CLOTH, sub=4)
    # a crescent on the chest
    a = np.linspace(0.75, 2 * np.pi - 0.75, 11)
    h.rune(np.stack([1.180 + 0.026 * np.cos(a), 0.24 * np.sin(a)], -1), vs, tw, width=0.011, colour=0xffd98a, lift=0.007)
    # the coat: eight chains of bones, open in front, its hem torn to points
    nchain, segs = 8, 3
    y0, L = 0.905, 0.52
    flare = lambda v: 0.004 + 0.215 * v ** 0.9
    gap = lambda v: 0.30 + 0.62 * v ** 0.8
    names = []

    def coat(q, v, g=0.0):
        a = gap(v) + np.asarray(q, float) * (2 * np.pi - 2 * gap(v))
        p = h.torso(np.full(np.shape(a), y0), a, 0.013 + flare(v) + g)
        p[..., 1] -= L * v
        return p
    qs = np.linspace(0, 1, nchain)
    for i, q in enumerate(qs):
        pts = [coat(np.array([q]), v)[0] for v in np.linspace(0, 1, segs + 1)]
        names.append(h.chain(f'coat{i}', 'pelvis', pts, stiff=0.17, drag=0.24, grav=0.75, limit=1.5, hit=1, ring=i, rings=nchain, wind=0.8))
    rows, K = 12, 61
    q, v = np.linspace(0, 1, K), np.linspace(0, 1, rows)
    edge = smooth(0, 0.06, q) * smooth(1, 0.94, q)
    wave = lambda z: (0.75 * sharp(q * 2 * np.pi * 8 + 0.8) + 0.25 * sharp(q * 2 * np.pi * 15 + 2 + z)) * edge

    def skirt(q, v, torn, depth, lift, c0, c1, back, sw):
        k_ = len(q)
        long = np.array([1 + depth * t for t in torn(q)])  # every column has its own length
        G = np.stack([coat(q, 1.0, lift + 0.016 * sw(z) * z ** 0.8) * 0 + np.stack([coat(q[j:j + 1], z * long[j], lift + 0.016 * sw(z)[j] * z ** 0.8)[0] for j in range(k_)]) for z in v])
        W = np.zeros((len(v), k_, 200))
        for i, nmz in enumerate(names):
            hat = np.zeros(nchain)
            hat[i] = 1
            along = np.stack([h.along(nmz, np.minimum(v * long[j], 1) * segs, 'pelvis') for j in range(k_)], 1)
            W += np.interp(q, qs, hat)[None, :, None] * along
        a = 2 * np.pi * q
        N = unit(np.stack([np.stack([np.sin(a), np.full(k_, 0.15), -np.cos(a)], -1)] * len(v)))
        C = np.stack([np.broadcast_to(mix(c0, c1, smooth(0.45, 1, z)), (k_, 3)) * (1 + 0.13 * sw(z) * z)[:, None] for z in v])
        h.sheet(G, 0.009, C, W, N=N, back=np.broadcast_to(rgb(back), G.shape))
        return G, N, W
    tooth = lambda q: 0.5 - 0.5 * np.cos(q * 2 * np.pi * 7.0) + 0.35 * np.sin(q * 31)
    G, N, Wc = skirt(q, v, tooth, 0.34, 0.017, 0x221a38, 0x3a2560, 0x8e2348, wave)
    h.piping(G[-1], N[-1], unit(G[-2] - G[-1]), 0.012, 0.008, 0x6a2fc8, Wc[-1], 1)
    for j, s2 in ((0, 1), (K - 1, -1)):
        h.piping(G[:, j], N[:, j], unit(G[:, j + s2 * 2] - G[:, j]), 0.013, 0.010, moon, Wc[:, j], 1)
    q2, v2 = np.linspace(0.04, 0.96, 43), np.linspace(0.35, 1.0, 5)
    skirt(q2, v2, lambda q: 0.5 + 0.5 * np.cos(q * 2 * np.pi * 6.0 + 1), 0.46, -0.022, 0x5c1a3a, 0xa62a55, 0x3a1026, lambda z: sharp(q2 * 2 * np.pi * 6 + 2.4) * 0.8)
    # belt: a wide dark band and a chain of golden crescents
    h.belt(0.930, 0.066, 0x2a2147, grow=0.020, n=40, bulge=0.003, folds=3, thick=0.03)
    h.belt(0.965, 0.010, 0xd9b25a, grow=0.026, n=40, thick=0.03)
    h.belt(0.893, 0.010, 0xd9b25a, grow=0.029, n=40, thick=0.03)
    pel = h.W(1, ('pelvis', 0.55), ('spine_01', 0.45))
    kp = h.torso(0.930, 0.0, 0.038)
    a = np.linspace(0.6, 2 * np.pi - 0.6, 12)
    w = 0.013 * np.sin(np.linspace(0, np.pi, 12)) + 0.002
    P = kp + np.stack([0.030 * np.sin(a - 0.5), 0.030 * np.cos(a - 0.5), np.zeros(12)], -1)
    for i in range(11):
        h.ribbon(P[i:i + 2], np.tile([0, 0, -1.0], (2, 1)), float(w[i] + w[i + 1]), 0.010, 0xffd98a, np.repeat(pel, 2, 0), cls=METAL)
    h.slab(kp + V(0, 0, 0.004), (0.011, 0.011, 0.010), basis(V(0, 0, 1), (1, 1, 0)), 0xff6aa8, pel, bevel=0.6, cls=GLOW)
    cfg = {'stiff': 0.12, 'drag': 0.22, 'grav': 0.8, 'wind': 0.8}
    red = grad((0, 0x5c1a3a), (0.6, 0x8e2348), (1, 0xd8437e))
    h.panel('sash_a', -0.30, 0.900, 0.40, [0.040, 0.060, 0.060, 0.020], red, flare=0.10, grow=0.044, swallow=0.05, segs=4, rows=11, cfg=cfg)
    # legs: dark hose, high boots with a heel cap and golden lines
    pr = [(-0.3, .074, .084, -.012, 0), (0.0, .073, .085, -.002, 0), (0.35, .073, .080, .000, .002), (0.8, .066, .068, .000, .002), (1.05, .060, .062, .000, 0), (1.28, .058, .060, 0, 0), (1.42, .054, .057, 0, -.004), (1.50, .050, .054, 0, -.006)]
    h.trousers(pr, lambda v, ph: mix(0x2a2342, 0x1c1730, smooth(0.1, 1, v)) * (1 + 0.08 * np.cos(ph))[:, None], 1.30, folds=0.003, y_top=0.86)
    sh = [(0.7, .070, .072, 0, 0), (1.0, .061, .063, 0, 0), (1.2, .055, .057, 0, 0), (1.45, .050, .053, 0, -.005), (1.7, .043, .047, 0, -.010), (2.0, .041, .047, 0, -.012), (2.1, .041, .047, 0, -.012)]
    h.shin(sh, 1.06, 2.02, (0x1a1528, 0x241c3a), 6, grow=0.008, slant=0.05, n=18)
    h.legband(sh, 0.98, 1.10, 0x2a2147, grow=0.017, n=20, tilt=0.05)
    h.legband(sh, 0.965, 0.990, 0xd9b25a, grow=0.020, n=20, tilt=0.05)
    h.legband(sh, 1.60, 1.625, 0xd9b25a, grow=0.013, n=18, tilt=-0.04)
    h.boot(0x1a1528, 0x4a3478, 0.044, 0.112, 0.056, cap=0x3b2a63)
    h.footstrap(0.036, 0.052, [.10, .112, .100, .078, .058, .045], 0.046, 0xd9b25a, tilt=0.012)
    # arms: long gloves over the elbow, golden claws of the fingers
    for k, sg in SIDES:
        h.cuff(sg, k, 0.66, 1.98, 0x221a38, strips=6, dark=0x1a1430, grow=0.007, slant=0.06, n=14)
        h.cuff(sg, k, 0.62, 0.70, 0x3b2a63, grow=0.016, n=14)
        h.cuff(sg, k, 0.600, 0.625, 0xd9b25a, grow=0.018, n=14, jitter=0)
        h.cuff(sg, k, 1.72, 1.98, 0xb8923f, grow=0.012, n=14, flare=0.006)
        h.cuff(sg, k, 1.80, 1.86, 0xc07aff, grow=0.0165, n=14, cls=GLOW, jitter=0)
        hp = h.pos(f'hand_{k}')
        for j, z in enumerate((-0.022, -0.007, 0.008, 0.022)):
            f = ('index', 'middle', 'ring', 'pinky')[j]
            b = h.pos(f'{f}_03_{k}')
            h.spike(b + V(0, 0.004, 0), V(sg * 1.0, -0.18, 0), 0.058, 0.0125, V(0, 0, 1), [0xb8923f, 0xe6c36a, 0xffe7a8], h.W(1, (f'{f}_03_{k}', 1.0)), cls=METAL, thick=0.7, rows=4)
        q = lambda a, b, g=0.0, sg=sg: h.arm(sg, a, b, 0.009 + g)
        aw = lambda P, f, k=k: h.arm_w(k, f[:, 0])
        o = np.pi / 2 + 0.1
        a = np.linspace(0.7, 2 * np.pi - 0.7, 10)
        h.rune(np.stack([1.36 + 0.085 * np.cos(a), o + 0.62 * np.sin(a)], -1), q, aw, width=0.0075, colour=0xc07aff, sub=2)
    # a half cape on her left shoulder, held by a crescent
    sx = h.s['sh_x']
    cape = grad((0, 0x2a2147), (0.6, 0x3a2560), (1, 0x6a2fc8))
    cc = {'stiff': 0.16, 'drag': 0.24, 'grav': 0.8, 'wind': 0.9, 'limit': 1.6}
    p0 = V(-0.085, 1.262, 0.060)
    h.tail('cape_a', 'spine_03', [p0, p0 + V(-0.05, -0.04, 0.050), p0 + V(-0.075, -0.24, 0.080), p0 + V(-0.090, -0.52, 0.130)], [0.120, 0.175, 0.200, 0.060], cape, (-0.45, 0.15, 1.0), segs=4, rows=11, cols=6, fold=0.012, cfg=cc, edge=(0xd9b25a, 0.010), back=rgb(0x8e2348))
    h.tail('cape_b', 'spine_03', [p0 + V(-0.050, 0.004, -0.050), p0 + V(-0.105, -0.05, -0.040), p0 + V(-0.125, -0.20, -0.010), p0 + V(-0.135, -0.40, 0.030)], [0.100, 0.135, 0.150, 0.050], cape, (-1.0, 0.25, 0.25), segs=3, rows=9, cols=5, fold=0.010, cfg=cc, edge=(0xd9b25a, 0.010), back=rgb(0x8e2348))
    sp = h.W(1, ('spine_03', 0.7), ('clavicle_l', 0.3))
    for d, r in ((V(-0.075, 1.268, -0.052), 0.022),):
        a = np.linspace(0.5, 2 * np.pi - 0.5, 9)
        P = d + np.stack([r * np.sin(a), r * np.cos(a), -0.012 + 0 * a], -1)
        h.ribbon(P, np.tile([0, 0.1, -1.0], (9, 1)), 0.010, 0.008, 0xffd98a, np.repeat(sp, 9, 0), cls=METAL)
    # head
    h.head(eye=(1.06, 0.98), eye_up=0.0, iris=(rgb(0x3a0f4e), rgb(0xa83fd0), rgb(0xffa0d8)), angry=0.55, brow=(0x1c1430, 0.0155, 0.018, 0.0, 1.0), jaw=0.99, lash=0x120c20)
    ey = h.src.world['Head']
    e0 = h.face_warp(np.array([[0.034, ey[1] + 0.061, -0.08]]))[0]
    a = np.linspace(0.6, 2 * np.pi - 0.6, 9)
    h.face_line(np.stack([0.0095 * np.sin(a + 0.6), e0[1] + 0.066 + 0.0095 * np.cos(a + 0.6)], -1), 0.0048, 0xffd98a)
    for sg in (-1, 1):
        h.face_line([(sg * (e0[0] + 0.010), e0[1] - 0.040), (sg * (e0[0] + 0.013), e0[1] - 0.062)], 0.0050, 0xc07aff, taper=True)
    h.hair = (0x130d22, 0x261a44, 0x43306f)
    rose = (0x6a1c44, 0xb0305f, 0xe85a92)
    h.skull((0, 0.112, -0.004), (0.098, 0.106, 0.112))
    h.cap(0x1c1433, lambda a: 40 - 40 * smooth(26, 66, abs(a)) - 48 * smooth(92, 135, abs(a)), grow=1.06, top=1.13)
    lf = h.leaf
    ks = h.sk_r.mean()
    # the long hair: five rows of springs down her back, straight, with points of its own
    sg5 = 6

    def fall(name, root, dx, dz, length, out, **cfgx):
        r = np.array(root, float) * [1, 1, -1] * ks + h.sk_c
        pts = [r, r + V(dx * 0.3, -0.05, 0.030 + out * 0.4), r + V(dx * 0.8, -length * 0.45, out + dz * 0.4), r + V(dx, -length, out + dz)]
        J = bezier(pts, np.linspace(0, 1, sg5 + 1))
        return pts, h.chain(name, 'Head', list(J), **{'stiff': 0.15, 'drag': 0.22, 'grav': 0.8, 'limit': 1.3, 'wind': 0.5, 'hit': 2, **cfgx})

    def strand(pts, pn, side, w0, tone=1.0, end=1.0, col=None, thick=0.42, sway=0.010, phase=0.0, lift=0.0):
        R_ = 14
        u = np.linspace(0, 1, R_)
        t = u * end
        path = bezier(pts, t)
        T_, S_, N_ = frames(path, V(0, 0.2, 1))
        path = path + S_ * (side * smooth(0, 0.35, u) + sway * np.sin(2 * np.pi * (u * 0.9 + phase)) * u)[:, None] + N_ * (lift * smooth(0, 0.3, u))[:, None]
        T_, S_, N_ = frames(path, N_)
        w = (w0 * 0.5 * curve([0, 0.12, 0.55, 0.82, 1], [0.62, 0.95, 1.0, 0.74, 0.02], u))[:, None]
        t_ = w * thick
        ring = np.stack([path + S_ * w - N_ * t_ * 0.4, path + S_ * w * 0.62 + N_ * t_ * 0.6, path + S_ * w * 0.08 + N_ * t_, path - S_ * w * 0.58 + N_ * t_ * 0.6, path - S_ * w - N_ * t_ * 0.4, path - N_ * t_ * 0.6], 1)
        cc_ = col or h.hair
        C = np.repeat(ramp([(0, cc_[0]), (0.25, cc_[1]), (0.7, cc_[2]), (1, cc_[2])], u)[:, None], 6, 1) * tone * np.array([.82, .98, 1.12, 1.0, .78, .6])[None, :, None]
        uv = np.vstack([np.stack([np.repeat(u, 6), np.tile([1.0, .8, .5, .24, 0, .5], R_)], 1), [[0, .5], [1, .5]]])
        h.loft(ring, C, h.along(pn, t * sg5, 'Head'), cls=HAIR, crease=40, uv=uv, lw=np.append(np.repeat(0.5 + 0.6 * np.sin(np.pi * u), 6), [0.6, 0.3]))
    for nm, x, ln, dz in (('hb0', 0.0, 0.62, 0.02), ('hb1', 0.46, 0.58, 0.01), ('hb2', -0.46, 0.60, 0.01), ('hb3', 0.80, 0.50, -0.01), ('hb4', -0.80, 0.52, -0.01)):
        p, c = fall(nm, (x, 0.05 + 0.25 * (abs(x) < 0.6), -0.92 + 0.42 * abs(x)), x * 0.050, dz, ln, 0.045 - 0.02 * abs(x))
        strand(p, c, 0.0, .120, 0.96, 1.0, phase=x, lift=0.010)
        strand(p, c, .040, .080, 1.05, 0.90, phase=x + .3, lift=0.016)
        strand(p, c, -.040, .080, 0.90, 0.94, phase=x + .6, lift=0.014)
        strand(p, c, .012, .105, 0.95, 0.97, col=rose, phase=x + .1, lift=-0.022)  # the red inside
    # over the top: smooth locks from the parting to the back and the sides
    cb = dict(thick=0.34, base=0.70, belly=0.50, sink=0.06, ball=0.5, rows=11)
    for x in (0.0, .40, -.40, .74, -.74):
        lf((x * 0.7, 0.98, 0.30 - 0.2 * abs(x)), (x * 1.22, -0.62, -1.00 + 0.40 * abs(x)), .66, via=(x * 1.12, 0.78, -0.70 + 0.3 * abs(x)), tone=1.0 - 0.08 * abs(x), curl=0.05 * np.sign(x), **cb)
    for sg in (1, -1):
        lf((sg * .60, .86, .34), (sg * 1.06, -.70, -.18), .62, via=(sg * 1.26, .42, .04), tone=.96, **cb)
        lf((sg * .72, .72, .44), (sg * 1.04, -.90, .18), .50, via=(sg * 1.24, .18, .32), tone=.90, **cb)
    # side locks in front of the ears: long, cut straight, with a golden clasp
    for sg, nm in ((1, 'h_sr'), (-1, 'h_sl')):
        b = h.hair_bone(nm, sg * 55, 20, (sg * 0.2, -1, 0.1), 0.26, stiff=0.3, grav=0.4, limit=0.5)
        lf((sg * .66, .70, .58), (sg * .98, -1.90, .42), .36, via=(sg * 1.16, -.30, .74), bone=b, tone=1.04, thick=.42, base=.6, belly=.6, sink=.08, rows=14, point=1.3)
        lf((sg * .74, .62, .50), (sg * 1.00, -1.62, .24), .26, via=(sg * 1.18, -.30, .52), bone=b, col=rose, thick=.42, base=.6, belly=.6, sink=.08, rows=13, point=1.3)
        c0 = h.sk_c + V(sg * 1.09, -0.62, -0.66) * ks
        h.slab(c0, (0.017, 0.012, 0.014), basis(V(sg * 0.6, 0, 0.8)), 0xffd98a, b(np.zeros((2, 3)), np.array([0.55, 0.55]))[:1], bevel=0.35, cls=METAL)
    # the fringe: straight, to the brows, one lock swept aside
    F = h.hair_bone('h_f', 0, 62, (0, -0.4, 1), 0.16, stiff=0.7, limit=0.2)
    fr = dict(thick=0.32, base=0.80, belly=0.55, sink=0.12, bone=F, point=1.6)
    for x, y, w, tn in ((-.70, .02, .44, .92), (.70, .00, .44, .92), (-.40, -.02, .44, .98), (.42, -.04, .44, .98), (-.12, .02, .40, 1.04), (.16, -.02, .40, 1.02)):
        lf((x * .55, 1.02, .66), (x * 1.12, y, 1.16 - .28 * abs(x)), w, tone=tn, puff=0.20, **fr)
    lf((.10, 1.05, .70), (.96, -.10, 1.00), .30, via=(.72, .74, 1.10), tone=1.10, col=rose, **{**fr, 'point': 1.1})
    # two crescent pins: they stand like small horns
    hd = h.W(1, ('Head', 1.0))
    for sg in (-1, 1):
        c, nn = h.on_skull(sg * 62, 48, 1.16)
        a = np.linspace(0.45, np.pi * 1.45, 11)
        u1, u2 = unit(V(sg * 0.25, 0.1, 1.0)), V(0, 1.0, 0)
        P = c + nn * 0.010 + 0.046 * (np.sin(a)[:, None] * -u1 + np.cos(a)[:, None] * u2)
        w = 0.022 * np.sin(np.linspace(0.05, np.pi - 0.05, 11)) + 0.002
        for i in range(10):
            h.ribbon(P[i:i + 2], np.tile(nn, (2, 1)), float(w[i] + w[i + 1]) * 0.75, 0.010, 0xe6c36a, np.repeat(hd, 2, 0), cls=METAL)
    return h


HEROES = {'ember': ember, 'gale': gale, 'boulder': boulder, 'tide': tide, 'volt': volt, 'umbra': umbra}


def main():
    want = [a for a in sys.argv[1:]] or [*HEROES, 'anims']
    for name in want:
        if name == 'anims':
            save_anims(Model('Sakurada_Fumiriya.vrm'), OUT / 'anims.glb')
            continue
        h = HEROES[name]()
        h.finish_face()
        s = h.s
        extras = {'hero': name, 'pelvis': [round(float(v), 4) for v in h.pos('pelvis')], 'leg': [round(s['hip_y'] - s['knee_y'], 4), round(s['knee_y'] - s['ankle_y'], 4)],
                  'arm': [s['upper'], s['lower']], 'ankle': s['ankle_y'], 'radius': s.get('leg_r', 0.075)}
        write_hero(OUT / f'{name}.glb', h, h.faces, extras)


if __name__ == '__main__':
    main()
