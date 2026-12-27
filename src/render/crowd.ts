import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ClubKit } from '../career/colours';
import { createRng } from '../sim/rng';
import type { Stands } from './director';

/** A modest European hall in meters: seats north and south, standing terraces behind both goals. */
export const STANDS = {
  north: { rows: 13, first: 18.4, base: 0.75, rise: 0.42, depth: 0.85, half: 31, pitch: 0.58 },
  south: { rows: 11, first: 18.4, base: 0.75, rise: 0.42, depth: 0.85, half: 31, pitch: 0.58 },
  east: { rows: 9, first: 33.2, base: 0.5, rise: 0.3, depth: 0.6, half: 14.5, pitch: 0.52 },
  west: { rows: 9, first: 33.2, base: 0.5, rise: 0.3, depth: 0.6, half: 14.5, pitch: 0.52 },
} as const;
export type Side = keyof typeof STANDS;
export const SIDES = Object.keys(STANDS) as Side[];

export interface Place {
  x: number;
  y: number;
  z: number;
  turn: number; // rotation so that the figure faces the ice
}

const AISLE = 10.4; // one stairway every so many meters

/** Every place to sit or stand. Aisles stay free. */
export function places(side: Side): Place[] {
  const s = STANDS[side];
  const list: Place[] = [];
  for (let row = 0; row < s.rows; row++) {
    const away = s.first + row * s.depth;
    const y = s.base + row * s.rise;
    for (let along = -s.half + s.pitch / 2; along < s.half; along += s.pitch) {
      if (Math.abs(((along + 100 * AISLE + AISLE / 2) % AISLE) - AISLE / 2) < 0.55) continue;
      if (side === 'north') list.push({ x: along, y, z: -away, turn: 0 });
      else if (side === 'south') list.push({ x: along, y, z: away, turn: Math.PI });
      else if (side === 'east') list.push({ x: away, y, z: along, turn: -Math.PI / 2 });
      else list.push({ x: -away, y, z: along, turn: Math.PI / 2 });
    }
  }
  return list;
}

/**
 * Body, featureless head, hat, scarf and two arms in one small mesh of at most 150 triangles.
 * `part` picks the colour, `lift` moves the arms. Part 4 is a scarf held up high, only there when it is shown.
 */
export function figure(): THREE.BufferGeometry {
  const piece = (g: THREE.BufferGeometry, part: number, lift: number) => {
    const geometry = g.index ? g.toNonIndexed() : g;
    const n = geometry.getAttribute('position').count;
    geometry.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    geometry.setAttribute('lift', new THREE.Float32BufferAttribute(new Float32Array(n).fill(lift), 1));
    geometry.deleteAttribute('uv');
    return geometry;
  };
  const arm = (side: number) => piece(new THREE.CylinderGeometry(0.072, 0.06, 0.5, 4, 2, true).rotateZ(side * 0.08).translate(side * 0.25, 0.66, 0.05), 0, side);
  return mergeGeometries([
    piece(new THREE.CylinderGeometry(0.2, 0.22, 0.62, 7, 1).scale(1.12, 1, 0.85).translate(0, 0.62, 0), 0, 0),
    piece(new THREE.CylinderGeometry(0.19, 0.16, 0.36, 5, 1, true).translate(0, 0.17, 0), 1, 0),
    piece(new THREE.SphereGeometry(0.118, 6, 4).scale(1, 1.15, 1).translate(0, 1.09, 0), 2, 0),
    piece(new THREE.SphereGeometry(0.132, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.115, -0.01), 3, 0),
    piece(new THREE.CylinderGeometry(0.125, 0.15, 0.1, 6, 1, true).translate(0, 0.96, 0), 3, 0),
    piece(new THREE.PlaneGeometry(0.72, 0.13).translate(0, 1.37, 0.05), 4, 0),
    arm(1), arm(-1),
  ])!;
}

const COATS = [0x141a26, 0x1c2433, 0x262b36, 0x2f3542, 0x39404d, 0x20262b, 0x453f3a, 0x59616e];
const SKIN = [0xc79f86, 0xa67c62, 0xd8b39a, 0x7d5a46];
const SECTIONS = { north: 3, south: 3, east: 1, west: 1 }; // so that a camera only draws the part it sees
const isGuest = (side: Side, z: number) => side === 'east' && z < -2;

/** Flags in the standing blocks: most behind the west goal, some with the visitors. */
const FLAGS = [
  ...[-11.5, -8.6, -5.4, -2.2, 1.4, 4.6, 7.9, 11.2].map((z, i) => ({ x: -(34 + (i % 3) * 1.5), y: 2.15 + (i % 3) * 0.75, z, guest: 0 })),
  ...[-12.4, -9.3, -6.4, -3.6].map((z, i) => ({ x: 34 + (i % 2) * 1.8, y: 2.15 + (i % 2) * 0.9, z, guest: 1 })),
];

export class Crowd {
  readonly group = new THREE.Group();
  private time = { value: 0 };
  // Home crowd and visitors' block feel different things about the same goal.
  private excite = { value: new THREE.Vector2() };
  private hands = { value: new THREE.Vector2() };
  private scarves = { value: 0 };
  private wave = { value: -10 }; // where the wave is on its way round the hall, in radians
  private rest = 0; // seconds until the next wave may start
  private stands: { mesh: THREE.InstancedMesh; side: Side; all: number }[] = [];
  private flags: THREE.InstancedMesh;
  private fill = 0.7;
  dense = true;

  constructor() {
    const geometry = figure();
    const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { time: this.time, excite: this.excite, hands: this.hands, scarves: this.scarves, wave: this.wave });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float part; attribute float lift; attribute vec3 trim; attribute vec3 skin; attribute vec3 soul;
          uniform float time; uniform vec2 excite; uniform vec2 hands; uniform float scarves; uniform float wave; varying vec3 tint;`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          float mine = mix(excite.x, excite.y, soul.z);
          float keen = clamp(mine * 1.5 - soul.y * 0.5, 0.0, 1.0);
          float off = mod(atan(instanceMatrix[3].z, instanceMatrix[3].x) - wave + 9.42478, 6.28319) - 3.14159;
          keen = max(keen, wave < -9.0 ? 0.0 : smoothstep(0.45, 0.0, abs(off)) * smoothstep(-0.6, 0.0, wave) * smoothstep(6.9, 6.3, wave));
          float grief = mix(hands.x, hands.y, soul.z) * step(soul.y, 0.72);
          float proud = scarves * step(soul.x, 0.42);
          float beat = time * (5.5 + soul.y * 2.0) + soul.x * 6.283;
          if (lift != 0.0) {
            float a = mix(keen * (2.3 + 0.35 * sin(beat)), 2.85, proud);
            vec2 p = transformed.xy - vec2(lift * 0.21, 0.88);
            float c = cos(a * lift), s = sin(a * lift);
            transformed.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + vec2(lift * 0.21, 0.88);
            // Both hands on the head, elbows out: shoulder, elbow, hand.
            float u = clamp(-p.y / 0.47, 0.0, 1.0) * 2.0;
            vec2 bent = u < 1.0 ? mix(vec2(0.2, 0.86), vec2(0.43, 1.03), u) : mix(vec2(0.43, 1.03), vec2(0.13, 1.21), u - 1.0);
            transformed.xy = mix(transformed.xy, vec2(bent.x * lift, bent.y + (p.x - lift * 0.04) * 0.8), grief);
          }
          if (part > 3.5) transformed = mix(vec3(0.0, 0.9, 0.0), transformed, proud);
          transformed.y += keen * (1.0 - grief) * 0.17 * abs(sin(beat));
          transformed.x += (0.025 * sin(time * 0.8 + soul.x * 40.0) + proud * 0.09 * sin(time * 2.1)) * transformed.y;
          transformed.z += grief * 0.08 * transformed.y;
          tint = part < 0.5 ? instanceColor.rgb : part < 1.5 ? vec3(0.012, 0.016, 0.028) : part < 2.5 ? skin : trim;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tint;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = tint;');
    };
    for (const side of SIDES) {
      const all = places(side);
      const n = SECTIONS[side];
      const half = STANDS[side].half;
      for (let section = 0; section < n; section++) {
        const list = shuffle(all.filter((p) => n === 1 || Math.min(n - 1, Math.floor(((p.x + half) / (half * 2)) * n)) === section));
        const own = geometry.clone();
        const mesh = new THREE.InstancedMesh(own, material, list.length);
        const at = new THREE.Object3D();
        const soul = new Float32Array(list.length * 3);
        const seed = section * 1709;
        list.forEach((p, i) => {
          at.position.set(p.x + (hash(seed + i) - 0.5) * 0.12, p.y - (side === 'north' || side === 'south' ? 0.06 : 0), p.z);
          at.rotation.y = p.turn + (hash(seed + i + 7) - 0.5) * 0.5;
          at.scale.setScalar(0.94 + hash(seed + i + 3) * 0.2);
          at.updateMatrix();
          mesh.setMatrixAt(i, at.matrix);
          soul.set([hash(seed + i + 11), hash(seed + i + 17), isGuest(side, p.z) ? 1 : 0], i * 3);
          mesh.setColorAt(i, new THREE.Color(COATS[Math.floor(hash(seed + i + 5) * COATS.length)]));
        });
        own.setAttribute('soul', new THREE.InstancedBufferAttribute(soul, 3));
        own.setAttribute('trim', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3));
        own.setAttribute('skin', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3));
        mesh.computeBoundingSphere();
        this.stands.push({ mesh, side, all: list.length });
        this.group.add(mesh);
      }
    }
    this.flags = this.createFlags();
    this.group.add(this.flags);
    this.setFill(this.fill);
  }

  /** Plain cloth in two colours. They go up with the mood of their block. */
  private createFlags() {
    const cloth = new THREE.PlaneGeometry(1.9, 1.15, 8, 2).translate(0.98, 2.3, 0).toNonIndexed();
    const pole = new THREE.CylinderGeometry(0.02, 0.02, 1.6, 4, 1, true).translate(0, 2.05, 0).toNonIndexed();
    const geometry = mergeGeometries([cloth, pole])!;
    const kind = new Float32Array(geometry.getAttribute('position').count).fill(1);
    kind.fill(0, 0, cloth.getAttribute('position').count);
    geometry.setAttribute('pole', new THREE.BufferAttribute(kind, 1));
    geometry.setAttribute('second', new THREE.InstancedBufferAttribute(new Float32Array(FLAGS.length * 3), 3));
    geometry.setAttribute('guest', new THREE.InstancedBufferAttribute(Float32Array.from(FLAGS, (f) => f.guest), 1));
    const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { time: this.time, excite: this.excite });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float pole; attribute vec3 second; attribute float guest;
          uniform float time; uniform vec2 excite; varying vec3 tint; varying vec3 other; varying float height;`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          float up = smoothstep(0.16, 0.5, mix(excite.x, excite.y, guest));
          float phase = instanceMatrix[3].z * 1.7;
          float swing = sin(time * 2.6 + phase) * 0.5 * up;
          height = position.y;
          if (pole < 0.5) transformed.z += sin(position.x * 3.4 - time * 7.0 + phase) * 0.13 * position.x;
          transformed.xy = vec2(transformed.x * cos(swing) - (transformed.y - 1.2) * sin(swing), transformed.x * sin(swing) + (transformed.y - 1.2) * cos(swing) + 1.2);
          transformed *= up; // rolled up while there is nothing to cheer about
          tint = pole > 0.5 ? vec3(0.25) : instanceColor.rgb;
          other = pole > 0.5 ? vec3(0.25) : second;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tint; varying vec3 other; varying float height;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = height > 2.3 ? tint : other;');
    };
    const mesh = new THREE.InstancedMesh(geometry, material, FLAGS.length);
    const at = new THREE.Object3D();
    FLAGS.forEach(({ x, y, z }, i) => {
      at.position.set(x, y - 0.6, z);
      at.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
      mesh.setColorAt(i, new THREE.Color(0xffffff));
    });
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Scarves and flags: the home club everywhere, the visitors stand together behind the east goal. */
  dress(visitors: ClubKit, home: ClubKit) {
    const color = new THREE.Color();
    const at = new THREE.Matrix4();
    const ours = [home.jersey, home.jersey, home.trim, home.dark];
    const theirs = [visitors.jersey, visitors.jersey, visitors.trim];
    this.stands.forEach(({ mesh, side, all }, stand) => {
      const trim = mesh.geometry.getAttribute('trim') as THREE.InstancedBufferAttribute;
      const skin = mesh.geometry.getAttribute('skin') as THREE.InstancedBufferAttribute;
      for (let i = 0; i < all; i++) {
        const h = i + stand * 1709;
        mesh.getMatrixAt(i, at);
        const pick = (list: number[], n: number) => list[Math.floor(hash(h + n) * list.length)];
        color.set(isGuest(side, at.elements[14]) ? pick(theirs, 29) : hash(h + 23) < 0.7 ? pick(ours, 29) : pick(COATS, 31));
        trim.setXYZ(i, color.r, color.g, color.b);
        color.set(pick(SKIN, 37)).multiplyScalar(0.8);
        skin.setXYZ(i, color.r, color.g, color.b);
      }
      trim.needsUpdate = skin.needsUpdate = true;
    });
    const second = this.flags.geometry.getAttribute('second') as THREE.InstancedBufferAttribute;
    FLAGS.forEach(({ guest }, i) => {
      const kit = guest ? visitors : home;
      this.flags.setColorAt(i, color.set(i % 3 === 2 ? kit.trim : kit.jersey));
      color.set(i % 3 === 2 ? kit.jersey : i % 3 ? kit.dark : kit.trim);
      second.setXYZ(i, color.r, color.g, color.b);
    });
    this.flags.instanceColor!.needsUpdate = second.needsUpdate = true;
  }

  /** 0..1: how many places are taken. */
  setFill(fill: number) {
    this.fill = fill;
    for (const { mesh, all } of this.stands) mesh.count = Math.round(all * fill * (this.dense ? 1 : 0.45));
    this.flags.count = fill < 0.3 ? 0 : FLAGS.length;
  }

  setDense(dense: boolean) {
    this.dense = dense;
    this.setFill(this.fill);
  }

  /** `want` is what the match deserves right now; the crowd rises fast and settles slowly. */
  update(dt: number, want: Stands, calm: boolean) {
    const towards = (now: number, to: number, up: number, down: number) => now + (to - now) * (1 - Math.exp(-dt * (to > now ? up : down)));
    const { value: mood } = this.excite;
    const limit = calm ? 0.35 : 1;
    mood.set(towards(mood.x, Math.min(limit, want.cheer[0]), 5, 0.9), towards(mood.y, Math.min(limit, want.cheer[1]), 5, 0.9));
    this.hands.value.set(towards(this.hands.value.x, want.hands[0], 6, 2.5), towards(this.hands.value.y, want.hands[1], 6, 2.5));
    this.scarves.value = towards(this.scarves.value, want.scarves, 4, 1.5);
    if (calm) return void (this.wave.value = -10);
    this.time.value += dt;
    // Once round the hall in about nine seconds; a wave under way is finished even if the lead is gone.
    this.rest -= dt;
    if (this.wave.value > -9) {
      this.wave.value += dt * 0.75;
      if (this.wave.value > 6.9) [this.wave.value, this.rest] = [-10, 25];
    } else if (want.wave && this.rest <= 0) this.wave.value = -0.6;
  }
}

const hash = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Stable order, so that a half full stand looks the same every evening. */
function shuffle<T>(list: T[]): T[] {
  const rng = createRng(42);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
