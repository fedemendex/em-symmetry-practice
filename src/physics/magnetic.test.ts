import { describe, expect, it } from 'vitest';
import { OperationSpec, accumulate, analyzeReflection } from './analysis';
import { localBasis } from './bases';
import {
  MAGNETIC_KINDS, MagneticKind, MagneticSourceParams, Operation, currentAt, fieldMatrix, magneticInvariance,
  magneticTranslations, mulMV, reflectionMatrix, transformB, transformCurrent,
} from './magnetic';
import { Plane, reflectPoint } from './reflection';
import { coordinateDependence } from './sources';
import { deduce, plainAccumulated } from './teaching';
import { Vec3, add, dot, norm, normalize, scale, sub } from './vec';

const close = (a: Vec3, b: Vec3, tol = 1e-9) => expect(norm(sub(a, b))).toBeLessThan(tol);
const axis = (ax: 'x' | 'y' | 'z', d: number, op: Operation = 'reflect'): OperationSpec => ({ normal: { kind: 'axis', axis: ax }, mode: 'manual', manualD: d, op });
const src = (kind: MagneticKind, a = 1, L = 2, b = 0.5): MagneticSourceParams => ({ kind, a, L, b });

describe('polar current vs axial field under reflection', () => {
  const n: Vec3 = [0, 1, 0];
  it('R = I − 2nnᵀ', () => {
    const R = reflectionMatrix(normalize([1, 2, 2]));
    close(mulMV(R, mulMV(R, [0.3, -1, 2])), [0.3, -1, 2]); // involution
    close(mulMV(reflectionMatrix(n), [1, 2, 3]), [1, -2, 3]);
  });
  it('J (polar): normal part reverses, parallel parts unchanged', () => {
    close(transformCurrent([1, 2, 3], n), [1, -2, 3]);
  });
  it('B (axial): parallel parts reverse, normal part unchanged', () => {
    close(transformB([1, 2, 3], n), [-1, 2, -3]);
    const t = normalize([1, -2, 3]);
    const B: Vec3 = [0.4, 1.1, -0.7];
    close(transformB(B, t), add(scale(B, -1), scale(t, 2 * dot(B, t)))); // −B + 2(B·n)n
  });
  it('combined operation: B′ = R B, J′ = −R J', () => {
    close(transformB([1, 2, 3], n, 'reverseReflect'), [1, -2, 3]);
    close(transformCurrent([1, 2, 3], n, 'reverseReflect'), [-1, 2, -3]);
    close(mulMV(fieldMatrix('magnetic', n, 'reverseReflect'), [0, 0, 1]), [0, 0, 1]);
  });
  it('electric field is unaffected: M = R', () => {
    close(mulMV(fieldMatrix('electric', n, 'reflect'), [1, 2, 3]), [1, -2, 3]);
  });
});

describe('component status uses the operation, not the electric rule', () => {
  const wire = src('wire', 0.5);
  it('reflection alone: B_x, B_z reverse, B_y unchanged (mirror y = 0)', () => {
    const a = analyzeReflection(wire, [2, 0, 1], axis('y', 0), 'cartesian');
    expect(a.components.map((c) => c.status)).toEqual(['reverses', 'unchanged', 'reverses']);
    expect(a.constraint).toBe('B_x = B_z = 0');
    expect(a.constraintRows.length).toBe(2);
  });
  it('combined: only B_y reverses', () => {
    const a = analyzeReflection(src('loop'), [2, 0, 1], axis('y', 0, 'reverseReflect'), 'cartesian');
    expect(a.components.map((c) => c.status)).toEqual(['unchanged', 'reverses', 'unchanged']);
    expect(a.constraint).toBe('B_y = 0');
  });
  it('tilted mirror mixes Cartesian components but stays exact', () => {
    const a = analyzeReflection(wire, [1, 1, 2], { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, 'cartesian');
    expect(a.valid).toBe(true);
    expect(a.constraint).toBe('B_z = 0 and B_x = −B_y');
    const cyl = analyzeReflection(wire, [1, 1, 2], { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, 'cylindrical');
    expect(cyl.constraint).toBe('B_r = B_z = 0');
  });
});

describe('same geometry, reversed currents', () => {
  const loop = src('loop');
  const y0: Plane = { n: [0, 1, 0], d: 0 };
  it('loop reflected through its axis: geometry same, current reversed → source changed', () => {
    const r = magneticInvariance(loop, y0, 'reflect');
    expect([r.geometry.ok, r.currents.state, r.invariant]).toEqual([true, 'reversed', false]);
  });
  it('reverse + reflect restores the loop', () => {
    const r = magneticInvariance(loop, y0, 'reverseReflect');
    expect([r.geometry.ok, r.currents.state, r.invariant]).toEqual([true, 'same', true]);
  });
  it('toroid differs from the loop: the axial mirror keeps its current, z = 0 reverses it', () => {
    const t = src('toroid', 2, 2, 0.5);
    expect(magneticInvariance(t, y0, 'reflect').invariant).toBe(true);
    expect(magneticInvariance(t, { n: [0, 0, 1], d: 0 }, 'reflect').currents.state).toBe('reversed');
    expect(magneticInvariance(loop, { n: [0, 0, 1], d: 0 }, 'reflect').currents.state).toBe('same');
  });
  it('current sheet: a rotated current is "different", not reversed', () => {
    const r = magneticInvariance(src('currentSheet'), { n: normalize([1, 1, 0]), d: 0 }, 'reflect');
    expect([r.geometry.ok, r.currents.state]).toEqual([true, 'different']);
    expect(magneticInvariance(src('currentSheet'), { n: normalize([1, 1, 0]), d: 0 }, 'reverseReflect').invariant).toBe(false);
  });
  it('the source check passes only on the complete-current result', () => {
    const a = analyzeReflection(loop, [2, 0, 1], axis('y', 0), 'cartesian');
    expect(a.source.geometry!.ok).toBe(true);
    expect(a.source.invariant).toBe(false);
    expect(a.conclusion).toBe('differentSource');
  });
});

// ---------------------------------------------------------------------------
// Analytic rules vs. an independent cross-check on sampled current elements
// ---------------------------------------------------------------------------

function sampleCurrents(s: MagneticSourceParams, count: number): Vec3[] {
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const pts: Vec3[] = [];
  const W = 6;
  const b = s.b ?? 0.5;
  for (let i = 0; i < count; i++) {
    const ph = Math.PI * rnd();
    const ring = (r: number, z: number): Vec3 => [r * Math.cos(ph), r * Math.sin(ph), z];
    switch (s.kind) {
      case 'wire': { const r = Math.abs(rnd()) * s.a; pts.push(ring(r, rnd() * W)); break; }
      case 'currentSheet': pts.push([rnd() * W, rnd() * W, 0]); break;
      case 'loop': pts.push(ring(s.a, 0)); break;
      case 'solenoid': pts.push(ring(s.a, rnd() * W)); break;
      case 'finiteSolenoid': pts.push(ring(s.a, rnd() * s.L)); break;
      case 'toroid': { const t = Math.PI * rnd(); pts.push(ring(s.a + b * Math.cos(t), b * Math.sin(t))); break; }
    }
  }
  if (s.kind === 'finiteSolenoid') pts.push([s.a, 0, s.L], [0, s.a, -s.L]);
  return pts;
}

/** Image of every current element must be a current element of the source with the same direction. */
function sampledInvariant(s: MagneticSourceParams, plane: Plane, op: Operation): boolean {
  return sampleCurrents(s, 300).every((x) => {
    const J = currentAt(s, x, 1e-7);
    if (!J) throw new Error('sample not on source');
    const Jimg = currentAt(s, reflectPoint(x, plane), 1e-7);
    return Jimg !== null && norm(sub(Jimg, transformCurrent(J, plane.n, op))) < 1e-6;
  });
}

const PLANES: Plane[] = [
  ...(['x', 'y', 'z'] as const).flatMap((ax) =>
    [0, 0.5, -2].map((d) => ({ n: (ax === 'x' ? [1, 0, 0] : ax === 'y' ? [0, 1, 0] : [0, 0, 1]) as Vec3, d })),
  ),
  { n: normalize([1, 1, 0]), d: 0 },
  { n: normalize([1, 1, 0]), d: 0.8 },
  { n: normalize([0, 1, 1]), d: 0 },
  { n: normalize([1, -2, 3]), d: 0 },
];

describe('analytic current-source invariance agrees with sampled current elements', () => {
  for (const kind of MAGNETIC_KINDS) {
    it(kind, () => {
      const s = src(kind, kind === 'toroid' ? 2 : 1.2, 2, 0.5);
      for (const plane of PLANES)
        for (const op of ['reflect', 'reverseReflect'] as Operation[])
          expect([kind, plane, op, magneticInvariance(s, plane, op).invariant]).toEqual([kind, plane, op, sampledInvariant(s, plane, op)]);
    });
  }
});

describe('fixed versus moving observation point', () => {
  it('P off the mirror: relates fields at different points', () => {
    const a = analyzeReflection(src('wire', 0.5), [2, 1, 1], axis('y', 0), 'cartesian');
    expect([a.source.invariant, a.pFixed, a.conclusion]).toEqual([true, false, 'relates']);
    expect(deduce(a, src('wire')).steps[3].text).toContain('This operation relates fields at different points. It does not force a component to vanish at the original P.');
  });
  it('relation is resolved in the local bases at P and P′', () => {
    // wire, mirror y = 0, P = (1, 1, 0): P′ = (1, −1, 0). Cylindrical: B_r(P′) = −B_r(P), B_φ(P′) = B_φ(P), B_z(P′) = −B_z(P)
    const a = analyzeReflection(src('wire', 0.5), [1, 1, 0.5], axis('y', 0), 'cylindrical');
    expect(deduce(a, src('wire')).steps[3].text).toContain('B_r(P′) = −B_r(P),  B_φ(P′) = B_φ(P),  B_z(P′) = −B_z(P)');
  });
  it('changed source text', () => {
    const a = analyzeReflection(src('loop'), [2, 0, 1], axis('y', 0), 'cartesian');
    expect(deduce(a, src('loop')).steps[3].text).toContain('the transformed currents form a different source. We cannot require the field at P to stay unchanged.');
  });
});

describe('accumulating magnetic constraints', () => {
  it('one valid reflection removes two directions; the allowed field is along n', () => {
    const acc = accumulate(src('wire', 0.5), [2, 0, 1], [axis('y', 0)], 'cartesian');
    expect(acc.result.rank).toBe(2);
    expect(Math.abs(acc.result.allowed[0][1])).toBeCloseTo(1, 12);
    expect(plainAccumulated(acc, localBasis('cartesian', [2, 0, 1]), [2, 0, 1], 'B').remaining)
      .toBe('Only the y-direction remains possible. At this P that is the azimuthal direction e_φ (around the z-axis), so B = B_φ e_φ here.');
  });
  it('one valid combined operation removes only the normal component', () => {
    const P: Vec3 = [2, 0, 1];
    const acc = accumulate(src('loop'), P, [axis('y', 0, 'reverseReflect')], 'cylindrical');
    expect(acc.result.rank).toBe(1);
    const t = plainAccumulated(acc, localBasis('cylindrical', P), P, 'B');
    expect(t.ruledOut).toBe('B_φ = 0.');
    expect(t.remaining).toBe('B_r and B_z remain possible (radial and axial components).');
  });
  it('redundant and partly redundant constraints', () => {
    const P: Vec3 = [2, 0, 1];
    const acc = accumulate(src('solenoid'), P, [axis('y', 0, 'reverseReflect'), axis('y', 0, 'reverseReflect'), axis('z', 1), axis('y', 0)], 'cartesian');
    expect(acc.kept.map((k) => [k.analysis.valid, k.added, k.redundant])).toEqual([
      [true, 1, false], [true, 0, true], [true, 1, false], [false, 0, false],
    ]);
    // B_y = 0 and B_x = B_y = 0 → only B_z
    expect(acc.result.kind).toBe('line');
    expect(Math.abs(acc.result.allowed[0][2])).toBeCloseTo(1, 12);
  });
  it('consistent operations agree: solenoid z = 1 and reverse + reflect y = 0 both allow B ∥ e_z', () => {
    const acc = accumulate(src('solenoid'), [2, 0, 1], [axis('z', 1), axis('y', 0, 'reverseReflect'), axis('z', 1, 'reverseReflect')], 'cartesian');
    expect(acc.kept.map((k) => [k.analysis.valid, k.added])).toEqual([[true, 2], [true, 0], [false, 0]]);
    expect(acc.result.rank).toBe(2);
    expect(Math.abs(acc.result.allowed[0][2])).toBeCloseTo(1, 12);
  });
  it('kept operations are re-evaluated when P moves', () => {
    const specs = [axis('y', 0)];
    expect(accumulate(src('wire'), [2, 0, 1], specs, 'cartesian').result.rank).toBe(2);
    expect(accumulate(src('wire'), [2, 1, 1], specs, 'cartesian').result.rank).toBe(0);
  });
});

describe('coordinate dependence (currents included)', () => {
  it('matches the course examples', () => {
    expect(coordinateDependence('wire').remaining).toBe('r');
    expect(coordinateDependence('solenoid').remaining).toBe('r');
    expect(coordinateDependence('loop').remaining).toBe('r and z');
    expect(coordinateDependence('finiteSolenoid').remaining).toBe('r and z');
    expect(coordinateDependence('currentSheet').remaining).toBe('z');
    expect(coordinateDependence('toroid').remaining).toBe('r and z');
  });
  it('the current sheet is not rotationally symmetric about its normal', () => {
    const rot = coordinateDependence('currentSheet').symmetries.find((s) => s.label.startsWith('Rotate'))!;
    expect(rot.preserves).toBe(false);
  });
  it('listed translations preserve positions AND directions', () => {
    for (const kind of MAGNETIC_KINDS) {
      const s = src(kind, kind === 'toroid' ? 2 : 1);
      for (const t of magneticTranslations(kind))
        for (const x of sampleCurrents(s, 60)) {
          const moved = currentAt(s, add(x, scale(t, 2.7)), 1e-7);
          expect(moved && norm(sub(moved, currentAt(s, x, 1e-7)!)) < 1e-9).toBe(true);
        }
    }
  });
});

describe('guided magnetic examples', () => {
  const P: Vec3 = [2, 0, 1];
  it('A · wire, y = 0: only B_y (= B_φ here)', () => {
    const a = analyzeReflection(src('wire', 0.5), P, axis('y', 0), 'cartesian');
    expect([a.source.invariant, a.pFixed, a.valid]).toEqual([true, true, true]);
    expect(a.components.filter((c) => c.status === 'reverses').map((c) => c.basis.sub)).toEqual(['x', 'z']);
    expect(deduce(a, src('wire')).steps[3].text).toBe('Current unchanged. P unchanged. B_x and B_z reverse. Therefore B_x = B_z = 0. B_y is unchanged by this reflection.');
  });
  it('A · cylindrical wording from the spec', () => {
    const a = analyzeReflection(src('wire', 0.5), P, { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, 'cylindrical');
    expect(deduce(a, src('wire')).steps[3].text).toBe('Current unchanged. P unchanged. B_r and B_z reverse. Therefore B_r = B_z = 0. B_φ is unchanged by this reflection.');
  });
  it('B · loop: reflection alone fails, reverse + reflect gives B_φ = 0', () => {
    const r1 = analyzeReflection(src('loop'), P, axis('y', 0), 'cylindrical');
    expect([r1.source.geometry!.ok, r1.source.currents!.state, r1.pFixed, r1.valid]).toEqual([true, 'reversed', true, false]);
    const r2 = analyzeReflection(src('loop'), P, axis('y', 0, 'reverseReflect'), 'cylindrical');
    expect([r2.source.invariant, r2.pFixed, r2.valid, r2.constraint]).toEqual([true, true, true, 'B_φ = 0']);
    expect(r2.components.map((c) => [c.basis.sub, c.status])).toEqual([['r', 'unchanged'], ['φ', 'reverses'], ['z', 'unchanged']]);
  });
  it('C · infinite vs finite solenoid, mirror z = 1', () => {
    const inf = analyzeReflection(src('solenoid'), P, axis('z', 1), 'cylindrical');
    expect([inf.valid, inf.constraint]).toEqual([true, 'B_r = B_φ = 0']);
    const fin = analyzeReflection(src('finiteSolenoid', 1, 2), P, axis('z', 1), 'cylindrical');
    expect([fin.source.geometry!.ok, fin.valid]).toEqual([false, false]);
    const finV = analyzeReflection(src('finiteSolenoid', 1, 2), P, axis('y', 0, 'reverseReflect'), 'cylindrical');
    expect([finV.valid, finV.constraint]).toEqual([true, 'B_φ = 0']);
  });
  it('D · current sheet, y = 3: only B_y', () => {
    const a = analyzeReflection(src('currentSheet'), [2, 3, 1], axis('y', 3), 'cartesian');
    expect([a.source.invariant, a.pFixed, a.constraint]).toEqual([true, true, 'B_x = B_z = 0']);
  });
  it('E · toroid, mirror through the axis and P: B_r = B_z = 0, B_φ possible', () => {
    const t = src('toroid', 2, 2, 0.6);
    const a = analyzeReflection(t, [2, 0, 0.3], { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, 'cylindrical');
    expect([a.source.invariant, a.pFixed, a.constraint]).toEqual([true, true, 'B_r = B_z = 0']);
    expect(a.components.find((c) => c.basis.sub === 'φ')!.status).toBe('unchanged');
  });
});

describe('electric mode is unchanged', () => {
  it('E reflection still reverses only the normal component', () => {
    const a = analyzeReflection({ kind: 'strip', a: 1, L: 2 }, [2, 3, 4], { normal: { kind: 'axis', axis: 'x' }, mode: 'manual', manualD: 2, op: 'reverseReflect' }, 'cartesian');
    expect([a.field, a.op, a.letter, a.constraint]).toEqual(['electric', 'reflect', 'E', 'E_x = 0']);
    expect(a.components.map((c) => c.status)).toEqual(['reverses', 'unchanged', 'unchanged']);
  });
});

import { MAGNETIC_DRILLS } from '../drills';
describe('magnetic drills (exercises A–E)', () => {
  const correct = (id: string) => MAGNETIC_DRILLS.find((d) => d.id === id)!.questions.map((q) => q.options.find((o) => o.correct)!.label);
  it('every question has exactly one correct option', () => {
    for (const d of MAGNETIC_DRILLS) for (const q of d.questions) expect([d.id, q.prompt, q.options.filter((o) => o.correct).length]).toEqual([d.id, q.prompt, 1]);
  });
  it('A · wire', () => expect(correct('m-wire')).toEqual(['Yes', 'Yes — same places, same current directions', 'Yes', 'B_x and B_z', 'B_x = B_z = 0 — only B_y remains possible', 'B_φ']));
  it('B · loop, reflection alone fails on the currents', () => expect(correct('m-loop-1')).toEqual(['Yes', 'No — same places, but every current is reversed', 'Yes', 'B_r and B_z', 'Cannot conclude — the current source changes']));
  it('B · loop, reverse + reflect gives B_φ = 0', () => expect(correct('m-loop-2')).toEqual(['Yes', 'Yes — same places, same current directions', 'Yes', 'B_φ', 'B_φ = 0 — B_r and B_z remain possible']));
  it('C · infinite vs finite solenoid', () => {
    expect(correct('m-sol-inf').slice(-1)).toEqual(['B_r = B_φ = 0 — only B_z remains possible']);
    expect(correct('m-sol-fin').slice(0, 2)).toEqual(['No', 'No — the currents are now in different places']);
    expect(correct('m-sol-fin').slice(-1)).toEqual(['Cannot conclude — the current source changes']);
    expect(correct('m-sol-fin-v').slice(-1)).toEqual(['B_φ = 0 — B_r and B_z remain possible']);
  });
  it('D · current sheet', () => expect(correct('m-sheet').slice(-1)).toEqual(['B_x = B_z = 0 — only B_y remains possible']));
  it('E · toroid', () => expect(correct('m-toroid').slice(0, 5)).toEqual(['Yes', 'Yes — same places, same current directions', 'Yes', 'B_r and B_z', 'B_r = B_z = 0 — only B_φ remains possible']));
});
