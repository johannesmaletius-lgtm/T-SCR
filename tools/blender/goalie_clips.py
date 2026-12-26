"""Goalie clips: catching glove left, blocker and stick right."""
import math
from clips import Clip
from skater_clips import foot, wave

TAU = math.tau

READY = dict(
    py=-0.225, pz=-0.10, pitch=38, sPitch=14, sYaw=0, sRoll=0, hPitch=8,
    footLX=0.32, footRX=-0.32, footLZ=0.0, footRZ=0.0, footLOut=6, footROut=6, footLEdge=10, footREdge=10, kneeL=-0.12, kneeR=-0.12, faceL=0.55, faceR=0.55,
    bx=0.02, by=0.0, bz=0.50, az=6, el=50, atR=0.70, holdL=0, fistL=0.25,
    handLX=0.42, handLY=-0.20, handLZ=0.36, handLP=-125, handLR=62, elbowL=0.25, elbowR=0.35,
)
DOWN = dict(
    py=-0.475, pz=-0.02, pitch=16, sPitch=12, hPitch=10,
    footLX=0.67, footRX=-0.67, footLY=0.10, footRY=0.10, footLZ=-0.10, footRZ=-0.10, footLOut=-6, footROut=-6, footLEdge=84, footREdge=84,
    kneeL=0.10, kneeR=0.10, faceL=0.92, faceR=0.92,
    bx=0.02, bz=0.46, az=6, el=36, handLX=0.44, handLY=-0.12, handLZ=0.34, handLP=-120, handLR=62,
)
DROP = {k: v for k, v in DOWN.items()}


def both(c, t, **v):
    return c.key(t, **v)


def ready():
    c = Clip('ready', 2.4, True, READY)

    def live(t, u, p):
        p['py'] += 0.010 * wave(u, 0.0, 2)
        p['px'] += 0.030 * wave(u, 0.25)
        p['roll'] += 1.5 * wave(u, 0.25)
        p['sPitch'] += 1.5 * wave(u, 0.1, 2)
        p['handLY'] += 0.020 * wave(u, 0.15, 2)
        p['handLX'] += 0.015 * wave(u, 0.4)
        p['bx'] += 0.015 * wave(u, 0.6)
        p['hYaw'] += 4 * wave(u, 0.7)
    return c.add(live)


def shuffle(side):
    """Short T-pushes across the crease, pads stay square."""
    s = 1 if side == 'L' else -1
    lead, trail = ('L', 'R') if side == 'L' else ('R', 'L')
    T = 0.62
    c = Clip('shuffleLeft' if side == 'L' else 'shuffleRight', T, True, READY)
    foot(c, lead, [(0, 0.27, 0, 0.0, 4, 6, 0), (0.18, 0.40, 0.022, 0.0, 10, 2, 0), (0.32, 0.43, 0, 0.0, 8, 4, 0), (0.48, 0.33, 0, 0.0, 4, 8, 0)], T)
    foot(c, trail, [(0, 0.33, 0, -0.01, 10, 12, 0), (0.20, 0.44, 0, -0.03, 20, 20, 0), (0.34, 0.38, 0.018, -0.02, 12, 10, 4), (0.50, 0.27, 0, 0.0, 6, 8, 0)], T)

    def drive(t, u, p):
        p['px'] += 0.050 * s * wave(u, 0.40)
        p['py'] += 0.014 * wave(u, 0.35)
        p['roll'] += 3 * s * wave(u, 0.55)
        p['sRoll'] -= 2.5 * s * wave(u, 0.55)
        p['bx'] += 0.03 * s * wave(u, 0.45)
    return c.add(drive)


def drop(c, t0, t1, bounce=True, skip=()):
    """Stance to butterfly between t0 and t1."""
    keys = {k: v for k, v in DOWN.items() if k not in skip}
    c.key(t0, **{k: c.base[k] for k in keys})
    c.key(t1, **keys)
    if bounce and 'py' in keys:
        c.key(t1 + 0.09, py=keys['py'] + 0.015).key(t1 + 0.20, py=keys['py'])
    return c


def butterfly():
    c = drop(Clip('butterfly', 0.60, False, READY), 0.0, 0.17)
    return c.key(0.24, handLX=0.47, handLY=-0.10).key(0.60, handLX=0.44, handLY=-0.12, py=-0.475)


def save_left():
    """Glove save: the left leg kicks out, the trapper snatches high and closes."""
    c = drop(Clip('saveLeft', 0.70, False, READY), 0.0, 0.18, skip=('handLX', 'handLY', 'handLZ', 'handLP', 'handLR', 'footLX', 'py'))
    c.key(0.00, footLX=0.32, px=0, sRoll=0, roll=0, sYaw=0, hYaw=0, hPitch=8, handLX=0.42, handLY=-0.20, handLZ=0.36, handLP=-125, handLR=62, fistL=0.1, py=-0.225)
    c.key(0.15, handLX=0.58, handLY=0.13, handLZ=0.34, handLP=-150, handLR=66, sRoll=13, roll=7, hYaw=20, hPitch=-4, px=0.09, py=-0.43)
    c.key(0.19, footLX=0.86, py=-0.465)
    c.key(0.25, handLX=0.54, handLY=0.15, handLZ=0.32, handLR=52, fistL=1, sRoll=14, px=0.11)
    c.key(0.42, handLX=0.46, handLY=0.02, handLZ=0.36, handLR=40, sRoll=9, hYaw=16, hPitch=6)
    c.key(0.70, handLX=0.40, handLY=-0.10, handLZ=0.38, handLR=40, handLP=-130, sRoll=6, roll=5, hYaw=10, px=0.09, footLX=0.82, py=-0.465, fistL=1)
    return c


def save_right():
    """Blocker save: right pad and board swing out, the puck is steered away."""
    c = drop(Clip('saveRight', 0.70, False, READY), 0.0, 0.18, skip=('footRX', 'py', 'bx', 'bz', 'az', 'el'))
    c.key(0.00, footRX=-0.32, px=0, sRoll=0, roll=0, hYaw=0, hPitch=8, bx=0.02, by=0, bz=0.50, az=6, el=50, py=-0.225, sYaw=0)
    c.key(0.15, sRoll=-13, roll=-7, hYaw=-20, px=-0.09, bx=-0.36, by=0.10, bz=0.54, az=20, el=56, py=-0.43, sYaw=-4)
    c.key(0.19, footRX=-0.86, py=-0.465)
    c.key(0.26, bx=-0.44, by=0.14, bz=0.52, az=26, el=58, sYaw=-10, sRoll=-14, px=-0.11)
    c.key(0.45, bx=-0.30, by=0.04, bz=0.50, az=14, el=48, sRoll=-9, sYaw=-6)
    c.key(0.70, bx=-0.20, by=0.0, bz=0.48, az=8, el=40, sRoll=-6, roll=-5, hYaw=-10, px=-0.09, footRX=-0.82, py=-0.465, sYaw=-4, hPitch=10)
    return c


def recovery():
    """Back up: right skate first, then push to the stance."""
    c = Clip('recovery', 0.62, False, READY)
    c.key(0.0, **DOWN)
    c.key(0.20, py=-0.41, pitch=30, px=0.08, roll=5, footRX=-0.36, footRY=0.05, footRZ=0.10, footREdge=8, footROut=10, faceR=0.6, kneeR=0.0, el=42)
    c.key(0.27, footRY=0.0)
    c.key(0.36, py=-0.32, pitch=40, px=0.02, footLX=0.44, footLY=0.05, footLZ=-0.06, footLEdge=22, footLOut=10, faceL=0.6, kneeL=0.0)
    c.key(0.62, **{k: READY.get(k, 0) for k in DOWN})
    c.key(0.62, px=0, roll=0)
    return c


def cover():
    """Smothers the puck: glove flat on the ice, chest over it."""
    c = drop(Clip('cover', 0.80, False, READY), 0.0, 0.18, skip=('handLX', 'handLY', 'handLZ', 'handLP', 'handLR', 'pitch', 'sPitch', 'hPitch', 'pz'))
    c.key(0.0, pitch=38, sPitch=14, hPitch=8, pz=-0.10, handLX=0.42, handLY=-0.20, handLZ=0.36, handLP=-125, handLR=62)
    c.key(0.24, pitch=44, sPitch=32, hPitch=42, pz=-0.10, handLX=0.16, handLY=-0.36, handLZ=0.42, handLP=-88, handLR=30, sRoll=4)
    c.key(0.80, pitch=46, sPitch=34, hPitch=46, pz=-0.10, handLX=0.15, handLY=-0.38, handLZ=0.41, handLP=-88, handLR=30, sRoll=4)
    return c


def celebrate():
    c = Clip('celebrate', 3.0, False, READY)
    c.key(0.30, py=-0.27)
    c.key(0.60, py=-0.06, pitch=6, sPitch=-10, hPitch=-12, handLX=0.46, handLY=0.60, handLZ=0.08, handLP=-170, handLR=30, bx=-0.52, by=1.92, bz=0.46, az=100, el=-60)
    for i in range(3):
        c.key(1.0 + i * 0.5, py=-0.13, handLY=0.48, by=1.80).key(1.25 + i * 0.5, py=-0.05, handLY=0.62, by=1.94)
    c.key(3.0, py=-0.07, pitch=6, sPitch=-8, handLX=0.46, handLY=0.58, handLP=-170, bx=-0.52, by=1.90, bz=0.46, az=100, el=-60)
    foot(c, 'L', [(0, 0.32, 0, 0, 6, 10, 0), (0.6, 0.22, 0, 0, 8, 0, 0), (3.0, 0.22, 0, 0, 8, 0, 0)])
    foot(c, 'R', [(0, 0.32, 0, 0, 6, 10, 0), (0.6, 0.22, 0, 0, 8, 0, 0), (3.0, 0.22, 0, 0, 8, 0, 0)])
    return c


def dejected():
    """Looks up at the roof, then hangs the head."""
    c = Clip('dejected', 3.0, False, READY)
    c.key(0.50, py=-0.10, pitch=10, sPitch=-6, hPitch=-26, handLX=0.42, handLY=-0.38, handLZ=0.10, handLP=-20, handLR=20)
    c.key(1.10, py=-0.11, hPitch=-22, sPitch=-4)
    c.key(1.70, py=-0.16, pitch=26, sPitch=22, hPitch=52, handLX=0.34, handLY=-0.42, handLZ=0.20)
    c.key(2.30, sPitch=25, hPitch=56, hYaw=6)
    c.key(3.00, py=-0.165, pitch=26, sPitch=23, hPitch=54, hYaw=0, handLX=0.34, handLY=-0.42, handLZ=0.20, handLP=-20, handLR=20)
    return c


CLIPS = [ready, lambda: shuffle('L'), lambda: shuffle('R'), butterfly, save_left, save_right, recovery, cover, celebrate, dejected]
