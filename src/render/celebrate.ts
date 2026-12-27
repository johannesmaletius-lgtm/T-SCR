import * as THREE from 'three';
import type { Vec } from '../sim/vec';

const FLAKES = 900;
const ROOF = 13;
const ICE = 0.02;
const FAST = 21; // m/s; passes and weak shots leave no streak

const hash = (i: number) => {
  const v = Math.sin(i * 91.7 + 17.3) * 43758.5453;
  return v - Math.floor(v);
};

/** Where paper number `i` is after `t` seconds. It starts in the air above the rink, sways and stays on the ice. */
export function flake(i: number, t: number): { x: number; y: number; z: number } {
  const y = Math.max(ICE, ROOF - hash(i + 9) * 10 - Math.max(0, t - hash(i + 5) * 2) * (1.1 + hash(i + 3) * 1.1));
  const sway = y > ICE ? Math.sin(y * 1.7 + i) * 0.4 : Math.sin(ICE * 1.7 + i) * 0.4;
  return { x: (hash(i) - 0.5) * 48 + sway, y, z: (hash(i + 1000) - 0.5) * 24 + sway * 0.6 };
}

/** The line a hard shot draws on the ice: its middle, length and direction. */
export function streak(at: Vec, vel: Vec, shooter: string | null): { x: number; z: number; length: number; turn: number } | null {
  const speed = Math.hypot(vel.x, vel.z);
  if (!shooter || speed < FAST) return null;
  const length = Math.min(2.8, 0.6 + (speed - FAST) * 0.14);
  return { x: at.x - (vel.x / speed) * length * 0.5, z: at.z - (vel.z / speed) * length * 0.5, length, turn: -Math.atan2(vel.z, vel.x) };
}

/** Paper in the club colours for the champions. */
export class Confetti {
  readonly mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.08), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), FLAKES);
  private at = new THREE.Object3D();
  private time = 0;

  constructor() {
    const color = new THREE.Color();
    for (let i = 0; i < FLAKES; i++) this.mesh.setColorAt(i, color.setHex([0x3d8bff, 0xf5f8fc, 0x174d9c][i % 3]));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(on: boolean, dt: number) {
    this.mesh.visible = on;
    if (!on) {
      this.time = 0;
      return;
    }
    this.time += dt;
    for (let i = 0; i < FLAKES; i++) {
      const p = flake(i, this.time);
      this.at.position.set(p.x, p.y, p.z);
      if (p.y > ICE) this.at.rotation.set(p.y * 3 + i, p.y * 2, i);
      else this.at.rotation.set(-Math.PI / 2, 0, i);
      this.at.updateMatrix();
      this.mesh.setMatrixAt(i, this.at.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
