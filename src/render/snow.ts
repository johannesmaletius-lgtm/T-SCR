import * as THREE from 'three';

const COUNT = 420;

/** Ice shavings thrown up by hard stops, tight turns and strong pushes. One draw call. */
export class Snow {
  readonly points: THREE.Points;
  private position = new Float32Array(COUNT * 3);
  private velocity = new Float32Array(COUNT * 3);
  private life = new Float32Array(COUNT);
  private fade = new Float32Array(COUNT);
  private next = 0;
  private debt = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('fade', new THREE.BufferAttribute(this.fade, 1).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.PointsMaterial({ color: 0xf7fbff, size: 0.11, transparent: true, depthWrite: false, opacity: 0.85 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute float fade;\nvarying float vFade;\nvoid main() {\n  vFade = fade;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * (1.7 - 0.7 * fade);');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying float vFade;\nvoid main() {\n  float r = length(gl_PointCoord - 0.5) * 2.0;\n  if (r > 1.0 || vFade <= 0.0) discard;')
        .replace('#include <opaque_fragment>', 'diffuseColor.a *= vFade * (1.0 - r * r);\n#include <opaque_fragment>');
    };
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
  }

  /** `rate` in flakes per second, thrown along (dx, dz) in m/s. */
  spray(x: number, z: number, dx: number, dz: number, rate: number, height: number, dt: number) {
    this.debt += rate * dt;
    while (this.debt >= 1) {
      this.debt--;
      const i = this.next;
      this.next = (this.next + 1) % COUNT;
      const spread = 0.35;
      this.position.set([x + (Math.random() - 0.5) * 0.5, 0.03, z + (Math.random() - 0.5) * 0.5], i * 3);
      const k = 0.4 + Math.random() * 0.7;
      const wide = Math.hypot(dx, dz) * spread;
      this.velocity.set([dx * k + (Math.random() - 0.5) * wide, height * (0.35 + Math.random() * 0.9), dz * k + (Math.random() - 0.5) * wide], i * 3);
      this.life[i] = 0.35 + Math.random() * 0.4;
      this.fade[i] = 1;
    }
  }

  update(dt: number) {
    const drag = Math.exp(-2.6 * dt);
    for (let i = 0; i < COUNT; i++) {
      if (this.fade[i] <= 0) continue;
      this.fade[i] = Math.max(0, this.fade[i] - dt / this.life[i]);
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        if (k === 1) this.velocity[j] -= 7 * dt;
        this.velocity[j] *= drag;
        this.position[j] += this.velocity[j] * dt;
      }
      this.position[i * 3 + 1] = Math.max(0.015, this.position[i * 3 + 1]);
    }
    for (const name of ['position', 'fade']) this.points.geometry.getAttribute(name).needsUpdate = true;
  }

  clear() {
    this.fade.fill(0);
  }
}
