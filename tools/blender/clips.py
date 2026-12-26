"""Clip library: parameter tracks, smoothing, secondary motion and baking to actions."""
import math
import bpy
from rig import ORDER, Solver, locals_of

FPS = 30

# The hockey ready stance every clip starts from.
STANCE = dict(
    px=0.0, py=-0.150, pz=-0.10, pitch=30, yaw=0, roll=0,
    sPitch=24, sYaw=-12, sRoll=4, hPitch=8, hYaw=0, hRoll=0,
    hemF=0, hemB=0, hemS=0,
    footLX=0.20, footLY=0.0, footLZ=-0.02, footLOut=9, footLEdge=0, footLPitch=0, kneeL=0.10,
    footRX=-0.20, footRY=0.0, footRZ=-0.02, footROut=9, footREdge=0, footRPitch=0, kneeR=0.10,
    faceL=0, faceR=0,
    bx=0.28, by=0.0, bz=0.75, az=50, el=54, bladeRoll=0,
    holdL=1, holdR=1, atL=0.76, atR=1.10,
    handLX=0.30, handLY=-0.30, handLZ=0.25, handLP=0, handLR=0, elbowL=0.0, fistL=1,
    handRX=0.30, handRY=-0.30, handRZ=0.25, handRP=0, handRR=0, elbowR=0.0, fistR=1,
)


def hermite(keys, t, period=None):
    """Smooth interpolation through (time, value) keys without overshoot; cyclic when a period is given."""
    if len(keys) == 1:
        return keys[0][1]
    if period:
        t %= period
        ks = [(keys[-2][0] - period, keys[-2][1]) if keys[-1][0] >= period - 1e-6 else (keys[-1][0] - period, keys[-1][1])] + list(keys)
        if keys[-1][0] < period - 1e-6:
            ks.append((keys[0][0] + period, keys[0][1]))
            ks.append((keys[1][0] + period, keys[1][1]))
        else:
            ks.append((keys[1][0] + period, keys[1][1]))
        if keys[0][0] > 1e-6:
            ks.insert(0, (keys[-2][0] - period, keys[-2][1]))
    else:
        ks = list(keys)
    if t <= ks[0][0]:
        return ks[0][1]
    for i in range(len(ks) - 1):
        (t0, a), (t1, b) = ks[i], ks[i + 1]
        if t0 <= t <= t1:
            def slope(j):
                if j <= 0 or j >= len(ks) - 1:
                    return 0.0
                d0 = (ks[j][1] - ks[j - 1][1]) / max(1e-6, ks[j][0] - ks[j - 1][0])
                d1 = (ks[j + 1][1] - ks[j][1]) / max(1e-6, ks[j + 1][0] - ks[j][0])
                if d0 * d1 <= 0:
                    return 0.0
                return 2 * d0 * d1 / (d0 + d1) if abs(d0 + d1) > 1e-9 else 0.0
            h = t1 - t0
            u = (t - t0) / h if h > 1e-9 else 1
            m0, m1 = slope(i) * h, slope(i + 1) * h
            return ((2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * b + (u ** 3 - u * u) * m1)
    return ks[-1][1]


class Clip:
    def __init__(self, name, length, loop=False, base=None, **pose):
        self.name, self.length, self.loop = name, length, loop
        self.base = {**STANCE, **(base or {}), **pose}
        self.tracks = {}
        self.fn = []

    def key(self, t, **values):
        for k, v in values.items():
            assert k in STANCE, k
            self.tracks.setdefault(k, []).append((t, v))
        return self

    def add(self, fn):
        """fn(t, u, pose) may modify the pose; u is the phase 0..1."""
        self.fn.append(fn)
        return self

    def at(self, t):
        p = dict(self.base)
        for k, keys in self.tracks.items():
            keys = sorted(keys)
            if not self.loop and keys[0][0] > 0:
                keys = [(0, self.base[k])] + keys
            p[k] = hermite(keys, t, self.length if self.loop and len(keys) > 1 else None)
        u = t / self.length
        for f in self.fn:
            f(t, u, p)
        return p


def follow(values, loop, stiffness, damping, dt=1 / FPS):
    """Damped spring chasing a signal: gives cloth and head their overlap."""
    x, v = values[0], 0.0
    out = []
    for rep in range(4 if loop else 1):
        out = []
        for target in values[:-1] if loop else values:
            for _ in range(4):
                a = (target - x) * stiffness - v * damping
                v += a * dt / 4
                x += v * dt / 4
            out.append(x)
    return out + [out[0]] if loop else out


def secondary(frames, loop):
    """Jersey hem swings behind the hips."""
    n = len(frames)
    dt = 1 / FPS

    def accel(sig):
        s = [f[sig[0]] * sig[1] for f in frames]
        out = []
        for i in range(n):
            a = s[(i - 1) % (n - 1)] if loop else s[max(0, i - 1)]
            b = s[(i + 1) % (n - 1)] if loop else s[min(n - 1, i + 1)]
            out.append((b - a) / (2 * dt))
        return out
    sway = [max(-14, min(14, -9 * v)) for v in accel(('px', 1))]
    turn = [max(-10, min(10, -0.05 * v)) for v in accel(('yaw', 1))]
    bob = [max(-9, min(16, -14 * v)) for v in accel(('py', 1))]
    s = follow([a + b for a, b in zip(sway, turn)], loop, 160, 13)
    b = follow(bob, loop, 150, 12)
    for i, f in enumerate(frames):
        f['hemS'] += s[i]
        lift = max(0.0, f['pitch'] - 12)
        f['hemB'] += b[i] - 0.45 * lift  # gravity: the back hem hangs while the hips tilt
        f['hemF'] += -b[i] * 0.4 - 0.10 * lift


def bake(clip, arm_ob, solver):
    n = max(2, round(clip.length * FPS))
    times = [clip.length * i / n for i in range(n + 1)]
    frames = [clip.at(t if not (clip.loop and i == n) else 0) for i, t in enumerate(times)]
    secondary(frames, clip.loop)
    solver.warn = {}
    action = bpy.data.actions.new(clip.name)
    action.use_fake_user = True
    arm_ob.animation_data_create()
    arm_ob.animation_data.action = action
    if hasattr(arm_ob.animation_data, 'action_slot') and not arm_ob.animation_data.action_slot:
        slot = action.slots.new(id_type='OBJECT', name=arm_ob.name)
        arm_ob.animation_data.action_slot = slot
    curves = {}

    def curve(path, i, group):
        c = action.fcurve_ensure_for_datablock(arm_ob, path, index=i, group_name=group)
        c.keyframe_points.add(n + 1)
        return c
    data = {b: ([], []) for b in ORDER}
    last = {}
    for f in frames:
        for b, (loc, q) in locals_of(*solver.solve(f)).items():
            if b in last and last[b].dot(q) < 0:
                q = -q
            last[b] = q
            data[b][0].append(loc)
            data[b][1].append(q)
    for b, (locs, quats) in data.items():
        moves = max(v.length for v in locs) > 1e-4
        for path, size, vals in (('location', 3, locs), ('rotation_quaternion', 4, quats)):
            if path == 'location' and not moves:
                continue
            for i in range(size):
                c = curve(f'pose.bones["{b}"].{path}', i, b)
                c.keyframe_points.foreach_set('co', [x for k, v in enumerate(vals) for x in (k, v[i])])
                c.keyframe_points.foreach_set('interpolation', [1] * (n + 1))
                c.update()
    over = ', '.join(f'{k} {v * 100:.1f}cm' for k, v in solver.warn.items())
    print(f'  {clip.name:14s} {clip.length:.2f}s {"loop" if clip.loop else "once"} {"out of reach: " + over if over else ""}')
    return action


def write_all(kind, arm_ob, wanted=None):
    bpy.context.scene.render.fps = FPS
    if kind == 'skater':
        from skater_clips import CLIPS
    else:
        from goalie_clips import CLIPS
    solver = Solver()
    for make in CLIPS:
        clip = make()
        if not wanted or clip.name in wanted:
            bake(clip, arm_ob, solver)
    arm_ob.animation_data.action = None
