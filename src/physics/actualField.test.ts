import { describe, expect, it } from 'vitest';
import {
  ActualField, actualField, discFieldNumerical, finiteSolenoidNumerical, loopFieldNumerical, refined, ringChargeField,
} from './actualField';
import { OperationSpec, accumulate, analyzeReflection } from './analysis';
import { BasisKind } from './bases';
import { basisAt, decompose, recompose } from './fieldComponents';
import { compare, fmtComponent } from './fieldCompare';
import { MagneticKind, MagneticSourceParams, currentAt } from './magnetic';
import { adaptiveGK, newBudget, periodicTrapezoid } from './quadrature';
import { AnySource, Source, SourceKind } from './sources';
import { Vec3, cross, dot, norm, normalize, scale, sub } from './vec';

const TOL = { relTol: 1e-10, absTol: 0 };
const el = (kind: SourceKind, a = 1, L = 2): Source => ({ kind, a, L });
const mg = (kind: MagneticKind, a = 1, L = 2, b = 0.5): MagneticSourceParams => ({ kind, a, L, b });
const vec = (f: ActualField): Vec3 => {
  expect(f.status).toBe('ok');
  return f.vector!;
};
const dir = (f: ActualField) => normalize(vec(f));
const close = (a: Vec3, b: Vec3, tol = 1e-9) => expect(norm(sub(a, b))).toBeLessThan(tol);
const relClose = (a: Vec3, b: Vec3, rel: number) => expect(norm(sub(a, b)) / norm(b)).toBeLessThan(rel);

/** Complete elliptic integrals K(m), E(m) (parameter m = k²) by the AGM — test reference only. */
function ellipticKE(m: number): { K: number; E: number } {
  let a = 1;
  let b = Math.sqrt(1 - m);
  let c = Math.sqrt(m);
  let sum = c * c / 2;
  let pow = 0.5;
  while (Math.abs(c) > 1e-16) {
    const an = (a + b) / 2;
    c = (a - b) / 2;
    b = Math.sqrt(a * b);
    a = an;
    pow *= 2;
    sum += pow * c * c;
  }
  const K = Math.PI / (2 * a);
  return { K, E: K * (1 - sum) };
}

describe('quadrature', () => {
  it('Gauss–Kronrod integrates smooth functions to high accuracy', () => {
    const r = adaptiveGK((x) => ({ v: [Math.sin(x), x ** 20, Math.exp(x)], err: 0, abs: 1, ok: true }), 0, Math.PI, TOL, newBudget());
    expect(r.converged).toBe(true);
    close(r.value, [2, Math.PI ** 21 / 21, Math.exp(Math.PI) - 1], 1e-6 * Math.PI ** 21 / 21);
    expect(Math.abs(r.value[0] - 2)).toBeLessThan(1e-12);
  });
  it('periodic trapezoid converges exponentially (∫ e^{cos t} dt = 2π I₀(1))', () => {
    const r = periodicTrapezoid((t) => [Math.exp(Math.cos(t)), 0, 0], TOL, newBudget());
    expect(r.converged).toBe(true);
    expect(Math.abs(r.value[0] - 2 * Math.PI * 1.2660658777520084)).toBeLessThan(1e-12);
  });
  it('reports non-convergence when the budget is exhausted', () => {
    const r = periodicTrapezoid((t) => [1 / (1.0000001 - Math.cos(t)), 0, 0], TOL, newBudget(1000));
    expect(r.converged).toBe(false);
  });
});

describe('analytic directions and signs (electric, positive charge)', () => {
  it('sphere: radial outward; E ∝ r inside, ∝ 1/r² outside, continuous at r = a', () => {
    close(dir(actualField(el('sphere'), [2, 0, 0])), [1, 0, 0]);
    close(dir(actualField(el('sphere'), [0, -0.3, 0.4])), normalize([0, -0.3, 0.4]));
    expect(norm(vec(actualField(el('sphere'), [0.5, 0, 0])))).toBeCloseTo(2 * norm(vec(actualField(el('sphere'), [0.25, 0, 0]))), 12);
    expect(norm(vec(actualField(el('sphere'), [3, 0, 0])))).toBeCloseTo(norm(vec(actualField(el('sphere'), [1.5, 0, 0]))) / 4, 12);
    expect(norm(vec(actualField(el('sphere'), [1 - 1e-9, 0, 0])))).toBeCloseTo(norm(vec(actualField(el('sphere'), [1 + 1e-9, 0, 0]))), 6);
  });
  it('cylinder: perpendicular to the axis, outward', () => {
    close(dir(actualField(el('cylinder'), [0, 2, 5])), [0, 1, 0]);
    close(dir(actualField(el('cylinder'), [0.3, 0.4, -1])), [0.6, 0.8, 0]);
  });
  it('sheet: +z above, −z below', () => {
    close(dir(actualField(el('sheet'), [3, -1, 0.2])), [0, 0, 1]);
    close(dir(actualField(el('sheet'), [3, -1, -0.2])), [0, 0, -1]);
  });
  it('finite rod: matches direct numerical Coulomb integration', () => {
    for (const P of [[1, 0.5, 1.2], [0.2, 0, 3], [0, 0, 2.5], [1.5, 0, 0], [0.7, -0.4, -2.6]] as Vec3[]) {
      const num = refined((t, b) => adaptiveGK((zp) => {
        const d = sub(P, [0, 0, zp]);
        return { v: scale(d, 1 / norm(d) ** 3), err: 0, abs: 1 / norm(d) ** 2, ok: true };
      }, -2, 2, t, b, [P[2]]));
      relClose(vec(actualField(el('rod', 1, 2), P)), num.value, 1e-8);
    }
  });
  it('infinite strip: matches numerical integration of infinite line charges', () => {
    for (const P of [[0, 0.4, 0.7], [5, 1.8, -0.3], [0, -2.2, 0], [1, 0, 1]] as Vec3[]) {
      const num = refined((t, b) => adaptiveGK((yp) => {
        const d: Vec3 = [0, P[1] - yp, P[2]];
        const d2 = dot(d, d);
        return { v: scale(d, 2 / d2), err: 0, abs: 2 / Math.sqrt(d2), ok: true }; // infinite line, λ = σ dy′: E = 2λ/d
      }, -1, 1, t, b, [P[1]]));
      relClose(vec(actualField(el('strip', 1), P)), num.value, 1e-8);
    }
    close(dir(actualField(el('strip'), [0, 0, 1])), [0, 0, 1]);
  });
});

describe('analytic directions and signs (magnetic, displayed current)', () => {
  it('wire (+z current): B = +e_φ inside and outside; linear inside', () => {
    close(dir(actualField(mg('wire'), [2, 0, 0])), [0, 1, 0]);
    close(dir(actualField(mg('wire'), [0, 0.5, 3])), [-1, 0, 0]);
    expect(norm(vec(actualField(mg('wire'), [0.5, 0, 0])))).toBeCloseTo(norm(vec(actualField(mg('wire'), [0.25, 0, 0]))) * 2, 12);
  });
  it('current sheet (+x current): B = −e_y above, +e_y below', () => {
    close(dir(actualField(mg('currentSheet'), [1, 2, 0.5])), [0, -1, 0]);
    close(dir(actualField(mg('currentSheet'), [1, 2, -0.5])), [0, 1, 0]);
  });
  it('loop and solenoids (current along +e_φ): B along +z on the axis and inside', () => {
    close(dir(actualField(mg('loop'), [0, 0, 1.3])), [0, 0, 1]);
    close(dir(actualField(mg('solenoid'), [0.4, -0.2, 7])), [0, 0, 1]);
    close(dir(actualField(mg('finiteSolenoid'), [0, 0, 3])), [0, 0, 1]);
  });
  it('toroid: B = −e_φ inside the tube (inner windings carry the current downwards)', () => {
    close(dir(actualField(mg('toroid', 2, 2, 0.6), [2, 0, 0])), [0, -1, 0]);
  });
});

describe('sign reversal', () => {
  const Ps: Vec3[] = [[1.5, 0.6, 1.5], [0.3, -0.2, 0.4], [-2, 1, -0.7]];
  it('E reverses when the charge sign reverses', () => {
    for (const k of ['sphere', 'cylinder', 'sheet', 'rod', 'disc', 'strip'] as SourceKind[])
      for (const P of Ps) close(vec(actualField(el(k), P, { sign: -1 })), scale(vec(actualField(el(k), P)), -1), 1e-12);
  });
  it('B reverses when all currents reverse', () => {
    for (const k of ['wire', 'currentSheet', 'loop', 'solenoid', 'finiteSolenoid', 'toroid'] as MagneticKind[])
      for (const P of [...Ps, [2, 0, 0.1] as Vec3]) {
        const s = mg(k, k === 'toroid' ? 2 : 1, 2, 0.6);
        const f = actualField(s, P);
        const g = actualField(s, P, { sign: -1 });
        expect(g.status).toBe(f.status);
        if (f.status === 'ok') close(g.vector!, scale(f.vector!, -1), 1e-12);
      }
  });
});

describe('zero fields and undefined points', () => {
  it('zero fields are reported as zero, with no division by zero', () => {
    const zeros: [AnySource, Vec3][] = [
      [el('sphere'), [0, 0, 0]],
      [el('cylinder'), [0, 0, 2]],
      [mg('wire'), [0, 0, -1]],
      [mg('solenoid'), [2, 1, 0]],
      [mg('toroid', 2, 2, 0.6), [0, 0, 0]], // central hole
      [mg('toroid', 2, 2, 0.6), [2, 0, 1]], // above the tube
    ];
    for (const [s, P] of zeros) {
      const f = actualField(s, P);
      expect(f.status).toBe('zero');
      expect(f.vector).toEqual([0, 0, 0]);
      expect(f.reason.length).toBeGreaterThan(10);
      const c = compare(f, accumulate(s, P, [], 'cylindrical'), P, 'cylindrical');
      expect(c.decomposition).toBeNull();
      expect(c.actual).toMatch(/= 0 at this P\. A zero vector has no direction/);
      expect(c.actual).not.toMatch(/NaN|Infinity/);
    }
  });
  it('decompose refuses a zero vector instead of dividing by zero', () => {
    expect(() => decompose([0, 0, 0], [1, 0, 0], 'cartesian')).toThrow();
  });
  it('points on ideal lines and sheets give no field and no direction', () => {
    const on: [AnySource, Vec3][] = [
      [el('rod'), [0, 0, 1]], [el('sheet'), [2, 2, 0]], [el('disc'), [0.5, 0, 0]], [el('strip'), [3, 0.9, 0]],
      [mg('currentSheet'), [0, 0, 0]], [mg('loop'), [0, 1, 0]], [mg('solenoid'), [1, 0, 4]], [mg('finiteSolenoid'), [0, 1, -2]],
      [mg('toroid', 2, 2, 0.6), [2.6, 0, 0]],
    ];
    for (const [s, P] of on) {
      const f = actualField(s, P);
      expect(f.status).toBe('undefined');
      expect(f.vector).toBeNull();
    }
  });
  it('volume distributions have a field at interior points (not excluded)', () => {
    expect(actualField(el('sphere'), [0.3, 0, 0.2]).status).toBe('ok');
    expect(actualField(el('cylinder'), [0.3, 0.1, 9]).status).toBe('ok');
    expect(actualField(mg('wire'), [0.3, 0.1, 9]).status).toBe('ok');
  });
  it('a point extremely close to a sheet source is reported unresolved, not given a direction', () => {
    const f = actualField(el('disc', 1), [0.5, 0.1, 2e-6]);
    expect(f.status).toBe('unresolved');
    expect(f.vector).toBeNull();
  });
  it('points just off the disc plane beyond its rim are fine (E_z = 0 in that plane)', () => {
    const f = actualField(el('disc', 1), [1.5, 0, 0]);
    close(dir(f), [1, 0, 0], 1e-9);
  });
});

describe('Cartesian ↔ local-basis conversion', () => {
  it('cylindrical and spherical components of known vectors', () => {
    const P: Vec3 = [1, 1, 0];
    const d = decompose([1, 1, 0], P, 'cylindrical');
    expect(d.components.map((c) => c.sub)).toEqual(['r', 'φ', 'z']);
    expect(d.components[0].value).toBeCloseTo(1, 12);
    expect(d.components[1].value).toBe(0);
    const s = decompose([-1, 1, 0], [1, 1, 1], 'spherical'); // purely azimuthal
    expect(s.components[2].value).toBeCloseTo(1, 12);
    expect(s.components[0].value).toBe(0);
    expect(s.components[1].value).toBe(0);
    // e_θ points towards −z at the equator
    expect(decompose([0, 0, -1], [2, 0, 0], 'spherical').components[1].value).toBeCloseTo(1, 12);
  });
  it('round trip: components rebuild the unit vector wherever the basis is defined', () => {
    const F: Vec3 = [0.3, -1.2, 0.7];
    for (const k of ['cartesian', 'cylindrical', 'spherical'] as BasisKind[])
      for (const P of [[1.5, 0.6, 1.5], [-0.4, 2, -1], [0.1, -0.1, 3]] as Vec3[]) {
        const d = decompose(F, P, k);
        close(recompose(d.components), normalize(F), 1e-12);
        const sumSq = d.components.reduce((s, c) => s + c.value! ** 2, 0);
        expect(sumSq).toBeCloseTo(1, 12);
      }
  });
  it('local bases are orthonormal and right-handed', () => {
    for (const k of ['cylindrical', 'spherical'] as BasisKind[]) {
      const [a, b, c] = basisAt(k, [0.7, -1.1, 0.4]).map((x) => x.e!);
      expect(dot(a, b)).toBeCloseTo(0, 12);
      close(cross(a, b), c, 1e-12);
    }
  });
  it('coordinate singularities: undefined directions are labelled, Cartesian stays available', () => {
    const d = decompose([0, 0, 2], [0, 0, 1], 'cylindrical');
    expect(d.components[0].e).toBeNull();
    expect(d.components[1].e).toBeNull();
    expect(d.components[0].undefinedReason).toMatch(/z-axis/);
    expect(d.components[2].value).toBeCloseTo(1, 12);
    expect(d.cartesian.map((c) => c.value)).toEqual([0, 0, 1]);
    expect(d.note).toMatch(/e_r and e_φ are undefined/);
    const o = decompose([1, 0, 0], [0, 0, 0], 'spherical');
    expect(o.components.every((c) => c.e === null)).toBe(true);
    const ax = decompose([0, 0, -1], [0, 0, -2], 'spherical');
    expect(ax.components[0].value).toBeCloseTo(1, 12); // e_r = −e_z below O
    expect(ax.components[1].e).toBeNull();
  });
  it('display format distinguishes signs and never prints −0', () => {
    expect(fmtComponent(-0.8321)).toBe('−0.832');
    expect(fmtComponent(0.5)).toBe('0.5');
    expect(fmtComponent(0)).toBe('0');
    expect(fmtComponent(2e-4)).toBe('2.0e-4');
  });
});

describe('finite rod: midplane cancellation', () => {
  const rod = el('rod', 1, 2);
  it('on the midplane the axial component vanishes; off it, it does not', () => {
    const mid = decompose(vec(actualField(rod, [1.5, 0.6, 0])), [1.5, 0.6, 0], 'cylindrical');
    expect(mid.components[2].zero).toBe(true);
    expect(mid.components[0].value).toBeCloseTo(1, 12);
    const off = decompose(vec(actualField(rod, [1.5, 0.6, 1.5])), [1.5, 0.6, 1.5], 'cylindrical');
    expect(off.components[0].value!).toBeGreaterThan(0.1);
    expect(off.components[2].value!).toBeGreaterThan(0.1);
    expect(off.components[1].zero).toBe(true);
  });
  it('teaching text: symmetry gives E_φ = 0; the actual field has radial and axial parts', () => {
    const P: Vec3 = [1.5, 0.6, 1.5];
    const spec: OperationSpec = { normal: { kind: 'zAxisAndP' }, mode: 'origin', manualD: 0 };
    const acc = accumulate(rod, P, [spec], 'cylindrical');
    const c = compare(actualField(rod, P), acc, P, 'cylindrical');
    expect(c.symmetry).toMatch(/E_φ = 0/);
    expect(c.actual).toMatch(/E has E_r and E_z components \(radial and axial\)/);
    expect(c.actual).toMatch(/E_φ = 0 at this P/);
    expect(c.consistent).toBe(true);
    const Pm: Vec3 = [1.5, 0.6, 0];
    const cm = compare(actualField(rod, Pm), accumulate(rod, Pm, [spec], 'cylindrical'), Pm, 'cylindrical');
    expect(cm.actual).toMatch(/E points along \+e_r/);
    expect(cm.notes.join(' ')).toMatch(/E_z is not ruled out by the counted symmetries, yet it is 0/);
  });
});

describe('numerical integration agrees with analytic special cases', () => {
  const budget = () => newBudget(1e7);
  it('disc axis: E_z = 2πσ (1 − z/√(z² + a²))', () => {
    for (const z of [0.05, 0.4, 1.7, 6]) {
      const r = refined((t, b) => discFieldNumerical(1.3, [0, 0, z], t, b));
      expect(r.converged).toBe(true);
      relClose(r.value, [0, 0, 2 * Math.PI * (1 - z / Math.hypot(z, 1.3))], 1e-8);
    }
  });
  it('disc far away looks like a point charge Q = πa²σ', () => {
    const P: Vec3 = [30, 20, 40];
    const r = discFieldNumerical(1, P, TOL, budget());
    relClose(r.value, scale(P, Math.PI / norm(P) ** 3), 2e-3);
  });
  it('loop axis: B_z = 2π I a² / (a² + z²)^{3/2}', () => {
    for (const z of [0, 0.5, -2.5]) {
      const r = refined((t, b) => loopFieldNumerical(1.2, [0, 0, z], t, b));
      relClose(r.value, [0, 0, (2 * Math.PI * 1.44) / (1.44 + z * z) ** 1.5], 1e-10);
    }
  });
  it('loop off the axis: agrees with the elliptic-integral closed form', () => {
    const a = 1;
    for (const [rho, z] of [[0.5, 0.3], [1.4, -0.2], [3, 2], [0.95, 0.05]]) {
      const A = (a + rho) ** 2 + z * z;
      const Bq = (a - rho) ** 2 + z * z;
      const { K, E } = ellipticKE((4 * a * rho) / A);
      const Brho = (2 * z) / (rho * Math.sqrt(A)) * (-K + ((a * a + rho * rho + z * z) / Bq) * E);
      const Bz = (2 / Math.sqrt(A)) * (K + ((a * a - rho * rho - z * z) / Bq) * E);
      const r = refined((t, b) => loopFieldNumerical(a, [rho, 0, z], t, b));
      expect(r.converged).toBe(true);
      relClose(r.value, [Brho, 0, Bz], 1e-8);
    }
  });
  it('finite solenoid axis: B_z = 2πK[(z+L)/√(a²+(z+L)²) − (z−L)/√(a²+(z−L)²)]', () => {
    for (const z of [0, 1.1, 3.5]) {
      const r = refined((t, b) => finiteSolenoidNumerical(1, 2, [0, 0, z], t, b));
      relClose(r.value, [0, 0, 2 * Math.PI * ((z + 2) / Math.hypot(1, z + 2) - (z - 2) / Math.hypot(1, z - 2))], 1e-8);
    }
  });
  it('a long finite solenoid approaches the infinite one: 4πK inside, ≈ 0 outside', () => {
    const inside = refined((t, b) => finiteSolenoidNumerical(1, 60, [0.6, 0.2, 0.3], t, b));
    relClose(inside.value, vec(actualField(mg('solenoid'), [0.6, 0.2, 0.3])), 1e-3);
    const outside = refined((t, b) => finiteSolenoidNumerical(1, 60, [2, 0, 0], t, b));
    expect(norm(outside.value) / (4 * Math.PI)).toBeLessThan(1e-3);
  });
  it('ideal toroid: numerical Biot–Savart over the winding surface matches the closed form', () => {
    const s = mg('toroid', 2, 2, 0.6);
    const b = 0.6;
    const biotSavart = (P: Vec3): Vec3 =>
      periodicTrapezoid((phi) => periodicTrapezoid((alpha) => {
        const rho = 2 + b * Math.cos(alpha);
        const X: Vec3 = [rho * Math.cos(phi), rho * Math.sin(phi), b * Math.sin(alpha)];
        const t = currentAt(s, X, 1e-9)!;
        const d = sub(P, X);
        // K = N I / (2π ρ), dA = b dα · ρ dφ, N I = 1  →  (b / 2π) t × d / |d|³ dα dφ
        return scale(cross(t, d), b / (2 * Math.PI) / norm(d) ** 3);
      }, TOL, newBudget(1e7), 256).value, TOL, newBudget(1e7), 256).value;
    relClose(biotSavart([2.2, 0.3, 0.1]), vec(actualField(s, [2.2, 0.3, 0.1])), 1e-6);
    expect(norm(biotSavart([0.5, 0.4, 0]))).toBeLessThan(1e-8); // central hole
    expect(norm(biotSavart([4, 0, 1]))).toBeLessThan(1e-8); // outside
  });
  it('ring of charge reduces to the on-axis closed form', () => {
    const r = ringChargeField(2, 0.5, [0, 0, 1.5], TOL, newBudget());
    close(r.value, [0, 0, (2 * Math.PI * 2 * 1) / (4 + 1) ** 1.5], 1e-12);
  });
});

describe('reference fields satisfy every valid symmetry constraint', () => {
  const Ps: Vec3[] = [[1.5, 0.6, 1.5], [0.7, 0, 0], [0, 0, 2.5], [-1.2, 0.8, -0.4], [0.4, 0.3, 0], [2.4, 0, 0.6]];
  const specs: OperationSpec[] = [
    ...(['x', 'y', 'z'] as const).flatMap((axis) => [
      { normal: { kind: 'axis', axis }, mode: 'throughP', manualD: 0 } as OperationSpec,
      { normal: { kind: 'axis', axis }, mode: 'origin', manualD: 0 } as OperationSpec,
    ]),
    { normal: { kind: 'zAxisAndP' }, mode: 'origin', manualD: 0 },
    { normal: { kind: 'angles', thetaDeg: 90, phiDeg: 45 }, mode: 'throughP', manualD: 0 },
    { normal: { kind: 'OP', which: 1 }, mode: 'origin', manualD: 0 },
    { normal: { kind: 'OP', which: 2 }, mode: 'origin', manualD: 0 },
  ];
  const sources: AnySource[] = [
    ...(['sphere', 'cylinder', 'sheet', 'rod', 'disc', 'strip'] as SourceKind[]).map((k) => el(k, 1, 2)),
    ...(['wire', 'currentSheet', 'loop', 'solenoid', 'finiteSolenoid'] as MagneticKind[]).map((k) => mg(k)),
    mg('toroid', 2, 2, 0.6),
  ];
  it('row · F̂ ≈ 0 for every valid operation, and the combined constraints hold too', () => {
    let checked = 0;
    for (const s of sources)
      for (const P of Ps) {
        const f = actualField(s, P);
        if (f.status !== 'ok') continue;
        const u = normalize(f.vector!);
        const tol = Math.max(1e-9, 10 * f.err / norm(f.vector!));
        const all: OperationSpec[] = [];
        for (const sp of specs)
          for (const op of ['reflect', 'reverseReflect'] as const) {
            const spec = { ...sp, op };
            const a = analyzeReflection(s, P, spec, 'cartesian');
            if (!a.valid) continue;
            all.push(spec);
            for (const row of a.constraintRows) {
              expect(Math.abs(dot(u, row)), `${s.kind} P=${P} ${a.plane.equation} ${op}`).toBeLessThan(tol);
              checked++;
            }
          }
        expect(compare(f, accumulate(s, P, all, 'cartesian'), P, 'cartesian').consistent).toBe(true);
      }
    expect(checked).toBeGreaterThan(60);
  });
});

describe('cache', () => {
  it('returns the same result object for the same source and P', () => {
    const s = el('disc', 1.1);
    expect(actualField(s, [0.4, 0.2, 0.3])).toBe(actualField({ ...s }, [0.4, 0.2, 0.3]));
  });
});
