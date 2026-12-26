import type { Phase, Skater } from '../sim/types';
import { clamp, type Vec } from '../sim/vec';

/**
 * Decides which clips a figure plays. Pure logic without three.js; `animator.ts` applies it.
 * Reads the simulation only, so matches stay deterministic.
 */
export interface MotionContext {
  phase: Phase;
  spot: Vec; // faceoff dot
  puck: Vec;
  puckVel: Vec;
  carrying: boolean;
  mood: 'celebrate' | 'kneeSlide' | 'dejected' | null; // after a goal and after the final whistle
}

export type Weights = Record<string, number>;

export interface Measured {
  speed: number; // m/s
  turn: number; // rad/s, positive = to the skater's right (like the simulation)
}

export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent approach. */
export const approach = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

const STRIDING = ['push', 'turnLeft', 'turnRight'];

/** Base layer of a skater: weights sum to 1. */
export function skaterBase(s: Skater, m: Measured, c: MotionContext): Weights {
  if (s.anim === 'stop') return { stop: 1 };
  const waiting = c.phase === 'faceoff' || c.phase === 'drop';
  if (waiting && m.speed < 0.6) {
    const atDot = Math.hypot(s.pos.x - c.spot.x, s.pos.z - c.spot.z) < 1.6;
    return atDot ? { faceoff: 1 } : { faceoff: 0.35, idle: 0.65 };
  }
  const moving = smooth(0.15, 1.1, m.speed);
  if (!STRIDING.includes(s.anim)) return { idle: 1 - moving, glide: moving };

  const side = m.turn > 0 ? 'Right' : 'Left';
  const rate = Math.abs(m.turn);
  // Quick changes of direction are carved on both edges, long curves are crossed over.
  const carve = smooth(3.6, 6, rate) * smooth(1.2, 3, m.speed);
  const cross = smooth(0.55, 1.5, rate) * smooth(2.2, 4, m.speed) * (1 - carve);
  const straight = 1 - carve - cross;
  const sprint = c.carrying ? 0 : smooth(6.0, 7.4, m.speed);
  return { [`turn${side}`]: carve, [`cross${side}`]: cross, push: straight * (1 - sprint), sprint: straight * sprint };
}

/** Stride cycles per second: short and quick from a standstill, long at speed, quicker again when sprinting. */
export const strideRate = (speed: number) => 1.08 + 0.34 * (1 - smooth(0, 4.5, speed)) + 0.2 * smooth(6, 8.6, speed);

/** Sideways speed in the figure's own frame, positive = to its right. */
export const sideways = (facing: number, v: Vec) => -v.x * Math.sin(facing) + v.z * Math.cos(facing);

export function goalieBase(s: Skater): Weights {
  const v = sideways(s.facing, s.vel);
  const w = smooth(0.25, 0.9, Math.abs(v));
  return { ready: 1 - w, [v > 0 ? 'shuffleRight' : 'shuffleLeft']: w };
}

/** Where a shot will pass the goalie: glove or blocker side, or straight into the pads. */
export function saveClip(g: Skater, puck: Vec, vel: Vec): 'butterfly' | 'saveLeft' | 'saveRight' {
  const speed = Math.hypot(vel.x, vel.z);
  const dx = g.pos.x - puck.x;
  const dz = g.pos.z - puck.z;
  const t = speed > 1 ? clamp((dx * vel.x + dz * vel.z) / (speed * speed), 0, 1.5) : 0;
  const off = sideways(g.facing, { x: puck.x + vel.x * t - g.pos.x, z: puck.z + vel.z * t - g.pos.z });
  if (Math.abs(off) < 0.2) return 'butterfly';
  return off > 0 ? 'saveRight' : 'saveLeft';
}

/** How each one-shot is layered: `legs` is how much of the lower body it takes over. */
export interface Layer {
  clip: string;
  legs: number;
  fadeIn: number;
  fadeOut: number;
  hold?: boolean; // stays on the last frame until released
}

const layer = (clip: string, legs: number, fadeIn = 0.06, fadeOut = 0.2, hold = false): Layer => ({ clip, legs, fadeIn, fadeOut, hold });

export const LAYERS = {
  pass: layer('pass', 0.35, 0.04),
  backhand: layer('backhand', 0.35, 0.04),
  receive: layer('receive', 0.1, 0.08),
  shotCharge: layer('shotCharge', 0.75, 0.1, 0.12, true),
  shoot: layer('shoot', 0.9, 0.035, 0.24),
  wrist: layer('wrist', 0.75, 0.035, 0.22),
  check: layer('check', 1, 0.05, 0.22),
  hipCheck: layer('hipCheck', 1, 0.05, 0.22),
  recovery: layer('recovery', 1, 0.05, 0.25),
  knockdown: layer('knockdown', 1, 0.05, 0.22),
  call: layer('call', 0, 0.12, 0.2),
  poke: layer('poke', 0.7, 0.05),
  celebrate: layer('celebrate', 1, 0.18, 0.35, true),
  kneeSlide: layer('kneeSlide', 1, 0.15, 0.35, true),
  dejected: layer('dejected', 1, 0.35, 0.35, true),
  butterfly: layer('butterfly', 1, 0.04, 0.1, true),
  saveLeft: layer('saveLeft', 1, 0.04, 0.1, true),
  saveRight: layer('saveRight', 1, 0.04, 0.1, true),
  cover: layer('cover', 1, 0.12, 0.1, true),
  getUp: layer('recovery', 1, 0.08, 0.15),
} satisfies Record<string, Layer>;

export type LayerName = keyof typeof LAYERS;

/** Passes to the far side of the stick leave from the back of the blade. */
export function passClip(s: Skater, puckVel: Vec): 'pass' | 'backhand' {
  const across = sideways(s.facing, puckVel) * (s.handedness === 'R' ? -1 : 1);
  return across > 0.35 * Math.hypot(puckVel.x, puckVel.z) ? 'backhand' : 'pass';
}

/** Fast hits (about one in four) are thrown with the hip, the rest with the shoulder. */
export const checkClip = (speed: number): 'check' | 'hipCheck' => (speed > 6.5 ? 'hipCheck' : 'check');

/** `jolt`: how much a hit changed the speed of the one who took it, in m/s. */
export const hitClip = (jolt: number): 'recovery' | 'knockdown' => (jolt > 2.9 ? 'knockdown' : 'recovery');

/** A shot charged past this is a slap shot, below it a wrist shot. */
export const SLAP_FROM = 0.4;

/** Clips named for a side have to swap when the model is mirrored. */
export function mirrorClip(name: string): string {
  if (name.endsWith('Left')) return `${name.slice(0, -4)}Right`;
  if (name.endsWith('Right')) return `${name.slice(0, -5)}Left`;
  return name;
}
