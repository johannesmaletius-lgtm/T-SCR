import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Skater, TeamId } from '../sim/types';
import { checkModel, pickClip } from './modelContract';
import { KITS, numberTexture, type PlayerModel } from './playerMesh';

// Picked up at build time: drop skater.glb / goalie.glb into the folder and rebuild.
const files = import.meta.glob('../../design/assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type Models = Partial<Record<'skater' | 'goalie', GLTF>>;

function describe(gltf: GLTF) {
  const materials = new Set<string>();
  let triangles = 0;
  let meshes = 0;
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
    for (const m of [mesh.material].flat()) materials.add(m.name);
  });
  const height = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3()).y;
  return { height, triangles: Math.round(triangles), meshes, materials: [...materials], clips: gltf.animations.map((a) => a.name) };
}

export async function loadModels(): Promise<{ models: Models; problems: string[] }> {
  const models: Models = {};
  const problems: string[] = [];
  const loader = new GLTFLoader();
  for (const kind of ['skater', 'goalie'] as const) {
    const url = Object.entries(files).find(([path]) => path.endsWith(`/${kind}.glb`))?.[1];
    if (!url) continue;
    try {
      const gltf = await loader.loadAsync(url);
      problems.push(...checkModel(kind, describe(gltf)).map((p) => `${kind}.glb: ${p}`));
      models[kind] = gltf;
    } catch {
      problems.push(`${kind}.glb could not be read, using grey-box`);
    }
  }
  return { models, problems };
}

const ONE_SHOT = ['pass', 'shoot', 'check', 'butterfly', 'saveLeft', 'saveRight', 'shotCharge'];

export function createModelPlayer(gltf: GLTF, team: TeamId, skater: Skater): PlayerModel {
  const group = new THREE.Group();
  group.userData.shared = true;
  const model = clone(gltf.scene);
  const mirrored = skater.handedness === 'R'; // models are authored as left shots
  if (mirrored) model.scale.x = -1;
  const kit = KITS[team];
  const dress = (source: THREE.Material) => {
    const material = source.clone() as THREE.MeshStandardMaterial;
    if (material.name === 'number') {
      material.map = numberTexture(skater.number, kit.trim, mirrored);
      material.transparent = true;
    } else if (material.name in kit) {
      material.color.set(kit[material.name as keyof typeof kit]);
    }
    return material;
  };
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dress) : dress(mesh.material);
  });
  group.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const names = gltf.animations.map((a) => a.name);
  let current: THREE.AnimationAction | null = null;
  let playing = '';

  function pose(s: Skater, dt: number) {
    const name = pickClip(s.anim, names);
    if (name && name !== playing) {
      const next = mixer.clipAction(gltf.animations.find((a) => a.name === name)!);
      next.reset();
      next.setLoop(ONE_SHOT.includes(name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = true;
      next.play();
      if (current) next.crossFadeFrom(current, 0.12, false);
      current = next;
      playing = name;
    }
    // Strides speed up with the skater.
    mixer.update(name === 'push' ? dt * (0.6 + Math.hypot(s.vel.x, s.vel.z) * 0.1) : dt);
  }

  return { group, pose };
}
