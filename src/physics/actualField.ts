/**
 * Reference field: the ACTUAL electric or magnetic field of the ORIGINAL source at P.
 *
 * Independent of the symmetry engine: nothing here reads mirror planes, kept
 * operations or allowed directions. Every vector comes from Coulomb's law or the
 * Biot–Savart law, either through closed-form results (Gauss/Ampère for the
 * highly symmetric ideal sources, exact line/strip integrals) or by numerical
 * integration over the whole source (disc, loop and finite solenoid off their axis).
 *
 * Units: 1/(4πε₀) = 1 and μ₀/4π = 1. Densities and currents are +1 times `sign`.
 * Only the direction is shown in the app, so this normalisation never matters for
 * what is displayed — but it does fix the sign.
 */
import { MagneticSourceParams, tubeRadius } from './magnetic';
import { Budget, QuadResult, Sample, Tolerance, adaptiveGK, newBudget, periodicTrapezoid } from './quadrature';
import { AnySource, Source, isMagneticSource } from './sources';
import { EPS, Vec3, add, norm, scale, sub } from './vec';

export type FieldStatus = 'ok' | 'zero' | 'undefined' | 'unresolved';

export interface ActualField {
  letter: 'E' | 'B';
  status: FieldStatus;
  /** Cartesian field vector (normalised units); null when undefined or unresolved */
  vector: Vec3 | null;
  /** estimated absolute error of `vector` */
  err: number;
  method: 'analytic' | 'numerical';
  /** why the field is zero / undefined / unresolved, or how it was computed */
  reason: string;
}

export interface FieldOptions {
  /** +1: positive charge / currents as displayed; −1: all charges or all currents reversed */
  sign?: 1 | -1;
}

export const CONVENTION = {
  E: 'Normalisation: 1/(4πε₀) = 1 and a uniform POSITIVE density (ρ, σ or λ = +1). The charge sign is not adjustable in this app.',
  B: 'Normalisation: μ₀/4π = 1 and unit current (I, surface current K, or N·I = 1) in the direction drawn by the pink arrows.',
};

const TWO_PI = 2 * Math.PI;

// ---------------------------------------------------------------------------
// Numerical building blocks (exported for tests)
// ---------------------------------------------------------------------------

/** Peak width of a ring integrand in φ′ is ~ δ/R; resolve it with ~8 points. */
function ringMinN(R: number, P: Vec3, z0: number): number {
  const s = Math.hypot(P[0], P[1]);
  const delta = Math.hypot(s - R, P[2] - z0);
  if (delta <= 0) return 1 << 16;
  return Math.max(32, Math.min(1 << 16, Math.ceil((8 * TWO_PI * R) / delta)));
}

/** Coulomb field of a ring of radius R at height z0 carrying line density λ = 1 (k = 1). */
export function ringChargeField(R: number, z0: number, P: Vec3, tol: Tolerance, budget: Budget): QuadResult {
  return periodicTrapezoid((t) => {
    const src: Vec3 = [R * Math.cos(t), R * Math.sin(t), z0];
    const d = sub(P, src);
    const r = norm(d);
    return scale(d, R / (r * r * r)); // λ R dφ′ · d/|d|³
  }, tol, budget, ringMinN(R, P, z0));
}

/** Biot–Savart field of a circular loop of radius R at height z0, current I = 1 along +e_φ (μ₀/4π = 1). */
export function ringCurrentField(R: number, z0: number, P: Vec3, tol: Tolerance, budget: Budget): QuadResult {
  return periodicTrapezoid((t) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const dx = P[0] - R * c;
    const dy = P[1] - R * s;
    const dz = P[2] - z0;
    const r = Math.hypot(dx, dy, dz);
    const k = R / (r * r * r);
    // dl = R e_φ′ dφ′ with e_φ′ = (−sin, cos, 0); dl × d
    return [k * (c * dz), k * (s * dz), k * (-s * dy - c * dx)];
  }, tol, budget, ringMinN(R, P, z0));
}

const asSample = (q: QuadResult): Sample => ({ v: q.value, err: q.err, abs: q.abs, ok: q.converged });
const inner = (tol: Tolerance): Tolerance => ({ relTol: tol.relTol / 10, absTol: tol.absTol / 10 });

/** Uniform disc r ≤ a in z = 0, σ = 1: E = ∫₀ᵃ (ring of radius r′ with λ = σ dr′) dr′. */
export function discFieldNumerical(a: number, P: Vec3, tol: Tolerance, budget: Budget): QuadResult {
  const s = Math.hypot(P[0], P[1]);
  return adaptiveGK((r) => asSample(ringChargeField(r, 0, P, inner(tol), budget)), 0, a, tol, budget, [s]);
}

/** Circular loop radius a in z = 0, I = 1 along +e_φ. */
export function loopFieldNumerical(a: number, P: Vec3, tol: Tolerance, budget: Budget): QuadResult {
  return ringCurrentField(a, 0, P, tol, budget);
}

/** Ideal finite solenoid r = a, |z| ≤ L, surface current K = 1 along +e_φ: a continuous stack of loops. */
export function finiteSolenoidNumerical(a: number, L: number, P: Vec3, tol: Tolerance, budget: Budget): QuadResult {
  return adaptiveGK((zp) => asSample(ringCurrentField(a, zp, P, inner(tol), budget)), -L, L, tol, budget, [P[2]]);
}

// ---------------------------------------------------------------------------
// Closed forms
// ---------------------------------------------------------------------------

interface Analytic {
  F: Vec3;
  /** characteristic field size, for the "exactly zero" decision */
  scale: number;
  zeroReason?: string;
}

const azimuthal = (P: Vec3): Vec3 => [-P[1], P[0], 0]; // s·e_φ
const radialXY = (P: Vec3): Vec3 => [P[0], P[1], 0]; // s·e_s

/** Points where the ideal model has no defined field (surface jump or line/edge divergence). */
export function singularReason(source: AnySource, P: Vec3): string | null {
  const [, y, z0] = P;
  const z = Math.abs(z0);
  const s = Math.hypot(P[0], P[1]);
  switch (source.kind) {
    case 'sheet':
      return z < EPS ? 'P lies on the charged sheet. E_z jumps from −σ/2ε₀ to +σ/2ε₀ across it, so the ideal model gives no single field there.' : null;
    case 'disc':
      return z < EPS && s <= source.a + EPS ? 'P lies on the charged disc. E_z jumps across the surface (and E diverges at the rim), so the ideal model gives no single field there.' : null;
    case 'strip':
      return z < EPS && Math.abs(y) <= source.a + EPS ? 'P lies on the charged strip. E_z jumps across it (and E diverges at the edges), so the ideal model gives no single field there.' : null;
    case 'rod':
      return s < EPS && z <= source.L + EPS ? 'P lies on the ideal line charge, where the field diverges.' : null;
    case 'currentSheet':
      return z < EPS ? 'P lies on the current sheet. B_y jumps across it, so the ideal model gives no single field there.' : null;
    case 'loop':
      return z < EPS && Math.abs(s - source.a) < EPS ? 'P lies on the ideal (zero-thickness) loop wire, where B diverges.' : null;
    case 'solenoid':
      return Math.abs(s - source.a) < EPS ? 'P lies on the ideal winding surface r = a. B_z jumps from its inside value to 0 there, so the model gives no single field.' : null;
    case 'finiteSolenoid':
      return Math.abs(s - source.a) < EPS && z <= source.L + EPS ? 'P lies on the ideal winding surface, where B is discontinuous (and diverges at the rims).' : null;
    case 'toroid':
      return Math.abs(Math.hypot(s - source.a, z0) - tubeRadius(source)) < EPS ? 'P lies on the ideal toroidal winding, where B_φ jumps from its inside value to 0.' : null;
    default:
      return null; // sphere, cylinder, wire: volume distributions, finite and continuous everywhere
  }
}

function electricAnalytic(src: Source, P: Vec3, q: number): Analytic | null {
  const [x, y, z] = P;
  const s = Math.hypot(x, y);
  const a = src.a;
  switch (src.kind) {
    case 'sphere': {
      const r = norm(P);
      const F = r <= a ? scale(P, (4 * Math.PI * q) / 3) : scale(P, ((4 * Math.PI) / 3) * q * a ** 3 / r ** 3);
      return { F, scale: (4 * Math.PI * a) / 3, zeroReason: 'P is at the centre of the uniformly charged sphere: the pull of the charge in every direction cancels exactly (E = (ρ/3ε₀) r inside).' };
    }
    case 'cylinder': {
      const F = s <= a ? scale(radialXY(P), TWO_PI * q) : scale(radialXY(P), (2 * Math.PI * a * a * q) / (s * s));
      return { F, scale: TWO_PI * a, zeroReason: 'P is on the axis of the uniformly charged cylinder: the contributions from all sides cancel (E = (ρ/2ε₀) s e_s inside).' };
    }
    case 'sheet':
      return { F: [0, 0, TWO_PI * q * Math.sign(z)], scale: TWO_PI };
    case 'rod': {
      const L = src.L;
      if (s < EPS) {
        const az = Math.abs(z);
        return { F: [0, 0, q * Math.sign(z) * (1 / (az - L) - 1 / (az + L))], scale: 1 / L };
      }
      const d1 = Math.hypot(s, z - L);
      const d2 = Math.hypot(s, z + L);
      const Es = (q / s) * ((z + L) / d2 - (z - L) / d1);
      const Ez = q * (1 / d1 - 1 / d2);
      return { F: add(scale(radialXY(P), Es / s), [0, 0, Ez]), scale: 1 / L };
    }
    case 'disc':
      if (s >= EPS) return null; // numerical off the axis
      return { F: [0, 0, TWO_PI * q * Math.sign(z) * (1 - Math.abs(z) / Math.hypot(z, a))], scale: TWO_PI };
    case 'strip': {
      const zz = z + 0; // turn −0 into +0 for atan2
      const Ey = q * Math.log(((y + a) ** 2 + zz * zz) / ((y - a) ** 2 + zz * zz));
      const Ez = 2 * q * (Math.atan2(zz, y - a) - Math.atan2(zz, y + a));
      return { F: [0, Ey, Ez], scale: TWO_PI };
    }
  }
}

function magneticAnalytic(src: MagneticSourceParams, P: Vec3, I: number): Analytic | null {
  const [, , z] = P;
  const s = Math.hypot(P[0], P[1]);
  const a = src.a;
  switch (src.kind) {
    case 'wire': {
      // uniform J inside r ≤ a: B = (μ₀I/2π) s/a² e_φ inside, (μ₀I/2π)/s e_φ outside; μ₀/2π = 2
      const F = s <= a ? scale(azimuthal(P), (2 * I) / (a * a)) : scale(azimuthal(P), (2 * I) / (s * s));
      return { F, scale: 2 / a, zeroReason: 'P is on the axis of the conductor: no current is enclosed by a circle of zero radius, and the contributions from all sides cancel.' };
    }
    case 'currentSheet':
      // B = (μ₀K/2) K̂ × n̂, n̂ pointing from the sheet to P: +x × ±z = ∓y
      return { F: [0, -TWO_PI * I * Math.sign(z), 0], scale: TWO_PI };
    case 'loop':
      if (s >= EPS) return null;
      return { F: [0, 0, (TWO_PI * I * a * a) / (a * a + z * z) ** 1.5], scale: TWO_PI / a };
    case 'solenoid':
      return s < a
        ? { F: [0, 0, 4 * Math.PI * I], scale: 4 * Math.PI }
        : { F: [0, 0, 0], scale: 4 * Math.PI, zeroReason: 'P is outside an ideal, infinitely long solenoid, where B = 0 exactly (the field lines return at infinity).' };
    case 'finiteSolenoid': {
      if (s >= EPS) return null;
      const L = src.L;
      const Bz = TWO_PI * I * ((z + L) / Math.hypot(a, z + L) - (z - L) / Math.hypot(a, z - L));
      return { F: [0, 0, Bz], scale: 4 * Math.PI };
    }
    case 'toroid': {
      const b = tubeRadius(src);
      if (Math.hypot(s - a, z) < b) {
        // Ampère around a circle of radius s inside the tube: the inner windings carry the total N·I downwards (−z),
        // so ∮B·dl = −μ₀NI and B = −(μ₀NI/2πs) e_φ = −(2NI/s) e_φ
        return { F: scale(azimuthal(P), (-2 * I) / (s * s)), scale: 2 / a };
      }
      return { F: [0, 0, 0], scale: 2 / a, zeroReason: 'P is outside the ideal toroidal winding (outside the tube, including the central hole), where B = 0 exactly: any circle about the z-axis there encloses zero net current.' };
    }
  }
}

// ---------------------------------------------------------------------------
// Numerical: refine and classify
// ---------------------------------------------------------------------------

const COARSE: Tolerance = { relTol: 1e-7, absTol: 0 };
const FINE: Tolerance = { relTol: 1e-9, absTol: 0 };

/** Run the integration at two tolerances; accept only if both converge and agree. */
export function refined(run: (tol: Tolerance, budget: Budget) => QuadResult): { value: Vec3; err: number; abs: number; converged: boolean } {
  const c = run(COARSE, newBudget());
  const f = run(FINE, newBudget());
  const diff = norm(sub(c.value, f.value));
  const converged = c.converged && f.converged && diff <= Math.max(10 * c.err, 1e-12 * f.abs);
  return { value: f.value, err: Math.max(f.err, diff), abs: f.abs, converged };
}

const UNRESOLVED = 'The numerical integration did not reach the required accuracy here (P is probably very close to the source). No direction is shown rather than a possibly wrong one.';

function classifyNumerical(letter: 'E' | 'B', r: ReturnType<typeof refined>, sign: number, what: string): ActualField {
  const F = scale(r.value, sign);
  const m = norm(F);
  const base = { letter, method: 'numerical' as const, err: r.err };
  if (!r.converged) return { ...base, status: 'unresolved', vector: null, reason: UNRESOLVED };
  if (m <= 10 * r.err) {
    if (r.err <= 1e-8 * r.abs) return { ...base, status: 'zero', vector: [0, 0, 0], reason: `The ${what} cancels to within numerical precision at this P.` };
    return { ...base, status: 'unresolved', vector: null, reason: 'The field here is smaller than the numerical uncertainty, so its direction cannot be resolved.' };
  }
  if (r.err / m > 1e-3) return { ...base, status: 'unresolved', vector: null, reason: 'The direction is not resolved to the required accuracy at this P.' };
  return { ...base, status: 'ok', vector: F, reason: `Numerical ${letter === 'E' ? 'Coulomb' : 'Biot–Savart'} integration over the ${what} (refinement checked; relative uncertainty ≈ ${(r.err / m).toExponential(0)}).` };
}

function fromAnalytic(letter: 'E' | 'B', an: Analytic): ActualField {
  const m = norm(an.F);
  const base = { letter, method: 'analytic' as const, err: 1e-13 * an.scale };
  if (m <= 1e-12 * an.scale)
    return { ...base, status: 'zero', vector: [0, 0, 0], reason: an.zeroReason ?? 'The contributions of the whole source cancel exactly at this P.' };
  return { ...base, status: 'ok', vector: an.F, reason: 'Closed-form result for this ideal source.' };
}

function compute(source: AnySource, P: Vec3, sign: 1 | -1): ActualField {
  const letter = isMagneticSource(source) ? 'B' : 'E';
  const sing = singularReason(source, P);
  if (sing) {
    return { letter, status: 'undefined', vector: null, err: 0, method: 'analytic', reason: sing };
  }
  if (isMagneticSource(source)) {
    const an = magneticAnalytic(source, P, sign);
    if (an) return fromAnalytic('B', an);
    if (source.kind === 'loop') return classifyNumerical('B', refined((t, b) => loopFieldNumerical(source.a, P, t, b)), sign, 'loop');
    return classifyNumerical('B', refined((t, b) => finiteSolenoidNumerical(source.a, source.L, P, t, b)), sign, 'solenoid winding');
  }
  const an = electricAnalytic(source, P, sign);
  if (an) return fromAnalytic('E', an);
  return classifyNumerical('E', refined((t, b) => discFieldNumerical(source.a, P, t, b)), sign, 'disc');
}

// small LRU cache: the same (source, P) is asked for on every render
const cache = new Map<string, ActualField>();
const CACHE_MAX = 200;

/** The actual field of the ORIGINAL source at P (cached). */
export function actualField(source: AnySource, P: Vec3, opts: FieldOptions = {}): ActualField {
  const sign = opts.sign ?? 1;
  const key = JSON.stringify([source.kind, source.a, source.L, source.b ?? null, sign, P[0], P[1], P[2]]);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const res = compute(source, P, sign);
  cache.set(key, res);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  return res;
}
