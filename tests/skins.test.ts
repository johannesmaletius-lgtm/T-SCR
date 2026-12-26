import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_SKIN, SKINS, skinById, skinForPlayer, skinId, skinImage } from '../src/cosmetics/skins';
import { ensureSkinUV, skinMaterialColor } from '../src/render/skinMaterials';
import { loadSettings, saveSettings } from '../src/ui/settings';
import { wardrobe } from '../src/ui/wardrobe';
import { PLAYER_ID } from '../src/sim/state';

afterEach(() => vi.unstubAllGlobals());

describe('SCR wardrobe', () => {
  it('ships exactly ten original designs plus the unchanged classic outfit', () => {
    expect(SKINS).toHaveLength(10);
    expect(new Set(SKINS.map(s => s.id)).size).toBe(10);
    expect(new Set(SKINS.map(s => s.motif)).size).toBe(10);
    expect(skinById(DEFAULT_SKIN)).toBeUndefined();
    for (const skin of SKINS) {
      expect(skinImage(skin.id, 'jersey')).toMatch(/webp/);
      expect(skinImage(skin.id, 'helmet')).toMatch(/webp/);
      expect(skinImage(skin.id, 'preview')).toMatch(/webp/);
      expect(skinMaterialColor(skin, 'jersey')).toBe(skin.base);
      expect(skinMaterialColor(skin, 'helmet')).toBe(skin.helmet);
      expect(skinMaterialColor(skin, 'cage')).toBeUndefined();
      expect(skinMaterialColor(skin, 'steel')).toBeUndefined();
    }
  });
  it('only styles Christopher on SCR, never opponents, goalies or other players', () => {
    for (const skin of SKINS) {
      expect(skinForPlayer(skin.id, {id: PLAYER_ID, team: 0, role: 'W'})).toBe(skin);
      expect(skinForPlayer(skin.id, {id: PLAYER_ID, team: 1, role: 'W'})).toBeUndefined();
      expect(skinForPlayer(skin.id, {id: 'h-4', team: 0, role: 'C'})).toBeUndefined();
      expect(skinForPlayer(skin.id, {id: PLAYER_ID, team: 0, role: 'G'})).toBeUndefined();
    }
    expect(skinForPlayer(DEFAULT_SKIN, {id: PLAYER_ID, team: 0, role: 'W'})).toBeUndefined();
  });
  it('preserves the original number UV and derives a stable projection for quantized geometry', () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Int16BufferAttribute([-100,-200,0, 100,200,0, 0,0,0],3,true));
    ensureSkinUV(geo);
    expect(Array.from(geo.getAttribute('uv').array)).toEqual([0,0,1,1,0.5,0.5]);
    const old = geo.getAttribute('uv');
    ensureSkinUV(geo);
    expect(geo.getAttribute('uv')).toBe(old);
  });
  it('rejects invalid legacy selections; old saves load original; changes stick across reload', () => {
    let val: string | null = JSON.stringify({ player: {position:'C', number: 31, handedness:'R'} });
    vi.stubGlobal('localStorage',{getItem:()=>val,setItem:(_:string,v:string)=>{val=v;}});
    let settings = loadSettings();
    expect(settings.skin).toBe(DEFAULT_SKIN);
    expect(settings.player.number).toBe(31);
    settings.skin = SKINS[6].id;
    saveSettings(settings);
    expect(loadSettings().skin).toBe(SKINS[6].id);
    val=JSON.stringify({skin:'<script>'});
    expect(loadSettings().skin).toBe(DEFAULT_SKIN);
    expect(skinId(undefined)).toBe(DEFAULT_SKIN);
  });
  it('shows all eleven options with the selected skin and no purchase flow', () => {
    const html = wardrobe('aurora');
    expect(html.match(/data-action="skin-select"/g)).toHaveLength(11);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-value="aurora" aria-pressed="true"');
    expect(html).toContain('nur kosmetisch');
    expect(html).not.toContain('Kaufen');
  });
});

it('applies each texture to actual GLB skinned geometry, leaving other players and opaque guards unchanged', async () => {
  const { readFileSync } = await import('node:fs');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { createModelPlayer } = await import('../src/render/modelLoader');
  const { createMatch } = await import('../src/sim/match');
  const bytes = readFileSync(new URL('../design/assets/models/skater.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.byteLength) as ArrayBuffer, '');
  // Test actual GLB/material wiring without a GPU; preview renders separately decode the real maps.
  vi.stubGlobal('document', {createElement: () => ({width:128,height:128,getContext:()=>({fillText:()=>{},translate:()=>{},scale:()=>{}})})});
  const textureLoader = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());
  const state = createMatch({seed: 9,mode:'team',periodSeconds:60,periods:3,player:{position:'W',number:19,handedness:'L'}});
  const player = state.skaters.find(s=>s.id===PLAYER_ID)!;
  const collect = (g: THREE.Group) => {
    const mats = new Map<string,{material:THREE.MeshStandardMaterial,geometry:THREE.BufferGeometry}>();
    g.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material)) mats.set(m.material.name,{material:m.material as THREE.MeshStandardMaterial,geometry:m.geometry});
    });
    return mats;
  };
  const classic = collect(createModelPlayer(gltf,0,player).group);
  for (const skin of SKINS) {
    const skinned = createModelPlayer(gltf,0,player,skin);
    const mats = collect(skinned.group);
    expect(mats.get('jersey')?.material.map).toBeInstanceOf(THREE.Texture);
    expect(mats.get('helmet')?.material.map).toBeInstanceOf(THREE.Texture);
    expect(mats.get('jersey')?.geometry.getAttribute('uv').count).toBe(mats.get('jersey')?.geometry.getAttribute('position').count);
    expect(mats.get('helmet')?.geometry.getAttribute('uv').count).toBe(mats.get('helmet')?.geometry.getAttribute('position').count);
    expect(mats.get('cage')?.material.color.getHex()).toBe(classic.get('cage')?.material.color.getHex());
    expect(skinned.animator).toBeDefined();
    expect(mats.get('trim')?.material.color.getHexString()).toBe(skin.accent.slice(1));
  }
  expect(classic.get('jersey')?.material.map).toBeNull();
  expect(textureLoader).toHaveBeenCalledTimes(20);
  textureLoader.mockRestore();
});
