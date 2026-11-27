import { EPS, EX, EY, EZ, Vec3 } from './vec';

export type BasisKind = 'cartesian' | 'cylindrical' | 'spherical';

export interface BasisVector {
  /** subscript symbol: x, y, z, r, φ, θ */
  sub: string;
  v: Vec3;
}

export interface LocalBasis {
  requested: BasisKind;
  used: BasisKind;
  vectors: [BasisVector, BasisVector, BasisVector];
  note?: string;
}

export const BASIS_NAMES: Record<BasisKind, string> = {
  cartesian: 'Cartesian (e_x, e_y, e_z)',
  cylindrical: 'Cylindrical (e_r, e_φ, e_z)',
  spherical: 'Spherical (e_r, e_θ, e_φ)',
};

const cartesian = (): LocalBasis['vectors'] => [
  { sub: 'x', v: EX },
  { sub: 'y', v: EY },
  { sub: 'z', v: EZ },
];

/** Local orthonormal basis at P. Falls back to Cartesian at coordinate singularities. */
export function localBasis(kind: BasisKind, P: Vec3): LocalBasis {
  const [x, y, z] = P;
  const rho = Math.hypot(x, y);
  const r = Math.hypot(x, y, z);

  if (kind === 'cartesian') return { requested: kind, used: kind, vectors: cartesian() };

  if (kind === 'cylindrical') {
    if (rho < EPS)
      return {
        requested: kind, used: 'cartesian', vectors: cartesian(),
        note: 'P is on the z-axis (r = 0): e_r and e_φ are undefined there, so Cartesian directions are used instead.',
      };
    return {
      requested: kind, used: kind,
      vectors: [
        { sub: 'r', v: [x / rho, y / rho, 0] },
        { sub: 'φ', v: [-y / rho, x / rho, 0] },
        { sub: 'z', v: EZ },
      ],
    };
  }

  if (r < EPS)
    return {
      requested: kind, used: 'cartesian', vectors: cartesian(),
      note: 'P is at the origin: e_r, e_θ and e_φ are all undefined there, so Cartesian directions are used instead.',
    };
  if (rho < EPS)
    return {
      requested: kind, used: 'cartesian', vectors: cartesian(),
      note: `P is on the z-axis (θ = ${z > 0 ? '0' : 'π'}): e_r = ${z > 0 ? '+' : '−'}e_z is defined but e_θ and e_φ are not, so Cartesian directions are used instead.`,
    };
  const ct = z / r;
  const st = rho / r;
  const cp = x / rho;
  const sp = y / rho;
  return {
    requested: kind, used: kind,
    vectors: [
      { sub: 'r', v: [x / r, y / r, z / r] },
      { sub: 'θ', v: [ct * cp, ct * sp, -st] },
      { sub: 'φ', v: [-sp, cp, 0] },
    ],
  };
}
