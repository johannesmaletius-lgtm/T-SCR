"""Goalie: wider jersey plus pads, blocker and catching glove, all modelled here (no third-party parts)."""
import math
import bmesh
from mathutils import Vector
import rig
from body import ARMPIT, SLOT, loft, rounded, smoothstep


def bulk(bm):
    """Chest and arm protector under the jersey, wide goalie pants."""
    mark = bm.faces.layers.int['arm']
    for v in bm.verts:
        z = v.co.z
        if any(f[mark] for f in v.link_faces) and z < ARMPIT:
            m = smoothstep(1.03, 1.2, z)
        else:
            m = smoothstep(0.86, 0.95, z) * (1 - smoothstep(1.40, 1.50, z))
        wide = smoothstep(0.52, 0.60, z) * (1 - smoothstep(0.86, 0.95, z))
        v.co.x *= 1 + 0.13 * m + 0.07 * wide
        v.co.y = 0.04 + (v.co.y - 0.04) * (1 + 0.20 * m + 0.12 * wide)


def slab(bm, rows, slots, r=0.045):
    """Stack of rounded sections (z, centre x, centre y, width, thickness), one colour per segment."""
    i = 0
    while i < len(slots):
        j = i
        while j < len(slots) and slots[j] == slots[i]:
            j += 1
        loft(bm, [[(cx + u, cy + w, z) for u, w in rounded(wd, th, min(r, th * 0.48, wd * 0.48), 3)] for z, cx, cy, wd, th in rows[i:j + 1]], slots[i])
        i = j


def smooth_rows(rows, n=4):
    out = []
    for i in range(len(rows) - 1):
        p0, p1, p2, p3 = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    return out + [rows[-1]]


def leg_pad(s):
    bm = bmesh.new()
    rows = smooth_rows([
        (0.075, 0.176, -0.075, 0.235, 0.060), (0.100, 0.176, -0.078, 0.270, 0.095), (0.210, 0.174, -0.062, 0.285, 0.125), (0.400, 0.168, -0.050, 0.290, 0.135),
        (0.500, 0.165, -0.062, 0.295, 0.150), (0.590, 0.163, -0.066, 0.290, 0.140), (0.740, 0.162, -0.055, 0.275, 0.105), (0.810, 0.162, -0.048, 0.225, 0.050)])
    one = []
    for i in range(len(rows) - 1):
        z = (rows[i][0] + rows[i + 1][0]) / 2
        one.append('jersey' if 0.19 < z < 0.27 or 0.62 < z < 0.70 else 'trim')
    slab(bm, rows, one)
    # Outer roll and knee stack.
    for x in (0.045, 0.285):
        roll = [(z, 0.168 + (x - 0.165) * w, y, 0.040, 0.050) for z, y, w in ((0.10, -0.125, 0.9), (0.25, -0.128, 1), (0.45, -0.128, 1), (0.60, -0.138, 1), (0.76, -0.108, 0.93))]
        slab(bm, smooth_rows(roll, 3), ['trim'] * 12, 0.02)
    slab(bm, [(0.44, 0.035, 0.02, 0.055, 0.11), (0.57, 0.035, 0.02, 0.055, 0.11)], ['jersey'])
    finish(bm, s)
    return bm


def finish(bm, s):
    if s < 0:
        for v in bm.verts:
            v.co.x *= -1
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def blocker():
    """Board on the back of the right hand."""
    bm = bmesh.new()
    rows = smooth_rows([(0.735, 0.418, -0.005, 0.040, 0.190), (0.760, 0.424, -0.005, 0.044, 0.215), (0.920, 0.430, -0.005, 0.046, 0.220), (1.060, 0.426, -0.002, 0.044, 0.215), (1.095, 0.415, 0.0, 0.036, 0.190)], 3)
    slots = ['jersey' if 0.80 < (a[0] + b[0]) / 2 < 0.87 else 'trim' for a, b in zip(rows, rows[1:])]
    slab(bm, rows, slots, 0.02)
    slab(bm, [(0.86, 0.395, 0.0, 0.05, 0.12), (1.00, 0.392, 0.01, 0.05, 0.12)], ['gloves'], 0.02)
    finish(bm, -1)
    return bm


def catcher():
    """Trapper on the left hand: thick rim, dark pocket, cuff."""
    bm = bmesh.new()
    c = Vector((0.318, -0.045, 0.855))
    n = 18

    def ring(rx, x):
        out = []
        for i in range(n):
            a = math.tau * i / n
            k = 1 + 0.10 * math.cos(a - 0.9)
            out.append((c.x + x, c.y + math.cos(a) * 0.125 * rx * k, c.z + math.sin(a) * 0.155 * rx * k - 0.01))
        return out
    loft(bm, [ring(0.45, 0.085), ring(0.82, 0.068), ring(1.0, 0.025), ring(1.05, -0.015)], 'gloves')
    loft(bm, [ring(1.05, -0.015), ring(1.04, -0.038), ring(0.88, -0.042), ring(0.84, -0.020)], 'trim', closed=False)
    loft(bm, [ring(0.84, -0.020), ring(0.62, 0.030), ring(0.30, 0.046)], 'cage')
    slab(bm, [(0.965, 0.322, 0.0, 0.165, 0.185), (0.985, 0.322, 0.0, 0.180, 0.200), (1.055, 0.318, 0.01, 0.185, 0.205), (1.070, 0.318, 0.012, 0.165, 0.185)], ['trim', 'jersey', 'trim'], 0.05)
    finish(bm, 1)
    return bm


def build(arm_ob, mats, to_object):
    out = []
    for bm, name, bone in ((leg_pad(1), 'padL', 'shinL'), (leg_pad(-1), 'padR', 'shinR'), (blocker(), 'blocker', 'handR'), (catcher(), 'catcher', 'handL')):
        ob = to_object(bm, name, mats)
        rig.skin(ob, arm_ob, None, rigid=bone)
        out.append(ob)
    return out
