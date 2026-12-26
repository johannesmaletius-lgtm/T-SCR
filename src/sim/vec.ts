export interface Vec {
  x: number; // along the rink
  z: number; // across the rink
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const length = (v: Vec) => Math.hypot(v.x, v.z);
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, z: a.z - b.z });
export const normalize = (v: Vec): Vec => {
  const l = Math.hypot(v.x, v.z);
  return l > 1e-9 ? { x: v.x / l, z: v.z / l } : { x: 0, z: 0 };
};
export const fromAngle = (a: number): Vec => ({ x: Math.cos(a), z: Math.sin(a) });
export const angleOf = (v: Vec) => Math.atan2(v.z, v.x);
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Distance from point p to the segment a–b. */
export function distToSegment(p: Vec, a: Vec, b: Vec): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const t = clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / (abx * abx + abz * abz || 1), 0, 1);
  return Math.hypot(p.x - a.x - abx * t, p.z - a.z - abz * t);
}
