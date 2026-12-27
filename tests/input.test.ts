import { describe, expect, it } from 'vitest';
import { defaultBindings, keyName, loadBindings, rebind } from '../src/input/bindings';
import { InputBuffer } from '../src/input/buffer';
import { readGamepad } from '../src/input/gamepad';

const button = (pressed: boolean) => ({ pressed, value: pressed ? 1 : 0, touched: pressed });
const pad = (axes: number[], down: number[]) => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => button(down.includes(i))) });

describe('input buffer', () => {
  it('reports a press once and a held shot continuously', () => {
    const input = new InputBuffer();
    input.press('keys', 'pass');
    input.press('keys', 'shoot');
    expect(input.command()).toMatchObject({ pass: true, shoot: true });
    expect(input.command()).toMatchObject({ pass: false, shoot: true });
  });

  it('keeps a tap that starts and ends between two ticks', () => {
    const input = new InputBuffer();
    input.press('keys', 'shoot');
    input.release('keys', 'shoot');
    expect(input.command().shoot).toBe(true);
    expect(input.command().shoot).toBe(false);
  });

  it('does not double an action held on two devices', () => {
    const input = new InputBuffer();
    input.press('keys', 'check');
    input.command();
    input.set('pad', ['check'], { x: 0, z: 0 });
    expect(input.command().check).toBe(false);
  });

  it('does not fire a still-held button again after a screen change', () => {
    const input = new InputBuffer();
    input.set('pad', ['pass'], { x: 0, z: 0 });
    expect(input.take('pass')).toBe(true);
    input.clearEdges();
    input.set('pad', ['pass'], { x: 0, z: 0 });
    expect(input.take('pass')).toBe(false);
  });

  it('bounds diagonal and combined movement', () => {
    const input = new InputBuffer();
    input.press('keys', 'up');
    input.press('keys', 'right');
    input.set('pad', [], { x: 1, z: 0 });
    const { move } = input.command();
    expect(Math.hypot(move.x, move.z)).toBeLessThanOrEqual(1 + 1e-9);
    expect(move.x).toBeGreaterThan(0);
    expect(move.z).toBeLessThan(0);
  });

  it('drops everything when released, as on window blur', () => {
    const input = new InputBuffer();
    input.press('keys', 'left');
    input.press('keys', 'shoot');
    input.releaseAll();
    expect(input.command()).toMatchObject({ move: { x: 0, z: 0 }, shoot: false });
  });
});

describe('bindings', () => {
  it('keeps own keys when an update brings a new action, and never takes a key that is in use', () => {
    const { camera: _, ...old } = rebind(defaultBindings(), 'pass', 'KeyM');
    const loaded = loadBindings(JSON.stringify(old));
    expect(loaded.pass).toEqual(['KeyM']);
    expect(loaded.camera).toEqual(defaultBindings().camera);
    const { camera: __, ...taken } = rebind(defaultBindings(), 'pass', defaultBindings().camera[0]);
    expect(loadBindings(JSON.stringify(taken)).camera).toEqual([]);
  });

  it('moves a key from its old action to the new one', () => {
    const next = rebind(defaultBindings(), 'check', 'KeyJ');
    expect(next.check).toEqual(['KeyJ']);
    expect(next.pass).not.toContain('KeyJ');
  });

  it('falls back to defaults for broken saved data', () => {
    expect(loadBindings('not json')).toEqual(defaultBindings());
    expect(loadBindings('{"pass":5}')).toEqual(defaultBindings());
    expect(loadBindings(null)).toEqual(defaultBindings());
  });
});

describe('gamepad mapping', () => {
  it('ignores stick drift and maps the face buttons', () => {
    expect(readGamepad(pad([0.1, -0.1], [])).stick).toEqual({ x: 0, z: 0 });
    const state = readGamepad(pad([1, 0], [0, 2]));
    expect(state.stick.x).toBeCloseTo(1);
    expect(state.actions.sort()).toEqual(['pass', 'shoot']);
  });
});

describe('stored keys', () => {
  it('takes plain key codes only', () => {
    const saved = (code: unknown) => loadBindings(JSON.stringify({ ...defaultBindings(), pass: [code] })).pass;
    expect(saved('KeyM')).toEqual(['KeyM']);
    for (const bad of ['<img src=x onerror=alert(1)>', '', 5, 'x'.repeat(50)]) expect(saved(bad)).toEqual(defaultBindings().pass);
    expect(keyName('<b>')).toBe('?');
    expect(rebind(defaultBindings(), 'pass', '')).toEqual(defaultBindings());
  });
});
