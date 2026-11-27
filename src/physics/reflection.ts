import {
  EPS, EX, EY, EZ, Vec3, cross, dot, fmt, fmtVec, nearZero, norm, normalize, scale, sub,
} from './vec';

/** A mirror plane n·x = d, with n a unit vector. */
export interface Plane {
  n: Vec3;
  d: number;
}

/** P′ = P − 2(n·P − d) n */
export function reflectPoint(P: Vec3, plane: Plane): Vec3 {
  const s = dot(plane.n, P) - plane.d;
  return sub(P, scale(plane.n, 2 * s));
}

/** E′ = E − 2(E·n) n  (an electric field is a polar vector: the normal part reverses) */
export function reflectVector(E: Vec3, n: Vec3): Vec3 {
  return sub(E, scale(n, 2 * dot(E, n)));
}

/** Partial reflection used for animation: s = 0 is identity, s = 1 is the full reflection. */
export function partialReflectPoint(P: Vec3, plane: Plane, s: number): Vec3 {
  return sub(P, scale(plane.n, 2 * s * (dot(plane.n, P) - plane.d)));
}
export function partialReflectVector(E: Vec3, n: Vec3, s: number): Vec3 {
  return sub(E, scale(n, 2 * s * dot(E, n)));
}

export const signedDistance = (P: Vec3, plane: Plane): number => dot(plane.n, P) - plane.d;
export const fixesPoint = (P: Vec3, plane: Plane): boolean => nearZero(signedDistance(P, plane));

// ---------------------------------------------------------------------------
// Plane specifications as chosen in the UI. They are resolved against the
// current P because some normals ("plane containing the z-axis and P") and some
// offsets ("through P") depend on where P is.
// ---------------------------------------------------------------------------

export type Axis = 'x' | 'y' | 'z';

export type NormalSpec =
  | { kind: 'axis'; axis: Axis }
  | { kind: 'angles'; thetaDeg: number; phiDeg: number }
  | { kind: 'vector'; v: Vec3 }
  | { kind: 'zAxisAndP' }
  | { kind: 'OP'; which: 1 | 2 };

export type PositionMode = 'throughP' | 'origin' | 'manual';

export interface PlaneSpec {
  normal: NormalSpec;
  mode: PositionMode;
  manualD: number;
}

export interface ResolvedPlane extends Plane {
  /** Human readable equation, e.g. "x = 1.5" or "0.71x + 0.71y = 0". */
  equation: string;
  /** Explanation when a degenerate case forced a fallback choice. */
  note?: string;
}

const AXIS_VEC: Record<Axis, Vec3> = { x: EX, y: EY, z: EZ };

export function normalFromAngles(thetaDeg: number, phiDeg: number): Vec3 {
  const t = (thetaDeg * Math.PI) / 180;
  const p = (phiDeg * Math.PI) / 180;
  return [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)];
}

export function anglesFromNormal(n: Vec3): { thetaDeg: number; phiDeg: number } {
  const theta = Math.acos(Math.max(-1, Math.min(1, n[2])));
  let phi = Math.atan2(n[1], n[0]);
  if (phi < 0) phi += 2 * Math.PI;
  return { thetaDeg: (theta * 180) / Math.PI, phiDeg: (phi * 180) / Math.PI };
}

/** Unit normal of the plane that contains the z-axis and P (i.e. e_φ at P). */
function zAxisAndPNormal(P: Vec3): { n: Vec3; note?: string } {
  const rho = Math.hypot(P[0], P[1]);
  if (rho < EPS) {
    return {
      n: EX,
      note: 'P lies on the z-axis, so every plane containing the z-axis also contains P. Using x = 0.',
    };
  }
  return { n: [-P[1] / rho, P[0] / rho, 0] };
}

/** Two perpendicular planes that both contain the line OP. */
function opNormal(P: Vec3, which: 1 | 2): { n: Vec3; note?: string } {
  const r = norm(P);
  if (r < EPS) {
    return {
      n: which === 1 ? EX : EY,
      note: 'P = O, so every plane through O contains P. Using x = 0 and y = 0.',
    };
  }
  const first = zAxisAndPNormal(P);
  if (which === 1) return first;
  // second plane: contains OP and is perpendicular to the first plane
  const n2 = normalize(cross(normalize(P), first.n));
  return { n: n2, note: first.note ? 'P lies on the z-axis. Using y = 0 as the second plane.' : undefined };
}

export function resolveNormal(spec: NormalSpec, P: Vec3): { n: Vec3; note?: string } {
  switch (spec.kind) {
    case 'axis':
      return { n: AXIS_VEC[spec.axis] };
    case 'angles':
      return { n: cleanUnit(normalFromAngles(spec.thetaDeg, spec.phiDeg)) };
    case 'vector':
      return { n: normalize(spec.v) };
    case 'zAxisAndP':
      return zAxisAndPNormal(P);
    case 'OP':
      return opNormal(P, spec.which);
  }
}

/** Remove floating-point dust (cos 90° ≈ 6e-17) so axis-aligned normals are exactly axis-aligned. */
function cleanUnit(v: Vec3): Vec3 {
  const c = v.map((x) => (Math.abs(x) < 1e-12 ? 0 : x)) as unknown as Vec3;
  return normalize(c);
}

export function resolvePlane(spec: PlaneSpec, P: Vec3): ResolvedPlane {
  const { n, note } = resolveNormal(spec.normal, P);
  const d = spec.mode === 'throughP' ? dot(n, P) : spec.mode === 'origin' ? 0 : spec.manualD;
  return { n, d, note, equation: planeEquation({ n, d }) };
}

/** Name of the axis n is (anti)parallel to, or null. */
export function alignedAxis(n: Vec3): { axis: Axis; sign: 1 | -1 } | null {
  const axes: Axis[] = ['x', 'y', 'z'];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(Math.abs(n[i]) - 1) < EPS) return { axis: axes[i], sign: n[i] > 0 ? 1 : -1 };
  }
  return null;
}

export function planeEquation(plane: Plane): string {
  const al = alignedAxis(plane.n);
  if (al) return `${al.axis} = ${fmt(al.sign * plane.d)}`;
  const names = ['x', 'y', 'z'];
  let s = '';
  plane.n.forEach((c, i) => {
    if (Math.abs(c) < 0.005) return;
    const mag = fmt(Math.abs(c));
    const sign = c < 0 ? (s ? ' − ' : '−') : s ? ' + ' : '';
    s += `${sign}${mag}${names[i]}`;
  });
  return `${s} = ${fmt(plane.d)}`;
}

export const describeNormal = (n: Vec3): string => {
  const al = alignedAxis(n);
  return al ? `${al.sign < 0 ? '−' : ''}e_${al.axis}` : fmtVec(n);
};
