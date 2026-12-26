import * as THREE from 'three';
import type { Skater } from '../sim/types';
import { clamp } from '../sim/vec';
import { pickClip } from './modelContract';
import {
  LAYERS, SLAP_FROM, approach, checkClip, goalieBase, hitClip, mirrorClip, passClip, saveClip, sideways, skaterBase, strideRate,
  type Layer, type LayerName, type MotionContext, type Weights,
} from './motion';

const UPPER = /^(spine|chest|neck|head|hem|clavicle|upperArm|foreArm|foreTwist|hand|fingers|thumb|stick|grip)/;
const STRIDES = ['push', 'sprint', 'crossLeft', 'crossRight'];
const NOMINAL_BLADE = new THREE.Vector3(0.28, 0, 0.75); // where the simulation carries the puck

export interface ClipParts {
  duration: number;
  lower: THREE.AnimationClip;
  upper: THREE.AnimationClip;
}

/** Splits every clip at the waist once per model, so stick work can run over any skating clip. */
export function splitClips(clips: THREE.AnimationClip[]): Map<string, ClipParts> {
  return new Map(clips.map((clip) => {
    const part = (upper: boolean) =>
      new THREE.AnimationClip(`${clip.name}:${upper ? 'upper' : 'lower'}`, clip.duration, clip.tracks.filter((t) => UPPER.test(t.name) === upper));
    return [clip.name, { duration: clip.duration, lower: part(false), upper: part(true) }];
  }));
}

interface Track {
  duration: number;
  lower: THREE.AnimationAction;
  upper: THREE.AnimationAction;
  time: number;
  weight: number; // base layer
}

interface Playing {
  layer: Layer;
  name: LayerName;
  time: number;
  weight: number;
  out: boolean;
}

interface Pose { p: THREE.Vector3; q: THREE.Quaternion }
const pose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });

interface Arm { upper: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone; grip: THREE.Bone; offset: Pose; rest: THREE.Vector3; moved: boolean }

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Drives one figure: skating clips blended by speed and curve, stick work layered on the upper body,
 * then hands pulled onto the stick, head towards the puck and a lean into every change of speed.
 */
export class Animator {
  private mixer: THREE.AnimationMixer;
  private tracks = new Map<string, Track>();
  private names: string[];
  private layers: Playing[] = [];
  private bones = new Map<string, THREE.Bone>();
  private arms: Arm[] = [];
  private poses = [pose(), pose(), pose(), pose(), pose()];
  private phase = Math.random(); // visual only
  private clock = Math.random() * 3;
  private dribble = 0;
  private facing: number | null = null;
  private turn = 0;
  private vel = new THREE.Vector2();
  private accel = new THREE.Vector2();
  private jolt = 0;
  private look = 0;
  private lastAnim = '';
  private lastCharge = -1;
  private calling = false;
  private carrying = false;
  private mood: MotionContext['mood'] = null;
  /** Rendered blade minus the point where the simulation carries the puck, in the figure's own frame. */
  readonly blade = new THREE.Vector3();
  bladeDown = 1;

  constructor(private model: THREE.Object3D, clips: Map<string, ClipParts>, private mirrored: boolean, private goalie: boolean) {
    this.mixer = new THREE.AnimationMixer(model);
    this.names = [...clips.keys()];
    model.traverse((o) => (o as THREE.Bone).isBone && this.bones.set(o.name, o as THREE.Bone));
    for (const [name, parts] of clips) {
      const start = (clip: THREE.AnimationClip) => {
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce, 1); // times are set by hand
        action.clampWhenFinished = true;
        action.play().setEffectiveWeight(0);
        action.paused = true;
        return action;
      };
      this.tracks.set(name, { duration: parts.duration, lower: start(parts.lower), upper: start(parts.upper), time: 0, weight: 0 });
    }
    this.findArms();
    const first = this.tracks.get(this.resolve(goalie ? 'ready' : 'idle'));
    if (first) first.weight = 1;
  }

  private resolve(name: string): string {
    const wanted = this.mirrored ? mirrorClip(name) : name;
    if (this.tracks.has(wanted)) return wanted;
    return pickClip(wanted, this.names) ?? '';
  }

  /** Hand and grip coincide in every authored frame; that offset is measured once. */
  private findArms() {
    const idle = this.tracks.get(this.resolve(this.goalie ? 'ready' : 'idle'));
    if (!idle) return;
    idle.lower.setEffectiveWeight(1);
    idle.upper.setEffectiveWeight(1);
    this.mixer.update(0);
    for (const side of ['L', 'R']) {
      const [upper, fore, hand, grip] = ['upperArm', 'foreArm', 'hand', 'grip'].map((n) => this.bones.get(n + side));
      if (!upper || !fore || !hand || !grip) continue;
      const h = this.locate(hand, pose());
      const g = this.locate(grip, pose());
      const inverse = g.q.clone().invert();
      this.arms.push({ upper, fore, hand, grip, rest: new THREE.Vector3(), moved: false, offset: { p: h.p.sub(g.p).applyQuaternion(inverse), q: inverse.clone().multiply(h.q) } });
    }
  }

  /** Position and rotation inside the model, without the mirroring of right-handed skaters. */
  private locate(bone: THREE.Object3D, out: Pose): Pose {
    out.p.copy(bone.position);
    out.q.copy(bone.quaternion);
    for (let o = bone.parent; o && o !== this.model; o = o.parent) {
      out.p.applyQuaternion(o.quaternion).add(o.position);
      out.q.premultiply(o.quaternion);
    }
    return out;
  }

  play(name: LayerName) {
    const layer = LAYERS[name];
    for (const p of this.layers) p.out = true;
    this.layers.push({ layer, name, time: 0, weight: 0, out: false });
  }

  private active(): Playing | undefined {
    return this.layers.find((p) => !p.out);
  }

  private release(...names: LayerName[]) {
    for (const p of this.layers) if (names.includes(p.name)) p.out = true;
  }

  update(s: Skater, dt: number, c: MotionContext) {
    this.measure(s, dt);
    if (this.goalie) this.goalieActions(s, c);
    else this.skaterActions(s, c);

    const speed = this.vel.length();
    const base = this.goalie ? goalieBase(s) : skaterBase(s, { speed, turn: this.turn }, c);
    // The mixer only writes what has changed, so a shoulder that gave way goes back first.
    for (const arm of this.arms) if (arm.moved) arm.upper.position.copy(arm.rest);
    this.advance(base, speed, dt);
    this.mixer.update(0);
    this.lean(dt);
    this.watch(s, c, dt);
    this.holdStick();
    this.measureBlade();
  }

  private measure(s: Skater, dt: number) {
    if (this.facing === null) this.vel.set(s.vel.x, s.vel.z);
    if (dt > 0) {
      const d = this.facing === null ? 0 : Math.atan2(Math.sin(s.facing - this.facing), Math.cos(s.facing - this.facing));
      // A reset to a faceoff turns players on the spot; that is not a curve.
      this.turn = approach(this.turn, Math.abs(d) > 1 ? 0 : d / dt, 11, dt);
      v1.set(s.vel.x - this.vel.x, s.vel.z - this.vel.y, 0);
      // The pose can follow the impact a frame later, so the peak lingers briefly.
      this.jolt = Math.max(v1.length(), this.jolt * Math.exp(-6 * dt));
      v1.divideScalar(dt);
      if (v1.length() > 60) v1.setLength(60);
      this.accel.x = approach(this.accel.x, v1.x, 7, dt);
      this.accel.y = approach(this.accel.y, v1.y, 7, dt);
      this.vel.set(s.vel.x, s.vel.z);
    }
    this.facing = s.facing;
  }

  private setMood(mood: MotionContext['mood']) {
    if (mood === this.mood) return;
    this.mood = mood;
    if (mood) this.play(mood);
    else this.release('celebrate', 'kneeSlide', 'dejected');
  }

  private skaterActions(s: Skater, c: MotionContext) {
    this.setMood(c.mood);
    const started = s.anim !== this.lastAnim || (s.animTime < 0.02 && ['pass', 'shoot', 'check'].includes(s.anim) && (this.active()?.time ?? 1) > 0.1);
    if (started) {
      if (s.anim === 'pass') this.play(passClip(s, c.puckVel));
      else if (s.anim === 'check') this.play(checkClip(Math.hypot(s.vel.x, s.vel.z)));
      else if (s.anim === 'recovery') this.play(hitClip(this.jolt));
      else if (s.anim === 'shoot') this.play(this.lastCharge >= SLAP_FROM ? 'shoot' : 'wrist');
      if (s.anim === 'stop') this.restart('stop');
    }
    const winding = this.active()?.name === 'shotCharge';
    if (s.charge >= 0 && c.carrying) {
      if (!winding && s.stun <= 0) this.play('shotCharge');
    } else if (winding) this.release('shotCharge');
    if (s.calling > 0 && !this.calling && !this.active()) this.play('call');
    if (c.carrying && !this.carrying && c.phase === 'play' && !this.active() && s.charge < 0) this.play('receive');
    this.calling = s.calling > 0;
    this.carrying = c.carrying;
    this.lastAnim = s.anim;
    this.lastCharge = s.charge;
  }

  private goalieActions(s: Skater, c: MotionContext) {
    this.setMood(c.mood);
    const now = this.active()?.name;
    const down = now === 'butterfly' || now === 'saveLeft' || now === 'saveRight';
    if (c.mood) {
      // Emotions win until the next faceoff.
    } else if (c.carrying) {
      if (now !== 'cover') this.play('cover');
    } else if (s.anim === 'butterfly') {
      if (!down) this.play(saveClip(s, c.puck, c.puckVel));
    } else if (down || now === 'cover') this.play('getUp');
    this.lastAnim = s.anim;
  }

  /** Something the simulation reports as an event rather than as a pose. */
  react(event: 'poke') {
    if (!this.active() || this.active()?.name === 'receive') this.play(event);
  }

  private restart(name: string) {
    const track = this.tracks.get(this.resolve(name));
    if (track && track.weight < 0.2) track.time = 0;
  }

  private advance(base: Weights, speed: number, dt: number) {
    // One-shots: the newest fades in, older ones fade out.
    let covered = 0;
    let coveredLegs = 0;
    for (const p of this.layers) {
      const track = this.tracks.get(this.resolve(p.layer.clip));
      const length = track?.duration ?? 0;
      p.time = p.name === 'shotCharge' && !p.out ? Math.max(0, this.lastCharge) * length : p.time + dt;
      if (!p.layer.hold && p.time > length - p.layer.fadeOut) p.out = true;
      p.weight = clamp(p.weight + (p.out ? -dt / p.layer.fadeOut : dt / p.layer.fadeIn), 0, 1);
    }
    this.layers = this.layers.filter((p) => !p.out || p.weight > 0);
    for (const track of this.tracks.values()) {
      track.lower.setEffectiveWeight(0);
      track.upper.setEffectiveWeight(0);
    }
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const p = this.layers[i];
      const track = this.tracks.get(this.resolve(p.layer.clip));
      if (!track) continue;
      const w = p.weight * p.weight * (3 - 2 * p.weight);
      const upper = w * (1 - covered);
      const legs = w * p.layer.legs * (1 - coveredLegs);
      covered += upper;
      coveredLegs += legs;
      // The same clip can fade out while it starts again: the newer one keeps the timeline.
      if (track.upper.getEffectiveWeight() > 0) {
        track.upper.setEffectiveWeight(track.upper.getEffectiveWeight() + upper);
        track.lower.setEffectiveWeight(track.lower.getEffectiveWeight() + legs);
        continue;
      }
      const t = Math.min(p.time, track.duration);
      track.upper.time = track.lower.time = t;
      track.upper.setEffectiveWeight(upper);
      track.lower.setEffectiveWeight(legs);
    }

    // Skating underneath.
    this.phase = (this.phase + dt * strideRate(speed)) % 1;
    this.clock += dt;
    const target = new Map<string, number>();
    for (const [name, w] of Object.entries(base)) {
      const key = this.resolve(name);
      target.set(key, (target.get(key) ?? 0) + w);
    }
    let sum = 0;
    for (const [name, track] of this.tracks) {
      track.weight = approach(track.weight, target.get(name) ?? 0, name === 'stop' ? 16 : 9, dt);
      if (track.weight < 0.002) track.weight = target.get(name) ? 0.002 : 0;
      sum += track.weight;
    }
    const handling = this.carrying && !this.goalie && this.tracks.has('dribble');
    this.dribble = approach(this.dribble, handling ? 0.95 - 0.35 * clamp((speed - 4) / 4, 0, 1) : 0, 8, dt);
    for (const [name, track] of this.tracks) {
      if (track.weight === 0 || sum === 0) continue;
      const w = track.weight / sum;
      const upper = w * (1 - covered) * (1 - this.dribble);
      const legs = w * (1 - coveredLegs);
      if (STRIDES.includes(name)) track.time = this.phase * track.duration;
      else if (name === 'stop') track.time = Math.min(track.duration, track.time + dt);
      else track.time = this.clock % track.duration;
      // A clip can be base and one-shot at once only while fading; the one-shot owns the time then.
      if (track.upper.getEffectiveWeight() + track.lower.getEffectiveWeight() === 0) track.upper.time = track.lower.time = track.time;
      track.upper.setEffectiveWeight(track.upper.getEffectiveWeight() + upper);
      track.lower.setEffectiveWeight(track.lower.getEffectiveWeight() + legs);
    }
    const dribble = this.tracks.get('dribble');
    if (dribble && this.dribble > 0.01) {
      dribble.upper.time = this.clock % dribble.duration;
      dribble.upper.setEffectiveWeight(this.dribble * (1 - covered));
    }
  }

  /** Bodies lean towards where the force comes from: into curves, back when braking. */
  private lean(dt: number) {
    if (this.goalie || dt === 0) return;
    const f = this.facing ?? 0;
    const ahead = this.accel.x * Math.cos(f) + this.accel.y * Math.sin(f);
    const right = sideways(f, { x: this.accel.x, z: this.accel.y });
    const roll = clamp(right * 0.011, -0.15, 0.15);
    const pitch = clamp(ahead * 0.007, -0.1, 0.09);
    this.model.rotation.set(approach(this.model.rotation.x, pitch, 10, dt), 0, approach(this.model.rotation.z, roll, 10, dt));
  }

  private watch(s: Skater, c: MotionContext, dt: number) {
    const head = this.bones.get('head');
    const neck = this.bones.get('neck');
    if (!head || !neck) return;
    const busy = this.active()?.name;
    const free = busy === 'celebrate' || busy === 'kneeSlide' || busy === 'dejected' || busy === 'recovery' || busy === 'knockdown' || busy === 'hipCheck' || busy === 'cover' ? 0 : 1;
    const dx = c.puck.x - s.pos.x;
    const dz = c.puck.z - s.pos.z;
    let angle = 0;
    if (free && Math.hypot(dx, dz) > 0.9) {
      const to = Math.atan2(dz, dx) - s.facing;
      const wrapped = Math.atan2(Math.sin(to), Math.cos(to));
      // Nobody turns the head like an owl: behind the back they look over the shoulder a little.
      angle = Math.abs(wrapped) > 2.3 ? 0 : clamp(wrapped, -1.05, 1.05);
    }
    this.look = approach(this.look, angle, 7, dt);
    if (Math.abs(this.look) < 0.01) return;
    const yaw = -this.look * (this.mirrored ? -1 : 1);
    this.spin(neck, yaw * 0.35);
    this.spin(head, yaw * 0.55);
  }

  /** Turns a bone around the vertical axis of the model. */
  private spin(bone: THREE.Bone, angle: number) {
    const parent = this.locate(bone.parent!, this.poses[4]).q;
    q1.setFromAxisAngle(UP, angle);
    bone.quaternion.premultiply(q2.copy(parent).invert().multiply(q1).multiply(parent));
  }

  /** Blending clips pulls hands off the shaft. The grip bones ride on the stick, so the arms are solved back to them. */
  private holdStick() {
    for (const arm of this.arms) {
      const [shoulder, elbow, wrist, grip, parent] = this.poses;
      this.locate(arm.grip, grip);
      const target = v1.copy(arm.offset.p).applyQuaternion(grip.q).add(grip.p);
      const handQ = grip.q.multiply(arm.offset.q);
      this.locate(arm.upper, shoulder);
      this.locate(arm.fore, elbow);
      this.locate(arm.hand, wrist);
      // Stickhandling can bring the top hand right to the shoulder, closer than an arm can fold: the shoulder gives way backwards.
      const fold = Math.abs(shoulder.p.distanceTo(elbow.p) - elbow.p.distanceTo(wrist.p)) + 0.012;
      const gap = v2.copy(shoulder.p).sub(target);
      arm.moved = gap.lengthSq() < fold * fold;
      if (arm.moved) {
        arm.rest.copy(arm.upper.position);
        const back = gap.z + Math.sqrt(gap.z * gap.z - gap.lengthSq() + fold * fold);
        this.locate(arm.upper.parent!, parent);
        arm.upper.position.add(v2.set(0, 0, -back).applyQuaternion(parent.q.invert()));
        this.locate(arm.upper, shoulder);
        this.locate(arm.fore, elbow);
        this.locate(arm.hand, wrist);
      }
      if (wrist.p.distanceToSquared(target) > 4e-6) {
        const a = shoulder.p.distanceTo(elbow.p);
        const b = elbow.p.distanceTo(wrist.p);
        const reach = v2.copy(target).sub(shoulder.p);
        const d = clamp(reach.length(), Math.abs(a - b) + 0.01, (a + b) * 0.998);
        reach.normalize();
        // Keep the elbow on the side where the clip has it.
        const bend = v3.copy(elbow.p).sub(shoulder.p);
        bend.addScaledVector(reach, -bend.dot(reach));
        if (bend.lengthSq() < 1e-6) bend.set(0, -1, 0).addScaledVector(reach, reach.y);
        bend.normalize();
        const along = (a * a - b * b + d * d) / (2 * d);
        const out = Math.sqrt(Math.max(0, a * a - along * along));
        const goal = bend.multiplyScalar(out).addScaledVector(reach, along).add(shoulder.p);
        const end = reach.multiplyScalar(d).add(shoulder.p);

        // Upper arm: swing the elbow onto its goal.
        const from = elbow.p.clone().sub(shoulder.p).normalize();
        q1.setFromUnitVectors(from, goal.clone().sub(shoulder.p).normalize());
        this.locate(arm.upper.parent!, parent);
        arm.upper.quaternion.premultiply(q2.copy(parent.q).invert().multiply(q1).multiply(parent.q));
        // Forearm: swing the wrist onto the grip.
        this.locate(arm.fore, elbow);
        this.locate(arm.hand, wrist);
        q1.setFromUnitVectors(wrist.p.sub(elbow.p).normalize(), end.clone().sub(elbow.p).normalize());
        this.locate(arm.fore.parent!, parent);
        arm.fore.quaternion.premultiply(q2.copy(parent.q).invert().multiply(q1).multiply(parent.q));
      }
      this.locate(arm.hand.parent!, parent);
      arm.hand.quaternion.copy(parent.q.invert().multiply(handQ));
    }
  }

  private measureBlade() {
    const stick = this.bones.get('stick');
    if (!stick) return;
    const { p } = this.locate(stick, this.poses[0]);
    this.bladeDown = clamp(1 - (p.y - 0.035) / 0.06, 0, 1);
    this.blade.copy(p).sub(NOMINAL_BLADE);
    if (this.mirrored) this.blade.x *= -1;
  }

  /** For tests: distance between each hand and its place on the stick. */
  gripError(): number {
    return Math.max(0, ...this.arms.map((arm) => {
      const g = this.locate(arm.grip, pose());
      const h = this.locate(arm.hand, pose());
      return arm.offset.p.clone().applyQuaternion(g.q).add(g.p).distanceTo(h.p);
    }));
  }
}
