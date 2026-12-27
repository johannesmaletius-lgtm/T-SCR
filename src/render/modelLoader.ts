import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { dressSkin } from './skinMaterials';
import type { Kit } from '../career/skins';
import type { Skater } from '../sim/types';
import { Animator, splitClips, type ClipParts } from './animator';
import { checkModel } from './modelContract';
import { numberTexture, type PlayerModel } from './playerMesh';

// Picked up at build time: drop skater.glb / goalie.glb into the folder and rebuild.
const files = import.meta.glob('../../design/assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export type Models = Partial<Record<'skater' | 'goalie', GLTF>>;

export function describeModel(gltf: GLTF) {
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

/** The single-file build inlines models as data URLs, which strict pages do not allow to be fetched. */
async function readModel(url: string): Promise<ArrayBuffer> {
  const inline = /^data:[^,]*;base64,/.exec(url);
  if (!inline) return (await fetch(url)).arrayBuffer();
  return Uint8Array.from(atob(url.slice(inline[0].length)), (c) => c.charCodeAt(0)).buffer;
}

export async function loadModels(): Promise<{ models: Models; problems: string[] }> {
  const models: Models = {};
  const problems: string[] = [];
  const loader = new GLTFLoader();
  for (const kind of ['skater', 'goalie'] as const) {
    const url = Object.entries(files).find(([path]) => path.endsWith(`/${kind}.glb`))?.[1];
    if (!url) continue;
    try {
      const gltf = await loader.parseAsync(await readModel(url), '');
      problems.push(...checkModel(kind, describeModel(gltf)).map((p) => `${kind}.glb: ${p}`));
      await addLowDetail(gltf).catch(() => {}); // WebAssembly can be forbidden; full detail still works
      models[kind] = gltf;
    } catch {
      problems.push(`${kind}.glb could not be read, using grey-box`);
    }
  }
  return { models, problems };
}

/** Adds a coarser index to every mesh. Vertices, skin and seams between materials stay as they are. */
async function addLowDetail(gltf: GLTF) {
  if (!MeshoptSimplifier.supported) return;
  await MeshoptSimplifier.ready;
  gltf.scene.traverse((o) => {
    const geometry = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!geometry?.index) return;
    const position = geometry.getAttribute('position');
    const points = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    const full = Uint32Array.from(geometry.index.array);
    const target = Math.floor((full.length * 0.25) / 3) * 3;
    const [low] = MeshoptSimplifier.simplify(full, points, 3, target, 0.03, ['LockBorder']);
    geometry.userData.detail = { high: geometry.index, low: new THREE.BufferAttribute(position.count < 65536 ? Uint16Array.from(low) : low, 1) };
  });
}

/** Clones share their geometry, so one switch reaches every figure on the ice. */
export function setDetail(models: Models, high: boolean) {
  for (const gltf of Object.values(models)) {
    gltf.scene.traverse((o) => {
      const geometry = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      const detail = geometry?.userData.detail;
      if (detail) geometry!.setIndex(high ? detail.high : detail.low);
    });
  }
}

const parts = new WeakMap<GLTF, Map<string, ClipParts>>();

function clipsOf(gltf: GLTF) {
  let clips = parts.get(gltf);
  if (!clips) parts.set(gltf, (clips = splitClips(gltf.animations)));
  return clips;
}

export function createModelPlayer(gltf: GLTF, kit: Kit, skater: Skater): PlayerModel {
  const group = new THREE.Group();
  group.userData.shared = true;
  const model = clone(gltf.scene);
  const mirrored = skater.handedness === 'R'; // models are authored as left shots
  if (mirrored) model.scale.x = -1;
  const dress = (source: THREE.Material, geo: THREE.BufferGeometry) => {
    const material = source.clone() as THREE.MeshStandardMaterial;
    if (material.name === 'number') {
      material.map = numberTexture(skater.number, kit.number ?? kit.trim, mirrored, true);
      material.transparent = true;
    } else if (typeof kit[material.name as keyof Kit] === 'number') {
      material.color.set(kit[material.name as keyof Kit] as number);
      if (kit.pattern) dressSkin(material, kit.pattern, geo);
    }
    return material;
  };
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false; // bounds of a skinned mesh stay at the rest pose
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => dress(m, mesh.geometry)) : dress(mesh.material, mesh.geometry);
  });
  group.add(model);

  const animator = new Animator(model, clipsOf(gltf), mirrored, skater.role === 'G');
  const pair = (a: string, b: string) => {
    const [first, second] = [model.getObjectByName(a), model.getObjectByName(b)];
    return first && second ? ([first, second] as [THREE.Object3D, THREE.Object3D]) : undefined;
  };
  return {
    group,
    animator,
    feet: pair('footL', 'footR'),
    stick: pair('stick', 'gripR'),
    pose: (s, dt, context) => animator.update(s, dt, context),
  };
}
