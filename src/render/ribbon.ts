import * as THREE from 'three';

type Point = { x: number; y: number; z: number };

/** A band through the last positions of something that moves: bright at its head, gone at its tail. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private position: THREE.BufferAttribute;
  private color: THREE.BufferAttribute;

  constructor(private length: number, color: number, private strength: number) {
    this.position = new THREE.BufferAttribute(new Float32Array(length * 6), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(length * 8), 4);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('color', this.color);
    const index: number[] = [];
    for (let i = 0; i < length - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Both edges of the band, oldest first. Nothing to show with fewer than two pairs. */
  set(pairs: [Point, Point][]) {
    const list = pairs.slice(-this.length);
    this.mesh.visible = list.length > 1;
    if (!this.mesh.visible) return;
    list.forEach(([a, b], i) => {
      this.position.setXYZ(i * 2, a.x, a.y, a.z);
      this.position.setXYZ(i * 2 + 1, b.x, b.y, b.z);
      const alpha = this.strength * (i / (list.length - 1)) ** 1.5;
      this.color.setXYZW(i * 2, 1, 1, 1, alpha);
      this.color.setXYZW(i * 2 + 1, 1, 1, 1, alpha);
    });
    this.mesh.geometry.setDrawRange(0, (list.length - 1) * 6);
    this.position.needsUpdate = this.color.needsUpdate = true;
  }
}
