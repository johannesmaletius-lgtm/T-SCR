import { describe, expect, it } from 'vitest';
import { defaultBindings, hintText, keyName, rebind } from '../src/input/bindings';
import { aimAid, puckHeight } from '../src/render/aim';
import { step } from '../src/sim/match';
import { GOAL } from '../src/sim/rink';
import { parseSettings } from '../src/ui/settings';
import { cmd, givePuck, newMatch, place, scenario } from './helpers';

const ME = 'h-christopher';

describe('aiming aid', () => {
  const setup = () => {
    const m = newMatch();
    const mate = m.skaters.find((s) => s.team === 0 && s.onIce && s.role === 'C')!;
    scenario(m, [ME, mate.id]);
    place(m, ME, 10, 0, 0);
    place(m, mate.id, 12, 8);
    givePuck(m, ME);
    return { m, mate };
  };

  it('names the team mate a pass would go to, the same one the pass finds', () => {
    const { m, mate } = setup();
    const move = { x: 0.2, z: 1 };
    expect(aimAid(m, move)?.passTo).toBe(mate.id);
    expect(aimAid(m, { x: 0, z: -1 })?.passTo).toBeNull();
    step(m, cmd({ pass: true, move }));
    expect(m.puck.intended).toBe(mate.id);
  });

  it('shows power and corner only while the shot is held', () => {
    const { m } = setup();
    expect(aimAid(m, { x: 1, z: 0 })).toMatchObject({ charge: 0, corner: null });
    for (let i = 0; i < 24; i++) step(m, cmd({ shoot: true }));
    const aid = aimAid(m, { x: 0, z: 1 })!;
    expect(aid.charge).toBeCloseTo(0.5, 1);
    expect(aid.corner).toMatchObject({ x: GOAL.line });
    expect(aid.corner!.z).toBeGreaterThan(0.6);
    expect(aid.corner!.z).toBeLessThan(GOAL.halfMouth);
  });

  it('stays away without the puck and when the CPU plays', () => {
    const { m } = setup();
    m.config.autoplay = true;
    expect(aimAid(m, { x: 1, z: 0 })).toBeNull();
    m.config.autoplay = false;
    m.puck.owner = null;
    expect(aimAid(m, { x: 1, z: 0 })).toBeNull();
  });
});

it('lets the puck fall from the referee and land with the drop', () => {
  const m = newMatch();
  expect(puckHeight(m)).toBeGreaterThan(0.9);
  let last = puckHeight(m);
  while (m.phase === 'faceoff') {
    step(m, cmd());
    expect(puckHeight(m)).toBeLessThanOrEqual(last);
    last = puckHeight(m);
  }
  expect(last).toBe(0);
});

describe('key hints', () => {
  it('follow the keys that are really set', () => {
    const keys = rebind(defaultBindings(), 'pass', 'KeyM');
    expect(hintText(keys, 'player')).toContain('M Pass');
    expect(hintText(keys, 'player')).toContain('WASD Laufen');
    expect(hintText(keys, 'player')).toContain('C Wechsel');
    expect(hintText(keys, 'team')).toContain('Q Spieler');
    expect(hintText(rebind(keys, 'up', 'KeyT'), 'player')).toContain('TASD Laufen');
  });

  it('are readable', () => {
    expect(['Space', 'ArrowUp', 'Digit4', 'Escape'].map(keyName)).toEqual(['Leertaste', 'Pfeil hoch', '4', 'Esc']);
  });
});

describe('settings', () => {
  it('keep a valid difficulty and fall back to normal', () => {
    expect(parseSettings(JSON.stringify({ difficulty: 'schwer' })).difficulty).toBe('schwer');
    expect(parseSettings(JSON.stringify({ difficulty: 'x' })).difficulty).toBe('normal');
    expect(parseSettings(JSON.stringify({ camera: 'ice' })).camera).toBe('ice');
    expect(parseSettings(JSON.stringify({ camera: 7 })).camera).toBe('tv');
    expect(parseSettings('{broken').difficulty).toBe('normal');
    expect(parseSettings(null).aimAid).toBe(true);
    expect(parseSettings(JSON.stringify({ aimAid: false })).aimAid).toBe(false);
  });
});
