/**
 * Coordinate conversion for a known field vector: signed normalised components
 * F_i/|F| in the chosen local basis at P. Unlike `localBasis` (which falls back to
 * Cartesian for the symmetry exercise), this keeps every requested basis
 * direction and marks the ones that are undefined at a coordinate singularity.
 */
import { BasisKind } from './bases';
import { EPS, EX, EY, EZ, Vec3, dot, norm, scale } from './vec';

export interface NormalisedComponent {
  /** basis subscript: x, y, z, r, φ, θ */
  sub: string;
  /** unit basis vector at P, or null if undefined there */
  e: Vec3 | null;
  /** F·e/|F| (null if e is undefined) */
  value: number | null;
  /** value indistinguishable from 0 given the numerical uncertainty */
  zero: boolean;
  undefinedReason?: string;
}

export interface Decomposition {
  basis: BasisKind;
  /** unit vector F/|F| in Cartesian coordinates */
  direction: Vec3;
  components: NormalisedComponent[];
  /** Cartesian components are always available, even when the chosen basis is singular at P */
  cartesian: NormalisedComponent[];
  note?: string;
}

/** Unit vectors of the requested basis at P; null where the direction is undefined. */
export function basisAt(kind: BasisKind, P: Vec3): { sub: string; e: Vec3 | null; why?: string }[] {
  const [x, y, z] = P;
  const s = Math.hypot(x, y);
  const r = Math.hypot(x, y, z);
  if (kind === 'cartesian') return [{ sub: 'x', e: EX }, { sub: 'y', e: EY }, { sub: 'z', e: EZ }];
  if (kind === 'cylindrical') {
    if (s < EPS) {
      const why = 'undefined on the z-axis (r = 0)';
      return [{ sub: 'r', e: null, why }, { sub: 'φ', e: null, why }, { sub: 'z', e: EZ }];
    }
    return [{ sub: 'r', e: [x / s, y / s, 0] }, { sub: 'φ', e: [-y / s, x / s, 0] }, { sub: 'z', e: EZ }];
  }
  if (r < EPS) {
    const why = 'undefined at the origin';
    return [{ sub: 'r', e: null, why }, { sub: 'θ', e: null, why }, { sub: 'φ', e: null, why }];
  }
  if (s < EPS) {
    const why = `undefined on the z-axis (θ = ${z > 0 ? '0' : 'π'})`;
    return [{ sub: 'r', e: z > 0 ? EZ : [0, 0, -1] }, { sub: 'θ', e: null, why }, { sub: 'φ', e: null, why }];
  }
  const ct = z / r;
  const st = s / r;
  const cp = x / s;
  const sp = y / s;
  return [
    { sub: 'r', e: [x / r, y / r, z / r] },
    { sub: 'θ', e: [ct * cp, ct * sp, -st] },
    { sub: 'φ', e: [-sp, cp, 0] },
  ];
}

/**
 * Normalised components of a NON-ZERO field F at P. `relErr` is the relative
 * uncertainty of F; a component smaller than that (or than display precision
 * for exact results) is flagged as zero.
 */
export function decompose(F: Vec3, P: Vec3, kind: BasisKind, relErr = 0): Decomposition {
  const m = norm(F);
  if (!(m > 0)) throw new Error('decompose: the field is zero, so it has no direction');
  const u = scale(F, 1 / m);
  const zeroTol = Math.max(1e-9, 3 * relErr);
  const comps = (k: BasisKind): NormalisedComponent[] =>
    basisAt(k, P).map((b) => {
      if (!b.e) return { sub: b.sub, e: null, value: null, zero: false, undefinedReason: `e_${b.sub} is ${b.why}` };
      const v = dot(u, b.e);
      return { sub: b.sub, e: b.e, value: Math.abs(v) < zeroTol ? 0 : v, zero: Math.abs(v) < zeroTol };
    });
  const components = comps(kind);
  const singular = components.some((c) => c.e === null);
  return {
    basis: kind,
    direction: u,
    components,
    cartesian: comps('cartesian'),
    note: singular
      ? `P is at a coordinate singularity: ${components.filter((c) => !c.e).map((c) => `e_${c.sub}`).join(' and ')} ${components.filter((c) => !c.e).length > 1 ? 'are' : 'is'} undefined here. The Cartesian components are still exact.`
      : undefined,
  };
}

/** Rebuild F/|F| from components (tests: the conversion must be invertible where the basis is defined). */
export function recompose(components: NormalisedComponent[]): Vec3 {
  return components.reduce<Vec3>((acc, c) => (c.e && c.value !== null ? [acc[0] + c.value * c.e[0], acc[1] + c.value * c.e[1], acc[2] + c.value * c.e[2]] : acc), [0, 0, 0]);
}
