import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brightness, inkOf } from '../career/colours';
import { STANDS, type Side } from './crowd';
import type { Hall } from './rinkMesh';

/** The hall around the rink: stands, timber roof, lamps and the scoreboard. Stylised, not surveyed. */

const ROOF = 15.5; // height of the tie beams
const HALL = { x: 43, z: 33 };

type Box = [w: number, h: number, d: number, x: number, y: number, z: number, rx?: number];
const boxes = (list: Box[]) =>
  mergeGeometries(list.map(([w, h, d, x, y, z, rx = 0]) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z)))!;

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Boards of slightly different age, running along the texture. */
const planks = (base: [number, number, number], count: number) =>
  canvas(512, 512, (g) => {
    const h = 512 / count;
    for (let i = 0; i < count; i++) {
      const k = 0.78 + ((i * 37) % 11) / 30;
      g.fillStyle = `rgb(${base.map((v) => Math.round(v * k)).join(',')})`;
      g.fillRect(0, i * h, 512, h);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, i * h, 512, 2);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      for (let j = 0; j < 7; j++) g.fillRect((i * 191 + j * 83) % 512, i * h + 3 + ((j * 13) % (h - 5)), 60 + ((j * 31) % 90), 1);
    }
  });

function repeat(map: THREE.Texture, x: number, y: number) {
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(x, y);
  return map;
}

function stand(side: Side, wood: THREE.Material, concrete: THREE.Material, seat: THREE.Material, cloth: THREE.Material): THREE.Group {
  const s = STANDS[side];
  const group = new THREE.Group();
  const seated = side === 'north' || side === 'south';
  const steps: Box[] = [];
  const benches: Box[] = [];
  const rails: Box[] = [];
  // Built for the north side (rows run away from the ice along -z) and turned into place.
  for (let row = 0; row < s.rows; row++) {
    const y = s.base + row * s.rise;
    const z = -(s.first + row * s.depth);
    steps.push([s.half * 2, y, s.depth, 0, y / 2 - 0.02, z]);
    if (seated) {
      benches.push([s.half * 2, 0.06, 0.3, 0, y + 0.36, z - 0.24]);
      if (side === 'south') benches.push([s.half * 2, 0.34, 0.05, 0, y + 0.62, z - 0.4]);
    } else if (row % 3 === 2) {
      for (let x = -s.half + 2; x < s.half - 1; x += 4.4) rails.push([2.6, 0.06, 0.06, x + 1.3, y + 1.02, z + 0.24], [0.06, 1, 0.06, x + 0.1, y + 0.5, z + 0.24], [0.06, 1, 0.06, x + 2.5, y + 0.5, z + 0.24]);
    }
  }
  const front = -(s.first - s.depth / 2 - 0.05);
  steps.push([s.half * 2, s.base + 0.75, 0.1, 0, (s.base + 0.75) / 2, front]);
  const add = (list: Box[], material: THREE.Material) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(boxes(list), material);
    mesh.receiveShadow = false;
    group.add(mesh);
  };
  add(steps, side === 'north' ? wood : concrete);
  add(benches, side === 'north' ? wood : seat);
  add(rails, seat);
  // Cloth of the supporters over the front rail.
  const banner = new THREE.PlaneGeometry(s.half * 2, 0.86);
  const uv = banner.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.round((s.half * 2) / 14.5));
  const hung = new THREE.Mesh(banner.translate(0, s.base + 0.3, front + 0.06), cloth);
  group.add(hung);
  group.rotation.y = { north: 0, south: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 }[side];
  return group;
}

function roof(): THREE.Group {
  const group = new THREE.Group();
  const timber = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
  const beams: Box[] = [];
  const half = HALL.z;
  const ridge = ROOF + 5.5;
  const slope = Math.atan2(ridge - ROOF, half);
  const rafter = Math.hypot(half, ridge - ROOF);
  for (let x = -40; x <= 40; x += 8) {
    beams.push([0.3, 0.5, half * 2, x, ROOF, 0]);
    for (const side of [-1, 1]) {
      beams.push([0.3, 0.5, rafter, x, (ROOF + ridge) / 2, (side * half) / 2, side * slope]);
      for (const at of [0.25, 0.5, 0.75]) {
        const z = side * half * at;
        const top = ridge - (ridge - ROOF) * at;
        beams.push([0.18, top - ROOF, 0.18, x, (top + ROOF) / 2, z]);
        const reach = half * 0.25;
        beams.push([0.14, Math.hypot(top - ROOF, reach), 0.14, x, (top + ROOF) / 2, z + (side * reach) / 2, side * -Math.atan2(reach, top - ROOF)]);
      }
      beams.push([0.45, ROOF, 0.45, x, ROOF / 2, side * (half - 0.6)]);
    }
    beams.push([0.24, ridge - ROOF, 0.24, x, (ridge + ROOF) / 2, 0]);
  }
  for (const side of [-1, 1]) for (const at of [0.25, 0.5, 0.75]) beams.push([84, 0.22, 0.22, 0, ridge - (ridge - ROOF) * at + 0.35, side * half * at]);
  group.add(new THREE.Mesh(boxes(beams), timber));

  const ceiling = new THREE.MeshLambertMaterial({ map: repeat(planks([74, 54, 42], 16), 12, 3), side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(HALL.x * 2, rafter + 0.5), ceiling);
    mesh.position.set(0, (ROOF + ridge) / 2 + 0.4, (side * half) / 2);
    mesh.rotation.x = Math.PI / 2 + side * slope;
    group.add(mesh);
  }
  return group;
}

/** Walls with a band of windows: blue mountain dusk outside. */
function walls(): THREE.Group {
  const group = new THREE.Group();
  const face = canvas(1024, 256, (g) => {
    g.fillStyle = '#141b2a';
    g.fillRect(0, 0, 1024, 256);
    g.fillStyle = 'rgba(255,255,255,0.025)';
    for (let x = 0; x < 1024; x += 16) g.fillRect(x, 0, 1, 256);
    for (let i = 0; i < 12; i++) {
      const x = i * 85.3 + 8;
      const sky = g.createLinearGradient(0, 40, 0, 108);
      sky.addColorStop(0, '#22406e');
      sky.addColorStop(1, '#6f94c4');
      g.fillStyle = sky;
      g.fillRect(x, 40, 70, 68);
      g.fillStyle = '#16253f';
      g.beginPath();
      g.moveTo(x, 108);
      for (let j = 0; j <= 7; j++) g.lineTo(x + j * 10, 92 - 22 * Math.abs(Math.sin((i * 7 + j) * 0.55)));
      g.lineTo(x + 70, 108);
      g.fill();
      g.fillStyle = '#0e1420';
      g.fillRect(x + 34, 40, 2, 68);
      g.fillRect(x, 73, 70, 2);
    }
  });
  const material = new THREE.MeshLambertMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.35 });
  for (const [w, x, z, turn] of [[HALL.x * 2, 0, -HALL.z, 0], [HALL.x * 2, 0, HALL.z, Math.PI], [HALL.z * 2, HALL.x, 0, -Math.PI / 2], [HALL.z * 2, -HALL.x, 0, Math.PI / 2]] as const) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 20), material);
    wall.position.set(x, 10, z);
    wall.rotation.y = turn;
    group.add(wall);
  }
  return group;
}

export class Arena {
  readonly group = new THREE.Group();
  private above = new THREE.Group(); // roof, lamps, scoreboard: only for shots from below
  private bulbs = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private shine: THREE.MeshBasicMaterial;
  private seat = new THREE.MeshLambertMaterial({ color: 0x174d9c });
  private cloth = canvas(1024, 64, () => {});
  private hall = '';
  private board!: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; shown: string };

  constructor() {
    const wood = new THREE.MeshLambertMaterial({ map: repeat(planks([122, 88, 62], 8), 6, 1) });
    const concrete = new THREE.MeshLambertMaterial({ color: 0x3a4250 });
    this.cloth.wrapS = THREE.RepeatWrapping;
    const cloth = new THREE.MeshLambertMaterial({ map: this.cloth });
    for (const side of ['north', 'south', 'east', 'west'] as const) this.group.add(stand(side, wood, concrete, this.seat, cloth));
    this.group.add(walls());

    this.above.add(roof());
    const lampAt: [number, number][] = [];
    for (let x = -24; x <= 24; x += 8) for (const z of [-10, 0, 10]) lampAt.push([x + 4 * (z === 0 ? 1 : 0), z]);
    const discs = mergeGeometries(lampAt.map(([x, z]) => new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16).translate(x, 13.1, z)))!;
    const shades = mergeGeometries(lampAt.flatMap(([x, z]) => [
      new THREE.ConeGeometry(0.62, 0.55, 16, 1, true).translate(x, 13.4, z).toNonIndexed(),
      new THREE.CylinderGeometry(0.02, 0.02, ROOF - 13.6, 4).translate(x, (ROOF + 13.6) / 2, z).toNonIndexed(),
    ]))!;
    this.above.add(new THREE.Mesh(discs, this.bulbs), new THREE.Mesh(shades, new THREE.MeshLambertMaterial({ color: 0x1b2230, side: THREE.DoubleSide })));
    const beam = canvas(4, 128, (g) => {
      const fade = g.createLinearGradient(0, 0, 0, 128);
      fade.addColorStop(0, 'rgba(255,255,255,0.55)');
      fade.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fade;
      g.fillRect(0, 0, 4, 128);
    });
    this.shine = new THREE.MeshBasicMaterial({ map: beam, color: 0xbfd6ff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.above.add(new THREE.Mesh(mergeGeometries(lampAt.map(([x, z]) => new THREE.CylinderGeometry(0.42, 3.2, 10, 20, 1, true).translate(x, 8.1, z)))!, this.shine));
    this.above.add(this.scoreboard());
    this.group.add(this.above);
  }

  private scoreboard() {
    const map = canvas(512, 256, () => {});
    this.board = { g: (map.image as HTMLCanvasElement).getContext('2d')!, map, shown: '' };
    const cube = new THREE.Group();
    const face = new THREE.MeshBasicMaterial({ map });
    for (let i = 0; i < 4; i++) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), face);
      side.rotation.y = (i * Math.PI) / 2;
      side.position.set(Math.sin(side.rotation.y) * 2.31, 11.4, Math.cos(side.rotation.y) * 2.31);
      cube.add(side);
    }
    cube.add(new THREE.Mesh(boxes([[4.6, 0.16, 4.6, 0, 12.62, 0], [4.6, 0.16, 4.6, 0, 10.18, 0], [0.08, 3, 0.08, 1.8, 14, 1.8], [0.08, 3, 0.08, -1.8, 14, -1.8]]), new THREE.MeshLambertMaterial({ color: 0x1b2230 })));
    return cube;
  }

  /** Seats and cloth in the colours of the club that plays here. */
  dress({ id, name, kit }: Hall) {
    if (this.hall === id) return;
    this.hall = id;
    this.seat.color.setHex(inkOf(kit)).multiplyScalar(0.8);
    const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
    const g = (this.cloth.image as HTMLCanvasElement).getContext('2d')!;
    const ground = brightness(kit.jersey) < 0.7 ? kit.jersey : kit.dark;
    const ink = ground === kit.jersey ? kit.trim : kit.jersey;
    g.fillStyle = css(ground);
    g.fillRect(0, 0, 1024, 64);
    g.fillStyle = css(ink);
    g.fillRect(0, 52, 1024, 5);
    g.font = '800 38px "Barlow Condensed", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.letterSpacing = '6px';
    g.fillText(name.toUpperCase(), 512, 28);
    for (const x of [96, 928]) for (let i = -2; i <= 2; i++) g.fillRect(x + i * 26 - 8, 14, 16, 26);
    this.cloth.needsUpdate = true;
  }

  setScore(home: string, score: [number, number], away: string, clock: string) {
    const text = `${home}${score}${away}${clock}`;
    if (text === this.board.shown) return;
    this.board.shown = text;
    const { g, map } = this.board;
    g.fillStyle = '#04070d';
    g.fillRect(0, 0, 512, 256);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#b9c9d8';
    g.font = '700 46px "Barlow Condensed", sans-serif';
    g.fillText(home, 116, 48);
    g.fillText(away, 396, 48);
    g.fillText(clock, 256, 214);
    g.fillStyle = '#f5f8fc';
    g.font = '800 138px "Barlow Condensed", sans-serif';
    g.fillText(String(score[0]), 116, 128);
    g.fillText(String(score[1]), 396, 128);
    g.fillStyle = '#5b9bff';
    g.fillRect(252, 88, 8, 8);
    g.fillRect(252, 142, 8, 8);
    map.needsUpdate = true;
  }

  /** `level` 0..1: house lights. The roof is left out where the camera hangs in it. */
  setLook(level: number, roofVisible: boolean) {
    this.above.visible = roofVisible;
    this.bulbs.color.setScalar(0.12 + 0.88 * level);
    this.shine.opacity = 0.13 * level;
  }
}
