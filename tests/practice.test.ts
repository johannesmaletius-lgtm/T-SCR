import { describe, expect, it } from 'vitest';
import { GATES, createPractice, drillsLeft, stepPractice } from '../src/sim/practice';
import { PLAYER_ID, skaterById } from '../src/sim/state';
import { idleCommand } from '../src/sim/types';
import { cmd, givePuck, place } from './helpers';

const vec = (x: number, z: number) => ({ x, z });
const start = () => createPractice({ position: 'W', number: 19, handedness: 'L' });
const run = (p: ReturnType<typeof start>, seconds: number, command = idleCommand()) => {
  for (let i = 0; i < seconds * 60; i++) stepPractice(p, command);
};

describe('practice', () => {
  it('puts only Christopher, one team mate and a goalie on the ice', () => {
    const p = start();
    expect(p.match.skaters.filter((s) => s.onIce).map((s) => s.role).sort()).toEqual(['C', 'G', 'W']);
    expect(p.match.phase).toBe('play');
    expect(drillsLeft(p)).toEqual(['lanes', 'receive', 'shoot', 'recover', 'call', 'deke']);
  });

  it('counts the gates only in order', () => {
    const p = start();
    place(p.match, PLAYER_ID, GATES[1].x, GATES[1].z);
    stepPractice(p, idleCommand());
    expect(p.gate).toBe(0);
    for (const gate of GATES) {
      place(p.match, PLAYER_ID, gate.x, gate.z);
      stepPractice(p, idleCommand());
    }
    expect(p.done.lanes).toBe(true);
  });

  it('feeds a pass when Christopher calls, and counts call and reception', () => {
    const p = start();
    stepPractice(p, cmd({ pass: true }));
    run(p, 2);
    expect(p.done.call).toBe(true);
    expect(p.done.receive).toBe(true);
    expect(p.match.puck.owner).toBe(PLAYER_ID);
    expect(p.done.recover).toBeUndefined();
  });

  it('counts a shot and a recovered loose puck', () => {
    const p = start();
    place(p.match, PLAYER_ID, 14, 3);
    givePuck(p.match, PLAYER_ID);
    run(p, 0.4, cmd({ shoot: true }));
    run(p, 0.1);
    expect(p.done.shoot).toBe(true);
    const me = skaterById(p.match, PLAYER_ID);
    me.pickupLock = 0;
    p.match.puck.owner = null;
    p.match.puck.passFrom = null;
    p.match.puck.vel = vec(0, 0);
    p.match.puck.pos = vec(me.pos.x + 0.6, me.pos.z);
    run(p, 0.2);
    expect(p.done.recover).toBe(true);
  });

  it('counts a deke only with the puck', () => {
    const p = start();
    stepPractice(p, cmd({ check: true }));
    expect(p.done.deke).toBeUndefined();
    run(p, 1.5);
    givePuck(p.match, PLAYER_ID);
    stepPractice(p, cmd({ check: true }));
    expect(p.done.deke).toBe(true);
  });

  it('never ends, changes lines or stays stopped', () => {
    const p = start();
    run(p, 90);
    expect(p.match.phase).toBe('play');
    expect(p.match.skaters.filter((s) => s.onIce)).toHaveLength(3);
    expect(p.match.puck.owner).not.toBeNull();
  });
});
