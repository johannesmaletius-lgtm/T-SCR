import { describe, expect, it } from 'vitest';
import { frameShot } from '../src/render/camera';

const at = (x: number, z: number) => ({ x, z });

describe('broadcast camera', () => {
  it('follows the puck when nobody has to stay in frame', () => {
    expect(frameShot(at(10, 0), null, 0).focus.x).toBeCloseTo(10);
    const corner = frameShot(at(29, 12), null, 0).focus;
    expect(corner.x).toBe(19);
    expect(corner.z).toBeCloseTo(3.6);
  });

  // The frame shows about 15 m to each side and 9 m towards the camera.
  it.each([
    ['the puck at the other end', at(26, 0), at(-20, 0)],
    ['the player on the near boards, puck on the far side', at(0, -14), at(0, 14)],
    ['both in opposite corners', at(27, -13), at(-27, 13)],
  ])('keeps the controlled skater visible with %s', (_, puck, me) => {
    const { focus } = frameShot(puck, me, 0.35);
    expect(Math.abs(me.x - focus.x)).toBeLessThanOrEqual(11);
    expect(me.z - focus.z).toBeLessThanOrEqual(6);
  });

  it('pulls back when the puck is far from the player, to show the passing lanes', () => {
    expect(frameShot(at(3, 0), at(0, 0), 0.35).zoom).toBe(1);
    expect(frameShot(at(26, 0), at(-10, 0), 0.35).zoom).toBeGreaterThan(1.3);
    expect(frameShot(at(29, 14), at(-29, -14), 0.35).zoom).toBeLessThanOrEqual(1.45);
  });
});
