import * as THREE from 'three';
import boardsWear from '../../design/assets/arena/boards-wear.webp';
import iceWear from '../../design/assets/arena/ice-wear.webp';
import { inkOf, type ClubKit } from '../career/colours';
import { GOAL, RINK } from '../sim/rink';
import { signOf } from '../ui/clubMark';

// Ice, lines, boards, glass, goals and benches. The hall around it is in arena.ts.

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
  new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, emissive: color, emissiveIntensity: 0.12 });

/** Lays scratches and scuffs over a material. `amount` can change while the game runs. */
function addWear(material: THREE.MeshStandardMaterial, url: string, mean: number, amount: { value: number }, across = false) {
  const wear = new THREE.TextureLoader().load(url);
  wear.anisotropy = 8;
  if (across) wear.wrapS = THREE.RepeatWrapping;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { wear: { value: wear }, amount });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D wear; uniform float amount;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float worn = (texture2D(wear, vMapUv).r - ${mean.toFixed(3)}) * amount;
        diffuseColor.rgb *= 1.0 + worn;`);
  };
}

/** Texture coordinates that run along the boards in eight-meter pieces, round the corners too. */
function unroll(geometry: THREE.BufferGeometry, height: number) {
  const position = geometry.getAttribute('position');
  const straight = [RINK.halfLength - RINK.corner, RINK.halfWidth - RINK.corner];
  const quarter = (Math.PI / 2) * RINK.corner;
  const round = 4 * (straight[0] + straight[1] + quarter);
  const pieces = Math.round(round / 8);
  /** Way along the boards, starting in the middle of the right end. */
  const along = (x: number, y: number) => {
    const cx = Math.max(0, Math.abs(x) - straight[0]);
    const cy = Math.max(0, Math.abs(y) - straight[1]);
    const first = cx > 0 && cy > 0 ? straight[1] + Math.atan2(cy, cx) * RINK.corner : cy > 0 ? straight[1] + quarter + straight[0] - Math.abs(x) : Math.abs(y);
    const half = round / 2;
    const upper = x >= 0 ? first : half - first;
    return y >= 0 ? upper : round - upper;
  };
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 3) {
    const way = [0, 1, 2].map((j) => along(position.getX(i + j), position.getY(i + j)));
    // A triangle over the seam would squeeze the whole picture into itself.
    if (Math.max(...way) - Math.min(...way) > round / 2) way.forEach((w, j) => w < round / 2 && (way[j] += round));
    way.forEach((w, j) => uv.set([(w / round) * pieces, position.getZ(i + j) / height], (i + j) * 2));
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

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

/** Where the net was hit and how far it gives way, in meters. */
export interface Bulge {
  hit: { value: THREE.Vector3 };
  push: { value: number };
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

  // A finer net than the posts need, so that it can bulge where the puck hits it.
  const points: THREE.Vector3[] = [];
  const [across, up, deep] = [14, 6, 5];
  const roofAt = (i: number, z: number) => v(GOAL.line + (GOAL.depth * i) / deep, h - (h * 0.45 * i) / deep, z);
  const backAt = (i: number, z: number) => v(back, (h * 0.55 * i) / up, z);
  for (let i = 0; i <= across; i++) {
    const z = -w + (2 * w * i) / across;
    for (let j = 0; j < deep; j++) points.push(roofAt(j, z), roofAt(j + 1, z));
    for (let j = 0; j < up; j++) points.push(backAt(j, z), backAt(j + 1, z));
    if (i === across) break;
    const next = -w + (2 * w * (i + 1)) / across;
    for (let j = 1; j <= deep; j++) points.push(roofAt(j, z), roofAt(j, next));
    for (let j = 1; j < up; j++) points.push(backAt(j, z), backAt(j, next));
  }
  for (const z of [-w, w]) {
    for (let i = 1; i <= up; i++) points.push(v(GOAL.line, (h * i) / up, z), v(back, (h * 0.55 * i) / up, z));
    for (let i = 1; i < deep; i++) points.push(v(GOAL.line + (GOAL.depth * i) / deep, 0, z), roofAt(i, z));
  }
  const bulge: Bulge = { hit: { value: new THREE.Vector3() }, push: { value: 0 } };
  const threads = new THREE.LineBasicMaterial({ color: 0x5c6b80, transparent: true, opacity: 0.55 });
  threads.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, bulge);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 hit; uniform float push;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 gap = position - hit;
        transformed.x += ${end.toFixed(1)} * push * exp(-dot(gap, gap) * 2.6) * smoothstep(${GOAL.line.toFixed(1)}, ${back.toFixed(1)}, abs(position.x));`);
  };
  const net = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), threads);
  group.userData.bulge = bulge;
  group.add(net);
  return group;
}

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Freshly resurfaced ice: faint swirls, old scratches and the soft reflection of the lamps. */
function iceTexture(name = 'SCR', ink = 0x174d9c) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d')!;
  const at = (x: number, z: number): [number, number] => [(x / RINK.halfLength + 1) * 1024, (z / RINK.halfWidth + 1) * 512];
  g.fillStyle = '#dfe9f4';
  g.fillRect(0, 0, 2048, 1024);
  for (let x = -24; x <= 24; x += 8) {
    for (const z of [-10, 0, 10]) {
      const [px, pz] = at(x + (z === 0 ? 4 : 0), z * 0.9);
      const pool = g.createRadialGradient(px, pz, 10, px, pz, 190);
      pool.addColorStop(0, 'rgba(255,255,255,0.75)');
      pool.addColorStop(0.35, 'rgba(255,255,255,0.28)');
      pool.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = pool;
      g.fillRect(px - 190, pz - 190, 380, 380);
    }
  }
  // Fixed pattern, so the ice looks the same on every visit.
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    const [x, z] = [next() * 2048, next() * 1024];
    const r = 20 + next() * 130;
    const from = next() * Math.PI * 2;
    g.strokeStyle = next() < 0.5 ? `rgba(255,255,255,${0.15 + next() * 0.3})` : `rgba(120,150,190,${0.05 + next() * 0.13})`;
    g.lineWidth = 0.6 + next();
    g.beginPath();
    g.arc(x, z, r, from, from + 0.2 + next() * 0.7);
    g.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  const [mx, mz] = at(0, 0);
  const sign = signOf(name);
  if (sign) {
    // The invented clubs have a mark of their own; it is painted under the ice in their colour.
    const image = new Image();
    image.onload = () => {
      const paint = document.createElement('canvas');
      paint.width = paint.height = 256;
      const p = paint.getContext('2d')!;
      p.drawImage(image, 0, 0, 256, 256);
      p.globalCompositeOperation = 'source-in';
      p.fillStyle = css(ink);
      p.fillRect(0, 0, 256, 256);
      g.globalAlpha = 0.24;
      g.drawImage(paint, mx - 125, mz - 125, 250, 250);
      map.needsUpdate = true;
    };
    image.src = sign;
  } else {
    g.globalAlpha = 0.2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 150px "Barlow Condensed", sans-serif';
    g.fillStyle = css(ink);
    g.fillText(name, mx, mz + 8);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // Shape coordinates are meters; the texture covers the whole sheet.
  map.repeat.set(1 / (RINK.halfLength * 2), 1 / (RINK.halfWidth * 2));
  map.offset.set(0.5, 0.5);
  return map;
}

/** Plain lettering on the far boards. No sponsors. */
function lettering(text: string, x: number, width: number, ink: number) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = css(ink);
  g.font = '800 104px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = '10px';
  g.fillText(text, 512, 70);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 8), new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.set(x, 0.6, -RINK.halfWidth + 0.02);
  return mesh;
}

/** Glass posts on the far side and round the ends. */
function posts() {
  const spots: [number, number][] = [];
  const limit = RINK.halfLength - RINK.corner;
  for (let x = -limit; x <= limit + 0.1; x += (limit * 2) / 16) spots.push([x, -RINK.halfWidth - 0.08]);
  for (const end of [-1, 1]) {
    for (let a = 1; a <= 5; a++) {
      const t = (a / 6) * (Math.PI / 2);
      for (const side of [-1, 1]) spots.push([end * (limit + Math.sin(t) * (RINK.corner + 0.08)), side * (RINK.halfWidth - RINK.corner + Math.cos(t) * (RINK.corner + 0.08))]);
    }
    for (let z = -6; z <= 6; z += 3) spots.push([end * (RINK.halfLength + 0.08), z]);
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.15, 0.05), new THREE.MeshLambertMaterial({ color: 0x8fa3b8 }), spots.length);
  spots.forEach(([x, z], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1.7, z)));
  return mesh;
}

export interface Hall {
  id: string;
  name: string;
  town: string;
  kit: ClubKit;
}

/** Whose hall it is: the name on the boards, the mark under the ice and the colour of the rail. */
export function letter(rink: THREE.Group, { id, name, town, kit }: Hall) {
  if (rink.userData.hall === id) return;
  rink.userData.hall = id;
  for (const old of (rink.userData.boards ?? []) as THREE.Mesh[]) {
    rink.remove(old);
    old.geometry.dispose();
    const m = old.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.dispose();
  }
  const ink = inkOf(kit);
  const boards = [lettering(name.toUpperCase(), -15.5, 8, ink), lettering(town.toUpperCase(), 0, 8, ink), lettering(name.toUpperCase(), 15.5, 8, ink)];
  rink.userData.boards = boards;
  rink.add(...boards);
  (rink.userData.rail as THREE.MeshStandardMaterial).color.setHex(ink);
  const ice = (rink.userData.ice as THREE.Mesh).material as THREE.MeshStandardMaterial;
  ice.map?.dispose();
  ice.map = iceTexture(id, ink);
}

/** Doors and marks of the two benches and penalty boxes, in the colours the teams wear. */
export function dressBenches(rink: THREE.Group, colours: [number, number]) {
  (rink.userData.benches as THREE.Material[][]).forEach((list, team) => {
    for (const m of list as THREE.MeshLambertMaterial[]) {
      m.color.setHex(colours[team]);
      if (m.emissive.getHex()) m.emissive.setHex(colours[team]); // the marks on the ice shine a little, the doors do not
    }
  });
}

export function createRink(): THREE.Group {
  const rink = new THREE.Group();

  const surface = new THREE.MeshStandardMaterial({ map: iceTexture(), roughness: 0.42, metalness: 0 });
  const worn = { value: 1.5 };
  addWear(surface, iceWear, 0.908, worn);
  rink.userData.worn = worn;
  const ice = flat(new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(new THREE.Shape(), RINK.halfLength, RINK.halfWidth, RINK.corner), 24), surface), 0);
  ice.receiveShadow = true;
  rink.add(ice);
  rink.userData.ice = ice;
  lines(rink);

  const white = document.createElement('canvas'); // a map switches the texture coordinates on
  white.width = white.height = 1;
  const plastic = new THREE.MeshStandardMaterial({ color: 0xe3e9f1, roughness: 0.6, map: new THREE.CanvasTexture(white) });
  white.getContext('2d')!.fillStyle = '#fff';
  white.getContext('2d')!.fillRect(0, 0, 1, 1);
  addWear(plastic, boardsWear, 0.882, { value: 3.2 }, true);
  const boards = wall(1.05, 0.14, 0, plastic, 0);
  unroll(boards.geometry, 1.05);
  rink.add(boards);
  rink.add(wall(0.2, 0.15, -0.015, new THREE.MeshLambertMaterial({ color: 0x8fa3b8 }), 0));
  rink.add(posts());
  rink.userData.rail = new THREE.MeshStandardMaterial({ color: 0x174d9c });
  rink.add(wall(0.09, 0.18, -0.02, rink.userData.rail, 1.05));

  // Glass only on the far side and the ends, so nothing sits between camera and puck.
  const glass = wall(1.1, 0.02, 0.06, new THREE.MeshBasicMaterial({ color: 0xb9c9d8, transparent: true, opacity: 0.1, depthWrite: false }), 1.14);
  glass.material = [glass.material as THREE.Material, glass.material as THREE.Material];
  glass.geometry = clipNearSide(glass.geometry as THREE.ExtrudeGeometry);
  rink.add(glass);

  const nets = [goal(1), goal(-1)];
  rink.add(...nets);
  rink.userData.nets = nets.map((n) => n.userData.bulge as Bulge);

  // Bench doors: where a skater has to go for a change.
  const benches: THREE.Material[][] = [[], []];
  rink.userData.benches = benches;
  for (const [x, color, team] of [[-6, 0x174d9c, 0], [6, 0x6b7280, 1]] as const) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, 0.5), new THREE.MeshStandardMaterial({ color }));
    door.position.set(x, 1.12, -RINK.halfWidth - 0.35);
    rink.add(door);
    const marker = flat(new THREE.Mesh(new THREE.PlaneGeometry(4, 0.5), paint(color, 0.5)), 0.007);
    marker.position.set(x, 0.007, -RINK.halfWidth + 0.35);
    rink.add(marker);
    benches[team].push(door.material, marker.material as THREE.Material);
  }

  // Players' benches behind the far boards, penalty boxes across the ice.
  const bench = new THREE.MeshLambertMaterial({ color: 0x5b4231 });
  for (const x of [-6, 6]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(8, 0.1, 0.4), bench);
    seat.position.set(x, 0.62, -RINK.halfWidth - 1.5);
    rink.add(seat);
  }
  for (const [x, color, team] of [[-4, 0x174d9c, 0], [4, 0x6b7280, 1]] as const) {
    const mark = flat(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.3), paint(color, 0.45)), 0.007);
    mark.position.set(x, 0.007, RINK.halfWidth - 0.3);
    rink.add(mark);
    benches[team].push(mark.material as THREE.Material);
  }

  const floor = flat(new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x1c2432 })), -0.05);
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
