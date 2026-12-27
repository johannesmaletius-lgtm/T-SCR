import { describe, expect, it } from 'vitest';
import { chaseShot, edgeMark, frameShot, penaltyShot, turnStick } from '../src/render/camera';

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

describe('penalty camera', () => {
  it('stands behind the shooter, and behind our own net when he is in goal', () => {
    const shooting = penaltyShot(0, at(4, 2), at(5, 2));
    expect(shooting.eye.x).toBeLessThan(0);
    expect(shooting.target.x).toBeGreaterThan(10);
    const saving = penaltyShot(1, at(-25, 0), at(0, 3));
    expect(saving.eye.x).toBeLessThan(-27);
    expect(saving.eye.x).toBeGreaterThan(-30);
    expect(saving.target.x).toBeGreaterThan(-24);
  });
});

describe('camera on the ice', () => {
  /** Angle between the view direction and a point on the ice, in degrees. */
  const off = (shot: ReturnType<typeof chaseShot>, p: { x: number; z: number }) => {
    const v = [shot.target.x - shot.eye.x, shot.target.y - shot.eye.y, shot.target.z - shot.eye.z];
    const w = [p.x - shot.eye.x, -shot.eye.y, p.z - shot.eye.z];
    const dot = v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
    return (Math.acos(dot / Math.hypot(...v) / Math.hypot(...w)) * 180) / Math.PI;
  };

  it.each([1, -1] as const)('looks from behind towards the goal we attack (%i)', (dir) => {
    const shot = chaseShot(at(0, 0), at(3 * dir, 0), dir);
    expect(shot.eye.x * dir).toBeLessThan(-5);
    expect(shot.target.x * dir).toBeGreaterThan(2);
    expect(shot.eye.y).toBeGreaterThan(2.5);
  });

  it.each([
    ['in the middle', at(0, 0), at(5, 2)],
    ['with the puck behind him', at(5, 0), at(-6, 3)],
    ['on the boards', at(-10, 13), at(-4, 8)],
    ['behind his own net', at(-28, 2), at(-20, -3)],
    ['behind their net', at(28, -3), at(25, 3)],
  ])('keeps the skater and a near puck in the picture %s', (_, me, puck) => {
    const shot = chaseShot(me, puck, 1);
    expect(Math.abs(shot.eye.x)).toBeLessThan(29.5);
    expect(Math.abs(shot.eye.z)).toBeLessThan(14.5);
    expect(off(shot, me)).toBeLessThan(shot.fov / 2);
    expect(off(shot, puck)).toBeLessThan(38);
  });

  it('turns the stick, so up is always away from the camera', () => {
    expect(turnStick({ x: 0, z: -1 }, 1)).toMatchObject({ x: 1 });
    expect(turnStick({ x: 0, z: -1 }, -1)).toMatchObject({ x: -1 });
    // Right on the stick is right on the screen: +z when looking along +x.
    expect(turnStick({ x: 1, z: 0 }, 1).z).toBe(1);
    expect(turnStick({ x: 1, z: 0 }, -1).z).toBe(-1);
  });
});

describe('mark for a puck outside the picture', () => {
  it('is only there when it is needed', () => {
    expect(edgeMark({ x: 400, y: 300, behind: false }, 1280, 720)).toBeNull();
  });

  it('sits at the edge in the direction of the puck', () => {
    const right = edgeMark({ x: 2000, y: 360, behind: false }, 1280, 720)!;
    expect(right.x).toBeGreaterThan(1180);
    expect(right.x).toBeLessThan(1280);
    expect(right.y).toBeCloseTo(360);
    expect(right.angle).toBeCloseTo(0);
  });

  it('points down for a puck behind the camera', () => {
    const mark = edgeMark({ x: 640, y: 100, behind: true }, 1280, 720)!;
    expect(mark.y).toBeGreaterThan(600);
    expect(mark.angle).toBeCloseTo(Math.PI / 2);
  });
});
