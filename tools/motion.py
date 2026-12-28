#!/usr/bin/env python3
"""Draws test-results/motion.json as a strip of figures (side view, camera on the fight).  motion.py out.jpg [from] [to] [every] [who]"""
import json, sys
import numpy as np, cv2
d = json.load(open('test-results/motion.json')); J = d['joints']; F = d['frames']
out = sys.argv[1]; a = int(sys.argv[2]) if len(sys.argv) > 2 else 0; b = int(sys.argv[3]) if len(sys.argv) > 3 else len(F)
ev = int(sys.argv[4]) if len(sys.argv) > 4 else 2; view = sys.argv[5] if len(sys.argv) > 5 else 'side'
only = int(sys.argv[6]) if len(sys.argv) > 6 else -1
B = [('pelvis','spine_03',12),('spine_03','neck_01',11),('neck_01','Head',7),('spine_03','upperarm_l',7),('spine_03','upperarm_r',7),('upperarm_l','lowerarm_l',6),('lowerarm_l','hand_l',5),('upperarm_r','lowerarm_r',6),('lowerarm_r','hand_r',5),
     ('pelvis','thigh_l',8),('pelvis','thigh_r',8),('thigh_l','calf_l',8),('calf_l','foot_l',6),('foot_l','ball_l',5),('thigh_r','calf_r',8),('calf_r','foot_r',6),('foot_r','ball_r',5)]
ks = list(range(a, min(b, len(F)), ev)); C = 10; W, H = 180, 190; S = 78
im = np.full((H * ((len(ks) + C - 1) // C), W * C, 3), 245, np.uint8)
for n, k in enumerate(ks):
    X, Y = (n % C) * W, (n // C) * H; cell = im[Y:Y + H, X:X + W]
    f = F[k]; me = np.array(f['f'][max(0, only)]['p']).reshape(-1, 3); mid = me[0]
    cv2.line(cell, (0, H - 24), (W, H - 24), (190, 190, 190), 1)
    for w in ([1, 0] if only < 0 else [only]):
        p = np.array(f['f'][w]['p']).reshape(-1, 3)
        g = min(0, 0)
        def P(i):
            q = p[i]; h = (mid[2] - q[2]) if view == 'side' else (q[0] - mid[0])
            return (int((X * 0) + W / 2 + h * S), int(H - 24 - (q[1] - F[0]['f'][w]['p'][J.index('ball_l') * 3 + 1] + 0.05) * S))
        for x, y, t in B:
            i, j = J.index(x), J.index(y); r = x.endswith('_r') or y.endswith('_r')
            col = ((40, 60, 230) if r else (30, 30, 120)) if w == 0 else ((220, 150, 60) if r else (140, 90, 30))
            cv2.line(cell, P(i), P(j), col, max(1, t * S // 95), cv2.LINE_AA)
        cv2.circle(cell, P(J.index('Head')), 9, (30, 30, 120) if w == 0 else (140, 90, 30), -1, cv2.LINE_AA)
    cv2.putText(cell, f"{k} {f['state']}{' STOP' if f['f'][max(0, only)]['hs'] else ''}", (4, 13), cv2.FONT_HERSHEY_SIMPLEX, .38, (0, 0, 0), 1, cv2.LINE_AA)
    cv2.rectangle(cell, (0, 0), (W - 1, H - 1), (225, 225, 225), 1)
cv2.imwrite(out, im, [cv2.IMWRITE_JPEG_QUALITY, 88])
