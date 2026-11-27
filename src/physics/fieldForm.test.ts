import { describe, expect, it } from 'vitest';
import { OperationSpec, accumulate } from './analysis';
import { BasisKind, localBasis } from './bases';
import {
  SYSTEM_COORDS, cartesianEquivalent, formulaText, generalForm, generalFormulaText, naturalSystem, specialForms,
} from './fieldForm';
import { MagneticSourceParams, Operation } from './magnetic';
import { AnyKind, AnySource, coordinateDependence, excludedReason } from './sources';
import { Vec3, dot } from './vec';
import { DRILLS } from '../drills';
import { GUIDE } from '../guide';

const SRC: Record<AnyKind, AnySource> = {
  sphere: { kind: 'sphere', a: 1, L: 2 },
  cylinder: { kind: 'cylinder', a: 1, L: 2 },
  sheet: { kind: 'sheet', a: 1, L: 2 },
  rod: { kind: 'rod', a: 1, L: 2 },
  disc: { kind: 'disc', a: 1, L: 2 },
  strip: { kind: 'strip', a: 1, L: 2 },
  wire: { kind: 'wire', a: 0.5, L: 2 } as MagneticSourceParams,
  currentSheet: { kind: 'currentSheet', a: 1, L: 2 } as MagneticSourceParams,
  loop: { kind: 'loop', a: 1, L: 2 } as MagneticSourceParams,
  solenoid: { kind: 'solenoid', a: 1, L: 2 } as MagneticSourceParams,
  finiteSolenoid: { kind: 'finiteSolenoid', a: 1, L: 2 } as MagneticSourceParams,
  toroid: { kind: 'toroid', a: 2, L: 2, b: 0.5 } as MagneticSourceParams,
};
const KINDS = Object.keys(SRC) as AnyKind[];
const squash = (s: string) => s.replace(/\s+/g, '');

/** The spec's expected general forms, verbatim (spaces ignored, phi → φ). */
const EXPECTED: Record<AnyKind, string> = {
  sphere: 'E = E_r(r)e_r',
  cylinder: 'E = E_r(r)e_r',
  sheet: 'E = E_z(z)e_z',
  rod: 'E = E_r(r,z)e_r + E_z(r,z)e_z',
  disc: 'E = E_r(r,z)e_r + E_z(r,z)e_z',
  strip: 'E = E_y(y,z)e_y + E_z(y,z)e_z',
  wire: 'B = B_phi(r)e_phi',
  currentSheet: 'B = B_y(z)e_y',
  loop: 'B = B_r(r,z)e_r + B_z(r,z)e_z',
  finiteSolenoid: 'B = B_r(r,z)e_r + B_z(r,z)e_z',
  solenoid: 'B = B_z(r)e_z',
  toroid: 'B = B_phi(r,z)e_phi',
};

describe('general symmetry-reduced forms', () => {
  it.each(KINDS)('%s matches the reference form', (k) => {
    expect(squash(generalFormulaText(generalForm(k)))).toBe(squash(EXPECTED[k].replace(/phi/g, 'φ')));
  });

  it('uses the natural coordinate system of each source', () => {
    expect(naturalSystem('sphere')).toBe('spherical');
    for (const k of ['cylinder', 'rod', 'disc', 'wire', 'loop', 'solenoid', 'finiteSolenoid', 'toroid'] as AnyKind[]) expect(naturalSystem(k)).toBe('cylindrical');
    for (const k of ['sheet', 'strip', 'currentSheet'] as AnyKind[]) expect(naturalSystem(k)).toBe('cartesian');
  });

  it.each(KINDS)('%s: remaining coordinates agree with the continuous-symmetry panel and the terms', (k) => {
    const f = generalForm(k);
    expect(f.remaining).toEqual(coordinateDependence(k).remaining.split(' and '));
    expect([...f.removed, ...f.remaining].sort()).toEqual([...SYSTEM_COORDS[f.system]].sort());
    for (const t of f.terms) expect(t.args).toEqual(f.remaining);
  });

  it.each(KINDS)('%s: every eliminated component is named, and explained separately from coordinate independence', (k) => {
    const f = generalForm(k);
    const elim = SYSTEM_COORDS[f.system].filter((c) => !f.terms.some((t) => t.sub === c));
    const claims = f.eliminated.map((e) => e.claim).join(' ');
    for (const c of elim) expect(claims).toContain(`${f.letter}_${c}`);
    for (const t of f.terms) expect(claims).not.toContain(`${f.letter}_${t.sub} `);
    expect(f.coordinateReasons.length).toBeGreaterThan(0);
    for (const r of f.removed) expect(f.coordinateReasons.map((c) => c.claim).join(' ')).toContain(r);
  });

  it('toroid: symmetry keeps z-dependence; the 1/r law is flagged as Ampère, not symmetry', () => {
    const f = generalForm('toroid');
    expect(f.remaining).toContain('z');
    expect(f.caveats.join(' ')).toMatch(/Ampère/);
    expect(f.caveats.join(' ')).toMatch(/μ₀NI\/\(2πr\)/);
  });

  it('loop and finite solenoid explain B_φ = 0 with current reversal', () => {
    for (const k of ['loop', 'finiteSolenoid', 'solenoid'] as AnyKind[]) {
      const why = generalForm(k).eliminated.find((e) => e.claim === 'B_φ = 0')!.why;
      expect(why).toMatch(/Reversing every current/);
    }
  });
});

// ---------------------------------------------------------------------------
// Cross-check against the reflection engine (verification only — the templates do not use it)
// ---------------------------------------------------------------------------

const axisP = (axis: 'x' | 'y' | 'z', d: number, op: Operation): OperationSpec => ({ normal: { kind: 'axis', axis }, mode: 'manual', manualD: d, op });
function allCandidateOps(P: Vec3, magnetic: boolean): OperationSpec[] {
  const ops: Operation[] = magnetic ? ['reflect', 'reverseReflect'] : ['reflect'];
  const out: OperationSpec[] = [];
  for (const op of ops) {
    (['x', 'y', 'z'] as const).forEach((a, i) => out.push(axisP(a, 0, op), axisP(a, P[i], op)));
    out.push({ normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0, op });
    out.push({ normal: { kind: 'OP', which: 1 }, mode: 'origin', manualD: 0, op });
    out.push({ normal: { kind: 'OP', which: 2 }, mode: 'origin', manualD: 0, op });
  }
  return out;
}

/** Engine result: the span of directions the valid operations leave open must be exactly the remaining terms' basis vectors. */
function engineAgrees(src: AnySource, P: Vec3, terms: string[], basisKind: BasisKind) {
  const acc = accumulate(src, P, allCandidateOps(P, 'wire currentSheet loop solenoid finiteSolenoid toroid'.includes(src.kind)), basisKind);
  expect(acc.result.rank).toBe(3 - terms.length);
  const basis = localBasis(basisKind, P);
  for (const sub of terms) {
    const e = basis.vectors.find((b) => b.sub === sub)!.v;
    for (const c of acc.result.constrained) expect(Math.abs(dot(e, c))).toBeLessThan(1e-9);
  }
}

describe('templates agree with the reflection engine', () => {
  const P: Vec3 = [0.7, 1.3, 0.9];
  it.each(KINDS)('%s at a generic P', (k) => {
    const f = generalForm(k);
    expect(excludedReason(SRC[k], P)).toBeNull();
    engineAgrees(SRC[k], P, f.terms.map((t) => t.sub), f.system);
  });

  it.each([
    ['rod', [1.5, 0, 0], 'cylindrical'],
    ['disc', [2, 1, 0], 'cylindrical'],
    ['loop', [2, 0, 0], 'cylindrical'],
    ['loop', [0.4, 0.3, 0], 'cylindrical'],
    ['finiteSolenoid', [2, 1, 0], 'cylindrical'],
    ['strip', [3, 0, 2], 'cartesian'],
    ['strip', [3, 2, 0], 'cartesian'],
    ['rod', [0, 0, 3], 'cartesian'],
    ['disc', [0, 0, 2], 'cartesian'],
    ['loop', [0, 0, 1.5], 'cartesian'],
    ['finiteSolenoid', [0, 0, 1], 'cartesian'],
    ['sphere', [0, 0, 0], 'cartesian'],
    ['cylinder', [0, 0, 1], 'cartesian'],
    ['wire', [0, 0, 1], 'cartesian'],
    ['toroid', [0, 0, 0.7], 'cartesian'],
  ] as [AnyKind, Vec3, BasisKind][])('%s special location %j', (k, P, b) => {
    const sp = specialForms(SRC[k], P);
    expect(sp.length).toBeGreaterThan(0);
    // the strongest special result is what the engine must reproduce
    const terms = sp.some((s) => s.zero) ? [] : sp.reduce((best, s) => (s.terms.length < best.length ? s.terms : best), sp[0].terms);
    engineAgrees(SRC[k], P, terms.map((t) => t.sub), b);
  });
});

describe('special locations', () => {
  it('rod midplane: E(r, φ, 0) = E_r(r, 0) e_r, and the general form keeps E_z(r, z)', () => {
    const sp = specialForms(SRC.rod, [1.5, 0, 0]);
    expect(sp.map((s) => s.id)).toEqual(['midplane']);
    expect(squash(formulaText('E', sp[0].terms, sp[0].lhsArgs))).toBe(squash('E(r, φ, 0) = E_r(r, 0) e_r'));
    expect(sp[0].explanation).toBe('Reflection in z = 0 eliminates E_z at points in this plane. It does not remove the general dependence on z.');
    expect(generalFormulaText(generalForm('rod'))).toContain('E_z(r, z) e_z');
  });

  it('never applies a plane result off that plane', () => {
    expect(specialForms(SRC.rod, [1.5, 0, 0.5])).toEqual([]);
    expect(specialForms(SRC.loop, [2, 0, 1])).toEqual([]);
    expect(specialForms(SRC.strip, [2, 3, 4])).toEqual([]);
    expect(specialForms(SRC.sphere, [1, 2, 2])).toEqual([]);
    expect(specialForms(SRC.toroid, [2, 0, 0.3])).toEqual([]);
  });

  it('loop midplane and axis', () => {
    const mid = specialForms(SRC.loop, [2, 0, 0]);
    expect(squash(formulaText('B', mid[0].terms, mid[0].lhsArgs))).toBe(squash('B(r, φ, 0) = B_z(r, 0) e_z'));
    const ax = specialForms(SRC.loop, [0, 0, 1.5]);
    expect(ax.map((s) => s.id)).toEqual(['axis']);
    expect(squash(formulaText('B', ax[0].terms, ax[0].lhsArgs))).toBe(squash('B(r = 0, z) = B_z(0, z) e_z'));
    expect(ax[0].argument).toMatch(/current reversal/);
  });

  it('zero results at the sphere centre and on the wire / toroid / cylinder axis', () => {
    for (const [k, P] of [['sphere', [0, 0, 0]], ['wire', [0, 0, 1]], ['toroid', [0, 0, 0.7]], ['cylinder', [0, 0, -1]]] as [AnyKind, Vec3][]) {
      const sp = specialForms(SRC[k], P);
      expect(sp[0].zero).toBe(true);
      expect(formulaText(generalForm(k).letter, sp[0].terms, sp[0].lhsArgs, true)).toMatch(/= 0$/);
    }
  });

  it('strip: central plane y = 0 and the plane z = 0 beside the strip', () => {
    expect(squash(formulaText('E', specialForms(SRC.strip, [3, 0, 2])[0].terms))).toBe(squash('E = E_z(0, z) e_z'));
    expect(squash(formulaText('E', specialForms(SRC.strip, [3, 2, 0])[0].terms))).toBe(squash('E = E_y(y, 0) e_y'));
  });

  it('points on the ideal source get no form', () => {
    for (const [k, P] of [['sheet', [1, 1, 0]], ['rod', [0, 0, 1]], ['disc', [0.5, 0, 0]], ['loop', [1, 0, 0]], ['currentSheet', [0, 2, 0]]] as [AnyKind, Vec3][]) {
      const sp = specialForms(SRC[k], P);
      expect(sp).toHaveLength(1);
      expect(sp[0].undefinedHere).toBe(true);
      expect(sp[0].terms).toEqual([]);
    }
  });
});

describe('Cartesian equivalent', () => {
  it('sphere acquires direction factors x/r, y/r, z/r', () => {
    const c = cartesianEquivalent(generalForm('sphere'))!;
    expect(c.lines).toEqual(['E_x = E_r(r) · x/r', 'E_y = E_r(r) · y/r', 'E_z = E_r(r) · z/r']);
    expect(c.where).toMatch(/x² \+ y² \+ z²/);
  });
  it('wire: B_x = −B_φ(r)·y/r, B_y = B_φ(r)·x/r', () => {
    expect(cartesianEquivalent(generalForm('wire'))!.lines).toEqual(['B_x = −B_φ(r) · y/r', 'B_y = B_φ(r) · x/r', 'B_z = 0']);
  });
  it('Cartesian-natural sources need no conversion', () => {
    expect(cartesianEquivalent(generalForm('strip'))).toBeNull();
  });
});

describe('guided examples and drills use the templates', () => {
  it('the walkthrough’s final page asks for the sphere’s reference form', () => {
    const last = GUIDE[GUIDE.length - 1];
    const q = last.questions.find((x) => /field form/.test(x.prompt))!;
    expect(q.options.find((o) => o.correct)!.label).toBe(generalFormulaText(generalForm('sphere')));
  });
  it('form drills: correct answers are the template formulas', () => {
    const correct = (id: string) => DRILLS.find((d) => d.id === id)!.questions.map((q) => q.options.find((o) => o.correct)!.label);
    expect(correct('rod-form')[0]).toBe(generalFormulaText(generalForm('rod')));
    expect(correct('rod-form')[1]).toBe(formulaText('E', [{ sub: 'r', args: ['r', '0'] }], ['r', 'φ', '0']));
    expect(correct('m-loop-form')[0]).toBe(generalFormulaText(generalForm('loop')));
    expect(correct('m-toroid-form')[0]).toBe(generalFormulaText(generalForm('toroid')));
  });
});
