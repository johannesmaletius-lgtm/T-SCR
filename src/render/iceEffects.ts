import * as THREE from 'three';
import { GOAL, RINK } from '../sim/rink';
import { DT } from '../sim/state';
import type { MatchState, Skater } from '../sim/types';
import type { Vec } from '../sim/vec';

const FLAKES = 700;
const MARKS = 1400;
const MARK_LIFE = 16; // seconds until a skate mark has healed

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
}

/** Snow, skate marks and the goal lamp. Everything is derived from the match state. */
export class IceEffects {
  readonly group = new THREE.Group();
  dense = true; // fewer flakes in the low quality setting
  private trails = new Map<string, Trail>();
  private tick = -1;
  private time = { value: 0 };

  private flake = 0;
  private flakeVel = new Float32Array(FLAKES * 3);
  private flakePos = new THREE.BufferAttribute(new Float32Array(FLAKES * 3).fill(-9), 3);
  private flakeLook = new THREE.BufferAttribute(new Float32Array(FLAKES * 2), 2); // life 0..1, size

  private mark = 0;
  private markPos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3);
  private markLook = new THREE.BufferAttribute(new Float32Array(MARKS * 8).fill(-99), 2); // birth, strength

  private lamps: { bulb: THREE.MeshBasicMaterial; glow: THREE.MeshBasicMaterial }[] = [];

  constructor() {
    const snow = new THREE.BufferGeometry();
    snow.setAttribute('position', this.flakePos);
    snow.setAttribute('look', this.flakeLook);
    const points = new THREE.Points(snow, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec2 look; varying float life;
        void main() {
          life = look.x;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = life > 0.0 ? look.y * (1.6 - 0.6 * life) * 1400.0 / -p.z : 0.0;
        }`,
      fragmentShader: `
        varying float life;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(1.0), smoothstep(1.0, 0.2, d) * life * 0.7);
        }`,
    }));

    const marks = new THREE.BufferGeometry();
    marks.setAttribute('position', this.markPos);
    marks.setAttribute('look', this.markLook);
    const index: number[] = [];
    for (let i = 0; i < MARKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    marks.setIndex(index);
    const scratches = new THREE.Mesh(marks, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { time: this.time },
      vertexShader: `
        attribute vec2 look; uniform float time; varying float alpha;
        void main() {
          alpha = look.y * clamp(1.0 - (time - look.x) / ${MARK_LIFE.toFixed(1)}, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying float alpha;
        void main() { gl_FragColor = vec4(0.52, 0.64, 0.78, alpha); }`,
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
    this.tick = -1;
    this.flakePos.array.fill(-9);
    this.flakeLook.array.fill(0);
    this.markLook.array.fill(-99);
    this.flakePos.needsUpdate = this.flakeLook.needsUpdate = this.markLook.needsUpdate = true;
  }

  /** Runs on match time, so a paused match also freezes the snow. */
  update(state: MatchState, calm: boolean) {
    const ticks = this.tick < 0 ? 0 : state.tick - this.tick;
    const first = this.tick < 0;
    this.tick = state.tick;
    this.light(state, calm);
    if (!first && ticks <= 0) return;
    const dt = Math.min(ticks * DT, 0.1);
    this.time.value += dt;
    this.fall(dt);
    for (const s of state.skaters) this.follow(s, ticks);
    this.flakePos.needsUpdate = this.flakeLook.needsUpdate = true;
    this.markPos.needsUpdate = this.markLook.needsUpdate = true;
  }

  private follow(s: Skater, ticks: number) {
    const trail = this.trails.get(s.id);
    const moved = trail ? Math.hypot(s.pos.x - trail.from.x, s.pos.z - trail.from.z) : 0;
    if (!s.onIce || !trail || moved > 2.5) {
      // New on the ice, or moved to a faceoff: start a fresh trail.
      if (s.onIce) this.trails.set(s.id, { vel: { ...s.vel }, from: { ...s.pos }, foot: 1 });
      else this.trails.delete(s.id);
      return;
    }
    if (ticks > 6) return; // fast-forward
    const hard = s.role === 'G' ? 0 : scrape(s, trail.vel);
    if (hard > 0) this.spray(s, trail.vel, hard);
    // One cut per stride and foot; stops and turns shave a denser, wider patch.
    if (moved > (hard > 0 ? 0.12 : s.anim === 'push' ? 0.55 : 0.8)) {
      this.scratch(s, trail, hard);
      trail.from = { ...s.pos };
      trail.foot = trail.foot === 1 ? -1 : 1;
    }
    trail.vel = { ...s.vel };
  }

  private scratch(s: Skater, trail: Trail, hard: number) {
    const dx = s.pos.x - trail.from.x;
    const dz = s.pos.z - trail.from.z;
    const l = Math.hypot(dx, dz) || 1;
    let ux = dx / l;
    let uz = dz / l;
    const offset = trail.foot * (0.16 + Math.random() * 0.06);
    const cx = s.pos.x - uz * offset;
    const cz = s.pos.z + ux * offset;
    let length = l * 0.75;
    let width = 0.022;
    if (hard > 0) {
      [ux, uz] = [-uz, ux]; // blades sideways
      length = 0.34;
      width = 0.07 + hard * 0.05;
    } else if (s.anim === 'push') {
      const out = trail.foot * 0.3; // strokes point outwards
      [ux, uz] = [ux * Math.cos(out) - uz * Math.sin(out), ux * Math.sin(out) + uz * Math.cos(out)];
    }
    const hx = (ux * length) / 2;
    const hz = (uz * length) / 2;
    const wx = (-uz * width) / 2;
    const wz = (ux * width) / 2;
    const i = this.mark;
    this.mark = (this.mark + 1) % MARKS;
    this.markPos.setXYZ(i * 4, cx - hx - wx, 0.008, cz - hz - wz);
    this.markPos.setXYZ(i * 4 + 1, cx + hx - wx, 0.008, cz + hz - wz);
    this.markPos.setXYZ(i * 4 + 2, cx - hx + wx, 0.008, cz - hz + wz);
    this.markPos.setXYZ(i * 4 + 3, cx + hx + wx, 0.008, cz + hz + wz);
    const strength = hard > 0 ? 0.3 : s.anim === 'push' ? 0.55 : 0.35;
    for (let j = 0; j < 4; j++) this.markLook.setXY(i * 4 + j, this.time.value, strength);
  }

  /** Snow flies on in the direction the skater was travelling. */
  private spray(s: Skater, before: Vec, hard: number) {
    const count = Math.ceil(hard * (this.dense ? 9 : 3));
    const speed = Math.hypot(before.x, before.z);
    const ux = before.x / speed;
    const uz = before.z / speed;
    for (let n = 0; n < count; n++) {
      const i = this.flake;
      this.flake = (this.flake + 1) % FLAKES;
      const side = (Math.random() - 0.5) * 2;
      const push = (0.5 + Math.random() * 0.6) * Math.min(speed, 7) * (0.5 + hard * 0.4);
      this.flakePos.setXYZ(i, s.pos.x + ux * 0.25 - uz * side * 0.3, 0.03, s.pos.z + uz * 0.25 + ux * side * 0.3);
      this.flakeVel.set([ux * push - uz * side * 1.3, (0.6 + Math.random() * 2.2) * (0.4 + hard), uz * push + ux * side * 1.3], i * 3);
      this.flakeLook.setXY(i, 1, 0.05 + Math.random() * 0.08);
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
      this.flakeLook.setX(i, Math.max(0, life - dt * 1.7));
    }
  }

  private light(state: MatchState, calm: boolean) {
    const end = state.phase === 'goal' ? Math.sign(state.puck.pos.x) : 0;
    // A soft swell of under two beats a second, or a steady light with reduced motion.
    const level = calm ? 0.8 : 0.72 + 0.28 * Math.sin((3 - state.timer) * 10);
    this.lamps.forEach(({ bulb, glow }, i) => {
      const on = end === (i === 0 ? 1 : -1);
      bulb.color.setHex(on ? 0xff2430 : 0x3a0d10);
      glow.opacity = on ? 0.5 * level : 0;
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
