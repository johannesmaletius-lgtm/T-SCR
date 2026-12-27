import * as THREE from 'three';
import { GOAL, RINK } from '../sim/rink';
import { DT } from '../sim/state';
import type { MatchEvent, MatchState, Skater } from '../sim/types';
import type { Vec } from '../sim/vec';

const FLAKES = 1500;
const MARKS = 2600;
const MARK_LIFE = 15; // seconds until a skate mark has healed
const PLANTED = 0.145; // a foot below this height has its blade on the ice

/** How hard the edges cut, 0..1: full for a hockey stop, less for a sharp turn. */
export function scrape(s: Pick<Skater, 'anim' | 'vel'>, before: Vec): number {
  const speed = Math.hypot(before.x, before.z);
  if (speed < 1.5) return 0;
  const change = Math.hypot(s.vel.x - before.x, s.vel.z - before.z) / DT;
  const effort = Math.min(1, change / 16) * Math.min(1, speed / 5);
  if (s.anim === 'stop') return Math.max(0.45, effort);
  return s.anim === 'turnLeft' || s.anim === 'turnRight' ? effort * 0.5 : 0;
}

interface Trail {
  vel: Vec;
  from: Vec;
  foot: 1 | -1;
  blades: [Vec | null, Vec | null]; // where each skate last touched the ice
}

/** Both feet of a rigged figure in world coordinates, or null for the grey-box. */
export type Feet = (id: string) => [THREE.Vector3, THREE.Vector3] | null;

export interface Look {
  calm: boolean;
  alpha: number; // how far the picture is between two ticks
  feet?: Feet;
  scale: number; // pixels one meter takes at a distance of one meter
  lamp?: boolean; // replay: the puck is in the net although play is on
}

/** Snow, skate marks and the goal lamp. Everything is derived from the match state. */
export class IceEffects {
  readonly group = new THREE.Group();
  dense = true; // fewer flakes in the low quality setting
  private trails = new Map<string, Trail>();
  private tick = -1;
  private now = -1; // the same with the fraction, for smooth snow in slow motion
  private wiped = true;
  private heard = 0; // match events that already threw up snow
  private time = { value: 0 };
  private scale = { value: 1100 };

  private flake = 0;
  private flakeVel = new Float32Array(FLAKES * 3);
  private flakePos = new THREE.BufferAttribute(new Float32Array(FLAKES * 3).fill(-9), 3);
  private flakeLook = new THREE.BufferAttribute(new Float32Array(FLAKES * 3), 3); // life 0..1, size in meters, density

  private mark = 0;
  private markPos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3);
  private markLook = new THREE.BufferAttribute(new Float32Array(MARKS * 12).fill(-99), 3); // birth, strength, 1 for shaved ice

  private lamps: { bulb: THREE.MeshBasicMaterial; glow: THREE.MeshBasicMaterial }[] = [];

  constructor() {
    const snow = new THREE.BufferGeometry();
    snow.setAttribute('position', this.flakePos);
    snow.setAttribute('look', this.flakeLook);
    const points = new THREE.Points(snow, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { scale: this.scale },
      vertexShader: `
        attribute vec3 look; uniform float scale; varying float life; varying float density;
        void main() {
          life = look.x;
          density = look.z;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = life > 0.0 ? max(1.5, look.y * (1.7 - 0.7 * life) * scale / -p.z) : 0.0;
        }`,
      // White on white would not be seen: the lower half of every puff lies in its own shade.
      fragmentShader: `
        varying float life; varying float density;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float d = length(q) * 2.0;
          vec3 snow = mix(vec3(1.0), vec3(0.56, 0.67, 0.82), smoothstep(-0.1, 0.5, q.y + d * 0.12));
          gl_FragColor = vec4(snow, smoothstep(1.0, 0.0, d) * min(1.0, life * 1.6) * density);
        }`,
    }));

    const marks = new THREE.BufferGeometry();
    marks.setAttribute('position', this.markPos);
    marks.setAttribute('look', this.markLook);
    const corner = new Float32Array(MARKS * 8);
    for (let i = 0; i < MARKS; i++) corner.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
    marks.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    const index: number[] = [];
    for (let i = 0; i < MARKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    marks.setIndex(index);
    const scratches = new THREE.Mesh(marks, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { time: this.time },
      vertexShader: `
        attribute vec3 look; attribute vec2 corner; uniform float time; varying float alpha; varying float shaved; varying float across; varying vec2 ground;
        void main() {
          alpha = look.y * clamp(1.0 - (time - look.x) / ${MARK_LIFE.toFixed(1)}, 0.0, 1.0);
          shaved = look.z;
          across = corner.y;
          ground = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      // A cut is a thin grey-blue line. Shaved ice is a soft band of fine scratches with snow in it.
      fragmentShader: `
        varying float alpha; varying float shaved; varying float across; varying vec2 ground;
        void main() {
          float edge = smoothstep(0.0, 0.4, across) * smoothstep(1.0, 0.6, across);
          float fine = 0.5 + 0.5 * sin(across * 61.0 + sin(across * 23.0) * 2.5);
          float snow = 0.5 + 0.25 * sin(ground.x * 17.0 + ground.y * 9.0) + 0.25 * sin(ground.y * 21.0 - ground.x * 13.0);
          vec3 color = mix(vec3(0.6, 0.71, 0.83), mix(vec3(0.7, 0.79, 0.89), vec3(1.0), fine * (0.4 + 0.6 * snow)), shaved);
          gl_FragColor = vec4(color, alpha * mix(1.0, edge * (0.5 + 0.5 * snow), shaved));
        }`,
    }));
    // The buffers are rewritten in place, so bounds from the first frame would be wrong.
    points.frustumCulled = scratches.frustumCulled = false;
    this.group.add(scratches, points);

    for (const end of [1, -1]) {
      const bulb = new THREE.MeshBasicMaterial({ color: 0x3a0d10 });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 12), bulb);
      lamp.position.set(end * (RINK.halfLength + 0.15), 2.42, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 8), new THREE.MeshStandardMaterial({ color: 0x5c6b80 }));
      post.position.set(end * (RINK.halfLength + 0.2), 1.15, 0);
      const glow = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff2a36, transparent: true, opacity: 0, depthWrite: false });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), glow);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(end * GOAL.line, 0.009, 0);
      this.group.add(lamp, post, pool);
      this.lamps.push({ bulb, glow });
    }
  }

  reset() {
    this.trails.clear();
    this.tick = this.now = -1;
    this.heard = 0;
    this.wiped = true;
    this.flakePos.array.fill(-9);
    this.flakeLook.array.fill(0);
    this.markLook.array.fill(-99);
    this.flakePos.needsUpdate = this.flakeLook.needsUpdate = this.markLook.needsUpdate = true;
  }

  /** Runs on match time, so a paused match also freezes the snow and a replay slows it down. */
  update(state: MatchState, look: Look) {
    const now = state.tick + look.alpha;
    // A replay goes back in time: marks and snow stay, but nobody draws a line across the rink.
    const first = this.now < 0 || now < this.now - 1;
    const ticks = first ? 0 : state.tick - this.tick;
    const dt = first ? 0 : Math.min(Math.max(0, now - this.now) * DT, 0.1);
    this.scale.value = look.scale;
    this.light(state, look);
    if (first) {
      this.trails.clear();
      if (state.events.length) this.heard = state.events.length;
    } else if (dt === 0 && ticks <= 0) return;
    this.now = now;
    this.tick = state.tick;
    this.time.value += dt;
    this.fall(dt);
    if (ticks > 0 || first) {
      const from = this.mark;
      for (const s of state.skaters) this.follow(s, ticks, look.feet?.(s.id) ?? null);
      if (ticks <= 6) for (const e of state.events.slice(this.heard)) this.burst(e, state);
      if (state.events.length) this.heard = state.events.length;
      this.upload(from);
    }
    this.flakePos.needsUpdate = this.flakeLook.needsUpdate = true;
  }

  /** Only the marks that are new go to the graphics card. */
  private upload(from: number) {
    if (from === this.mark) return;
    for (const buffer of [this.markPos, this.markLook]) {
      const add = (a: number, b: number) => buffer.addUpdateRange(a * 4 * buffer.itemSize, (b - a) * 4 * buffer.itemSize);
      if (this.wiped) buffer.clearUpdateRanges(); // everything has to go over once
      else if (this.mark > from) add(from, this.mark);
      else {
        add(from, MARKS);
        add(0, this.mark);
      }
      buffer.needsUpdate = true;
    }
    this.wiped = false;
  }

  private follow(s: Skater, ticks: number, feet: ReturnType<Feet>) {
    const trail = this.trails.get(s.id);
    const moved = trail ? Math.hypot(s.pos.x - trail.from.x, s.pos.z - trail.from.z) : 0;
    if (!s.onIce || !trail || moved > 2.5) {
      // New on the ice, or moved to a faceoff: start a fresh trail.
      if (s.onIce) this.trails.set(s.id, { vel: { ...s.vel }, from: { ...s.pos }, foot: 1, blades: [null, null] });
      else this.trails.delete(s.id);
      return;
    }
    if (ticks > 6) return; // fast-forward
    const hard = s.role === 'G' ? 0 : scrape(s, trail.vel);
    if (hard > 0) this.spray(s.pos, trail.vel, hard, 0.25);
    if (s.role !== 'G' && feet) this.cut(s, trail, hard, feet);
    // Without a rig: one cut per stride and foot.
    else if (moved > (s.anim === 'push' ? 0.55 : 0.8)) {
      this.scratch(s, trail);
      trail.from = { ...s.pos };
      trail.foot = trail.foot === 1 ? -1 : 1;
    }
    if (feet) trail.from = { ...s.pos };
    trail.vel = { ...s.vel };
  }

  /** Draws the way of both skates for as long as they are down. */
  private cut(s: Skater, trail: Trail, hard: number, feet: [THREE.Vector3, THREE.Vector3]) {
    feet.forEach((foot, i) => {
      const last = trail.blades[i];
      const at = { x: foot.x, z: foot.z };
      const way = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      if (foot.y > PLANTED || way > 1.5) {
        // Lifted at speed: a little snow from the push.
        if (last && this.dense && s.anim === 'push' && Math.hypot(s.vel.x, s.vel.z) > 4) this.spray(last, trail.vel, 0.12, 0, 2);
        trail.blades[i] = null;
        return;
      }
      if (!last) trail.blades[i] = at;
      else if (way > (hard > 0 ? 0.14 : 0.36)) {
        this.line(last, at, hard > 0 ? 0.2 + hard * 0.12 : 0.02, hard > 0 ? 0.25 + hard * 0.45 : 0.55, hard > 0);
        trail.blades[i] = at;
      }
    });
  }

  private scratch(s: Skater, trail: Trail) {
    const dx = s.pos.x - trail.from.x;
    const dz = s.pos.z - trail.from.z;
    const l = Math.hypot(dx, dz) || 1;
    let ux = dx / l;
    let uz = dz / l;
    const offset = trail.foot * (0.16 + Math.random() * 0.06);
    const cx = s.pos.x - uz * offset;
    const cz = s.pos.z + ux * offset;
    if (s.anim === 'push') {
      const out = trail.foot * 0.3; // strokes point outwards
      [ux, uz] = [ux * Math.cos(out) - uz * Math.sin(out), ux * Math.sin(out) + uz * Math.cos(out)];
    }
    const h = l * 0.375;
    this.line({ x: cx - ux * h, z: cz - uz * h }, { x: cx + ux * h, z: cz + uz * h }, 0.022, s.anim === 'push' ? 0.55 : 0.35, false);
  }

  private line(a: Vec, b: Vec, width: number, strength: number, shaved: boolean) {
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const wx = (-(b.z - a.z) / l) * width * 0.5;
    const wz = ((b.x - a.x) / l) * width * 0.5;
    const i = this.mark * 4;
    this.mark = (this.mark + 1) % MARKS;
    this.markPos.setXYZ(i, a.x - wx, 0.008, a.z - wz);
    this.markPos.setXYZ(i + 1, b.x - wx, 0.008, b.z - wz);
    this.markPos.setXYZ(i + 2, a.x + wx, 0.008, a.z + wz);
    this.markPos.setXYZ(i + 3, b.x + wx, 0.008, b.z + wz);
    for (let j = 0; j < 4; j++) this.markLook.setXYZ(i + j, this.time.value, strength, shaved ? 1 : 0);
  }

  /** Snow flies on in the direction the skater was travelling: grains, and a cloud that hangs behind them. */
  private spray(at: Vec, before: Vec, hard: number, ahead: number, most = this.dense ? 16 : 3) {
    const count = Math.min(most, Math.ceil(hard * 16));
    const speed = Math.hypot(before.x, before.z) || 1;
    const ux = before.x / speed;
    const uz = before.z / speed;
    for (let n = 0; n < count; n++) {
      const cloud = this.dense && n % 4 === 3;
      const side = (Math.random() - 0.5) * 2;
      const push = (0.5 + Math.random() * 0.6) * Math.min(speed, 7) * (0.5 + hard * 0.4) * (cloud ? 0.6 : 1);
      this.throwUp(at.x + ux * ahead - uz * side * 0.3, at.z + uz * ahead + ux * side * 0.3,
        ux * push - uz * side * 1.3, (0.6 + Math.random() * (cloud ? 0.9 : 2.3)) * (0.4 + hard), uz * push + ux * side * 1.3, cloud ? 0.35 + Math.random() * 0.3 : 0.025 + Math.random() ** 2 * 0.06, cloud ? 0.26 : 0.9);
    }
  }

  private throwUp(x: number, z: number, vx: number, vy: number, vz: number, size: number, density: number) {
    const i = this.flake;
    this.flake = (this.flake + 1) % FLAKES;
    this.flakePos.setXYZ(i, x, 0.04, z);
    this.flakeVel.set([vx, vy, vz], i * 3);
    this.flakeLook.setXYZ(i, 1, size, density);
  }

  /** Blades digging in behind a shot, bodies meeting, pads hitting the ice. */
  private burst(e: MatchEvent, state: MatchState) {
    const count = e.type === 'check' ? 14 : e.type === 'shot' ? 9 : e.type === 'save' ? 10 : 0;
    const along = e.type === 'shot' ? state.puck.vel : { x: 0, z: 0 };
    for (let n = 0; n < (this.dense ? count : Math.ceil(count / 3)); n++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 1.6;
      this.throwUp(e.pos.x + Math.cos(a) * 0.2, e.pos.z + Math.sin(a) * 0.2, Math.cos(a) * r + along.x * 0.09, 0.7 + Math.random() * 1.5, Math.sin(a) * r + along.z * 0.09, 0.025 + Math.random() ** 2 * 0.06, 0.9);
    }
  }

  private fall(dt: number) {
    const v = this.flakeVel;
    for (let i = 0; i < FLAKES; i++) {
      const life = this.flakeLook.getX(i);
      if (life <= 0) continue;
      v[i * 3 + 1] -= 7 * dt;
      const drag = Math.exp(-2.2 * dt);
      v[i * 3] *= drag;
      v[i * 3 + 2] *= drag;
      const y = Math.max(0.02, this.flakePos.getY(i) + v[i * 3 + 1] * dt);
      this.flakePos.setXYZ(i, this.flakePos.getX(i) + v[i * 3] * dt, y, this.flakePos.getZ(i) + v[i * 3 + 2] * dt);
      this.flakeLook.setX(i, Math.max(0, life - dt * 1.5));
    }
  }

  private light(state: MatchState, { calm, lamp, alpha }: Look) {
    const end = state.phase === 'goal' || lamp ? Math.sign(state.puck.pos.x) : 0;
    // A soft swell of under two beats a second, or a steady light with reduced motion.
    const level = calm ? 0.8 : 0.72 + 0.28 * Math.sin((state.tick + alpha) / 6);
    this.lamps.forEach(({ bulb, glow }, i) => {
      const on = end === (i === 0 ? 1 : -1);
      bulb.color.setHex(on ? 0xff2430 : 0x3a0d10);
      glow.opacity = on ? 0.36 * level : 0;
    });
  }
}

let glowMap: THREE.CanvasTexture | null = null;
function glowTexture() {
  if (glowMap) return glowMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return (glowMap = new THREE.CanvasTexture(canvas));
}
