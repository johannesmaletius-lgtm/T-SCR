import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../sim/rng';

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

/** Body, featureless head, hat, scarf and two arms in one small mesh. `part` picks the colour, `lift` moves the arms. */
function figure(): THREE.BufferGeometry {
  const piece = (g: THREE.BufferGeometry, part: number, lift: number) => {
    const geometry = g.index ? g.toNonIndexed() : g;
    const n = geometry.getAttribute('position').count;
    geometry.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    geometry.setAttribute('lift', new THREE.Float32BufferAttribute(new Float32Array(n).fill(lift), 1));
    geometry.deleteAttribute('uv');
    return geometry;
  };
  const arm = (side: number) => {
    const g = new THREE.CylinderGeometry(0.072, 0.06, 0.5, 6, 1);
    g.rotateZ(side * 0.08);
    g.translate(side * 0.25, 0.66, 0.05);
    return piece(g, 0, side);
  };
  return mergeGeometries([
    piece(new THREE.CylinderGeometry(0.2, 0.22, 0.62, 8, 1).scale(1.12, 1, 0.85).translate(0, 0.62, 0), 0, 0),
    piece(new THREE.CylinderGeometry(0.19, 0.16, 0.36, 6, 1).translate(0, 0.17, 0), 1, 0),
    piece(new THREE.IcosahedronGeometry(0.115, 1).scale(1, 1.15, 1).translate(0, 1.09, 0), 2, 0),
    piece(new THREE.SphereGeometry(0.128, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.115, -0.01), 3, 0),
    piece(new THREE.CylinderGeometry(0.125, 0.15, 0.1, 7, 1).translate(0, 0.96, 0), 3, 0),
    arm(1), arm(-1),
  ])!;
}

const COATS = [0x141a26, 0x1c2433, 0x262b36, 0x2f3542, 0x39404d, 0x20262b, 0x453f3a, 0x59616e];
const SKIN = [0xc79f86, 0xa67c62, 0xd8b39a, 0x7d5a46];
const HOME = [0x174d9c, 0x1d5cba, 0xe8eef6, 0x0f3570];

export class Crowd {
  readonly group = new THREE.Group();
  private time = { value: 0 };
  private excite = { value: 0 };
  private stands: { mesh: THREE.InstancedMesh; side: Side; all: number }[] = [];
  private fill = 0.7;
  private mood = 0;
  dense = true;

  constructor() {
    const geometry = figure();
    const material = new THREE.MeshLambertMaterial();
    material.onBeforeCompile = (shader) => {
      shader.uniforms.time = this.time;
      shader.uniforms.excite = this.excite;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float part; attribute float lift; attribute vec3 trim; attribute vec3 skin; attribute vec2 soul;
          uniform float time; uniform float excite; varying vec3 tint;`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          float keen = clamp(excite * 1.5 - soul.y * 0.5, 0.0, 1.0);
          float beat = time * (5.5 + soul.y * 2.0) + soul.x * 6.283;
          if (lift != 0.0) {
            float a = keen * (2.3 + 0.35 * sin(beat));
            vec2 p = transformed.xy - vec2(lift * 0.21, 0.88);
            float c = cos(a * lift), s = sin(a * lift);
            transformed.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + vec2(lift * 0.21, 0.88);
          }
          transformed.y += keen * 0.17 * abs(sin(beat));
          transformed.x += 0.025 * sin(time * 0.8 + soul.x * 40.0) * transformed.y;
          tint = part < 0.5 ? instanceColor.rgb : part < 1.5 ? vec3(0.012, 0.016, 0.028) : part < 2.5 ? skin : trim;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 tint;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = tint;');
    };
    for (const side of SIDES) {
      const list = shuffle(places(side));
      const own = geometry.clone();
      const mesh = new THREE.InstancedMesh(own, material, list.length);
      const at = new THREE.Object3D();
      const soul = new Float32Array(list.length * 2);
      list.forEach((p, i) => {
        at.position.set(p.x + (hash(i) - 0.5) * 0.12, p.y - (side === 'north' || side === 'south' ? 0.06 : 0), p.z);
        at.rotation.y = p.turn + (hash(i + 7) - 0.5) * 0.5;
        at.scale.setScalar(0.94 + hash(i + 3) * 0.2);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
        soul.set([hash(i + 11), hash(i + 17)], i * 2);
        mesh.setColorAt(i, new THREE.Color(COATS[Math.floor(hash(i + 5) * COATS.length)]));
      });
      own.setAttribute('soul', new THREE.InstancedBufferAttribute(soul, 2));
      own.setAttribute('trim', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3));
      own.setAttribute('skin', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3));
      mesh.computeBoundingSphere();
      this.stands.push({ mesh, side, all: list.length });
      this.group.add(mesh);
    }
    this.dress(0x4a515e);
    this.setFill(this.fill);
  }

  /** Scarves: ours everywhere, the visitors stand together behind the east goal. */
  dress(visitors: number, home?: number) {
    const color = new THREE.Color();
    const at = new THREE.Matrix4();
    for (const { mesh, side, all } of this.stands) {
      const trim = mesh.geometry.getAttribute('trim') as THREE.InstancedBufferAttribute;
      const skin = mesh.geometry.getAttribute('skin') as THREE.InstancedBufferAttribute;
      for (let i = 0; i < all; i++) {
        mesh.getMatrixAt(i, at);
        const guest = side === 'east' && at.elements[14] < -2;
        color.set(guest ? visitors : hash(i + 23) < 0.6 ? home ?? HOME[Math.floor(hash(i + 29) * HOME.length)] : COATS[Math.floor(hash(i + 31) * COATS.length)]);
        trim.setXYZ(i, color.r, color.g, color.b);
        color.set(SKIN[Math.floor(hash(i + 37) * SKIN.length)]).multiplyScalar(0.8);
        skin.setXYZ(i, color.r, color.g, color.b);
      }
      trim.needsUpdate = skin.needsUpdate = true;
    }
  }

  /** 0..1: how many places are taken. */
  setFill(fill: number) {
    this.fill = fill;
    for (const { mesh, all } of this.stands) mesh.count = Math.round(all * fill * (this.dense ? 1 : 0.45));
  }

  setDense(dense: boolean) {
    this.dense = dense;
    this.setFill(this.fill);
  }

  /** `level` 0..1 is what the match deserves right now; the crowd rises fast and settles slowly. */
  update(dt: number, level: number, calm: boolean) {
    this.mood += (level - this.mood) * (1 - Math.exp(-dt * (level > this.mood ? 5 : 0.9)));
    this.time.value += calm ? 0 : dt;
    this.excite.value = calm ? Math.min(this.mood, 0.35) : this.mood;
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
