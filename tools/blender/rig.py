"""Skeleton, skin weights and pose solver.

Poses are authored in game space (x = skater's left, y = up, z = forward) and solved with IK:
feet stay where they are put on the ice and both hands stay on the stick.
"""
import math
import bpy
from mathutils import Matrix, Quaternion, Vector
from body import ANKLE, ARMPIT, CUFF, ELBOW, GRIP, HIP, KNEE, SHOULDER, SLOT, WRIST, arm_height, shaft_point, smoothstep

V = Vector


def flip(v, side):
    return V((v.x * side, v.y, v.z))


PELVIS = V((0, 0.035, 0.93))
SPINE = V((0, 0.045, 1.05))
CHEST = V((0, 0.05, 1.22))
NECK = V((0, 0.045, 1.49))
HEAD = V((0, 0.03, 1.585))
CLAV = V((0.045, 0.045, 1.44))
KNUCKLE = V((0.374, -0.020, 0.876))
FINGER = V((0.356, -0.022, 0.822))
THUMB = V((0.285, -0.050, 0.915))

# name: (head, tail, parent)
BONES = {
    'root': (V((0, 0, 0)), V((0, -0.2, 0)), None),
    'hips': (PELVIS, SPINE, 'root'),
    'spine': (SPINE, CHEST, 'hips'),
    'chest': (CHEST, NECK, 'spine'),
    'neck': (NECK, HEAD, 'chest'),
    'head': (HEAD, V((0, 0.03, 1.85)), 'neck'),
    'hemF': (V((0, -0.10, 1.10)), V((0, -0.12, 0.90)), 'spine'),
    'hemB': (V((0, 0.17, 1.10)), V((0, 0.19, 0.90)), 'spine'),
    'stick': (V((0.28, -0.75, 0)), V((0.28, -0.75, 0.2)), 'root'),
}
for s, n in ((1, 'L'), (-1, 'R')):
    f = lambda v, s=s: flip(v, s)
    BONES.update({
        f'clavicle{n}': (f(CLAV), f(SHOULDER), 'chest'),
        f'upperArm{n}': (f(SHOULDER), f(ELBOW), f'clavicle{n}'),
        f'foreArm{n}': (f(ELBOW), f(WRIST), f'upperArm{n}'),
        f'foreTwist{n}': (f(ELBOW.lerp(WRIST, 0.5)), f(WRIST), f'foreArm{n}'),
        f'hand{n}': (f(WRIST), f(GRIP), f'foreArm{n}'),
        f'fingersA{n}': (f(KNUCKLE), f(FINGER), f'hand{n}'),
        f'fingersB{n}': (f(FINGER), f(V((0.325, -0.022, 0.765))), f'fingersA{n}'),
        f'thumb{n}': (f(THUMB), f(V((0.268, -0.048, 0.820))), f'hand{n}'),
        f'thigh{n}': (f(HIP), f(KNEE), 'hips'),
        f'shin{n}': (f(KNEE), f(ANKLE), f'thigh{n}'),
        f'foot{n}': (f(ANKLE), f(V((0.174, -0.06, 0.05))), f'shin{n}'),
        f'grip{n}': (f(GRIP), f(GRIP + V((0, -0.08, 0))), 'stick'),
    })
ORDER = list(BONES)  # parents come first
NO_DEFORM = {'root', 'gripL', 'gripR'}


def build_armature(name):
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for n, (head, tail, parent) in BONES.items():
        b = arm.edit_bones.new(n)
        b.head, b.tail = head, tail
        b.parent = arm.edit_bones[parent] if parent else None
        b.use_deform = n not in NO_DEFORM
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


# ---------------------------------------------------------------- weights

def torso_weights(c):
    """Bones for jersey and shorts, by height, with hips bending into the thighs."""
    w = {}
    side = 'L' if c.x > 0 else 'R'
    ax = abs(c.x)
    up = smoothstep(0.98, 1.12, c.z)
    mid = smoothstep(1.14, 1.32, c.z)
    neck = smoothstep(1.485, 1.545, c.z) * (1 - smoothstep(0.07, 0.12, math.hypot(c.x, c.y - 0.03)))
    w['hips'] = 1 - up
    w['spine'] = up * (1 - mid)
    w['chest'] = up * mid * (1 - neck)
    w['neck'] = up * mid * neck
    # Shoulder: chest, collarbone, then upper arm.
    if c.z > 1.12:
        reach = smoothstep(0.155, 0.275, ax) * smoothstep(1.2, ARMPIT + 0.03, c.z)
        clav = smoothstep(0.06, 0.16, ax) * smoothstep(1.33, 1.44, c.z) * (1 - reach)
        keep = 1 - reach - clav * 0.7
        w = {k: v * keep for k, v in w.items()}
        w['upperArm' + side] = reach
        w['clavicle' + side] = clav * 0.7
    # Loose jersey hem.
    hem = (1 - smoothstep(0.88, 1.10, c.z)) * 0.8
    if c.z > 0.893 and hem > 0:
        front = 1 - smoothstep(-0.07, 0.13, c.y)
        w = {k: v * (1 - hem) for k, v in w.items()}
        w['hemF'] = hem * front
        w['hemB'] = hem * (1 - front)
    return w


def leg_weights(c, shorts):
    side = 'L' if c.x > 0 else 'R'
    other = 'R' if c.x > 0 else 'L'
    # Hip crease: higher at the front, where the leg folds.
    top = 0.93 + 0.02 * smoothstep(0.1, -0.1, c.y)
    thigh = 1 - smoothstep(0.735, top, c.z)
    share = 0.5 * (1 - smoothstep(0.0, 0.05, abs(c.x))) * smoothstep(0.70, 0.78, c.z)
    shin = 0 if shorts else 1 - smoothstep(KNEE.z - 0.065, KNEE.z + 0.05, c.z)
    foot = 0 if shorts else 1 - smoothstep(0.135, 0.20, c.z)
    w = {'hips': 1 - thigh}
    w['thigh' + side] = thigh * (1 - share) * (1 - shin)
    w['thigh' + other] = thigh * share
    w['shin' + side] = thigh * shin * (1 - foot)
    w['foot' + side] = thigh * shin * foot
    return w


def arm_weights(c):
    side = 'L' if c.x > 0 else 'R'
    p = V((abs(c.x), c.y, c.z))
    h = arm_height(p)
    if h > ELBOW.z:
        h = c.z
    fore = 1 - smoothstep(ELBOW.z - 0.035, ELBOW.z + 0.050, h)
    twist = 1 - smoothstep(1.03, 1.13, h)
    hand = 1 - smoothstep(CUFF - 0.012, CUFF + 0.016, h)
    w = {'upperArm' + side: 1 - fore, 'foreArm' + side: fore * (1 - twist), 'foreTwist' + side: fore * twist * (1 - hand)}
    is_thumb = p.x < (0.2985 if p.z > 0.862 else 0.2885) and p.z < 0.94 and p.y < 0.0
    if hand > 0.99 and is_thumb:
        t = 1 - smoothstep(0.87, 0.93, p.z)
        w['thumb' + side] = t
        w['hand' + side] = 1 - t
        return w
    a = hand * (1 - smoothstep(0.858, 0.898, p.z))
    b = a * (1 - smoothstep(0.790, 0.845, p.z))
    w['hand' + side] = hand - a
    w['fingersA' + side] = a - b
    w['fingersB' + side] = b
    return w


def skin(ob, arm_ob, bm_arm_flags, rigid=None):
    """Writes vertex groups. `rigid` binds a whole object to one bone."""
    me = ob.data
    n = len(me.vertices)
    weights = []
    for v in me.vertices:
        if rigid:
            weights.append({rigid(v.co) if callable(rigid) else rigid: 1.0})
        elif bm_arm_flags[v.index] == 'arm':
            weights.append(arm_weights(v.co))
        elif bm_arm_flags[v.index] == 'leg':
            weights.append(leg_weights(v.co, False))
        elif bm_arm_flags[v.index] == 'shorts':
            weights.append(leg_weights(v.co, True))
        elif bm_arm_flags[v.index] == 'boot':
            weights.append({'foot' + ('L' if v.co.x > 0 else 'R'): 1.0})
        else:
            weights.append(torso_weights(v.co))
    if not rigid:
        near = [[] for _ in range(n)]
        for e in me.edges:
            a, b = e.vertices
            near[a].append(b)
            near[b].append(a)
        # Relax only cloth; gloves and boots stay stiff.
        soft = [bm_arm_flags[i] in ('torso', 'leg') or (bm_arm_flags[i] == 'arm' and me.vertices[i].co.z > 1.1) for i in range(n)]
        for _ in range(7):
            out = []
            for i in range(n):
                if not soft[i] or not near[i]:
                    out.append(weights[i])
                    continue
                mix = {k: 0.45 * w for k, w in weights[i].items()}
                for j in near[i]:
                    for k, w in weights[j].items():
                        mix[k] = mix.get(k, 0) + 0.55 * w / len(near[i])
                out.append(mix)
            weights = out
    groups = {b: ob.vertex_groups.new(name=b) for b in ORDER if b not in NO_DEFORM}
    for i, w in enumerate(weights):
        best = sorted(((x, k) for k, x in w.items() if x > 0.01), reverse=True)[:4]
        total = sum(x for x, _ in best)
        for x, k in best:
            groups[k].add([i], x / total, 'REPLACE')
    ob.parent = arm_ob
    ob.modifiers.new('Armature', 'ARMATURE').object = arm_ob


# ---------------------------------------------------------------- pose solver

def g2b(p):
    """Game space to Blender space."""
    return V((p[0], -p[2], p[1]))


def rot(x=0.0, y=0.0, z=0.0):
    """Degrees in game terms: x pitches forward, y turns to the skater's left, z leans to the left."""
    # Blender: forward is -Y, left is +X, up is +Z.
    pitch = Quaternion((1, 0, 0), math.radians(x))  # +X axis: up (+Z) tips towards -Y
    yaw = Quaternion((0, 0, 1), math.radians(y))
    lean = Quaternion((0, 1, 0), math.radians(z))  # +Y axis: up tips towards +X
    return yaw @ lean @ pitch


def frame(x_axis, y_hint):
    """Rotation whose X is x_axis and whose Y is as close as possible to y_hint."""
    x = x_axis.normalized()
    z = x.cross(y_hint).normalized()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_quaternion()


def bend(a, c, l1, l2, hint):
    """Middle joint of a two-bone chain. Returns joint, reachable end, overshoot in metres."""
    d = c - a
    dist = d.length
    limit = (l1 + l2) * 0.995
    over = max(0.0, dist - limit)
    if over:
        c = a + d * (limit / dist)
        d = c - a
        dist = limit
    dist = max(dist, abs(l1 - l2) + 0.02)
    n = d.normalized()
    x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(0.0, l1 * l1 - x * x))
    p = hint - n * hint.dot(n)
    p = p.normalized() if p.length > 1e-5 else n.orthogonal().normalized()
    return a + n * x + p * h, c, over


REST = {n: (h, t) for n, (h, t, _) in BONES.items()}
UPPER, FORE = (ELBOW - SHOULDER).length, (WRIST - ELBOW).length
THIGH, SHIN = (KNEE - HIP).length, (ANKLE - KNEE).length
SOLE = V((ANKLE.x, ANKLE.y - 0.055, 0))  # the point of the blade that is placed on the ice


class Solver:
    """Turns one frame of authored parameters into world rotations and positions for every bone."""

    def __init__(self):
        self.warn = {}

    def solve(self, p):
        Q, P = {}, {}
        Q['root'], P['root'] = Quaternion(), V((0, 0, 0))

        def chain(name, parent, q):
            Q[name] = q
            P[name] = P[parent] + Q[parent] @ (REST[name][0] - REST[parent][0])

        Q['hips'] = rot(p['pitch'], p['yaw'], p['roll'])
        P['hips'] = PELVIS + g2b((p['px'], p['py'], p['pz']))
        chain('spine', 'hips', Q['hips'] @ rot(p['sPitch'] * 0.5, p['sYaw'] * 0.45, p['sRoll'] * 0.5))
        chain('chest', 'spine', Q['spine'] @ rot(p['sPitch'] * 0.5, p['sYaw'] * 0.55, p['sRoll'] * 0.5))
        look = rot(p['hPitch'], p['hYaw'], p['hRoll'])
        chain('neck', 'chest', Q['chest'].slerp(look, 0.45))
        chain('head', 'neck', look)
        for h, k in (('hemF', 'hemF'), ('hemB', 'hemB')):
            chain(h, 'spine', Q['hips'].slerp(Q['spine'], 0.35) @ rot(p[k], 0, p['hemS']))

        for s, n in ((1, 'L'), (-1, 'R')):
            self.leg(p, Q, P, s, n)
        self.stick(p, Q, P)
        # Top hand first: if it cannot reach, the stick is drawn in; the low hand then slides up the shaft.
        at_low = p['atL']
        for _ in range(3):
            over = self.arm(p, Q, P, -1, 'R')
            if not over.length > 0.001 or p['holdR'] < 0.5:
                break
            P['stick'] = P['stick'] + over
        p = dict(p)
        for _ in range(40):
            over = self.arm(p, Q, P, 1, 'L')
            if over.length <= 0.001 or p['holdL'] < 0.5 or p['atL'] > p['atR'] - 0.17:
                break
            p['atL'] += 0.01
        self.note('low hand slid', p['atL'] - at_low - 0.05)
        self.note('armL', over.length if p['holdL'] >= 0.5 else 0)
        return Q, P

    def leg(self, p, Q, P, s, n):
        foot_q = rot(0, p[f'foot{n}Out'] * s, 0) @ rot(0, 0, p[f'foot{n}Edge'] * -s) @ rot(p[f'foot{n}Pitch'], 0, 0)
        sole = g2b((p[f'foot{n}X'], p[f'foot{n}Y'], p[f'foot{n}Z']))
        ankle = sole + foot_q @ (flip(ANKLE, s) - flip(SOLE, s))
        hip = P['hips'] + Q['hips'] @ (flip(HIP, s) - PELVIS)
        out = p[f'knee{n}']
        toe = foot_q @ V((0, -1, 0))
        fwd = Q['hips'] @ V((0, -1, 0))
        hint = (toe + fwd).normalized() + V((s, 0, 0)) * out + V((0, 0, 0.15))
        kneel = max(0.0, p[f'face{n}'] - 0.6) / 0.4  # butterfly: knees go down and together
        hint = hint.lerp(V((-s * 0.7, -0.45, -1.0)), min(1.0, kneel))
        knee, ankle, over = bend(hip, ankle, THIGH, SHIN, hint)
        self.note(f'leg{n}', over)
        # Bones roll so that the knee cap faces the bend.
        front = knee - (hip + ankle) * 0.5
        if front.length < 0.03:
            front = hint
        for bone, a, b, rest in ((f'thigh{n}', hip, knee, flip(KNEE - HIP, s)), (f'shin{n}', knee, ankle, flip(ANKLE - KNEE, s))):
            # Butterfly: the pads turn to face the shooter.
            facing = front.normalized().lerp(V((0, -1, 0)), p[f'face{n}']) if bone.startswith('shin') else front
            Q[bone] = frame(b - a, facing) @ frame(rest, V((0, -1, 0))).inverted()
            P[bone] = a.copy()
        Q[f'foot{n}'] = foot_q
        P[f'foot{n}'] = ankle

    def stick(self, p, Q, P):
        """Blade position, `az` (where the toe points: 0 = left, 90 = ahead), `el` (shaft elevation), `bladeRoll`."""
        blade = g2b((p['bx'], p['by'], p['bz']))
        az, el = math.radians(p['az']), math.radians(p['el'])
        up = g2b((-math.cos(az) * math.cos(el), math.sin(el), -math.sin(az) * math.cos(el)))
        lie = shaft_point(1.0) - shaft_point(0.0)
        # Lay the blade flat on the ice if possible: its toe follows the shaft's horizontal direction.
        flat = g2b((math.cos(az), 0, math.sin(az)))
        rest = frame(lie, V((0, 1, 0)))
        normal = V((0, 0, 1)).cross(flat).normalized()
        q = frame(up, normal) @ rest.inverted()
        Q['stick'] = Quaternion(up, math.radians(p['bladeRoll'])) @ q
        # Pivot is the blade when it is on the ice, so the puck contact stays put.
        P['stick'] = blade
        self.tilt = up

    def arm(self, p, Q, P, s, n):
        chest = Q['chest']
        base = P['chest'] + chest @ (flip(CLAV, s) - CHEST)
        rest_s = flip(SHOULDER - CLAV, s)
        hold = p[f'hold{n}']
        at = p[f'at{n}']
        on = P['stick'] + Q['stick'] @ shaft_point(at)
        shaft = (Q['stick'] @ (shaft_point(0) - shaft_point(1))).normalized()  # thumb points to the blade
        free = P['chest'] + chest @ g2b((p[f'hand{n}X'] * s, p[f'hand{n}Y'], p[f'hand{n}Z']))
        grip = free.lerp(on, hold)
        # The collarbone follows the hand a little.
        reach = grip - (base + chest @ rest_s)
        local = chest.inverted() @ reach
        shrug = Quaternion((0, 0, 1), -s * max(-0.35, min(0.45, (-local.y - 0.22) * 1.1)))
        lift = Quaternion((0, 1, 0), -s * max(-0.05, min(0.55, (local.z + 0.05) * 0.9)))
        clav = chest @ lift @ shrug
        shoulder = base + clav @ rest_s
        Q[f'clavicle{n}'], P[f'clavicle{n}'] = clav, base
        elbow_hint = chest @ V((s * (0.75 + p[f'elbow{n}']), 0.75, -0.45 + p[f'elbow{n}'] * 0.8))
        # Hand frame in the rest pose: thumb side forward (-Y), forearm above.
        g_off = flip(GRIP - WRIST, s)
        fore_dir = V((0, 0, 1))
        free_q = chest @ rot(p[f'hand{n}P'], p[f'hand{n}R'] * s, 0)
        wrist = grip + V((0, 0, 0.08))
        for _ in range(6):
            elbow, wr, over = bend(shoulder, wrist, UPPER, FORE, elbow_hint)
            back = ((elbow - wr).normalized() * 0.45 + (shoulder - grip).normalized() * 0.55).normalized()
            # On the shaft: thumb axis along the shaft, forearm as straight as the wrist allows.
            q_on = frame(shaft.lerp(shaft - back * shaft.dot(back), 0.45), back) @ frame(V((0, -1, 0)), V((-0.22 * s, 0, 1))).inverted()
            q_free = free_q
            q = q_free.slerp(q_on, hold) if q_free.dot(q_on) >= 0 else (-q_free).slerp(q_on, hold)
            wrist = grip - q @ g_off
        elbow, wr, over = bend(shoulder, wrist, UPPER, FORE, elbow_hint)
        missing = wr - wrist
        mid = elbow - (shoulder + wr) * 0.5
        if mid.length < 0.02:
            mid = elbow_hint
        rest_mid = flip(ELBOW - (SHOULDER + WRIST) * 0.5, s)
        for bone, a, b, rest in ((f'upperArm{n}', shoulder, elbow, flip(ELBOW - SHOULDER, s)), (f'foreArm{n}', elbow, wr, flip(WRIST - ELBOW, s))):
            Q[bone] = frame(b - a, mid) @ frame(rest, V((s * 0.35, 1, 0))).inverted()
            P[bone] = a.copy()
        Q[f'hand{n}'], P[f'hand{n}'] = q, wr
        # Half of the wrist twist goes into the lower forearm.
        axis = (wr - elbow).normalized()
        rel = q @ Q[f'foreArm{n}'].inverted()
        t = Quaternion((rel.w, *(axis * V((rel.x, rel.y, rel.z)).dot(axis))))
        t = t.normalized() if t.magnitude > 1e-4 else Quaternion()
        if t.w < 0:
            t = -t
        Q[f'foreTwist{n}'] = Quaternion().slerp(t, 0.6) @ Q[f'foreArm{n}']
        P[f'foreTwist{n}'] = elbow.lerp(wr, 0.5)
        close = p[f'fist{n}']
        curl = lambda deg: Quaternion((0, 1, 0), math.radians(deg * s))
        Q[f'fingersA{n}'] = q @ curl(55 * close)
        P[f'fingersA{n}'] = P[f'hand{n}'] + q @ (flip(KNUCKLE, s) - flip(WRIST, s))
        Q[f'fingersB{n}'] = q @ curl(120 * close)
        P[f'fingersB{n}'] = P[f'fingersA{n}'] + Q[f'fingersA{n}'] @ (flip(FINGER, s) - flip(KNUCKLE, s))
        Q[f'thumb{n}'] = q @ curl(-14 * close) @ Quaternion((1, 0, 0), math.radians(-22 * close))
        P[f'thumb{n}'] = P[f'hand{n}'] + q @ (flip(THUMB, s) - flip(WRIST, s))
        Q[f'grip{n}'] = q
        P[f'grip{n}'] = wr + q @ g_off
        return missing if over else V((0, 0, 0))

    def note(self, key, over):
        if over > 0.004:
            self.warn[key] = max(self.warn.get(key, 0), over)


def locals_of(Q, P):
    """Bone-local pose (basis) as (location, rotation) relative to the rest pose."""
    out = {}
    for n in ORDER:
        head, tail, parent = BONES[n]
        rest_q = REST_Q[n]
        if parent:
            q = Q[parent].inverted() @ Q[n]
            loc = Q[parent].inverted() @ (P[n] - P[parent]) - (head - BONES[parent][0])
        else:
            q, loc = Q[n], P[n] - head
        out[n] = (rest_q.inverted() @ loc, rest_q.inverted() @ q @ rest_q)
    return out


REST_Q = {}


def read_rest(arm_ob):
    for b in arm_ob.data.bones:
        REST_Q[b.name] = b.matrix_local.to_quaternion()
