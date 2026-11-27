/**
 * Magnetic-field symmetry: steady currents in vacuum, no other sources.
 *
 * Conventions (mirror plane n·x = d, n a unit vector):
 *   R = I − 2 n nᵀ                          (polar-vector reflection matrix)
 *   P′ = P − 2(n·P − d) n
 *   J is a POLAR vector:   J′(x′) = R J(x)
 *   B is an AXIAL vector:  B′(P′) = −R B(P) = −B + 2(B·n) n
 * Combined operation "reverse all currents, then reflect":
 *   J′(x′) = −R J(x),  B′(P′) = R B(P)
 *
 * Source invariance is decided by analytic rules for the ideal sources. It checks
 * the geometry (where the currents are) AND the current directions separately.
 * Sampled arrows in the scene are only illustrations.
 */
import { Plane, reflectPoint } from './reflection';
import { EPS, EX, EY, EZ, Vec3, dot, fmt, fmtVec, nearZero, normalize, scale, sub } from './vec';

export type Field = 'electric' | 'magnetic';
export type Operation = 'reflect' | 'reverseReflect';

export const OPERATION_NAMES: Record<Operation, string> = {
  reflect: 'Reflect',
  reverseReflect: 'Reverse all currents, then reflect',
};

export const COMBINED_EXPLANATION =
  'For steady currents, reversing every current reverses B. Combining this with reflection can restore the original current source.';

// ---------------------------------------------------------------------------
// 3×3 matrices (row-major)
// ---------------------------------------------------------------------------

export type Mat3 = readonly [Vec3, Vec3, Vec3];

export const IDENTITY: Mat3 = [EX, EY, EZ];
export const mulMV = (M: Mat3, v: Vec3): Vec3 => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
export const scaleM = (M: Mat3, s: number): Mat3 => [scale(M[0], s), scale(M[1], s), scale(M[2], s)];
export const subM = (A: Mat3, B: Mat3): Mat3 => [sub(A[0], B[0]), sub(A[1], B[1]), sub(A[2], B[2])];

/** R = I − 2 n nᵀ */
export function reflectionMatrix(n: Vec3): Mat3 {
  const row = (i: number): Vec3 => [
    (i === 0 ? 1 : 0) - 2 * n[i] * n[0],
    (i === 1 ? 1 : 0) - 2 * n[i] * n[1],
    (i === 2 ? 1 : 0) - 2 * n[i] * n[2],
  ];
  return [row(0), row(1), row(2)];
}

/** Sign σ in J′(x′) = σ R J(x): +1 for reflection alone, −1 when all currents are reversed first. */
export const currentSign = (op: Operation): 1 | -1 => (op === 'reflect' ? 1 : -1);

/** Matrix acting on the current density: J′ = σ R J. */
export const currentMatrix = (n: Vec3, op: Operation): Mat3 => scaleM(reflectionMatrix(n), currentSign(op));

/**
 * Matrix M acting on the field at P: F′(P′) = M F(P).
 * Electric (polar): M = R. Magnetic (axial): M = −R; with current reversal first: M = R.
 */
export function fieldMatrix(field: Field, n: Vec3, op: Operation): Mat3 {
  const R = reflectionMatrix(n);
  if (field === 'electric') return R;
  return op === 'reflect' ? scaleM(R, -1) : R;
}

/** J′ = R J (polar vector). */
export const transformCurrent = (J: Vec3, n: Vec3, op: Operation = 'reflect'): Vec3 => mulMV(currentMatrix(n, op), J);
/** B′ = −R B (reflection alone) or R B (reverse currents, then reflect). */
export const transformB = (B: Vec3, n: Vec3, op: Operation = 'reflect'): Vec3 => mulMV(fieldMatrix('magnetic', n, op), B);

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

export type MagneticKind = 'wire' | 'currentSheet' | 'loop' | 'solenoid' | 'finiteSolenoid' | 'toroid';
export const MAGNETIC_KINDS: MagneticKind[] = ['wire', 'currentSheet', 'loop', 'solenoid', 'finiteSolenoid', 'toroid'];

export const isMagneticKind = (k: string): k is MagneticKind => (MAGNETIC_KINDS as string[]).includes(k);

/** Parameters shared with the electric `Source`: a = radius (toroid: distance from the z-axis to the tube centre), L = half-length, b = toroid tube radius. */
export interface MagneticSourceParams {
  kind: MagneticKind;
  a: number;
  L: number;
  b?: number;
}

export const DEFAULT_TUBE = 0.5;
export const tubeRadius = (s: { b?: number }) => s.b ?? DEFAULT_TUBE;

export const MAGNETIC_INFO: Record<MagneticKind, { name: string; description: string; usesA: boolean; usesL: boolean; usesB: boolean; aLabel?: string }> = {
  wire: {
    name: 'Straight wire',
    description: 'Infinite straight cylindrical conductor of radius a along z; uniform current density along +z.',
    usesA: true, usesL: false, usesB: false, aLabel: 'radius a',
  },
  currentSheet: {
    name: 'Current sheet',
    description: 'Infinite uniform surface current in the plane z = 0, flowing along +x.',
    usesA: false, usesL: false, usesB: false,
  },
  loop: {
    name: 'Circular loop',
    description: 'Circular current loop of radius a in z = 0, centred at O; current circulates along +e_φ (counter-clockwise seen from +z).',
    usesA: true, usesL: false, usesB: false, aLabel: 'radius a',
  },
  solenoid: {
    name: 'Infinite solenoid',
    description: 'Ideal solenoid of radius a, infinitely long along z: a continuous surface current along +e_φ on r = a (winding pitch ignored).',
    usesA: true, usesL: false, usesB: false, aLabel: 'radius a',
  },
  finiteSolenoid: {
    name: 'Finite solenoid',
    description: 'Ideal solenoid of radius a from z = −L to z = L, centred at O: surface current along +e_φ on r = a (pitch and leads ignored).',
    usesA: true, usesL: true, usesB: false, aLabel: 'radius a',
  },
  toroid: {
    name: 'Toroidal solenoid',
    description: 'Ideal toroid centred on the z-axis: tube of radius b whose centre circle has radius a in z = 0. The current winds around the tube’s cross-section (poloidally), not around the z-axis.',
    usesA: true, usesL: false, usesB: true, aLabel: 'centre-circle radius a',
  },
};

export type CurrentState = 'same' | 'reversed' | 'different' | 'notApplicable';

export interface MagneticInvariance {
  /** complete current distribution unchanged — the only result that decides the SOURCE check */
  invariant: boolean;
  reason: string;
  geometry: { ok: boolean; reason: string };
  currents: { state: CurrentState; reason: string };
}

const isAxis = (c: number) => Math.abs(Math.abs(c) - 1) < EPS;
const isZero = (c: number) => nearZero(c);

/** Geometry only: does the reflection map the set of current-carrying points onto itself? */
function geometryInvariance(source: MagneticSourceParams, plane: Plane): { ok: boolean; reason: string } {
  const { n, d } = plane;
  const nz = n[2];
  const throughO = isZero(d);
  const c = reflectPoint([0, 0, 0], plane);
  const R = reflectionMatrix(n);
  switch (source.kind) {
    case 'wire':
    case 'solenoid': {
      const what = source.kind === 'wire' ? 'conductor' : 'solenoid';
      if (isAxis(nz)) return { ok: true, reason: `The plane is perpendicular to the axis; an infinitely long ${what} occupies the same region on both sides of any plane z = const.` };
      if (isZero(nz) && throughO) return { ok: true, reason: `The plane contains the axis (the z-axis), so it maps the ${what} onto itself.` };
      if (isZero(nz)) return { ok: false, reason: `The plane is parallel to the axis but misses it: the reflected axis is at (x, y) = (${fmt(c[0])}, ${fmt(c[1])}).` };
      return { ok: false, reason: `The plane is tilted: the reflected ${what} runs along ${fmtVec(mulMV(R, EZ))}, not along z.` };
    }
    case 'currentSheet':
      if (isZero(nz)) return { ok: true, reason: 'The plane is perpendicular to the sheet, so the reflected sheet is again the whole plane z = 0.' };
      if (isAxis(nz) && throughO) return { ok: true, reason: 'The mirror is the sheet’s own plane z = 0; every current element stays where it is.' };
      if (isAxis(nz)) return { ok: false, reason: `The reflected sheet lies in z = ${fmt(2 * d * nz)} instead of z = 0.` };
      return { ok: false, reason: `The plane is tilted: the reflected sheet has normal ${fmtVec(mulMV(R, EZ))}.` };
    case 'loop':
    case 'toroid':
    case 'finiteSolenoid': {
      const what = { loop: 'loop', toroid: 'torus', finiteSolenoid: 'finite solenoid' }[source.kind];
      if (!throughO) {
        if (isAxis(nz) && source.kind === 'finiteSolenoid') {
          const zc = 2 * d * nz;
          return { ok: false, reason: `This is not the solenoid’s midplane. The reflected solenoid runs from z = ${fmt(zc - source.L)} to z = ${fmt(zc + source.L)} instead of ${fmt(-source.L)} to ${fmt(source.L)}.` };
        }
        return { ok: false, reason: `The plane misses the centre O: the reflected ${what} is centred at ${fmtVec(c)}.` };
      }
      if (isZero(nz)) return { ok: true, reason: `The plane contains the axis (the z-axis), so it cuts the ${what} into two mirror-image halves.` };
      if (isAxis(nz))
        return { ok: true, reason: source.kind === 'loop' ? 'The mirror is the loop’s own plane z = 0; every point of the loop stays where it is.' : `z = 0 is the ${what}’s midplane: it swaps the top and bottom halves.` };
      return { ok: false, reason: `The plane passes through O but is tilted: the reflected ${what} has its axis along ${fmtVec(mulMV(R, EZ))}.` };
    }
  }
}

/**
 * Parity of the current pattern under the polar reflection R alone, assuming the
 * geometry is preserved: +1 if R J(x) = J(x′) everywhere, −1 if R J(x) = −J(x′)
 * everywhere, 0 if neither.
 */
function reflectionParity(source: MagneticSourceParams, n: Vec3): { parity: 1 | -1 | 0; reason: string } {
  const nz = n[2];
  const containsAxis = isZero(nz);
  switch (source.kind) {
    case 'wire':
      return containsAxis
        ? { parity: 1, reason: 'The current direction +z lies in the mirror plane, so each current element keeps pointing along +z.' }
        : { parity: -1, reason: 'The current direction +z is along the mirror’s normal, so reflection turns +z currents into −z currents.' };
    case 'currentSheet': {
      const nx = n[0];
      if (isAxis(nz)) return { parity: 1, reason: 'The current (+x) lies in the mirror plane z = 0, so it keeps its direction.' };
      if (isZero(nx)) return { parity: 1, reason: 'The current direction +x lies in the mirror plane (the normal has no x-part), so it keeps its direction.' };
      if (isAxis(nx)) return { parity: -1, reason: 'The current direction +x is along the mirror’s normal, so reflection turns it into −x.' };
      return { parity: 0, reason: `Reflection turns the current direction +x into ${fmtVec(mulMV(reflectionMatrix(n), EX))}, which is neither +x nor −x.` };
    }
    case 'loop':
    case 'solenoid':
    case 'finiteSolenoid': {
      const what = source.kind === 'loop' ? 'loop' : 'windings';
      if (containsAxis)
        return { parity: -1, reason: `A mirror containing the axis reverses the sense of circulation: the image of a counter-clockwise ${source.kind === 'loop' ? 'loop' : 'winding'} circulates clockwise (seen from +z). Same circle${source.kind === 'loop' ? '' : 's'}, opposite current.` };
      return { parity: 1, reason: `The ${what} circulate${source.kind === 'loop' ? 's' : ''} along e_φ, parallel to the mirror plane z = const, so each current element keeps its direction.` };
    }
    case 'toroid':
      if (containsAxis)
        return { parity: 1, reason: 'The current winds around the tube within each meridional (r, z) half-plane. A mirror containing the z-axis maps each such half-plane onto another one and keeps the sense of winding around the tube.' };
      return { parity: -1, reason: 'Reflecting in z = 0 swaps the top and bottom of the tube: the vertical part of each current element flips while the radial part does not, so the sense of winding around the tube is reversed.' };
  }
}

/** Analytic invariance of the COMPLETE current distribution under the chosen operation. */
export function magneticInvariance(source: MagneticSourceParams, plane: Plane, op: Operation): MagneticInvariance {
  const geometry = geometryInvariance(source, plane);
  if (!geometry.ok) {
    return {
      invariant: false,
      reason: geometry.reason,
      geometry,
      currents: { state: 'notApplicable', reason: 'The currents are now in different places, so their directions cannot be compared point by point.' },
    };
  }
  const { parity, reason } = reflectionParity(source, plane.n);
  const eff = parity * currentSign(op);
  const state: CurrentState = eff === 1 ? 'same' : eff === -1 ? 'reversed' : 'different';
  let cr = reason;
  if (op === 'reverseReflect') {
    cr = `First every current is reversed; then the reflection acts. ${reason} ` + (state === 'same'
      ? 'The two sign changes cancel: every current points as it originally did.'
      : state === 'reversed'
        ? 'Only the initial reversal remains: every current is reversed.'
        : 'The result is not the original current pattern.');
  }
  const invariant = state === 'same';
  return {
    invariant,
    reason: invariant
      ? `${geometry.reason} ${cr}`
      : `${geometry.reason} But ${cr.charAt(0).toLowerCase()}${cr.slice(1)}`,
    geometry,
    currents: { state, reason: cr },
  };
}

/** Points on idealised surface or line currents are excluded: B jumps (surface) or diverges (line) there. */
export function magneticExcludedReason(source: MagneticSourceParams, P: Vec3): string | null {
  const [x, y, z] = P;
  const rho = Math.hypot(x, y);
  switch (source.kind) {
    case 'wire':
      return null; // volume current: B is finite and continuous everywhere
    case 'currentSheet':
      return Math.abs(z) < EPS ? 'P lies on the current sheet (z = 0), where the field component B_y jumps.' : null;
    case 'loop':
      return Math.abs(z) < EPS && Math.abs(rho - source.a) < EPS ? 'P lies on the loop’s wire, where the field diverges.' : null;
    case 'solenoid':
      return Math.abs(rho - source.a) < EPS ? 'P lies on the solenoid’s winding surface (r = a), where the field component B_z jumps.' : null;
    case 'finiteSolenoid':
      return Math.abs(rho - source.a) < EPS && Math.abs(z) <= source.L + EPS ? 'P lies on the solenoid’s winding surface, where the field is discontinuous.' : null;
    case 'toroid':
      return Math.abs(Math.hypot(rho - source.a, z) - tubeRadius(source)) < EPS ? 'P lies on the toroid’s winding surface, where the field component B_φ jumps.' : null;
  }
}

/**
 * Unit current direction at X, or null if no current flows there. Used only by
 * tests (independent cross-check of the analytic rules) and for drawing.
 */
export function currentAt(source: MagneticSourceParams, X: Vec3, tol = 1e-9): Vec3 | null {
  const [x, y, z] = X;
  const rho = Math.hypot(x, y);
  const ephi = (): Vec3 => [-y / rho, x / rho, 0];
  switch (source.kind) {
    case 'wire':
      return rho <= source.a + tol ? EZ : null;
    case 'currentSheet':
      return Math.abs(z) <= tol ? EX : null;
    case 'loop':
      return Math.abs(z) <= tol && Math.abs(rho - source.a) <= tol ? ephi() : null;
    case 'solenoid':
      return Math.abs(rho - source.a) <= tol ? ephi() : null;
    case 'finiteSolenoid':
      return Math.abs(rho - source.a) <= tol && Math.abs(z) <= source.L + tol ? ephi() : null;
    case 'toroid': {
      const b = tubeRadius(source);
      if (rho < 1e-12 || Math.abs(Math.hypot(rho - source.a, z) - b) > tol) return null;
      // poloidal: counter-clockwise around the tube centre in the (r, z) half-plane
      const er: Vec3 = [x / rho, y / rho, 0];
      return normalize(sub(scale(EZ, rho - source.a), scale(er, z)));
    }
  }
}

// ---------------------------------------------------------------------------
// Continuous symmetries (currents included) → coordinate dependence
// ---------------------------------------------------------------------------

export function magneticTranslations(kind: MagneticKind): Vec3[] {
  switch (kind) {
    case 'wire':
    case 'solenoid':
      return [EZ];
    case 'currentSheet':
      return [EX, EY];
    default:
      return [];
  }
}

/** Rotation about z maps e_z, e_φ and poloidal currents onto themselves, but turns the sheet’s +x current. */
export const magneticRotationAboutZ = (kind: MagneticKind): boolean => kind !== 'currentSheet';
