import { describe, expect, it } from 'vitest';
import { uprightShot } from '../src/render/camera';
import type { Shot } from '../src/render/director';

const at = (x: number, z: number) => ({ x, z });
const PHONES = [['390×844', 390 / 844], ['360×800', 360 / 800], ['820×1180', 820 / 1180]] as const;

/** Where a point lands in the picture: x and y from -1 to 1, y upwards; plus how large a metre is, in picture widths. */
function seen({ eye, target, fov }: Shot, aspect: number, p: { x: number; z: number }) {
  const f = [target.x - eye.x, target.y - eye.y, target.z - eye.z];
  const l = Math.hypot(...f);
  const [fx, fy, fz] = f.map((v) => v / l);
  const flat = Math.hypot(fx, fz);
  const right = [-fz / flat, 0, fx / flat];
  const up = [right[1] * fz - right[2] * fy, right[2] * fx - right[0] * fz, right[0] * fy - right[1] * fx];
  const d = [p.x - eye.x, -eye.y, p.z - eye.z];
  const dot = (v: number[]) => v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  const depth = dot([fx, fy, fz]);
  const half = Math.tan((fov * Math.PI) / 360);
  return { x: dot(right) / depth / half / aspect, y: dot(up) / depth / half, metre: 1 / (2 * depth * half * aspect) };
}

describe.each(PHONES)('camera for a phone held upright, %s', (_, aspect) => {
  it.each([1, -1] as const)('looks along the rink, our attack going up (%i)', (dir) => {
    const shot = uprightShot(at(0, 0), at(0, 0), dir, aspect);
    const see = (u: number, z: number) => seen(shot, aspect, at(u * dir, z));
    expect(see(10, 0).y).toBeGreaterThan(see(0, 0).y);
    expect(see(0, dir * 4).x).toBeGreaterThan(0); // right on the stick is right in the picture
  });

  it('keeps the skater between the scoreboard and the controls, wherever he and the puck are', () => {
    for (const dir of [1, -1] as const)
      for (let x = -29; x <= 29; x += 2)
        for (const z of [-14.5, -9, 0, 9, 14.5])
          for (const [dx, dz] of [[0, 0], [12, 6], [-12, -6], [40, 20], [-40, -20], [0, 28], [0, -28]]) {
            const puck = at(Math.max(-29, Math.min(29, x + dx)), Math.max(-14.5, Math.min(14.5, z + dz)));
            const p = seen(uprightShot(puck, at(x, z), dir, aspect), aspect, at(x, z));
            const where = JSON.stringify({ dir, x, z, puck, p });
            expect(Math.abs(p.x), where).toBeLessThan(0.93);
            expect(p.y, where).toBeGreaterThan(-0.55);
            expect(p.y, where).toBeLessThan(0.62);
          }
  });

  it('shows a puck close by, and the goal once we are in front of it', () => {
    for (let x = -28; x <= 28; x += 4)
      for (const z of [-13, 0, 13])
        for (const [dx, dz] of [[7, 0], [-5, 0], [0, 7], [0, -7]]) {
          const puck = at(Math.max(-29, Math.min(29, x + dx)), Math.max(-14.5, Math.min(14.5, z + dz)));
          const p = seen(uprightShot(puck, at(x, z), 1, aspect), aspect, puck);
          expect(Math.abs(p.x)).toBeLessThan(0.98);
          expect(p.y).toBeGreaterThan(-0.75);
        }
    for (const [x, z] of [[12, 0], [16, 5], [20, -5], [24, 3]]) {
      const goal = seen(uprightShot(at(x, z), at(x, z), 1, aspect), aspect, at(26, 0));
      expect(Math.abs(goal.x)).toBeLessThan(0.98);
      expect(goal.y).toBeLessThan(0.7);
    }
  });

  it('follows the puck while Christopher sits on the bench', () => {
    const p = seen(uprightShot(at(20, 8), null, 1, aspect), aspect, at(20, 8));
    expect(Math.abs(p.x)).toBeLessThan(0.9);
    expect(Math.abs(p.y)).toBeLessThan(0.6);
  });
});

it('makes the players clearly larger than the view across the rink did', () => {
  const aspect = 390 / 844;
  const metre = seen(uprightShot(at(0, 0), at(0, 0), 1, aspect), aspect, at(0, 0)).metre * 390;
  const zoom = Math.pow(1.6 / aspect, 0.75); // the old one: 36° from 26.5 m times this
  const before = 844 / (2 * Math.hypot(15.5, 22.5) * zoom * Math.tan((18 * Math.PI) / 180));
  expect(metre / before).toBeGreaterThan(1.5);
});
