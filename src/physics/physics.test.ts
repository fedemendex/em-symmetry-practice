import { describe, expect, it } from 'vitest';
import { accumulate, analyzeReflection, constraintInBasis } from './analysis';
import { localBasis } from './bases';
import { allowedDirections } from './constraints';
import {
  Plane, PlaneSpec, reflectPoint, reflectVector, resolvePlane, normalFromAngles,
} from './reflection';
import {
  Source, SourceKind, contains, coordinateDependence, excludedReason, sourceInvariance, translationDirections,
} from './sources';
import { Vec3, add, dot, norm, normalize, scale, sub } from './vec';

const close = (a: Vec3, b: Vec3, tol = 1e-9) => expect(norm(sub(a, b))).toBeLessThan(tol);
const spec = (axis: 'x' | 'y' | 'z', d: number): PlaneSpec => ({ normal: { kind: 'axis', axis }, mode: 'manual', manualD: d });
const strip: Source = { kind: 'strip', a: 1, L: 2 };

describe('reflection formulas', () => {
  it('reflects a point in an axis plane', () => {
    close(reflectPoint([2, 3, 4], { n: [0, 1, 0], d: 0 }), [2, -3, 4]);
    close(reflectPoint([2, 3, 4], { n: [1, 0, 0], d: 2 }), [2, 3, 4]);
    close(reflectPoint([1, 0, 0], { n: [1, 0, 0], d: 3 }), [5, 0, 0]);
  });

  it('reflects in a tilted plane and is an involution / isometry', () => {
    const plane: Plane = { n: normalize([1, 2, -2]), d: 0.7 };
    const P: Vec3 = [0.3, -1.2, 2.5];
    const P1 = reflectPoint(P, plane);
    close(reflectPoint(P1, plane), P);
    // midpoint lies on the plane, displacement is along n
    const mid = scale(add(P, P1), 0.5);
    expect(dot(plane.n, mid) - plane.d).toBeCloseTo(0, 12);
    expect(norm(normalize(sub(P1, P))).toFixed(9)).toBe('1.000000000');
  });

  it('reverses only the normal component of E', () => {
    const n = normalize([1, 1, 0]);
    const E: Vec3 = [3, -1, 2];
    const E1 = reflectVector(E, n);
    expect(dot(E1, n)).toBeCloseTo(-dot(E, n), 12);
    // in-plane part unchanged
    close(sub(E1, scale(n, dot(E1, n))), sub(E, scale(n, dot(E, n))));
    close(reflectVector([1, 0, 0], [1, 0, 0]), [-1, 0, 0]);
    close(reflectVector([0, 1, 0], [1, 0, 0]), [0, 1, 0]);
  });

  it('resolves "through P" and degenerate normals without NaN', () => {
    const P: Vec3 = [0, 0, 2];
    const p1 = resolvePlane({ normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, P);
    expect(p1.n.every(Number.isFinite)).toBe(true);
    expect(p1.note).toBeTruthy();
    const o = resolvePlane({ normal: { kind: 'OP', which: 2 }, mode: 'origin', manualD: 0 }, [0, 0, 0]);
    expect(o.n.every(Number.isFinite)).toBe(true);
    const t = resolvePlane({ normal: { kind: 'axis', axis: 'y' }, mode: 'throughP', manualD: 0 }, [1, 2, 3]);
    expect(t.d).toBe(2);
    expect(t.equation).toBe('y = 2');
    // 90° polar angle gives an exactly horizontal normal
    expect(normalFromAngles(90, 0)[2]).toBeCloseTo(0, 12);
  });

  it('OP planes both contain O and P and are perpendicular', () => {
    const P: Vec3 = [1, 2, 2];
    const a = resolvePlane({ normal: { kind: 'OP', which: 1 }, mode: 'origin', manualD: 0 }, P);
    const b = resolvePlane({ normal: { kind: 'OP', which: 2 }, mode: 'origin', manualD: 0 }, P);
    expect(dot(a.n, P)).toBeCloseTo(0, 12);
    expect(dot(b.n, P)).toBeCloseTo(0, 12);
    expect(dot(a.n, b.n)).toBeCloseTo(0, 12);
  });
});

// ---------------------------------------------------------------------------
// Source invariance: analytic rule vs. an independent membership cross-check
// ---------------------------------------------------------------------------

function samplePoints(source: Source, count: number, seed = 1): Vec3[] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const pts: Vec3[] = [];
  const W = 6;
  while (pts.length < count) {
    let p: Vec3;
    switch (source.kind) {
      case 'sphere': p = [rnd(), rnd(), rnd()].map((x) => x * source.a) as unknown as Vec3; break;
      case 'cylinder': p = [rnd() * source.a, rnd() * source.a, rnd() * W]; break;
      case 'sheet': p = [rnd() * W, rnd() * W, 0]; break;
      case 'rod': p = [0, 0, rnd() * source.L]; break;
      case 'disc': p = [rnd() * source.a, rnd() * source.a, 0]; break;
      case 'strip': p = [rnd() * W, rnd() * source.a, 0]; break;
    }
    if (contains(source, p)) pts.push(p);
  }
  // include extreme points (edges / ends) which are what usually break invariance
  if (source.kind === 'rod') pts.push([0, 0, source.L], [0, 0, -source.L]);
  if (source.kind === 'strip') pts.push([0, source.a, 0], [0, -source.a, 0]);
  if (source.kind === 'disc') pts.push([source.a, 0, 0], [0, -source.a, 0]);
  if (source.kind === 'sphere') pts.push([source.a, 0, 0], [0, 0, -source.a]);
  if (source.kind === 'cylinder') pts.push([source.a, 0, 0], [0, -source.a, 5]);
  return pts;
}

/** Reflection is an involution, so R(S) ⊆ S already implies R(S) = S. */
const sampledInvariant = (source: Source, plane: Plane) =>
  samplePoints(source, 400).every((p) => contains(source, reflectPoint(p, plane), 1e-7));

const KINDS: SourceKind[] = ['sphere', 'cylinder', 'sheet', 'rod', 'disc', 'strip'];
const TEST_PLANES: Plane[] = [
  ...(['x', 'y', 'z'] as const).flatMap((ax) =>
    [0, 0.5, -2].map((d) => ({ n: (ax === 'x' ? [1, 0, 0] : ax === 'y' ? [0, 1, 0] : [0, 0, 1]) as Vec3, d })),
  ),
  { n: [-1, 0, 0], d: 1.3 },
  { n: normalize([1, 1, 0]), d: 0 },
  { n: normalize([1, 1, 0]), d: 0.8 },
  { n: normalize([0, 1, 1]), d: 0 },
  { n: normalize([1, 0, 1]), d: 0 },
  { n: normalize([1, -2, 3]), d: 0 },
  { n: normalize([1, -2, 3]), d: 1 },
];

describe('source invariance (analytic) agrees with membership cross-check', () => {
  for (const kind of KINDS) {
    it(kind, () => {
      const source: Source = { kind, a: 1.2, L: 2 };
      for (const plane of TEST_PLANES) {
        expect([kind, plane, sourceInvariance(source, plane).invariant]).toEqual([kind, plane, sampledInvariant(source, plane)]);
      }
    });
  }

  it('known cases', () => {
    const inv = (s: Source, p: Plane) => sourceInvariance(s, p).invariant;
    expect(inv(strip, { n: [1, 0, 0], d: 2 })).toBe(true);
    expect(inv(strip, { n: [0, 1, 0], d: 0 })).toBe(true);
    expect(inv(strip, { n: [0, 1, 0], d: 3 })).toBe(false);
    expect(inv({ kind: 'rod', a: 1, L: 2 }, { n: [0, 0, 1], d: 1 })).toBe(false);
    expect(inv({ kind: 'cylinder', a: 1, L: 2 }, { n: [0, 0, 1], d: 1 })).toBe(true);
    expect(inv({ kind: 'sheet', a: 1, L: 2 }, { n: [1, 0, 0], d: 4 })).toBe(true);
    expect(inv({ kind: 'disc', a: 1, L: 2 }, { n: [1, 0, 0], d: 4 })).toBe(false);
    expect(inv({ kind: 'sphere', a: 1, L: 2 }, { n: normalize([1, 2, 3]), d: 0 })).toBe(true);
  });
});

describe('required strip cases', () => {
  const P: Vec3 = [2, 3, 4];
  it('plane x = 2: source unchanged, P fixed, Ex = 0', () => {
    const r = analyzeReflection(strip, P, spec('x', 2), 'cartesian');
    expect(r.source.invariant).toBe(true);
    expect(r.pFixed).toBe(true);
    expect(r.conclusion).toBe('eliminates');
    expect(r.constraint).toBe('E_x = 0');
  });
  it('plane y = 0: source unchanged, P moves', () => {
    const r = analyzeReflection(strip, P, spec('y', 0), 'cartesian');
    expect(r.source.invariant).toBe(true);
    expect(r.pFixed).toBe(false);
    close(r.Pprime, [2, -3, 4]);
    expect(r.conclusion).toBe('relates');
  });
  it('plane y = 3: P fixed, source changes', () => {
    const r = analyzeReflection(strip, P, spec('y', 3), 'cartesian');
    expect(r.source.invariant).toBe(false);
    expect(r.pFixed).toBe(true);
    expect(r.conclusion).toBe('differentSource');
  });
  it('P = (2,0,4), plane y = 0: Ey = 0', () => {
    const r = analyzeReflection(strip, [2, 0, 4], spec('y', 0), 'cartesian');
    expect(r.valid).toBe(true);
    expect(r.constraint).toBe('E_y = 0');
  });
  it('P = (2,3,0), a = 1, plane z = 0: Ez = 0 (P is off the strip)', () => {
    const r = analyzeReflection(strip, [2, 3, 0], spec('z', 0), 'cartesian');
    expect(r.excluded).toBeNull();
    expect(r.valid).toBe(true);
    expect(r.constraint).toBe('E_z = 0');
  });
  it('points on the strip are excluded', () => {
    expect(excludedReason(strip, [2, 0.5, 0])).toBeTruthy();
    expect(analyzeReflection(strip, [2, 0.5, 0], spec('z', 0), 'cartesian').conclusion).toBe('excluded');
  });
});

describe('tilted planes mix Cartesian components', () => {
  it('cylinder, plane containing z-axis and P = (1,1,2): E_x = E_y, not E_x = 0', () => {
    const r = analyzeReflection({ kind: 'cylinder', a: 1, L: 2 }, [1, 1, 2],
      { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, 'cartesian');
    expect(r.valid).toBe(true);
    expect(r.constraint).toBe('E_x = E_y');
    expect(r.components.map((c) => c.status)).toEqual(['mixes', 'mixes', 'unchanged']);
    const cyl = analyzeReflection({ kind: 'cylinder', a: 1, L: 2 }, [1, 1, 2],
      { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, 'cylindrical');
    expect(cyl.constraint).toBe('E_φ = 0');
  });
  it('constraintInBasis handles three-term combinations', () => {
    expect(constraintInBasis(normalize([1, 2, -2]), localBasis('cartesian', [1, 1, 1]))).toBe('E_x + 2 E_y − 2 E_z = 0');
  });
});

describe('accumulating constraints', () => {
  it('rank / nullspace', () => {
    expect(allowedDirections([]).kind).toBe('any');
    expect(allowedDirections([[1, 0, 0]]).kind).toBe('plane');
    expect(allowedDirections([[1, 0, 0], [-1, 0, 0], [1, 0, 0]]).rank).toBe(1);
    const line = allowedDirections([[1, 0, 0], [0, 1, 0]]);
    expect(line.kind).toBe('line');
    expect(Math.abs(line.allowed[0][2])).toBeCloseTo(1, 12);
    expect(allowedDirections([[1, 0, 0], [0, 1, 0], normalize([1, 1, 0])]).rank).toBe(2);
    expect(allowedDirections([[1, 0, 0], [0, 1, 0], normalize([1, 1, 1])]).kind).toBe('zero');
  });

  it('repeated reflections are redundant; invalid ones do not count', () => {
    const acc = accumulate(strip, [2, 0, 4], [spec('x', 2), spec('x', 2), spec('y', 3), spec('y', 0)], 'cartesian');
    expect(acc.kept.map((k) => [k.analysis.valid, k.redundant])).toEqual([
      [true, false], [true, true], [false, false], [true, false],
    ]);
    expect(acc.result.kind).toBe('line');
    expect(acc.summary).toContain('e_z');
  });

  it('kept reflections are re-evaluated when P moves', () => {
    const specs = [spec('y', 0)];
    expect(accumulate(strip, [2, 0, 4], specs, 'cartesian').result.rank).toBe(1);
    expect(accumulate(strip, [2, 1, 4], specs, 'cartesian').result.rank).toBe(0);
  });

  it('sphere: two planes through O and P leave only e_r', () => {
    const P: Vec3 = [1, 2, 2];
    const specs: PlaneSpec[] = [1, 2].map((w) => ({ normal: { kind: 'OP', which: w as 1 | 2 }, mode: 'origin', manualD: 0 }));
    const acc = accumulate({ kind: 'sphere', a: 1, L: 2 }, P, specs, 'spherical');
    expect(acc.result.kind).toBe('line');
    expect(Math.abs(dot(acc.result.allowed[0], normalize(P)))).toBeCloseTo(1, 12);
    expect(acc.summary).toContain('e_r');
  });
});

describe('coordinate dependence', () => {
  it('finite rod: translation along z is not a symmetry', () => {
    expect(translationDirections('rod')).toEqual([]);
    const rod: Source = { kind: 'rod', a: 1, L: 2 };
    const shifted = samplePoints(rod, 50).map((p) => add(p, [0, 0, 0.7]));
    expect(shifted.every((p) => contains(rod, p))).toBe(false);
    expect(coordinateDependence('rod').remaining).toBe('r and z');
  });
  it('infinite sources: listed translations really preserve the charge', () => {
    for (const kind of KINDS) {
      const source: Source = { kind, a: 1, L: 2 };
      for (const t of translationDirections(kind)) {
        expect(samplePoints(source, 100).every((p) => contains(source, add(p, scale(t, 3.3))))).toBe(true);
      }
    }
    expect(coordinateDependence('cylinder').remaining).toBe('r');
    expect(coordinateDependence('strip').remaining).toBe('y and z');
    expect(coordinateDependence('sheet').remaining).toBe('z');
  });
});

import { DRILLS } from '../drills';
describe('drills', () => {
  it('every question has exactly one correct option', () => {
    for (const d of DRILLS) for (const q of d.questions) {
      expect([d.id, q.prompt, q.options.filter((o) => o.correct).length]).toEqual([d.id, q.prompt, 1]);
    }
  });
  it('drill P is never on an excluded charge location', () => {
    for (const d of DRILLS) expect([d.id, excludedReason(d.scenario.source, d.scenario.P)]).toEqual([d.id, null]);
  });
});
