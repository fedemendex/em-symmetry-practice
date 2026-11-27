import {
  MagneticKind, MagneticSourceParams, isMagneticKind, magneticExcludedReason, magneticRotationAboutZ, magneticTranslations,
} from './magnetic';
import { Plane, reflectPoint, reflectVector } from './reflection';
import { EPS, EX, EY, EZ, Vec3, fmt, fmtVec, nearZero } from './vec';

export type SourceKind = 'sphere' | 'cylinder' | 'sheet' | 'rod' | 'disc' | 'strip';

export interface Source {
  kind: SourceKind;
  /** radius (sphere, cylinder, disc) or strip half-width */
  a: number;
  /** finite rod half-length: rod runs from z = −L to z = L */
  L: number;
  /** toroid tube radius (magnetic only; carried along so one state object can hold either kind) */
  b?: number;
}

/** A charge distribution (electric mode) or a steady-current source (magnetic mode). */
export type AnySource = Source | MagneticSourceParams;
export type AnyKind = SourceKind | MagneticKind;
export const isMagneticSource = (s: AnySource): s is MagneticSourceParams => isMagneticKind(s.kind);

export const SOURCE_INFO: Record<
  SourceKind,
  { name: string; description: string; usesA: boolean; usesL: boolean; aLabel?: string }
> = {
  sphere: {
    name: 'Solid sphere',
    description: 'Uniform volume charge ρ, radius a, centred at O.',
    usesA: true, usesL: false, aLabel: 'radius a',
  },
  cylinder: {
    name: 'Infinite cylinder',
    description: 'Uniform volume charge ρ in r ≤ a, infinitely long along z.',
    usesA: true, usesL: false, aLabel: 'radius a',
  },
  sheet: {
    name: 'Infinite sheet',
    description: 'Uniform surface charge σ on the whole plane z = 0.',
    usesA: false, usesL: false,
  },
  rod: {
    name: 'Finite rod',
    description: 'Uniform line charge λ on the z-axis from z = −L to z = L.',
    usesA: false, usesL: true,
  },
  disc: {
    name: 'Disc',
    description: 'Uniform surface charge σ on r ≤ a in the plane z = 0.',
    usesA: true, usesL: false, aLabel: 'radius a',
  },
  strip: {
    name: 'Infinite strip',
    description: 'Uniform surface charge σ in z = 0, −a ≤ y ≤ a, infinite along x.',
    usesA: true, usesL: false, aLabel: 'half-width a',
  },
};

export interface InvarianceResult {
  invariant: boolean;
  reason: string;
}

const isAxis = (c: number) => Math.abs(Math.abs(c) - 1) < EPS; // normal component is ±1
const isZero = (c: number) => nearZero(c);

/**
 * Analytic test: does reflection in `plane` map the (ideal, uniformly charged)
 * source onto itself? A uniform density is invariant exactly when the charged
 * region is mapped onto itself, and an isometry does that exactly when it
 * preserves the region's defining features (centre, axis, supporting plane,
 * midline...). Drawing windows play no role here.
 */
export function sourceInvariance(source: Source, plane: Plane): InvarianceResult {
  const { n, d } = plane;
  const [nx, ny, nz] = n;
  const throughO = isZero(d);
  const movedCentre = reflectPoint([0, 0, 0], plane);

  switch (source.kind) {
    case 'sphere':
      return throughO
        ? { invariant: true, reason: 'The plane passes through the centre O, so the reflected sphere coincides with the original.' }
        : { invariant: false, reason: `The plane misses the centre O: the reflected sphere is centred at ${fmtVec(movedCentre)}, not at O.` };

    case 'cylinder':
      if (isAxis(nz))
        return { invariant: true, reason: 'The plane is perpendicular to the cylinder’s axis. An infinitely long cylinder looks the same on both sides of any plane z = const.' };
      if (isZero(nz) && throughO)
        return { invariant: true, reason: 'The plane contains the cylinder’s axis (the z-axis), so it cuts the cylinder into two mirror-image halves.' };
      if (isZero(nz))
        return { invariant: false, reason: `The plane is parallel to the axis but does not contain it: the reflected axis is shifted to (x, y) = (${fmt(movedCentre[0])}, ${fmt(movedCentre[1])}).` };
      return { invariant: false, reason: `The plane is tilted relative to the axis: the reflected cylinder runs along ${fmtVec(reflectVector(EZ, n))}, not along z.` };

    case 'sheet':
      if (isZero(nz))
        return { invariant: true, reason: 'The plane is perpendicular to the sheet. An infinite sheet is unchanged by reflection in any such plane, wherever it is.' };
      if (isAxis(nz) && throughO)
        return { invariant: true, reason: 'The mirror plane is the sheet itself (z = 0); every charge stays where it is.' };
      if (isAxis(nz))
        return { invariant: false, reason: `The reflected sheet lies in z = ${fmt(2 * d * nz)} instead of z = 0.` };
      return { invariant: false, reason: `The plane is tilted: the reflected sheet has normal ${fmtVec(reflectVector(EZ, n))}, so it is no longer the plane z = 0.` };

    case 'rod': {
      if (throughO && isZero(nz))
        return { invariant: true, reason: 'The plane contains the whole rod (it contains the z-axis).' };
      if (throughO && isAxis(nz))
        return { invariant: true, reason: 'z = 0 is the rod’s perpendicular bisector: it swaps the two ends z = ±L.' };
      if (isAxis(nz)) {
        const zc = 2 * d * nz;
        return { invariant: false, reason: `This is not the rod’s midplane. The reflected rod runs from z = ${fmt(zc - source.L)} to z = ${fmt(zc + source.L)}. A finite rod has only one perpendicular mirror plane: z = 0.` };
      }
      if (isZero(nz))
        return { invariant: false, reason: `The plane is parallel to the rod but does not contain it: the reflected rod sits at (x, y) = (${fmt(movedCentre[0])}, ${fmt(movedCentre[1])}).` };
      return { invariant: false, reason: `The plane is tilted: the reflected rod points along ${fmtVec(reflectVector(EZ, n))}.` };
    }

    case 'disc':
      if (!throughO)
        return { invariant: false, reason: `The plane misses the disc’s centre O: the reflected disc is centred at ${fmtVec(movedCentre)}.` };
      if (isZero(nz))
        return { invariant: true, reason: 'The plane contains the disc’s axis (the z-axis), cutting the disc into two mirror-image halves.' };
      if (isAxis(nz))
        return { invariant: true, reason: 'The mirror plane is the disc’s own plane z = 0; every charge stays where it is.' };
      return { invariant: false, reason: `The plane passes through O but is tilted: the reflected disc lies in a plane with normal ${fmtVec(reflectVector(EZ, n))}.` };

    case 'strip':
      if (isAxis(nx))
        return { invariant: true, reason: 'The normal is along x, the strip’s infinite direction. An infinite strip looks the same on both sides of any plane x = const.' };
      if (throughO && isAxis(ny))
        return { invariant: true, reason: 'y = 0 is the strip’s midplane: it swaps the edges y = −a and y = a.' };
      if (throughO && isAxis(nz))
        return { invariant: true, reason: 'The mirror plane is the strip’s own plane z = 0; every charge stays where it is.' };
      if (isAxis(ny)) {
        const yc = 2 * d * ny;
        return { invariant: false, reason: `y = ${fmt(d * ny)} is not the strip’s midplane. The reflected strip covers ${fmt(yc - source.a)} ≤ y ≤ ${fmt(yc + source.a)} instead of ${fmt(-source.a)} ≤ y ≤ ${fmt(source.a)}.` };
      }
      if (isAxis(nz))
        return { invariant: false, reason: `The reflected strip lies in z = ${fmt(2 * d * nz)} instead of z = 0.` };
      return {
        invariant: false,
        reason: `The plane is tilted relative to the strip: the reflected strip runs along ${fmtVec(reflectVector(EX, n))} and lies in a plane with normal ${fmtVec(reflectVector(EZ, n))}, or is displaced.`,
      };
  }
}

/**
 * Points on idealised surface or line charges are excluded from the exercise:
 * there the field is discontinuous (surface) or divergent (line).
 * Volume charges (sphere, cylinder) have a finite, continuous field everywhere.
 */
export function excludedReason(source: AnySource, P: Vec3): string | null {
  if (isMagneticSource(source)) return magneticExcludedReason(source, P);
  const [x, y, z] = P;
  const onZ0 = Math.abs(z) < EPS;
  const rho = Math.hypot(x, y);
  switch (source.kind) {
    case 'sheet':
      return onZ0 ? 'P lies on the charged sheet (z = 0), where the field component E_z jumps by σ/ε₀.' : null;
    case 'disc':
      return onZ0 && rho <= source.a + EPS ? 'P lies on the charged disc, where the field component E_z is discontinuous.' : null;
    case 'strip':
      return onZ0 && Math.abs(y) <= source.a + EPS ? 'P lies on the charged strip, where the field component E_z is discontinuous (or the edge, where E diverges).' : null;
    case 'rod':
      return rho < EPS && Math.abs(z) <= source.L + EPS ? 'P lies on the line charge, where the field diverges.' : null;
    default:
      return null;
  }
}

/**
 * Membership in the ideal charged region (used only by tests as an
 * independent cross-check of `sourceInvariance`).
 */
export function contains(source: Source, X: Vec3, tol = 1e-9): boolean {
  const [x, y, z] = X;
  const rho = Math.hypot(x, y);
  switch (source.kind) {
    case 'sphere':
      return Math.hypot(x, y, z) <= source.a + tol;
    case 'cylinder':
      return rho <= source.a + tol;
    case 'sheet':
      return Math.abs(z) <= tol;
    case 'rod':
      return rho <= tol && Math.abs(z) <= source.L + tol;
    case 'disc':
      return Math.abs(z) <= tol && rho <= source.a + tol;
    case 'strip':
      return Math.abs(z) <= tol && Math.abs(y) <= source.a + tol;
  }
}

// ---------------------------------------------------------------------------
// Continuous symmetries → coordinate dependence (kept separate from components)
// ---------------------------------------------------------------------------

export interface ContinuousSymmetry {
  label: string;
  preserves: boolean;
  why: string;
}

export interface CoordinateDependence {
  symmetries: ContinuousSymmetry[];
  removes: string;
  remaining: string;
  note?: string;
}

/** Translation directions (unit vectors) along which the source is invariant. */
export function translationDirections(kind: SourceKind): Vec3[] {
  switch (kind) {
    case 'cylinder':
      return [EZ];
    case 'sheet':
      return [EX, EY];
    case 'strip':
      return [EX];
    default:
      return [];
  }
}

export function rotationAboutZ(kind: SourceKind): boolean {
  return kind !== 'strip';
}

export function coordinateDependence(kind: AnyKind): CoordinateDependence {
  if (isMagneticKind(kind)) return magneticCoordinateDependence(kind);
  const t = translationDirections(kind);
  const has = (v: Vec3) => t.some((u) => u === v);
  const sym = (label: string, preserves: boolean, yes: string, no: string): ContinuousSymmetry => ({
    label, preserves, why: preserves ? yes : no,
  });
  const common = [
    sym('Translate along x', has(EX), 'infinite along x', 'source has finite extent in x'),
    sym('Translate along y', has(EY), 'infinite along y', kind === 'strip' ? 'strip has finite width in y' : 'source has finite extent in y'),
    sym('Translate along z', has(EZ), 'infinite along z', kind === 'rod' ? 'the ends z = ±L would move' : kind === 'sheet' || kind === 'strip' || kind === 'disc' ? 'the charge would leave z = 0' : 'source has finite extent in z'),
    sym('Rotate about the z-axis', rotationAboutZ(kind), 'axially symmetric', 'a strip is not round'),
  ];
  switch (kind) {
    case 'sphere':
      return {
        symmetries: [...common, sym('Rotate about any axis through O', true, 'spherically symmetric', '')],
        removes: 'θ and φ (from rotations about every axis through O)',
        remaining: 'r',
        note: 'Rotations alone say the field pattern rotates with the source. Once mirror planes through O and P have forced E to point along e_r (the radial direction), rotational symmetry gives E = E_r(r) e_r.',
      };
    case 'cylinder':
      return { symmetries: common, removes: 'φ (rotation about z) and z (translation along z)', remaining: 'r' };
    case 'sheet':
      return { symmetries: common, removes: 'x and y (translations in the plane)', remaining: 'z' };
    case 'rod':
      return {
        symmetries: common, removes: 'φ (rotation about z)', remaining: 'r and z',
        note: 'Translation along z is NOT a symmetry of a finite rod, so z-dependence remains.',
      };
    case 'disc':
      return { symmetries: common, removes: 'φ (rotation about z)', remaining: 'r and z' };
    case 'strip':
      return { symmetries: common, removes: 'x (translation along x)', remaining: 'y and z' };
  }
}

/** Same idea for steady currents: a continuous symmetry must preserve the current DIRECTIONS too, not just the conductor's shape. */
function magneticCoordinateDependence(kind: MagneticKind): CoordinateDependence {
  const t = magneticTranslations(kind);
  const has = (v: Vec3) => t.some((u) => u === v);
  const rot = magneticRotationAboutZ(kind);
  const sym = (label: string, preserves: boolean, yes: string, no: string): ContinuousSymmetry => ({ label, preserves, why: preserves ? yes : no });
  const zWhy: Record<MagneticKind, string> = {
    wire: '', solenoid: '', currentSheet: 'the current would leave z = 0',
    loop: 'the loop would leave z = 0', finiteSolenoid: 'the ends z = ±L would move', toroid: 'the torus would leave its midplane z = 0',
  };
  const symmetries = [
    sym('Translate along x', has(EX), 'infinite along x, current pattern unchanged', 'source has finite extent in x'),
    sym('Translate along y', has(EY), 'infinite along y, current pattern unchanged', 'source has finite extent in y'),
    sym('Translate along z', has(EZ), 'infinite along z, current pattern unchanged', zWhy[kind]),
    sym('Rotate about the z-axis', rot, 'positions AND current directions (e_z, e_φ or around the tube) rotate onto themselves',
      'the plane z = 0 maps to itself, but the current direction +x would turn'),
  ];
  switch (kind) {
    case 'wire':
      return { symmetries, removes: 'φ (rotation about z) and z (translation along z)', remaining: 'r' };
    case 'solenoid':
      return { symmetries, removes: 'φ (rotation about z) and z (translation along z)', remaining: 'r' };
    case 'loop':
      return { symmetries, removes: 'φ (rotation about z)', remaining: 'r and z', note: 'Translation along z is NOT a symmetry of a single loop, so z-dependence remains possible.' };
    case 'finiteSolenoid':
      return { symmetries, removes: 'φ (rotation about z)', remaining: 'r and z', note: 'Translation along z is NOT a symmetry of a finite solenoid (the ends move), so z-dependence remains possible.' };
    case 'currentSheet':
      return {
        symmetries, removes: 'x and y (translations in the plane)', remaining: 'z',
        note: 'The sheet is NOT rotationally symmetric about its normal: the current selects the +x direction, even though the plane z = 0 itself looks the same after any rotation.',
      };
    case 'toroid':
      return {
        symmetries, removes: 'φ (rotation about z)', remaining: 'r and z',
        note: 'There is no translation symmetry along z. Symmetry alone (mirrors through the axis + rotations) gives B = B_φ(r, z) e_φ. Any further simplification using Ampère’s law is a separate deduction, not a symmetry argument.',
      };
  }
}
