import * as THREE from 'three';
import { skinImage, type Skin } from '../cosmetics/skins';

export const colorInt = (hex: string): number => parseInt(hex.slice(1), 16);

const maps = new Map<string, THREE.Texture>();
function texture(skin: Skin, part: 'jersey' | 'helmet'): THREE.Texture | undefined {
  const key = `${skin.id}-${part}`;
  if (maps.has(key)) return maps.get(key);
  const url = skinImage(skin.id, part);
  if (!url) return;
  const map = new THREE.TextureLoader().load(url);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  maps.set(key, map);
  return map;
}

/** Game GLB has no cloth/helmet UVs. Create a stable planar projection in REST space,
 * not animated/world space; quantized coordinates use BufferAttribute's accessors.
 * Existing number UVs and the shared geometry's animation/weights/index are untouched.
 */
export function ensureSkinUV(geometry: THREE.BufferGeometry): void {
  if (geometry.getAttribute('uv')) return;
  const pos = geometry.getAttribute('position');
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    xMin = Math.min(xMin, pos.getX(i)); xMax = Math.max(xMax, pos.getX(i));
    yMin = Math.min(yMin, pos.getY(i)); yMax = Math.max(yMax, pos.getY(i));
  }
  const spanX = Math.max(xMax - xMin, 1e-8), spanY = Math.max(yMax - yMin, 1e-8);
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - xMin) / spanX;
    uv[i * 2 + 1] = (pos.getY(i) - yMin) / spanY;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function skinMaterialColor(s: Skin, part: string): string | undefined {
  if (part === 'trim') return s.accent;
  if (part === 'jersey') return s.base;
  if (part === 'helmet') return s.helmet;
  if (part === 'pants') return s.pants;
  if (part === 'gloves') return s.gloves;
  if (part === 'skates') return s.skates;
  if (part === 'stick') return s.stick;
  // Do not touch the cage, eye area or steel.
  return undefined;
}

export function dressSkin(material: THREE.MeshStandardMaterial, skin: Skin, geometry?: THREE.BufferGeometry): void {
  const name = material.name;
  const color = skinMaterialColor(skin, name);
  if (!color) return;
  material.color.set(color);
  if (name === 'jersey' || name === 'helmet') {
    const map = texture(skin, name);
    if (!map) return;
    if (geometry) ensureSkinUV(geometry);
    material.color.set(0xffffff);
    material.map = map;
    material.roughness = name === 'jersey' ? 0.84 : 0.37;
    material.needsUpdate = true;
  }
}
