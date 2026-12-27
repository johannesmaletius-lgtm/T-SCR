import { describe, expect, it } from 'vitest';
import { GOAL } from '../src/sim/rink';
import { step } from '../src/sim/match';
import { attackDir, skaterById } from '../src/sim/state';
import { cmd, givePuck, newMatch, place, scenario } from './helpers';

/** Our goalie holds the puck, one mate skates behind his own net and is the most open one. */
function outlet(seed: number, z: number, others: string[]) {
  const m = newMatch({ seed });
  const mates = m.skaters.filter((s) => s.team === 0 && s.role !== 'G').map((s) => s.id);
  const foe = m.skaters.find((s) => s.team === 1 && s.role !== 'G')!.id;
  const end = -attackDir(m, 0);
  const goalie = m.skaters.find((s) => s.team === 0 && s.role === 'G')!.id;
  scenario(m, [goalie, mates[1], foe, ...others.map((_, i) => mates[2 + i])]);
  place(m, goalie, end * (GOAL.line - 0.9), z * 0.3, end > 0 ? Math.PI : 0);
  place(m, mates[1], end * (GOAL.line + 2.2), z);
  others.forEach((_, i) => place(m, mates[2 + i], end * 17, 5));
  place(m, foe, end * 15, 5.5);
  givePuck(m, goalie);
  return { m, goalie, behind: mates[1] };
}

it('gives a goal off a defender to the last attacker', () => {
  const m = newMatch();
  const shooter = m.skaters.find((s) => s.team === 1 && s.role !== 'G')!.id;
  const ours = m.skaters.find((s) => s.team === 0 && s.role !== 'G')!.id;
  scenario(m, [shooter, ours]);
  const end = -attackDir(m, 0);
  place(m, shooter, 0, 8);
  place(m, ours, 0, -8);
  m.events.push({ id: 900, time: 0, period: 1, type: 'shot', team: 1, actor: shooter, pos: { x: 0, z: 0 } });
  Object.assign(m.puck, { pos: { x: end * (GOAL.line - 0.2), z: 0 }, vel: { x: end * 12, z: 0 }, owner: null, shooter: null, lastTouch: ours });
  m.chain = [ours];
  for (let i = 0; i < 20; i++) step(m, cmd());
  expect(m.events.find((e) => e.type === 'goal')).toMatchObject({ team: 1, actor: shooter, assists: [] });
});

describe('the goalie plays the puck out', () => {
  it('never through his own net', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (const z of [-0.8, 0, 0.8]) {
        for (const others of [[], ['open']]) {
          const { m, goalie, behind } = outlet(seed, z, others);
          for (let i = 0; i < 60 * 2.5 && m.phase === 'play'; i++) {
            step(m, cmd());
            const s = skaterById(m, behind);
            if (m.puck.owner !== behind) Object.assign(s, { pos: { x: Math.sign(s.pos.x) * (GOAL.line + 2.2), z }, vel: { x: 0, z: 0 } });
          }
          const at = m.events.findIndex((e) => e.type === 'goal');
          expect(m.events[at - 1]?.actor === goalie && m.events[at - 1]?.type === 'pass', `seed ${seed}, z ${z}`).toBe(false);
        }
      }
    }
  });

  it('still finds a mate in front of him', () => {
    const { m, goalie } = outlet(3, 0, ['open']);
    for (let i = 0; i < 90; i++) step(m, cmd());
    const out = m.events.find((e) => e.type === 'pass' && e.actor === goalie)!;
    expect(out.target).toBe(m.skaters.filter((s) => s.team === 0 && s.role !== 'G')[2].id);
  });
});
