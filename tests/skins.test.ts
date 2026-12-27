import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_SKIN, SKINS, skinById, skinForPlayer, skinImage } from '../src/cosmetics/skins';
import { ensureSkinUV, skinMaterialColor } from '../src/render/skinMaterials';
import { newProfile, parseProfile, storeProfile, loadProfile, wear, buy, earn } from '../src/career/profile';
import { DESIGN_SKINS, SKINS as SHOP_SKINS } from '../src/career/skins';
import { shop } from '../src/ui/shopScreen';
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
  it('unlocks original designs for new and existing profiles without changing money, purchases or worn kit', () => {
    const p = buy(earn(newProfile(), 10000, 67), 'minze');
    const old = { ...p, owned: ['heim','minze'] };
    const migrated = parseProfile(JSON.stringify(old));
    expect(migrated.money).toBe(p.money);
    expect(migrated.worn).toBe('minze');
    expect(migrated.owned).toContain('minze');
    expect(migrated.owned).toEqual(expect.arrayContaining(DESIGN_SKINS.map(s=>s.id)));
    expect(newProfile().owned).toHaveLength(11);
    const data = new Map<string,string>();
    const store = {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>void data.set(k,v)};
    const selected = wear(migrated, 'aurora');
    storeProfile(store, selected);
    expect(loadProfile(store)).toEqual(selected);
    expect(wear(selected,'unknown')).toBe(selected);
  });
  it('shows all eleven free looks, keeps the legacy shop, and selects without payment', () => {
    const html = shop(newProfile(), 'aurora');
    expect(html.match(/data-action="look"/g)).toHaveLength(21);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-value="aurora" aria-pressed="true"');
    expect(html).toContain('Nur kosmetisch');
    expect(html).toContain('Anziehen');
    expect(SHOP_SKINS.filter(s=>s.price>0)).toHaveLength(10);
    for(const s of DESIGN_SKINS) expect(html).toContain(s.name);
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
  const classic = collect(createModelPlayer(gltf,SHOP_SKINS[0].kit,player).group);
  for (const skin of SKINS) {
    const skinned = createModelPlayer(gltf,DESIGN_SKINS.find(s=>s.id===skin.id)!.kit,player);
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
