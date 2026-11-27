export type Vec3 = readonly [number, number, number];

/** Tolerance used for every geometric "is it exactly zero / exactly aligned" decision. */
export const EPS = 1e-6;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): number => Math.sqrt(dot(a, a));
export const normalize = (a: Vec3): Vec3 => {
  const l = norm(a);
  if (l < 1e-12) throw new Error('Cannot normalise a zero vector');
  return scale(a, 1 / l);
};
export const nearZero = (x: number, tol = EPS): boolean => Math.abs(x) < tol;
export const vecNear = (a: Vec3, b: Vec3, tol = EPS): boolean => norm(sub(a, b)) < tol;

export const EX: Vec3 = [1, 0, 0];
export const EY: Vec3 = [0, 1, 0];
export const EZ: Vec3 = [0, 0, 1];

/** Any unit vector perpendicular to n (n must be a unit vector). */
export function perpendicular(n: Vec3): Vec3 {
  const helper: Vec3 = Math.abs(n[2]) < 0.9 ? EZ : EX;
  return normalize(cross(n, helper));
}

/** Format a number compactly: 2 decimals, trailing zeros removed, no "-0". */
export function fmt(x: number, digits = 2): string {
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) || Math.abs(r) < 10 ** -digits / 2 ? 0 : r;
  return String(v);
}

export const fmtVec = (v: Vec3, digits = 2): string =>
  `(${fmt(v[0], digits)}, ${fmt(v[1], digits)}, ${fmt(v[2], digits)})`;
