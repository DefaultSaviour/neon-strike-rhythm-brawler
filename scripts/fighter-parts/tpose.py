"""Build a fighter from a whole flat neon drawing (sheet-new.png, made by neon.py, and sheet-mask.png: where he is in it).
Every piece is cut out of that one drawing at its own size, never stretched: each limb gets a round end at its joints, and
the neon outline is carried round every cut edge.

A joints.py using it has SPEC and `globals().update(tpose.joints(SPEC))`. All points are the drawing's own pixels.
  piece: poly (the area it is taken from), a and b (its two joints), ra and rb (its round ends' radii; None keeps the
  drawing's own end), mirror (turned to face right), open (where a cut edge gets no outline: a neck), inked (where a cut
  edge gets a dark ink line, not the neon outline: the leg openings of trunks), start and fill (the
  limb is hidden up to `start`, and carried on to `a` in this colour), under (other areas laid behind it, moved)

Usage (from the project root):
  python scripts/fighter-parts/tpose.py <hero>     then cut_parts.py <hero>
"""
import importlib.util
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
K = 3
BG, CYAN = np.array((12, 10, 22), float), np.array((26, 222, 234), float)
PAD = 24
LIMBS = ('UpperArm', 'Forearm', 'Thigh', 'Shin')


def layout(spec):
    """Each piece's box in the drawing and where that box goes in spread.jpg (side by side)."""
    at, x = {}, 0
    for name, p in spec['pieces'].items():
        if p.get('of'):
            # (part of another piece, drawn over: it shares that piece's joints)
            p.update({k: spec['pieces'][p['of']][k] for k in ('a', 'b')})
        pts = list(p['poly']) + [(q[0] + dx, q[1] + dy) for poly, dx, dy in p.get('under', ()) for q in poly]
        for j, r in ((p['a'], p.get('ra')), (p['b'], p.get('rb'))):
            if r:
                pts += [(j[0] - r, j[1] - r), (j[0] + r, j[1] + r)]
        x0, y0 = min(q[0] for q in pts) - PAD, min(q[1] for q in pts) - PAD
        x1, y1 = max(q[0] for q in pts) + PAD, max(q[1] for q in pts) + PAD
        at[name] = (x0, y0, x1, y1, x)
        x += x1 - x0
    return at, (x, max(b[3] - b[1] for b in at.values()))


def joints(spec):
    """Everything cut_parts.py wants from a joints.py."""
    at, size = layout(spec)

    def move(name, p):
        x0, y0, x1, y1, x = at[name]
        dx = x1 - p[0] if spec['pieces'][name].get('mirror') else p[0] - x0
        return ((x + dx) * K, (p[1] - y0) * K)

    J, P, TOP = {}, {}, {}
    for name, p in spec['pieces'].items():
        x0, y0, x1, y1, x = at[name]
        a, b = (x + 1) * K, (x + x1 - x0 - 1) * K
        c, d = K, (y1 - y0 - 1) * K
        outline = [(a, c), (b, c), (b, d), (a, d)]
        if name in LIMBS:
            for side, file in (('near', 'spread.jpg'), ('far', 'pieces-far.jpg')):
                P[side + name] = (None, None, outline, {'src': {'file': file, 'scale': 1, 'a': move(name, p['a']), 'b': move(name, p['b'])}, 'rigid': True, 'flood': 85})
        elif name.startswith('top') or name in ('wing', 'tail', 'plate'):
            # (his top form's head or body, from top-new.png: the same drawing, all but that)
            src = {'file': 'spread.jpg', 'scale': 1, 'a': move(name, p['a']), 'b': move(name, p['b'])}
            if name == 'topTorso':
                src.update(neck=move(name, spec.get('top_neck', spec['neck'])), shoulders=dict(zip(('nearShoulder', 'farShoulder'), (move(name, q) for q in spec.get('top_shoulders', spec['shoulders'])))))
            if name == 'topTorso' and 'top_hips' in spec:
                src['hips'] = dict(zip(('nearHip', 'farHip'), (move(name, q) for q in spec['top_hips'])))
            TOP[name] = (outline, {'flood': 85, 'src': src, **({'rigid': True} if name in ('wing', 'tail') else {})})
        else:
            J[name + 'A'], J[name + 'B'] = move(name, p['a']), move(name, p['b'])
            P[name] = (name + 'A', name + 'B', outline, {'flood': 85})
    near, far = (move('torso', q) for q in spec['shoulders'])
    J.update(nearShoulder=near, farShoulder=far)
    more = {'HEAD_POINTS': {k: move('head', q) for k, q in spec['head_points'].items()}} if 'head_points' in spec else {}
    # (all in the drawing's own pixels, like the rest of the spec: see cut_parts.py)
    if 'joins' in spec:
        more['JOINS'] = {limb: r * K for limb, r in spec['joins'].items()}
    for name in ('top_shoulder_over', 'shoulder_ring', 'thigh_over'):
        if spec.get(name):
            more[name.upper()] = spec[name] * K
    if 'bag' in spec:
        more['BAG'] = (move('torso', spec['bag'][:2]), spec['bag'][2] * K)
    if spec.get('top_head_over'):
        more['TOP_HEAD_OVER'] = True
    if TOP:
        more.update(TOP=TOP, TOP_SAME_FLAGS=True)
    return dict(**more, BG=(12, 10, 22), NO_SHOULDER_CAP=True, FOREARM_UNDER=True, CAPSULE_LEGS=True, LEGS_UNDER=True, STAND=True, HEAD_UNDER=True, SOLID_MASK=True,
                J=J, PARTS=P, SHOULDERS={'nearShoulder': near, 'farShoulder': far}, NECK=move('torso', spec['neck']))


def build(hero):
    folder = os.path.join(HERE, hero)
    s = importlib.util.spec_from_file_location('joints', os.path.join(folder, 'joints.py'))
    mod = importlib.util.module_from_spec(s)
    s.loader.exec_module(mod)
    spec = mod.SPEC
    raw = cv2.imread(os.path.join(folder, 'sheet-new.png'))
    top = any(n.startswith('top') for n in spec['pieces'])
    if spec.get('dots'):
        m = np.zeros(raw.shape[:2], np.uint8)
        for x, y in spec['dots']:
            cv2.circle(m, (round(x), round(y)), spec.get('dot_r', 13), 255, -1)
        raw = cv2.inpaint(raw, m, 5, cv2.INPAINT_TELEA)
    big = lambda im: cv2.resize(im, None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC)
    art = big(raw)[..., ::-1].astype(float)
    figure = cv2.GaussianBlur(big(cv2.imread(os.path.join(folder, 'sheet-mask.png'), 0)), (0, 0), 2) > 127
    H, W = figure.shape
    sheets = {'sheet': (art, figure)}
    if top:
        sheets['top'] = (big(cv2.imread(os.path.join(folder, 'top-new.png')))[..., ::-1].astype(float), cv2.GaussianBlur(big(cv2.imread(os.path.join(folder, 'top-mask.png'), 0)), (0, 0), 2) > 127)
        # (the sheet can be wider, with loose pieces beside the drawing)
        more = W - sheets['top'][1].shape[1]
        if more > 0:
            t, f = sheets['top']
            sheets['top'] = (np.pad(t, ((0, 0), (0, more), (0, 0))), np.pad(f, ((0, 0), (0, more))))
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32) / K
    line = spec.get('line', 6)
    area = lambda poly: cv2.fillPoly(np.zeros((H, W), np.uint8), [np.round(np.array(poly, float) * K).astype(np.int32)], 1) > 0
    at, (tw, th) = layout(spec)
    near = np.zeros((th * K, tw * K, 3)) + BG
    far, solid = near.copy(), np.zeros((th * K, tw * K), np.uint8)

    def cut(p, art, figure):
        shape = figure & area(p['poly'])
        rgb = art.copy()
        a, b = np.array(p['a'], float), np.array(p['b'], float)
        u = (b - a) / np.hypot(*(b - a))
        along = (xs - a[0]) * u[0] + (ys - a[1]) * u[1]
        off = np.abs((xs - a[0]) * -u[1] + (ys - a[1]) * u[0])
        far_end = np.hypot(*(b - a))
        disc = lambda c, r: (xs - c[0]) ** 2 + (ys - c[1]) ** 2 < r * r
        if p.get('start'):
            t = (p['start'][0] - a[0]) * u[0] + (p['start'][1] - a[1]) * u[1]
            rgb[along < t] = p['fill']
            shape = (shape & (along >= t)) | ((along >= 0) & (along <= t + 1) & (off < p['ra'])) | disc(a, p['ra'])
        elif p.get('ra'):
            ball = disc(a, p['ra'])
            rgb[ball & ~figure] = p.get('fill', np.median(art[ball & figure & (off < p['ra'] * 0.6)], axis=0))
            shape = (shape & (along >= 0)) | ball
        if p.get('rb'):
            ball = disc(b, p['rb'])
            rgb[ball & ~figure] = p.get('fill', np.median(art[ball & figure], axis=0))
            shape = (shape & (along <= far_end)) | ball
        # (no spikes where a round end meets the limb's own edge)
        ring = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (p.get('smooth', spec.get('smooth', 9)) * K | 1,) * 2)
        shape = cv2.morphologyEx(shape.astype(np.uint8), cv2.MORPH_OPEN, ring)
        shape = cv2.GaussianBlur(shape.astype(np.float32), (0, 0), K * spec.get('soft', 1.2)) > 0.5
        # Only the one piece: no scraps of its neighbours
        n = cv2.connectedComponentsWithStats(shape.astype(np.uint8))
        shape = n[1] == 1 + int(np.argmax(n[2][1:, 4]))
        # The outline round every edge (the old one, where a cut left it inside the limb, is painted over by the ball)
        deep = cv2.distanceTransform(shape.astype(np.uint8), cv2.DIST_L2, 5)
        band = np.clip((line * K - deep) / 2 + 0.5, 0, 1) * shape
        for poly in p.get('open', ()):
            band[area(poly)] = 0
        for poly in p.get('inked', ()):
            here = area(poly)
            ink = np.clip((3.2 * K - deep) / 2 + 0.5, 0, 1) * shape * here
            rgb = rgb * (1 - ink[..., None]) + BG * ink[..., None]
            band[here] = 0
        rgb = rgb * (1 - band[..., None]) + CYAN * band[..., None]
        halo = cv2.GaussianBlur((band > 0.5).astype(np.float32), (0, 0), 4 * K / 1.5)[..., None] * 0.42
        return np.where(shape[..., None], rgb, BG + (CYAN - BG) * halo), shape

    for name, p in spec['pieces'].items():
        x0, y0, x1, y1, x = at[name]
        on_sheet = sheets['top' if name.startswith('top') else 'sheet']
        rgb, shape = cut(spec['pieces'][p['of']] if p.get('of') else p, *on_sheet)
        if p.get('of'):
            shape &= area(p['poly'])
            rgb = np.where(shape[..., None], rgb, BG)
        base, whole = np.zeros((H, W, 3)) + BG, np.zeros((H, W), bool)
        for poly, dx, dy in p.get('under', ()):
            r2, s2 = cut({'poly': poly, 'a': p['a'], 'b': p['b'], 'open': p.get('under_open', ())}, *on_sheet)
            M = np.float32([[1, 0, dx * K], [0, 1, dy * K]])
            # (they may lie left of the drawing's own edge: work on a wider sheet)
            base, whole = (r2, s2), M
        w, h = (x1 - x0) * K, (y1 - y0) * K
        place = lambda im, dx=0, dy=0, fill=0: cv2.warpAffine(im, np.float32([[1, 0, (dx - x0) * K], [0, 1, (dy - y0) * K]]), (w, h), flags=cv2.INTER_NEAREST, borderValue=fill)
        ground = tuple(BG)
        cell, on = place(rgb, fill=ground), place(shape.astype(np.uint8)) > 0
        if p.get('under'):
            (r2, s2), M = base, whole
            dx, dy = M[0, 2] / K, M[1, 2] / K
            c2, o2 = place(r2, dx, dy, ground), place(s2.astype(np.uint8), dx, dy) > 0
            cell = np.where(on[..., None], cell, np.where(o2[..., None], c2, np.maximum(cell, c2)))
            on |= o2
        if p.get('mirror'):
            cell, on = cell[:, ::-1], on[:, ::-1]
        near[:h, x * K:x * K + w] = cell
        solid[:h, x * K:x * K + w] = on * 255
        if name in LIMBS:
            # The far side: everything dimmer
            far[:h, x * K:x * K + w] = np.where(on[..., None], cell * spec.get('dim', 0.58), BG + (cell - BG) * spec.get('dim', 0.58))
    save = lambda n, im: cv2.imwrite(os.path.join(folder, n), np.clip(im, 0, 255).astype(np.uint8)[..., ::-1] if im.ndim == 3 else im, [cv2.IMWRITE_JPEG_QUALITY, 96] if n.endswith('jpg') else [])
    save('spread.jpg', near)
    save('pieces-far.jpg', far)
    save('solid.png', solid)


if __name__ == '__main__':
    for h in sys.argv[1:]:
        build(h)
