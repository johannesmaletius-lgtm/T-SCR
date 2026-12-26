"""All skater clips. Left shot: right hand on the butt end, left hand low, blade on the left.

Units: metres and degrees in game space (x = left, y = up, z = forward), relative to the skater's root.
The skater glides with the root, so a planted foot may drift but never jumps.
"""
import math
from clips import Clip

TAU = math.tau
FOOT = ('X', 'Y', 'Z', 'Out', 'Edge', 'Pitch')


def wave(u, peak=0.0, times=1):
    return math.cos(TAU * times * (u - peak))


def foot(clip, side, keys, period=None, shift=0.0):
    """keys: (time, x, y, z, toe-out, inside edge, toe-down). x counts outwards."""
    sign = 1 if side == 'L' else -1
    rows = []
    for t, x, y, z, out, edge, pitch in keys:
        t = t + shift
        if period:
            t %= period
        rows.append((t, x * sign, y, z, out, edge, pitch))
    for row in sorted(rows):
        clip.key(row[0], **{f'foot{side}{n}': v for n, v in zip(FOOT, row[1:])})
    return clip


# ------------------------------------------------------------ standing and gliding

def idle():
    c = Clip('idle', 3.2, True, py=-0.115, pitch=20, sPitch=19, sYaw=-15, hPitch=4, az=60, atL=0.80, footLX=0.19, footRX=-0.20, footLZ=0.02, footRZ=-0.05)

    def live(t, u, p):
        p['px'] += 0.026 * wave(u, 0.2)
        p['py'] += 0.007 * wave(u, 0.1, 2)
        p['roll'] += 1.6 * wave(u, 0.2)
        p['sRoll'] -= 2.0 * wave(u, 0.23)
        p['sPitch'] += 1.6 * wave(u, 0.15, 2)
        p['sYaw'] += 3 * wave(u, 0.35)
        p['hYaw'] += 13 * wave(u, 0.55) + 4 * wave(u, 0.1, 2)
        p['hPitch'] += 2 * wave(u, 0.7)
        p['bx'] += 0.035 * wave(u, 0.4)
        p['bz'] += 0.018 * wave(u, 0.1, 2)
        p['bladeRoll'] += 5 * wave(u, 0.35)
    return c.add(live)


def faceoff():
    c = Clip('faceoff', 1.6, True, py=-0.250, pz=-0.16, pitch=44, sPitch=30, sYaw=-8, hPitch=6, footLX=0.31, footRX=-0.31, footLZ=0.02, footRZ=-0.08,
             footLOut=16, footROut=16, footLEdge=8, footREdge=8, bx=0.18, bz=0.80, az=62, atL=0.70, atR=1.06, el=50)

    def live(t, u, p):
        p['py'] += 0.008 * wave(u, 0, 2)
        p['px'] += 0.015 * wave(u, 0.25)
        p['bx'] += 0.020 * wave(u, 0.1, 2)
        p['bladeRoll'] += 6 * wave(u, 0.2, 2)
        p['hPitch'] += 1.5 * wave(u, 0.4)
    return c.add(live)


def glide():
    c = Clip('glide', 2.6, True, py=-0.165, pitch=30, sPitch=22, footLX=0.145, footLZ=0.09, footRX=-0.145, footRZ=-0.10, footLOut=4, footROut=6)

    def live(t, u, p):
        w = wave(u, 0.2)
        p['px'] += 0.030 * w
        p['roll'] += 2.4 * w
        p['sRoll'] -= 2.4 * wave(u, 0.24)
        p['yaw'] += 2.5 * wave(u, 0.45)
        p['py'] += 0.010 * wave(u, 0.0, 2)
        p['sYaw'] += 3 * wave(u, 0.55)
        p['footLEdge'] += -3 * w
        p['footREdge'] += 3 * w
        p['footLZ'] += 0.025 * wave(u, 0.3)
        p['footRZ'] -= 0.025 * wave(u, 0.3)
        p['bx'] += 0.045 * wave(u, 0.6)
        p['bz'] += 0.020 * wave(u, 0.35)
        p['hYaw'] += 6 * wave(u, 0.8)
    return c.add(live)


# ------------------------------------------------------------ strides
# One leg, phase 0 = the foot lands under the body, glides, turns out, pushes sideways and back, flicks and returns low.
STRIDE = [
    (0.00, 0.085, 0.000, 0.11, 5, -2, 0),
    (0.16, 0.105, 0.000, 0.08, 8, 2, 0),
    (0.32, 0.175, 0.000, 0.00, 24, 12, 0),
    (0.44, 0.335, 0.000, -0.15, 38, 22, 2),
    (0.52, 0.475, 0.002, -0.32, 44, 27, 8),
    (0.58, 0.515, 0.050, -0.41, 44, 22, 27),
    (0.70, 0.400, 0.130, -0.39, 33, 9, 32),
    (0.85, 0.180, 0.070, -0.11, 14, 0, 9),
    (0.94, 0.105, 0.018, 0.08, 6, -2, -2),
]


def stride(name, period, power, **pose):
    c = Clip(name, period, True, **pose)
    keys = [(k[0] * period, k[1] * (0.86 + 0.14 * power), k[2] * power, k[3] * power, k[4], k[5], k[6]) for k in STRIDE]
    foot(c, 'L', keys, period)
    foot(c, 'R', keys, period, period / 2)

    def drive(t, u, p):
        # Weight sits over the gliding leg before the other one pushes.
        p['px'] += 0.060 * power * wave(u, 0.20)
        p['py'] += 0.020 * power * wave(u, 0.06, 2)
        p['pz'] += 0.012 * wave(u, 0.02, 2)
        p['roll'] += 4.0 * power * wave(u, 0.22)
        p['yaw'] += 9.0 * power * wave(u, 0.57)
        p['pitch'] += 2.0 * power * wave(u, 0.55, 2)
        p['sYaw'] -= 19.0 * power * wave(u, 0.55)
        p['sRoll'] -= 6.0 * power * wave(u, 0.25)
        p['sPitch'] += 1.5 * wave(u, 0.3, 2)
        p['hRoll'] += 1.5 * wave(u, 0.25)
        p['kneeL'] += 0.10 * wave(u, 0.7)
        p['kneeR'] += 0.10 * wave(u, 0.2)
    return c.add(drive)


def push():
    c = stride('push', 0.90, 0.92, py=-0.205, pz=-0.09, pitch=36, sPitch=22, sYaw=-9, hPitch=6, bz=0.80, atL=0.74)

    def hands(t, u, p):
        p['bx'] += 0.085 * wave(u, 0.12)
        p['bz'] += 0.035 * wave(u, 0.60)
        p['by'] += 0.006 + 0.006 * wave(u, 0.3, 2)
        p['az'] += 9 * wave(u, 0.62)
        p['bladeRoll'] += 7 * wave(u, 0.2)
    return c.add(hands)


def sprint():
    """No puck: one hand on the stick, both arms pump."""
    c = stride('sprint', 0.84, 1.08, py=-0.225, pz=-0.05, pitch=42, sPitch=24, sYaw=-2, hPitch=4, holdL=0, fistL=0.8, atR=1.09)

    def arms(t, u, p):
        s = wave(u, 0.56)  # left leg behind -> left arm in front
        p['handLX'] = 0.265 - 0.085 * s
        p['handLY'] = -0.235 + 0.085 * s - 0.03 * wave(u, 0.3, 2)
        p['handLZ'] = 0.13 + 0.25 * s
        p['handLP'] = -55 - 30 * s
        p['handLR'] = 8 + 10 * s
        p['elbowL'] = -0.1
        p['bx'] = 0.36 + 0.20 * s
        p['bz'] = 0.93 - 0.11 * s
        p['by'] = 0.055 + 0.035 * wave(u, 0.15, 2)
        p['az'] = 47 + 15 * s
        p['el'] = 47 + 3 * s
        p['bladeRoll'] = 10 * s
    return c.add(arms)


# ------------------------------------------------------------ turning and stopping

def turn(side):
    """Tight turn on both edges: inside skate leads, hips sink, chest opens into the curve."""
    left = side == 'L'
    s = 1 if left else -1
    inner, outer = ('L', 'R') if left else ('R', 'L')
    c = Clip('turnLeft' if left else 'turnRight', 1.0, True, py=-0.245, pz=-0.10, px=0.065 * s, pitch=36, roll=13 * s, yaw=9 * s,
             sPitch=22, sRoll=-9 * s, sYaw=(12 if left else -30), hYaw=20 * s, hRoll=4 * s, hPitch=6,
             bx=(0.32 if left else 0.16), bz=(0.76 if left else 0.80), az=(56 if left else 62))
    c.base.update({f'foot{inner}X': 0.20 * s, f'foot{inner}Z': 0.17, f'foot{inner}Edge': -17, f'foot{inner}Out': 14,
                   f'foot{outer}X': -0.20 * s, f'foot{outer}Z': -0.15, f'foot{outer}Edge': 21, f'foot{outer}Out': -6, f'knee{outer}': -0.05})

    def carve(t, u, p):
        p['py'] += 0.007 * wave(u, 0, 3)
        p['roll'] += 1.2 * wave(u, 0.2)
        p[f'foot{inner}Z'] += 0.018 * wave(u, 0.1)
        p[f'foot{outer}Z'] -= 0.018 * wave(u, 0.2)
        p['bx'] += 0.02 * wave(u, 0.4)
        p['sYaw'] += 2 * wave(u, 0.3)
    return c.add(carve)


def cross(side):
    """Crossovers: the outer skate steps over, the inner one pushes underneath."""
    left = side == 'L'
    s = 1 if left else -1
    inner, outer = ('L', 'R') if left else ('R', 'L')
    T = 1.02
    c = Clip('crossLeft' if left else 'crossRight', T, True, py=-0.235, pz=-0.08, px=0.055 * s, pitch=37, roll=14 * s, yaw=5 * s,
             sPitch=22, sRoll=-10 * s, sYaw=(4 if left else -24), hYaw=17 * s, hPitch=5, hRoll=3 * s,
             bx=(0.32 if left else 0.18), bz=0.80, az=(57 if left else 58))
    # x counts outwards for its own side, so negative means across the body.
    foot(c, outer, [(0.00, -0.145, 0.000, 0.215, 2, 14, 0), (0.17 * T, -0.060, 0.000, 0.13, 4, 18, 0), (0.33 * T, 0.140, 0.000, -0.01, 20, 24, 0),
                    (0.47 * T, 0.350, 0.004, -0.17, 34, 30, 6), (0.55 * T, 0.385, 0.045, -0.22, 32, 24, 20), (0.70 * T, 0.200, 0.135, -0.03, 14, 14, 16),
                    (0.86 * T, -0.060, 0.120, 0.20, 2, 10, 2)], T)
    foot(c, inner, [(0.00, 0.045, 0.000, -0.06, 2, -18, 0), (0.13 * T, -0.085, 0.000, -0.17, -4, -24, 3), (0.24 * T, -0.185, 0.010, -0.28, -8, -26, 12),
                    (0.32 * T, -0.170, 0.055, -0.34, -4, -20, 26), (0.46 * T, 0.090, 0.075, -0.20, 6, -10, 16), (0.61 * T, 0.285, 0.006, 0.05, 10, -10, 0),
                    (0.80 * T, 0.200, 0.000, 0.03, 8, -14, 0)], T)

    def drive(t, u, p):
        p['px'] += 0.035 * s * wave(u, 0.72)
        p['py'] += 0.020 * wave(u, 0.10, 2)
        p['yaw'] += 9 * s * wave(u, 0.98)
        p['sYaw'] -= 12 * s * wave(u, 0.98)
        p['roll'] += 2.5 * s * wave(u, 0.7)
        p['bx'] += 0.05 * wave(u, 0.3)
        p['bz'] += 0.03 * wave(u, 0.6)
        p['by'] += 0.008
    return c.add(drive)


def stop():
    """Hockey stop: both skates thrown across, weight back, then the edges chatter."""
    c = Clip('stop', 0.90)
    c.key(0, py=-0.17, pz=-0.09, pitch=30, yaw=0, sPitch=22, sYaw=-12, sRoll=4, hYaw=0, hPitch=6, bx=0.28, bz=0.75, az=50)
    c.key(0.10, py=-0.135, pz=-0.10, pitch=24, yaw=-24, sYaw=8)
    c.key(0.24, py=-0.285, pz=-0.21, pitch=22, yaw=-50, roll=-5, sPitch=26, sYaw=34, sRoll=6, hYaw=-4, hPitch=8, bx=0.30, bz=0.70, az=52)
    c.key(0.45, py=-0.265, pz=-0.20, pitch=22, yaw=-48, roll=-4, sPitch=26, sYaw=32)
    c.key(0.90, py=-0.235, pz=-0.17, pitch=26, yaw=-44, roll=-3, sPitch=24, sYaw=28, sRoll=5, hYaw=-2)
    foot(c, 'L', [(0, 0.17, 0, 0.07, 4, 0, 0), (0.10, 0.12, 0.030, 0.12, -30, 6, 4), (0.20, 0.050, 0, 0.195, -64, 24, 0), (0.90, 0.055, 0, 0.18, -60, 20, 0)])
    foot(c, 'R', [(0, 0.17, 0, -0.09, 6, 0, 0), (0.10, 0.15, 0.030, -0.13, 34, -4, 4), (0.20, 0.125, 0, -0.225, 66, -24, 0), (0.90, 0.130, 0, -0.205, 62, -20, 0)])

    def chatter(t, u, p):
        a = max(0.0, min(1.0, (t - 0.18) / 0.06)) * math.exp(-4.0 * max(0, t - 0.24))
        p['py'] += 0.010 * a * math.sin(TAU * 11 * t)
        p['footLZ'] += 0.010 * a * math.sin(TAU * 11 * t + 1)
        p['footRZ'] += 0.010 * a * math.sin(TAU * 11 * t + 2)
        p['sPitch'] += 2.0 * a * math.sin(TAU * 11 * t + 0.5)
    return c.add(chatter)


# ------------------------------------------------------------ stick work (played on the upper body)

def dribble():
    """Stickhandling. The view moves the puck with the blade."""
    c = Clip('dribble', 0.80, True, py=-0.185, pitch=34, sPitch=26, hPitch=14, atL=0.70)

    def handle(t, u, p):
        side = wave(u, 0.0)
        p['bx'] += 0.160 * side
        p['el'] -= 4.0 * side  # flat when wide, steep when close
        p['bz'] += 0.030 * wave(u, 0.25, 2)
        p['by'] += 0.020 * max(0.0, wave(u, 0.25, 2)) ** 2
        p['bladeRoll'] += -20 * wave(u, 0.93)
        p['az'] += -9 * side
        p['sYaw'] += 5 * side
        p['sRoll'] += 2.5 * wave(u, 0.05)
        p['px'] += 0.014 * wave(u, 0.05)
        p['hYaw'] += 3 * wave(u, 0.1)
    return c.add(handle)




def give():
    """Pass. The puck leaves on the first frame, so the clip starts at the sweep."""
    c = Clip('pass', 0.62, py=-0.185, pitch=34)
    c.key(0.00, bx=0.36, by=0, bz=0.58, az=42, el=54, bladeRoll=-6, sYaw=4, sPitch=26, sRoll=6, px=0.03, pz=-0.12, hYaw=0, atL=0.70)
    c.key(0.07, bx=0.27, by=0, bz=0.86, az=57, el=51, bladeRoll=8, sYaw=-12, px=0.0)
    c.key(0.17, bx=0.13, by=0.05, bz=1.06, az=76, el=43, bladeRoll=26, sYaw=-31, sPitch=30, sRoll=2, px=-0.04, pz=-0.03, atL=0.66)
    c.key(0.27, bx=0.10, by=0.06, bz=1.05, az=78, el=43, bladeRoll=26, sYaw=-31, px=-0.04)
    c.key(0.62, bx=0.28, by=0, bz=0.75, az=50, el=54, bladeRoll=0, sYaw=-12, sPitch=24, sRoll=4, px=0, pz=-0.10, atL=0.76)
    foot(c, 'L', [(0, 0.21, 0, -0.10, 12, 0, 0), (0.17, 0.23, 0.0, -0.19, 20, 8, 10), (0.62, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.18, 0, 0.06, 6, 0, 0), (0.17, 0.18, 0, 0.12, 4, 0, 0), (0.62, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def backhand():
    """Pass to the far side: the puck is swept across the body off the back of the blade."""
    c = Clip('backhand', 0.62, py=-0.195, pitch=34)
    c.key(0.00, bx=0.20, by=0, bz=0.76, az=58, el=54, bladeRoll=-4, sYaw=-10, sPitch=26, sRoll=4, px=0.0, pz=-0.10, hYaw=-6, atL=0.74)
    c.key(0.08, bx=-0.08, by=0, bz=0.86, az=84, el=52, bladeRoll=-10, sYaw=-26, sRoll=-2, px=-0.03, hYaw=-14)
    c.key(0.19, bx=-0.40, by=0.07, bz=0.92, az=108, el=45, bladeRoll=-26, sYaw=-46, sPitch=30, sRoll=-6, px=-0.06, hYaw=-10, atL=0.70)
    c.key(0.29, bx=-0.42, by=0.08, bz=0.90, az=109, el=45, bladeRoll=-26, sYaw=-46, px=-0.06)
    c.key(0.62, bx=0.28, by=0, bz=0.75, az=50, el=54, bladeRoll=0, sYaw=-12, sPitch=24, sRoll=4, px=0, pz=-0.10, hYaw=0, atL=0.76)
    foot(c, 'L', [(0, 0.20, 0, 0.02, 6, 0, 0), (0.19, 0.19, 0, 0.12, 0, 0, 0), (0.62, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.08, 12, 0, 0), (0.19, 0.23, 0, -0.18, 20, 6, 8), (0.62, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def receive():
    """Soft hands: reach out, then give with the puck."""
    c = Clip('receive', 0.46, py=-0.185, pitch=34)
    c.key(0.00, bx=0.25, bz=0.88, az=55, sYaw=-16, bladeRoll=-8, hPitch=14, atL=0.68)
    c.key(0.13, bx=0.35, bz=0.60, az=42, sYaw=2, bladeRoll=-14, sPitch=26, atL=0.68)
    c.key(0.46, bx=0.28, bz=0.75, az=50, sYaw=-12, bladeRoll=0, hPitch=8, sPitch=24, atL=0.76)
    return c


def wind_up():
    """Slap shot wind-up. The game scrubs it with the charge."""
    c = Clip('shotCharge', 0.80, py=-0.18, pitch=32)
    c.key(0.00, bx=0.28, by=0.0, bz=0.75, az=50, el=54, sYaw=-12, sRoll=4, sPitch=24, px=0, atL=0.76, atR=1.10, hYaw=0, hPitch=10, yaw=0)
    c.key(0.20, bx=0.58, by=0.07, bz=0.34, az=-2, el=47, sYaw=-4, sRoll=6, atL=0.70, yaw=2)
    c.key(0.48, bx=0.78, by=0.64, bz=-0.28, az=-34, el=17, sYaw=26, sRoll=8, sPitch=20, px=0.045, atL=0.60, yaw=16, py=-0.19)
    c.key(0.80, bx=0.70, by=1.28, bz=-0.56, az=-48, el=-15, sYaw=37, sRoll=8, sPitch=17, px=0.060, atL=0.57, yaw=20, py=-0.205, hYaw=-4, hPitch=12)
    foot(c, 'L', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.45, 0.24, 0, -0.17, 28, 4, 0), (0.80, 0.24, 0, -0.19, 30, 4, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.25, 0.20, 0.03, 0.09, 4, 0, -4), (0.45, 0.20, 0, 0.19, 0, 0, 0), (0.80, 0.20, 0, 0.21, 0, 0, 0)])
    return c


def slap():
    """Release and follow-through of a charged shot. Contact is on frame one or two."""
    c = Clip('shoot', 0.92, py=-0.215, pitch=36)
    c.key(0.000, bx=0.54, by=0.20, bz=0.24, az=-8, el=46, bladeRoll=-8, sYaw=6, sRoll=9, sPitch=26, px=0.03, pz=-0.10, yaw=6, atL=0.62, atR=1.09, hPitch=14)
    c.key(0.045, bx=0.27, by=0.0, bz=0.80, az=52, el=51, bladeRoll=0, sYaw=-6, px=0.0, yaw=2, atL=0.56)
    c.key(0.110, bx=0.10, by=0.16, bz=1.20, az=78, el=32, bladeRoll=22, sYaw=-26, px=-0.05, pz=0.0, yaw=-10, sPitch=30)
    c.key(0.200, bx=-0.04, by=0.86, bz=1.46, az=94, el=-2, bladeRoll=40, sYaw=-40, sRoll=0, px=-0.07, pz=0.03, yaw=-16, sPitch=22, hPitch=2, py=-0.17, pitch=30)
    c.key(0.330, bx=-0.12, by=1.24, bz=1.42, az=98, el=-17, bladeRoll=48, sYaw=-44, sPitch=17, px=-0.07, py=-0.155, yaw=-17)
    c.key(0.480, bx=-0.10, by=1.16, bz=1.40, az=97, el=-14, bladeRoll=44, sYaw=-42, sPitch=18, px=-0.065, py=-0.16, yaw=-15)
    c.key(0.680, bx=0.10, by=0.42, bz=1.30, az=80, el=26, bladeRoll=20)
    c.key(0.920, bx=0.28, by=0.0, bz=0.75, az=50, el=54, bladeRoll=0, sYaw=-12, sRoll=4, sPitch=24, px=0, pz=-0.10, yaw=0, atL=0.76, atR=1.10, hPitch=8, py=-0.17, pitch=31)
    foot(c, 'L', [(0, 0.24, 0, -0.19, 30, 4, 0), (0.09, 0.25, 0.0, -0.24, 36, 16, 12), (0.22, 0.28, 0.13, -0.40, 38, 12, 36), (0.42, 0.26, 0.15, -0.40, 34, 8, 38),
                  (0.70, 0.21, 0.04, -0.12, 14, 0, 8), (0.92, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, 0.21, 0, 0, 0), (0.20, 0.17, 0, 0.17, 4, -4, 0), (0.50, 0.15, 0, 0.10, 6, -4, 0), (0.92, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def wrist():
    """Quick wrist shot for short charges."""
    c = Clip('wrist', 0.70, py=-0.205, pitch=36)
    c.key(0.00, bx=0.40, by=0.0, bz=0.50, az=30, el=54, bladeRoll=-14, sYaw=12, sRoll=8, sPitch=26, px=0.04, atL=0.66, hPitch=12, yaw=6)
    c.key(0.07, bx=0.25, by=0.0, bz=0.90, az=60, el=49, bladeRoll=10, sYaw=-12, px=-0.01, yaw=-4)
    c.key(0.15, bx=0.09, by=0.26, bz=1.20, az=80, el=28, bladeRoll=42, sYaw=-30, px=-0.05, pz=-0.02, sPitch=27, yaw=-10)
    c.key(0.24, bx=0.00, by=0.60, bz=1.28, az=88, el=11, bladeRoll=56, sYaw=-35, sPitch=23, px=-0.055, hPitch=4, py=-0.18, yaw=-12)
    c.key(0.36, bx=0.00, by=0.58, bz=1.26, az=88, el=12, bladeRoll=54, sYaw=-34, px=-0.055, yaw=-12)
    c.key(0.70, bx=0.28, by=0.0, bz=0.75, az=50, el=54, bladeRoll=0, sYaw=-12, sRoll=4, sPitch=24, px=0, pz=-0.10, atL=0.76, hPitch=8, py=-0.17, yaw=0)
    foot(c, 'L', [(0, 0.22, 0, -0.12, 20, 2, 0), (0.18, 0.25, 0.05, -0.30, 32, 12, 24), (0.34, 0.25, 0.07, -0.31, 30, 8, 26), (0.70, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.19, 0, 0.10, 4, 0, 0), (0.20, 0.17, 0, 0.13, 2, -2, 0), (0.70, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def call():
    """Stick taps on the ice: here, I am open."""
    c = Clip('call', 1.00, py=-0.165, sPitch=20)
    c.key(0.0, by=0.0, bz=0.78, el=54, hPitch=4)
    for t, y in ((0.13, 0.20), (0.24, 0.0), (0.27, 0.0), (0.40, 0.17), (0.51, 0.0), (0.54, 0.0), (0.68, 0.14), (0.79, 0.0)):
        c.key(t, by=y, bz=0.80 + 0.2 * y, el=54 - 55 * y, sPitch=20 - 16 * y)
    return c.key(1.0, by=0.0, bz=0.75, el=54, hPitch=8, sPitch=24)


def poke():
    """One-handed poke check."""
    c = Clip('poke', 0.55, py=-0.22, pitch=38)
    c.key(0.00, bx=0.28, bz=0.75, az=50, el=54, sYaw=-12, holdL=1, sPitch=24, pz=-0.10)
    c.key(0.07, bx=0.28, bz=0.68, az=52, el=54, sYaw=-6, holdL=1)
    c.key(0.12, holdL=0)
    c.key(0.17, bx=0.10, bz=1.34, az=76, el=36, sYaw=26, sPitch=36, pz=0.02, hPitch=10, handLX=0.36, handLY=-0.22, handLZ=0.06, handLP=-30)
    c.key(0.26, bx=0.14, bz=1.30, az=74, el=37, sYaw=24, sPitch=35, pz=0.02)
    c.key(0.38, holdL=0)
    c.key(0.50, holdL=1)
    c.key(0.55, bx=0.28, bz=0.75, az=50, el=54, sYaw=-12, sPitch=24, pz=-0.10, hPitch=8)
    foot(c, 'L', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.18, 0.24, 0, -0.24, 26, 12, 6), (0.55, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.16, 0.16, 0, 0.24, 2, 0, 0), (0.55, 0.20, 0, -0.02, 9, 0, 0)])
    return c


# ------------------------------------------------------------ contact

def check():
    """Shoulder check: sink, drive up through the legs, finish tall."""
    c = Clip('check', 0.72, py=-0.24, pitch=38)
    c.key(0.00, py=-0.275, pz=-0.10, pitch=40, sPitch=20, sYaw=8, sRoll=2, yaw=6, bx=0.28, by=0.03, bz=0.72, az=44, el=50, hPitch=4, atL=0.70, atR=1.05)
    c.key(0.10, py=-0.13, pz=0.13, pitch=30, sPitch=14, sYaw=14, sRoll=-8, yaw=12, atL=0.84, bx=0.72, by=0.40, bz=0.64, az=11, el=31, px=0.02, hYaw=4)
    c.key(0.22, py=-0.10, pz=0.15, pitch=24, sPitch=10, sYaw=18, sRoll=-12, yaw=15, bx=0.80, by=0.50, bz=0.62, az=7, el=27)
    c.key(0.36, py=-0.13, pz=0.09, pitch=25, sPitch=12, sYaw=12, sRoll=-9, yaw=11, atL=0.84, bx=0.70, by=0.40, bz=0.62, az=12, el=32)
    c.key(0.72, py=-0.165, pz=-0.10, pitch=30, sPitch=24, sYaw=-12, sRoll=4, yaw=0, px=0, bx=0.28, by=0.0, bz=0.75, az=50, el=54, hYaw=0, hPitch=8, atL=0.76, atR=1.10)
    foot(c, 'L', [(0, 0.24, 0, -0.10, 20, 6, 0), (0.12, 0.29, 0.0, -0.27, 36, 18, 14), (0.24, 0.28, 0.05, -0.31, 34, 12, 26), (0.72, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, 0.08, 6, 0, 0), (0.12, 0.17, 0, 0.27, 4, 0, 0), (0.30, 0.17, 0, 0.23, 4, 0, 0), (0.72, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def recovery():
    """Hit: the head and chest snap back, one hand loses the stick, the skater drops to a knee and fights back up."""
    c = Clip('recovery', 0.86)
    c.key(0.00, py=-0.15, pz=-0.10, px=0, pitch=26, roll=0, sPitch=14, sYaw=-12, sRoll=4, hPitch=6, hRoll=0, holdL=1, bx=0.30, by=0.02, bz=0.74, az=48, el=52)
    c.key(0.09, py=-0.12, pz=-0.21, px=-0.04, pitch=-4, roll=-10, sPitch=-20, sYaw=24, sRoll=-12, hPitch=-16, hRoll=-8, holdL=0, bx=0.52, by=0.34, bz=0.78, az=22, el=30,
          handLX=0.52, handLY=0.02, handLZ=0.10, handLP=-60)
    c.key(0.24, py=-0.30, pz=-0.20, px=-0.05, pitch=20, roll=-13, sPitch=12, sYaw=18, sRoll=6, hPitch=20, hRoll=0, holdL=0, bx=0.48, by=0.10, bz=0.86, az=28, el=40,
          handLX=0.50, handLY=-0.16, handLZ=0.26, handLP=-40)
    c.key(0.40, py=-0.395, pz=-0.12, px=-0.03, pitch=38, roll=-7, sPitch=26, sYaw=4, sRoll=6, hPitch=22, holdL=0, bx=0.38, by=0.0, bz=0.88, az=40, el=46,
          handLX=0.36, handLY=-0.36, handLZ=0.32, handLP=-20)
    c.key(0.62, py=-0.27, pz=-0.10, px=0.0, pitch=38, roll=-2, sPitch=26, sYaw=-8, hPitch=10, holdL=0.7, bx=0.30, bz=0.80, az=48, el=52, handLX=0.22, handLY=-0.34, handLZ=0.34)
    c.key(0.86, py=-0.165, pz=-0.10, px=0.0, pitch=31, roll=0, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, holdL=1, bx=0.28, bz=0.75, az=50, el=54)
    foot(c, 'L', [(0, 0.20, 0, 0.00, 9, 0, 0), (0.10, 0.27, 0.06, 0.12, 14, 0, -14), (0.24, 0.29, 0, 0.17, 16, 0, 0), (0.55, 0.26, 0, 0.13, 14, 0, 0), (0.86, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.12, 0.22, 0.0, -0.18, 14, 0, 10), (0.30, 0.21, 0.02, -0.40, 16, 6, 42), (0.44, 0.20, 0.03, -0.43, 14, 6, 52),
                  (0.66, 0.20, 0.03, -0.22, 10, 0, 18), (0.86, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def hip_check():
    """Hip check: turns side-on, folds over low and drives the right hip through the opponent."""
    c = Clip('hipCheck', 0.80)
    c.key(0.00, py=-0.165, pz=-0.10, px=0, pitch=30, yaw=0, roll=0, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, hYaw=0, bx=0.28, by=0, bz=0.75, az=50, el=54, atL=0.76, atR=1.10)
    c.key(0.12, py=-0.36, pz=-0.06, pitch=42, yaw=26, sPitch=30, sYaw=-4, hYaw=-14, bx=0.50, by=0.14, bz=0.66, az=30, el=38)
    c.key(0.24, py=-0.27, pz=0.26, px=0.02, pitch=50, yaw=66, roll=-6, sPitch=32, sYaw=8, sRoll=-4, hPitch=6, hYaw=-28, bx=0.84, by=0.22, bz=0.50, az=2, el=26, atL=0.90)
    c.key(0.38, py=-0.24, pz=0.28, px=0.03, pitch=46, yaw=70, roll=-9, sPitch=28, sYaw=10, hPitch=6, hYaw=-30, bx=0.85, by=0.26, bz=0.50, az=1, el=25, atL=0.90)
    c.key(0.58, py=-0.24, pz=0.06, px=0.01, pitch=38, yaw=28, roll=-3, sPitch=26, sYaw=-2, hYaw=-16, bx=0.56, by=0.14, bz=0.62, az=26, el=38)
    c.key(0.80, py=-0.165, pz=-0.10, px=0, pitch=30, yaw=0, roll=0, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, hYaw=0, bx=0.28, by=0, bz=0.75, az=50, el=54, atL=0.76)
    foot(c, 'L', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.14, 0.24, 0, -0.14, 34, 4, 0), (0.26, 0.20, 0, -0.18, 64, 14, 0), (0.42, 0.20, 0, -0.16, 66, 12, 0), (0.60, 0.22, 0.02, -0.08, 34, 0, 0), (0.80, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.14, 0.20, 0.03, 0.10, -20, 0, 0), (0.26, 0.10, 0, 0.34, -56, -8, 0), (0.42, 0.10, 0, 0.36, -58, -8, 0), (0.60, 0.17, 0.02, 0.16, -22, 0, 0), (0.80, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def knockdown():
    """Big hit: feet fly out, the skater lands on the seat, slides, rolls onto a knee and gets up."""
    c = Clip('knockdown', 1.24)
    c.key(0.00, py=-0.15, pz=-0.10, px=0, pitch=26, yaw=0, roll=0, sPitch=14, sYaw=-12, sRoll=4, hPitch=6, hRoll=0, holdL=1, bx=0.30, by=0.02, bz=0.74, az=48, el=52)
    c.key(0.09, py=-0.13, pz=-0.24, pitch=-10, roll=-8, sPitch=-18, sYaw=20, sRoll=-8, hPitch=-14, holdL=0, bx=0.58, by=0.52, bz=0.66, az=16, el=14,
          handLX=0.50, handLY=0.16, handLZ=0.14, handLP=-80)
    c.key(0.30, py=-0.70, pz=-0.42, pitch=-36, roll=-5, sPitch=20, sYaw=8, sRoll=2, hPitch=26, bx=0.50, by=0.52, bz=0.44, az=14, el=2,
          handLX=0.42, handLY=-0.34, handLZ=-0.10, handLP=-10)
    c.key(0.40, py=-0.725, pz=-0.42, pitch=-40, sPitch=24, sYaw=4, hPitch=30, bx=0.54, by=0.40, bz=0.46, az=14, el=6, handLX=0.42, handLY=-0.38, handLZ=-0.14)
    c.key(0.58, py=-0.71, pz=-0.38, px=0, pitch=-24, roll=-8, yaw=0, sPitch=28, sYaw=6, hPitch=22, bx=0.52, by=0.26, bz=0.52, az=18, el=14, handLX=0.40, handLY=-0.40, handLZ=0.0)
    c.key(0.84, py=-0.44, pz=-0.10, px=0.02, pitch=36, roll=-4, yaw=8, sPitch=26, sYaw=-2, sRoll=4, hPitch=6, holdL=0, bx=0.36, by=0.02, bz=0.86, az=42, el=44, handLX=0.30, handLY=-0.38, handLZ=0.30, handLP=-20)
    c.key(1.02, py=-0.29, pz=-0.09, px=0.01, pitch=38, roll=-1, yaw=2, sPitch=26, sYaw=-8, holdL=0.7, bx=0.30, by=0, bz=0.80, az=48, el=52)
    c.key(1.24, py=-0.165, pz=-0.10, px=0, pitch=30, roll=0, yaw=0, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, holdL=1, bx=0.28, by=0, bz=0.75, az=50, el=54)
    foot(c, 'L', [(0, 0.20, 0, 0, 9, 0, 0), (0.12, 0.26, 0.18, 0.26, 14, 0, -30), (0.27, 0.30, 0.40, 0.36, 16, 0, -52), (0.42, 0.28, 0.16, 0.42, 16, 0, -34), (0.60, 0.26, 0.02, 0.30, 14, 0, -6), (0.84, 0.25, 0, 0.18, 12, 0, 0), (1.24, 0.20, 0, -0.02, 9, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.12, 0.22, 0.12, 0.22, 12, 0, -22), (0.27, 0.22, 0.28, 0.40, 14, 0, -44), (0.42, 0.22, 0.08, 0.44, 14, 0, -26), (0.60, 0.24, 0.03, 0.10, 14, 0, 10),
                  (0.80, 0.20, 0.05, -0.40, 10, 4, 54), (0.92, 0.20, 0.04, -0.36, 10, 2, 44), (1.08, 0.20, 0.02, -0.16, 9, 0, 14), (1.24, 0.20, 0, -0.02, 9, 0, 0)])
    return c


def knee_slide():
    """Goal: leans back with the stick thrown over the shoulder, drops to one knee and pumps with both hands."""
    c = Clip('kneeSlide', 3.0)
    c.key(0.00, py=-0.165, pz=-0.10, pitch=30, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, holdL=1, bx=0.28, by=0, bz=0.75, az=50, el=54, atL=0.76, atR=1.10)
    c.key(0.12, holdL=0)
    c.key(0.20, bx=-0.22, by=1.05, bz=1.10, az=100, el=8, atR=0.96)
    c.key(0.36, py=-0.07, pz=-0.04, pitch=0, sPitch=-18, sYaw=-10, sRoll=-4, hPitch=-16, bx=-0.50, by=2.26, bz=0.10, az=140, el=-66, atR=0.86, handLX=0.40, handLY=0.30, handLZ=0.14, handLP=-130)
    c.key(0.60, py=-0.08, pz=-0.04, pitch=-3, sPitch=-20, sYaw=-12, hPitch=-18, bx=-0.52, by=2.20, bz=-0.04, az=152, el=-62, handLX=0.42, handLY=0.34, handLZ=0.12)
    c.key(0.78, bx=-0.05, by=1.72, bz=0.90, az=84, el=-34, sPitch=-6)
    c.key(0.82, holdL=0)
    c.key(0.98, py=-0.45, pz=-0.10, pitch=16, sPitch=10, sYaw=-4, sRoll=2, hPitch=-4, holdL=1, bx=0.62, by=0.86, bz=0.66, az=16, el=2, atL=0.62, atR=1.02)
    for i in range(3):
        t = 1.12 + i * 0.44
        c.key(t, py=-0.465, pitch=18, sPitch=15, hPitch=2, by=0.80, el=0)
        c.key(t + 0.20, py=-0.435, pitch=13, sPitch=4, hPitch=-8, by=1.04, el=-4)
    c.key(2.55, py=-0.44, pitch=13, sPitch=4, sYaw=-4, hPitch=-9, bx=0.62, by=1.00, bz=0.66, az=16, el=-3)
    c.key(3.00, py=-0.445, pitch=14, sPitch=6, hPitch=-8, by=0.98, el=-3)
    foot(c, 'L', [(0, 0.20, 0, 0, 9, 0, 0), (0.40, 0.18, 0, 0.12, 8, 0, 0), (0.62, 0.19, 0, 0.16, 8, 0, 0), (0.98, 0.22, 0, 0.32, 10, 0, 0), (3.0, 0.22, 0, 0.32, 10, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.40, 0.18, 0, -0.08, 8, 0, 0), (0.62, 0.18, 0, -0.12, 8, 0, 4), (0.80, 0.19, 0.04, -0.34, 7, 0, 38), (0.98, 0.19, 0.05, -0.50, 6, 0, 64), (3.0, 0.19, 0.05, -0.50, 6, 0, 64)])
    return c


# ------------------------------------------------------------ emotion and bench

def celebrate():
    """Goal: stick to the sky, one leg up, three fist pumps, then arms wide."""
    c = Clip('celebrate', 3.0, py=-0.12, pitch=16, sPitch=6)
    c.key(0.00, py=-0.165, pitch=30, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, holdL=1, atR=1.10, bx=0.28, by=0, bz=0.75, az=50, el=54)
    c.key(0.14, holdL=0, py=-0.24, atR=1.0, by=0.10, el=44)
    c.key(0.42, py=-0.055, pitch=4, sPitch=-14, sYaw=-4, sRoll=-4, hPitch=-14, atR=0.80, bx=-0.42, by=2.36, bz=0.50, az=100, el=-66,
          handLX=0.40, handLY=0.62, handLZ=0.10, handLP=-165, handLR=0)
    c.key(0.75, py=-0.10, pitch=8, sPitch=-8, hPitch=-10, bx=-0.44, by=2.30, bz=0.52, el=-66, handLX=0.42, handLY=0.60, handLZ=0.06, handLP=-165)
    for i in range(3):
        t = 0.95 + i * 0.36
        c.key(t, handLX=0.26, handLY=0.44, handLZ=0.24, handLP=-150, sPitch=-4, sYaw=6, py=-0.13)
        c.key(t + 0.15, handLX=0.20, handLY=-0.02, handLZ=0.34, handLP=-105, sPitch=12, sYaw=-14, py=-0.20, hPitch=-2)
    c.key(2.12, py=-0.10, pitch=6, sPitch=-10, sYaw=0, hPitch=-12, bx=-0.62, by=2.16, bz=0.38, az=130, el=-58, handLX=0.62, handLY=0.44, handLZ=0.12, handLP=-140, handLR=20)
    c.key(2.60, py=-0.09, pitch=5, sPitch=-12, bx=-0.66, by=2.14, bz=0.36, az=132, el=-57, handLX=0.64, handLY=0.46, handLZ=0.10, handLP=-142)
    c.key(3.00, py=-0.10, pitch=6, sPitch=-10, bx=-0.64, by=2.14, bz=0.38, az=131, el=-57, handLX=0.62, handLY=0.44, handLZ=0.12, handLP=-140)
    foot(c, 'L', [(0, 0.20, 0, 0, 9, 0, 0), (0.40, 0.17, 0, 0.04, 6, 0, 0), (0.80, 0.17, 0.02, 0.05, 6, 0, 0), (1.10, 0.20, 0.30, 0.22, 8, 0, 16), (1.45, 0.20, 0.33, 0.24, 8, 0, 18),
                  (1.82, 0.20, 0.30, 0.22, 8, 0, 16), (2.12, 0.19, 0, 0.08, 8, 0, 0), (3.0, 0.19, 0, 0.06, 8, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.40, 0.17, 0, -0.06, 8, 0, 0), (1.10, 0.08, 0, -0.04, 6, 0, 0), (1.80, 0.08, 0, -0.04, 6, 0, 0), (2.12, 0.19, 0, -0.08, 9, 0, 0), (3.0, 0.19, 0, -0.08, 9, 0, 0)])
    c.key(0.8, px=0).key(1.1, px=-0.055).key(1.8, px=-0.055).key(2.12, px=0)
    return c


def dejected():
    """Goal against: straightens up, shoulders drop, blade stays on the ice, the head turns away."""
    c = Clip('dejected', 3.0)
    c.key(0.00, py=-0.16, pitch=30, sPitch=24, sYaw=-12, sRoll=4, hPitch=8, hYaw=0, bx=0.28, by=0, bz=0.75, az=50, el=54, atL=0.76, atR=1.10)
    c.key(0.50, py=-0.075, pz=-0.05, pitch=9, sPitch=2, sYaw=-6, hPitch=-14, bx=0.30, bz=0.66, az=46, el=58, atL=0.82)
    c.key(1.05, py=-0.065, pz=-0.04, px=0.03, pitch=9, sPitch=20, sYaw=-10, sRoll=5, hPitch=34, hYaw=6, bx=0.31, bz=0.60, az=42, el=59, atL=0.80)
    c.key(1.80, py=-0.060, px=0.035, pitch=9, sPitch=18, hPitch=26, hYaw=34, sYaw=-4)
    c.key(2.45, py=-0.066, px=0.03, pitch=9, sPitch=21, hPitch=30, hYaw=30)
    c.key(3.00, py=-0.062, pz=-0.04, px=0.03, pitch=9, sPitch=19, sYaw=-5, sRoll=5, hPitch=29, hYaw=31, bx=0.31, by=0, bz=0.60, az=42, el=59, atL=0.80)
    foot(c, 'L', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.8, 0.17, 0, 0.02, 10, 0, 0), (3.0, 0.17, 0, 0.02, 10, 0, 0)])
    foot(c, 'R', [(0, 0.20, 0, -0.02, 9, 0, 0), (0.8, 0.18, 0, -0.04, 12, 0, 0), (3.0, 0.18, 0, -0.04, 12, 0, 0)])
    return c


def bench():
    """Sitting on the bench, stick upright between the knees."""
    c = Clip('bench', 3.0, True, py=-0.420, pz=-0.30, pitch=4, sPitch=20, sYaw=0, sRoll=0, hPitch=6, footLX=0.19, footRX=-0.19, footLZ=0.10, footRZ=0.13, footLOut=12, footROut=12,
             bx=0.10, by=0.0, bz=0.42, az=40, el=74, atL=0.66, atR=0.88, kneeL=0.2, kneeR=0.2)

    def live(t, u, p):
        p['sPitch'] += 2 * wave(u, 0.1, 2)
        p['hYaw'] += 18 * wave(u, 0.3)
        p['sRoll'] += 2 * wave(u, 0.6)
        p['footRPitch'] = -10 * max(0, wave(u, 0.2, 3))
    return c.add(live)


CLIPS = [idle, faceoff, glide, push, sprint, lambda: turn('L'), lambda: turn('R'), lambda: cross('L'), lambda: cross('R'), stop,
         dribble, give, backhand, receive, wind_up, slap, wrist, call, poke, check, hip_check, recovery, knockdown, celebrate, knee_slide, dejected, bench]
