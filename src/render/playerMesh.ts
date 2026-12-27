import * as THREE from 'three';
import { SKINS, type Kit } from '../career/skins';
import { dressSkin } from './skinMaterials';
import type { Skater } from '../sim/types';
import type { Animator } from './animator';
import type { MotionContext } from './motion';

/**
 * Grey-box skater, used until a GLB is delivered (docs/MODEL-CONTRACT.md).
 * No face: every head is a closed cage.
 */
export const KITS: Kit[] = [
  SKINS[0].kit,
  { jersey: 0x4a515e, trim: 0xf2efe8, pants: 0x1b1f27, helmet: 0xf2efe8, cage: 0x0a0d14, gloves: 0x1b1f27, skates: 0x16181e, stick: 0x22262e },
];

/** The visitors' kit in the colours of their club. */
export const kitOf = (c: { jersey: number; trim: number; dark: number }): Kit => ({
  ...KITS[1], jersey: c.jersey, trim: c.trim, pants: c.dark, helmet: c.trim, gloves: c.dark,
});

export interface PlayerModel {
  group: THREE.Group;
  animator?: Animator; // rigged models only
  feet?: [THREE.Object3D, THREE.Object3D];
  stick?: [THREE.Object3D, THREE.Object3D]; // blade and lower hand
  pose(skater: Skater, dt: number, context: MotionContext): void;
}

const material = (name: string, color: number) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  m.name = name;
  return m;
};

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

const numbers = new Map<string, THREE.CanvasTexture>();

/** Back number, drawn once per number and colour. Mirrored for mirrored models. */
/** `gltf`: UVs of delivered models start at the top left, those of three.js planes at the bottom left. */
export function numberTexture(value: number, color: number, mirrored = false, gltf = false): THREE.CanvasTexture {
  const key = `${value}-${color}-${mirrored}-${gltf}`;
  const cached = numbers.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  if (mirrored) {
    g.translate(128, 0);
    g.scale(-1, 1);
  }
  g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  g.font = '800 96px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(value), 64, 70);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = !gltf;
  numbers.set(key, map);
  return map;
}

function numberPlate(value: number, color: number) {
  const mat = new THREE.MeshBasicMaterial({ map: numberTexture(value, color), transparent: true });
  mat.name = 'number';
  return new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), mat);
}

export function createPlayer(kit: Kit, skater: Skater): PlayerModel {
  const jersey = material('jersey', kit.jersey);
  const trim = material('trim', kit.trim);
  const pants = material('pants', kit.pants);
  const helmet = material('helmet', kit.helmet);
  const cage = material('cage', kit.cage);
  const gloves = material('gloves', kit.gloves);
  const skates = material('skates', kit.skates);
  const stick = material('stick', kit.stick);
  if (kit.pattern) for (const mat of [jersey, helmet]) dressSkin(mat, kit.pattern);
  const goalie = skater.role === 'G';
  const side = skater.handedness === 'R' ? 1 : -1; // model +x is the skater's left

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const legs = [-1, 1].map((lr) => {
    const leg = new THREE.Group();
    leg.position.set(lr * (goalie ? 0.26 : 0.15), 0.86, 0);
    leg.add(box(0.19, 0.42, 0.22, pants, 0, -0.18, 0));
    leg.add(box(goalie ? 0.3 : 0.16, 0.42, goalie ? 0.2 : 0.17, goalie ? trim : jersey, 0, -0.56, goalie ? 0.08 : 0));
    leg.add(box(0.12, 0.09, 0.34, skates, 0, -0.81, 0.04));
    body.add(leg);
    return leg;
  });

  const torso = new THREE.Group();
  torso.position.y = 0.86;
  const width = goalie ? 0.82 : 0.56;
  torso.add(box(width, 0.62, 0.34, jersey, 0, 0.34, 0));
  torso.add(box(width + 0.01, 0.09, 0.35, trim, 0, 0.14, 0));
  for (const lr of [-1, 1]) {
    torso.add(box(0.14, 0.52, 0.16, jersey, lr * (width / 2 + 0.06), 0.34, 0.08));
    torso.add(box(0.15, 0.15, 0.17, gloves, lr * (width / 2 + 0.06), 0.04, 0.12));
  }
  torso.add(box(0.21, 0.2, 0.21, cage, 0, 0.77, 0.01));
  torso.add(box(0.29, 0.16, 0.29, helmet, 0, 0.9, 0));
  const plate = numberPlate(skater.number, kit.number ?? kit.trim);
  plate.position.set(0, 0.4, -0.176);
  plate.rotation.y = Math.PI;
  torso.add(plate);
  body.add(torso);

  // Stick pivots at the hands; the blade rests where the simulation expects it.
  const hands = new THREE.Group();
  hands.position.set(0, 0.98, 0.2);
  const tip = new THREE.Vector3(-side * 0.28, -0.93, 0.55);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, tip.length(), 6), stick);
  shaft.position.copy(tip).multiplyScalar(0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().normalize());
  shaft.castShadow = true;
  hands.add(shaft, box(0.3, 0.09, 0.05, stick, tip.x, tip.y, tip.z));
  group.add(hands);

  let phase = Math.random() * 6; // visual only
  function pose(s: Skater) {
    const speed = Math.hypot(s.vel.x, s.vel.z);
    if (s.anim === 'push') phase += 0.07 + speed * 0.012;
    const stride = s.anim === 'push' ? Math.sin(phase) : 0;
    let lean = Math.min(0.32, speed * 0.045);
    let roll = 0;
    let crouch = 0;
    let swing = 0;
    let twist = 0;
    let spread = 0;
    switch (s.anim) {
      case 'stop': lean = -0.18; twist = 0.5; break;
      case 'turnLeft': roll = -0.16; break;
      case 'turnRight': roll = 0.16; break;
      case 'shotCharge': swing = side * 1.3 * Math.max(0, s.charge); twist = side * 0.35; break;
      case 'shoot':
      case 'pass': swing = -side * 0.9 * Math.max(0, 1 - s.animTime * 4); break;
      case 'check': lean = 0.55; break;
      case 'recovery': lean = -0.5; roll = 0.45; crouch = 0.25; break;
      case 'ready': lean = 0.2; crouch = 0.16; break;
      case 'butterfly': crouch = 0.42; spread = 0.9; break;
    }
    body.position.y = -crouch;
    torso.rotation.set(lean, twist, roll);
    legs[0].rotation.set(stride * 0.55, 0, -spread);
    legs[1].rotation.set(-stride * 0.55, 0, spread);
    hands.rotation.y = swing;
    hands.position.y = 0.98 - crouch * 0.6;
  }

  return { group, pose };
}
