/**
 * Vector-valued numerical integration with error estimates and an evaluation budget.
 *
 * - `periodicTrapezoid`: for smooth periodic integrands over [0, 2π) (ring sources).
 *   The trapezoidal rule converges exponentially there; N is doubled until two
 *   successive estimates agree.
 * - `adaptiveGK`: globally adaptive Gauss–Kronrod 7/15 on [a, b] with optional
 *   breakpoints. Integrands may themselves be numerical (with their own error),
 *   which is added to the estimate.
 *
 * Nothing here knows about physics or symmetry.
 */
import { Vec3, add, norm, scale, sub } from './vec';

export interface Budget {
  evals: number;
  max: number;
}
export const newBudget = (max = 4e6): Budget => ({ evals: 0, max });

export interface QuadResult {
  value: Vec3;
  /** estimated absolute error of `value` (Euclidean norm) */
  err: number;
  /** integral of |f|: the size the result would have with no cancellation (sets the tolerance scale) */
  abs: number;
  converged: boolean;
}

export interface Tolerance {
  relTol: number;
  absTol: number;
}

/** An integrand value with an optional error of its own (when f is itself a numerical integral). */
export interface Sample {
  v: Vec3;
  err: number;
  abs: number;
  ok: boolean;
}

const ZERO: Vec3 = [0, 0, 0];

/**
 * ∫₀^{2π} f(t) dt for smooth periodic f. `minN` should be large enough to resolve the
 * narrowest feature of f (callers pass ~ 8 · 2π / feature-width).
 */
export function periodicTrapezoid(
  f: (t: number) => Vec3, tol: Tolerance, budget: Budget, minN = 16, maxN = 1 << 16,
): QuadResult {
  let N = 1;
  while (N < minN) N *= 2;
  N = Math.min(N, maxN);
  let sum: Vec3 = ZERO;
  let sumAbs = 0;
  for (let k = 0; k < N; k++) {
    const v = f((2 * Math.PI * k) / N);
    sum = add(sum, v);
    sumAbs += norm(v);
  }
  budget.evals += N;
  let T = scale(sum, (2 * Math.PI) / N);
  for (;;) {
    if (2 * N > maxN || budget.evals + N > budget.max) {
      return { value: T, err: Infinity, abs: (sumAbs * 2 * Math.PI) / N, converged: false };
    }
    // add the N midpoints → 2N points
    let odd: Vec3 = ZERO;
    for (let k = 0; k < N; k++) {
      const v = f((2 * Math.PI * (k + 0.5)) / N);
      odd = add(odd, v);
      sumAbs += norm(v);
    }
    budget.evals += N;
    sum = add(sum, odd);
    N *= 2;
    const T2 = scale(sum, (2 * Math.PI) / N);
    const err = norm(sub(T2, T));
    const A = (sumAbs * 2 * Math.PI) / N;
    T = T2;
    // the trapezoid error decays exponentially, so |T₂ₙ − Tₙ| bounds the error of T₂ₙ generously
    if (err <= Math.max(tol.absTol, tol.relTol * A)) return { value: T, err, abs: A, converged: true };
  }
}

// Gauss–Kronrod 7/15 nodes and weights (QUADPACK qk15)
const XGK = [
  0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788,
  0.586087235467691130294144845693013, 0.405845151377397166906606412076961,
  0.207784955007898467600689403773245, 0.0,
];
const WGK = [
  0.022935322010529224963732008058970, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238,
  0.169004726639267902826583426598550, 0.190350578064785409913256402421014,
  0.204432940075298892414161999234649, 0.209482141084727828012999174891714,
];
/** Gauss weights for the nodes XGK[1], XGK[3], XGK[5], XGK[7] */
const WG = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];

interface Interval {
  a: number;
  b: number;
  value: Vec3;
  err: number;
  abs: number;
  ok: boolean;
}

function gk15(f: (x: number) => Sample, a: number, b: number): Interval {
  const c = (a + b) / 2;
  const h = (b - a) / 2;
  let K: Vec3 = ZERO;
  let G: Vec3 = ZERO;
  let abs = 0;
  let inner = 0;
  let ok = true;
  const take = (x: number, wk: number, wg: number) => {
    const s = f(x);
    K = add(K, scale(s.v, wk));
    if (wg) G = add(G, scale(s.v, wg));
    abs += wk * s.abs;
    inner += wk * s.err;
    ok = ok && s.ok;
  };
  for (let i = 0; i < 7; i++) {
    const wg = i % 2 === 1 ? WG[(i - 1) / 2] : 0;
    take(c - h * XGK[i], WGK[i], wg);
    take(c + h * XGK[i], WGK[i], wg);
  }
  take(c, WGK[7], WG[3]);
  const value = scale(K, h);
  const err = norm(sub(K, G)) * Math.abs(h) + inner * Math.abs(h);
  return { a, b, value, err, abs: abs * Math.abs(h), ok };
}

/**
 * ∫ₐᵇ f(x) dx, bisecting the interval with the largest error until the total
 * error ≤ max(absTol, relTol·∫|f|). `breaks` are interior points where f is
 * sharply peaked or kinked; the integration is split there.
 */
export function adaptiveGK(
  f: (x: number) => Sample, a: number, b: number, tol: Tolerance, budget: Budget, breaks: number[] = [], maxIntervals = 2000,
): QuadResult {
  const pts = [a, ...breaks.filter((x) => x > a && x < b).sort((p, q) => p - q), b];
  const list: Interval[] = [];
  for (let i = 0; i + 1 < pts.length; i++) list.push(gk15(f, pts[i], pts[i + 1]));
  budget.evals += 15 * list.length;
  for (;;) {
    let value: Vec3 = ZERO;
    let err = 0;
    let abs = 0;
    let ok = true;
    let worst = 0;
    list.forEach((iv, i) => {
      value = add(value, iv.value);
      err += iv.err;
      abs += iv.abs;
      ok = ok && iv.ok;
      if (iv.err > list[worst].err) worst = i;
    });
    if (!ok) return { value, err: Infinity, abs, converged: false };
    if (err <= Math.max(tol.absTol, tol.relTol * abs)) return { value, err, abs, converged: true };
    if (list.length >= maxIntervals || budget.evals > budget.max) return { value, err, abs, converged: false };
    const w = list[worst];
    const m = (w.a + w.b) / 2;
    list.splice(worst, 1, gk15(f, w.a, m), gk15(f, m, w.b));
    budget.evals += 30;
  }
}
