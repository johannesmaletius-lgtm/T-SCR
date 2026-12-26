import * as THREE from 'three';
import { GOAL, RINK } from '../sim/rink';

// Functional grey-box rink: only what the game needs to be readable.

function roundedRect<T extends THREE.Path>(path: T, hl: number, hw: number, r: number): T {
  path.moveTo(-hl + r, -hw);
  path.lineTo(hl - r, -hw);
  path.absarc(hl - r, -hw + r, r, -Math.PI / 2, 0, false);
  path.lineTo(hl, hw - r);
  path.absarc(hl - r, hw - r, r, 0, Math.PI / 2, false);
  path.lineTo(-hl + r, hw);
  path.absarc(-hl + r, hw - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(-hl, -hw + r);
  path.absarc(-hl + r, -hw + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

const flat = (mesh: THREE.Mesh, y: number) => {
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
};

const paint = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });

function wall(height: number, thickness: number, grow: number, material: THREE.Material, y: number) {
  const shape = roundedRect(new THREE.Shape(), RINK.halfLength + grow + thickness, RINK.halfWidth + grow + thickness, RINK.corner + grow + thickness);
  shape.holes.push(roundedRect(new THREE.Path(), RINK.halfLength + grow, RINK.halfWidth + grow, RINK.corner + grow));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 16 });
  return flat(new THREE.Mesh(geometry, material), y);
}

function lines(rink: THREE.Group) {
  const red = paint(0xb55436);
  const blue = paint(0x174d9c);
  const stripe = (x: number, width: number, material: THREE.Material) => {
    const limit = RINK.halfLength - RINK.corner;
    const ax = Math.abs(x);
    const half = ax <= limit ? RINK.halfWidth : RINK.halfWidth - RINK.corner + Math.sqrt(RINK.corner ** 2 - (ax - limit) ** 2);
    const mesh = flat(new THREE.Mesh(new THREE.PlaneGeometry(width, half * 2), material), 0.004);
    mesh.position.x = x;
    rink.add(mesh);
  };
  stripe(0, 0.3, red);
  stripe(RINK.blueLine, 0.3, blue);
  stripe(-RINK.blueLine, 0.3, blue);
  stripe(GOAL.line, 0.07, red);
  stripe(-GOAL.line, 0.07, red);

  const circle = (x: number, z: number, material: THREE.Material) => {
    const ring = flat(new THREE.Mesh(new THREE.RingGeometry(4.45, 4.55, 64), material), 0.005);
    ring.position.set(x, 0.005, z);
    rink.add(ring);
  };
  const dot = (x: number, z: number, material: THREE.Material) => {
    const mesh = flat(new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), material), 0.006);
    mesh.position.set(x, 0.006, z);
    rink.add(mesh);
  };
  circle(0, 0, blue);
  dot(0, 0, blue);
  for (const x of [-20, 20]) for (const z of [-7, 7]) { circle(x, z, red); dot(x, z, red); }
  for (const x of [-5.5, 5.5]) for (const z of [-7, 7]) dot(x, z, red);

  for (const end of [1, -1]) {
    const crease = flat(new THREE.Mesh(new THREE.CircleGeometry(1.8, 32, Math.PI / 2, Math.PI), paint(0x4f8fe0, 0.28)), 0.003);
    crease.position.set(end * GOAL.line, 0.003, 0);
    if (end < 0) crease.rotation.z = Math.PI;
    rink.add(crease);
  }
}

function goal(end: 1 | -1) {
  const group = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0xb55436, roughness: 0.5 });
  const bar = (a: THREE.Vector3, b: THREE.Vector3) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, a.distanceTo(b), 8), frame);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(mesh);
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(end * x, y, z);
  const back = GOAL.line + GOAL.depth;
  const h = GOAL.height;
  const w = GOAL.halfMouth;
  for (const z of [-w, w]) {
    bar(v(GOAL.line, 0, z), v(GOAL.line, h, z));
    bar(v(GOAL.line, h, z), v(back, h * 0.55, z));
    bar(v(back, 0, z), v(back, h * 0.55, z));
    bar(v(GOAL.line, 0.05, z), v(back, 0.05, z));
  }
  bar(v(GOAL.line, h, -w), v(GOAL.line, h, w));
  bar(v(back, h * 0.55, -w), v(back, h * 0.55, w));

  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const z = -w + (2 * w * i) / 10;
    points.push(v(GOAL.line, h, z), v(back, h * 0.55, z), v(back, h * 0.55, z), v(back, 0, z));
  }
  for (let i = 1; i <= 4; i++) {
    const y = (h * 0.55 * i) / 4;
    points.push(v(back, y, -w), v(back, y, w));
    for (const z of [-w, w]) points.push(v(GOAL.line, (h * i) / 4, z), v(back, y, z));
  }
  const net = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x5c6b80, transparent: true, opacity: 0.55 }),
  );
  group.add(net);
  return group;
}

export function createRink(): THREE.Group {
  const rink = new THREE.Group();

  const ice = flat(
    new THREE.Mesh(
      new THREE.ShapeGeometry(roundedRect(new THREE.Shape(), RINK.halfLength, RINK.halfWidth, RINK.corner), 24),
      new THREE.MeshStandardMaterial({ color: 0xe6eef7, roughness: 0.55, metalness: 0 }),
    ),
    0,
  );
  ice.receiveShadow = true;
  rink.add(ice);
  lines(rink);

  rink.add(wall(1.05, 0.14, 0, new THREE.MeshStandardMaterial({ color: 0xd6dee9, roughness: 0.6 }), 0));
  rink.add(wall(0.09, 0.18, -0.02, new THREE.MeshStandardMaterial({ color: 0x174d9c }), 1.05));

  // Glass only on the far side and the ends, so nothing sits between camera and puck.
  const glass = wall(1.1, 0.02, 0.06, new THREE.MeshBasicMaterial({ color: 0xb9c9d8, transparent: true, opacity: 0.1, depthWrite: false }), 1.14);
  glass.material = [glass.material as THREE.Material, glass.material as THREE.Material];
  glass.geometry = clipNearSide(glass.geometry as THREE.ExtrudeGeometry);
  rink.add(glass);

  rink.add(goal(1), goal(-1));

  // Bench doors: where a skater has to go for a change.
  for (const [x, color] of [[-6, 0x174d9c], [6, 0x6b7280]] as const) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, 0.5), new THREE.MeshStandardMaterial({ color }));
    door.position.set(x, 1.12, -RINK.halfWidth - 0.35);
    rink.add(door);
    const marker = flat(new THREE.Mesh(new THREE.PlaneGeometry(4, 0.5), paint(color, 0.5)), 0.007);
    marker.position.set(x, 0.007, -RINK.halfWidth + 0.35);
    rink.add(marker);
  }

  const floor = flat(new THREE.Mesh(new THREE.PlaneGeometry(400, 400), paint(0x06101f)), -0.05);
  rink.add(floor);
  return rink;
}

/** Drops the triangles on the camera side (negative shape-y is positive world z). */
function clipNearSide(geometry: THREE.BufferGeometry) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute('position');
  const kept: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    if (y < -RINK.halfWidth + 5) continue;
    for (let j = i; j < i + 3; j++) kept.push(position.getX(j), position.getY(j), position.getZ(j));
  }
  const clipped = new THREE.BufferGeometry();
  clipped.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
  return clipped;
}
