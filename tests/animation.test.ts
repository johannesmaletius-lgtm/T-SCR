/// <reference types="node" />
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Animator, splitClips } from '../src/render/animator';
import { EXTRA_CLIPS, checkModel } from '../src/render/modelContract';
import { describeModel } from '../src/render/modelLoader';
import { checkClip, goalieBase, hitClip, mirrorClip, passClip, saveClip, skaterBase, type MotionContext } from '../src/render/motion';
import { createMatch, step } from '../src/sim/match';
import { createRng } from '../src/sim/rng';
import { DT } from '../src/sim/state';
import { idleCommand, type Skater } from '../src/sim/types';

const file = (kind: string) => new URL(`../design/assets/models/${kind}.glb`, import.meta.url);
const models = {} as Record<'skater' | 'goalie', GLTF>;

beforeAll(async () => {
  for (const kind of ['skater', 'goalie'] as const) {
    const bytes = readFileSync(file(kind));
    models[kind] = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '');
  }
});

const match = () => createMatch({ seed: 7, mode: 'team', periodSeconds: 60, periods: 3, player: { position: 'C', number: 19, handedness: 'L' } });
const context = (over: Partial<MotionContext> = {}): MotionContext => ({
  phase: 'play', spot: { x: 0, z: 0 }, puck: { x: 5, z: 0 }, puckVel: { x: 0, z: 0 }, carrying: false, mood: null, ...over,
});
const total = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);
const figure = (kind: 'skater' | 'goalie', mirrored = false) => {
  const model = clone(models[kind].scene);
  return { model, animator: new Animator(model, splitClips(models[kind].animations), mirrored, kind === 'goalie') };
};
const at = (over: Partial<Skater>): Skater => ({ ...match().skaters.find((s) => s.role !== 'G')!, facing: 0, stun: 0, charge: -1, calling: 0, anim: 'idle', animTime: 0, onIce: true, ...over });

describe('delivered models', () => {
  it.each(['skater', 'goalie'] as const)('%s follows the contract and carries every clip', (kind) => {
    const facts = describeModel(models[kind]);
    expect(checkModel(kind, facts)).toEqual([]);
    for (const clip of EXTRA_CLIPS[kind]) expect(facts.clips).toContain(clip);
    expect(readFileSync(file(kind)).length).toBeLessThan(800 * 1024);
  });
});

it('reads the number the right way round from behind', () => {
  for (const { scene } of Object.values(models)) {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if ((mesh.material as THREE.Material)?.name !== 'number') return;
      const [p, uv] = [mesh.geometry.getAttribute('position'), mesh.geometry.getAttribute('uv')];
      const ends = (value: (i: number) => number, key: (i: number) => number) => {
        const order = [...Array(p.count).keys()].sort((a, b) => key(a) - key(b));
        return value(order.at(-1)!) - value(order[0]);
      };
      expect(ends((i) => uv.getX(i), (i) => p.getX(i))).toBeLessThan(0); // the skater's left (+x) is on the left
      expect(ends((i) => uv.getY(i), (i) => p.getY(i))).toBeLessThan(0); // glTF: v runs down
    });
  }
});

describe('choice of clips', () => {
  it('strides faster clips with speed and never sprints with the puck', () => {
    const s = at({ anim: 'push' });
    expect(skaterBase(s, { speed: 3, turn: 0 }, context())).toMatchObject({ push: 1 });
    expect(skaterBase(s, { speed: 8, turn: 0 }, context()).sprint).toBe(1);
    expect(skaterBase(s, { speed: 8, turn: 0 }, context({ carrying: true })).sprint).toBe(0);
  });

  it('crosses over in long curves and carves in tight ones', () => {
    const s = at({ anim: 'push' });
    expect(skaterBase(s, { speed: 6, turn: 2 }, context()).crossRight).toBeGreaterThan(0.9);
    expect(skaterBase(s, { speed: 6, turn: -7 }, context()).turnLeft).toBeGreaterThan(0.9);
    for (const turn of [-7, -4, -1, 0, 1, 4, 7]) expect(total(skaterBase(s, { speed: 6, turn }, context()))).toBeCloseTo(1);
  });

  it('crouches at the dot before a faceoff', () => {
    const s = at({ pos: { x: 1, z: 0 } });
    expect(skaterBase(s, { speed: 0, turn: 0 }, context({ phase: 'faceoff' }))).toEqual({ faceoff: 1 });
  });

  it('lets the goalie shuffle and save to the side of the shot', () => {
    const g = at({ role: 'G', pos: { x: 0, z: 0 }, vel: { x: 0, z: 1.5 } });
    expect(goalieBase(g).shuffleRight).toBe(1);
    const shot = (z: number) => saveClip(g, { x: 8, z: 0 }, { x: -20, z: (z / 8) * 20 });
    expect([shot(0.6), shot(-0.6), shot(0)]).toEqual(['saveRight', 'saveLeft', 'butterfly']);
  });

  it('passes off the backhand to the far side of the stick', () => {
    const [left, right] = [at({ handedness: 'L' }), at({ handedness: 'R' })];
    const toRight = { x: 10, z: 10 };
    expect([passClip(left, toRight), passClip(right, toRight), passClip(left, { x: 15, z: 0 })]).toEqual(['backhand', 'pass', 'pass']);
  });

  it('grades checks and hits by force', () => {
    expect([checkClip(5), checkClip(9.5), hitClip(2), hitClip(4)]).toEqual(['check', 'hipCheck', 'recovery', 'knockdown']);
  });

  it('swaps sides for mirrored models', () => {
    expect(['turnLeft', 'saveRight', 'pass'].map(mirrorClip)).toEqual(['turnRight', 'saveLeft', 'pass']);
  });
});

describe('animator', () => {
  it('keeps both hands on the stick while stickhandling at any speed', () => {
    // The start of the stride is random on screen; here every start is tried.
    for (let n = 0; n < 60; n++) {
      const mirrored = n % 2 === 1;
      const random = vi.spyOn(Math, 'random').mockImplementation(((rng) => () => rng.next())(createRng(n)));
      const { animator } = figure('skater', mirrored);
      random.mockRestore();
      let worst = 0;
      for (let i = 0; i < 240; i++) {
        const speed = (i / 240) * 8;
        animator.update(at({ anim: 'push', vel: { x: speed, z: 0 }, facing: Math.sin(i / 40) }), 1 / 60, context({ carrying: true }));
        if (i > 40) worst = Math.max(worst, animator.gripError());
      }
      expect(worst).toBeLessThan(0.02);
    }
  });

  it('keeps the blade near the simulated puck while carrying', () => {
    const { animator } = figure('skater');
    for (let i = 0; i < 200; i++) {
      animator.update(at({ anim: 'push', vel: { x: 4, z: 0 } }), 1 / 60, context({ carrying: true }));
      if (i > 60) expect(Math.hypot(animator.blade.x, animator.blade.z)).toBeLessThan(0.3);
    }
    expect(animator.bladeDown).toBeGreaterThan(0.8);
  });

  it('gets through whole matches with finite poses and leaves the simulation alone', () => {
    const [a, b] = [match(), match()];
    const figures = new Map(a.skaters.map((s) => [s.id, figure(s.role === 'G' ? 'goalie' : 'skater', s.handedness === 'R')]));
    for (let i = 0; i < 60 * 40; i++) {
      step(a, idleCommand());
      step(b, idleCommand());
      if (i % 2) continue;
      for (const s of a.skaters) {
        if (s.onIce) figures.get(s.id)!.animator.update(s, 2 * DT, context({ phase: a.phase, spot: a.spot, puck: a.puck.pos, puckVel: a.puck.vel, carrying: a.puck.owner === s.id }));
      }
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const { model } of figures.values()) {
      model.traverse((o) => {
        if ((o as THREE.Bone).isBone) expect([...o.quaternion.toArray(), ...o.position.toArray()].every(Number.isFinite)).toBe(true);
      });
    }
  });
});
