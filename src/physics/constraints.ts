import { Vec3, cross, dot, norm, normalize, perpendicular, scale, sub } from './vec';

/** Orthonormal basis of span(vectors) via Gram–Schmidt with tolerance. Its length is the rank. */
export function orthonormalSpan(vectors: Vec3[], tol = 1e-6): Vec3[] {
  const basis: Vec3[] = [];
  for (const v of vectors) {
    let w = v;
    for (const q of basis) w = sub(w, scale(q, dot(w, q)));
    if (norm(w) > tol) basis.push(normalize(w));
    if (basis.length === 3) break;
  }
  return basis;
}

export type AllowedKind = 'any' | 'plane' | 'line' | 'zero';

export interface AllowedDirections {
  rank: number;
  kind: AllowedKind;
  /** Orthonormal basis of the nullspace: the directions E may still have. */
  allowed: Vec3[];
  /** Orthonormal basis of the constrained directions (span of the normals). */
  constrained: Vec3[];
}

/**
 * Each valid reflection gives E·n_i = 0. E must lie in the nullspace of the
 * matrix whose rows are the n_i. Redundant normals do not raise the rank.
 */
export function allowedDirections(normals: Vec3[]): AllowedDirections {
  const q = orthonormalSpan(normals);
  switch (q.length) {
    case 0:
      return { rank: 0, kind: 'any', allowed: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], constrained: q };
    case 1: {
      const u = perpendicular(q[0]);
      return { rank: 1, kind: 'plane', allowed: [u, cross(q[0], u)], constrained: q };
    }
    case 2:
      return { rank: 2, kind: 'line', allowed: [normalize(cross(q[0], q[1]))], constrained: q };
    default:
      return { rank: 3, kind: 'zero', allowed: [], constrained: q };
  }
}
