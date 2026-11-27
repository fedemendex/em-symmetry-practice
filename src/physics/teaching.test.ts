import { describe, expect, it } from 'vitest';
import { accumulate, analyzeReflection } from './analysis';
import { localBasis } from './bases';
import { PlaneSpec } from './reflection';
import { Source } from './sources';
import { basisRelation, deduce, plainAccumulated } from './teaching';
import { Vec3 } from './vec';

const sphere: Source = { kind: 'sphere', a: 1, L: 2 };
const P: Vec3 = [2, 0, 0];
const plane = (axis: 'x' | 'y' | 'z', d: number): PlaneSpec => ({ normal: { kind: 'axis', axis }, mode: 'manual', manualD: d });

describe('basis relation at P = (2,0,0)', () => {
  it('spherical basis lines up with Cartesian directions', () => {
    const rel = basisRelation(localBasis('spherical', P), P);
    expect(rel.rows.map((r) => [r.sub, r.expr])).toEqual([['r', 'e_x'], ['θ', '−e_z'], ['φ', 'e_y']]);
    expect(rel.coords).toBe('r = 2, θ = 90°, φ = 0°');
    expect(rel.sameDirectionNote).toContain('E_r = E_x');
    expect(rel.sameDirectionNote).toContain('E_θ = −E_z');
  });
});

describe('guided sphere walkthrough deductions', () => {
  const d = (axis: 'x' | 'y' | 'z', v: number) => deduce(analyzeReflection(sphere, P, plane(axis, v), 'cartesian'), sphere);
  it('x = 0: source unchanged, P moves', () => {
    const r = d('x', 0);
    expect(r.steps.map((s) => s.ok)).toEqual([true, false, null, false]);
    expect(r.steps[3].text).toMatch(/^Step 2 fails: P moves/);
  });
  it('y = 0: E_y(P) = 0', () => {
    const r = d('y', 0);
    expect(r.steps[3].text).toBe('Sphere unchanged. P unchanged. E_y reverses. Therefore E_y(P) = −E_y(P), so E_y(P) = 0.');
    expect(r.establishes).toContain('No electric-field component in the y-direction at P.');
  });
  it('z = 0: E_z = 0', () => expect(d('z', 0).establishes).toMatch(/^E_z = 0 at P/));
  it('x = 2: P fixed but source changes', () => {
    const r = d('x', 2);
    expect(r.steps.map((s) => s.ok)).toEqual([false, true, null, false]);
    expect(r.steps[3].text).toMatch(/^Step 1 fails/);
  });
  it('all together: only the x-direction, which is radial here', () => {
    const acc = accumulate(sphere, P, [plane('x', 0), plane('y', 0), plane('z', 0), plane('x', 2)], 'cartesian');
    const t = plainAccumulated(acc, localBasis('cartesian', P), P);
    expect(t.ruledOut).toBe('E_y = 0 and E_z = 0.');
    expect(t.remaining).toBe('Only the x-direction remains possible. This is the radial direction (along OP) here.');
  });
});

import { GUIDE } from '../guide';
describe('guided walkthrough', () => {
  it('every question has exactly one correct answer', () => {
    for (const p of GUIDE) for (const q of p.questions) expect([q.prompt, q.options.filter((o) => o.correct).length]).toEqual([q.prompt, 1]);
  });
  it('correct conclusions follow the four required cases', () => {
    const correct = GUIDE.slice(0, 4).map((p) => p.questions[3].options.find((o) => o.correct)!.label);
    expect(correct).toEqual([
      'Cannot conclude — P moves (P′ ≠ P)', 'Yes — E_y(P) = 0', 'Yes — E_z(P) = 0', 'Cannot conclude — the source changes',
    ]);
  });
});
