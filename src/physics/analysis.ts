import { BasisKind, BasisVector, LocalBasis, localBasis } from './bases';
import { AllowedDirections, allowedDirections, orthonormalSpan } from './constraints';
import {
  CurrentState, Field, Mat3, Operation, IDENTITY, currentSign, fieldMatrix, magneticInvariance, mulMV, subM,
} from './magnetic';
import {
  PlaneSpec, ResolvedPlane, alignedAxis, fixesPoint, reflectPoint, resolvePlane, signedDistance,
} from './reflection';
import { AnySource, InvarianceResult, excludedReason, isMagneticSource, sourceInvariance } from './sources';
import { EPS, Vec3, dot, fmt, fmtVec, norm, scale, vecNear } from './vec';

/** A plane plus the operation applied with it (magnetic mode only; electric is always 'reflect'). */
export type OperationSpec = PlaneSpec & { op?: Operation };

export const MSG_RELATES =
  'This relates the fields at P and P′. It does not force this component to vanish at P.';
export const MSG_DIFFERENT_SOURCE =
  'The reflected charges form a different source. We cannot require the field at P to stay unchanged.';
export const MSG_ELIMINATES =
  'Same source + same point means the same field. Any component reversed by the reflection must therefore vanish.';
export const MSG_NEITHER =
  'The reflected charges form a different source AND P moves, so this reflection tells us nothing about the field at P.';

export const MSG_B_RELATES =
  'This operation relates fields at different points. It does not force a component to vanish at the original P.';
export const MSG_B_DIFFERENT_SOURCE =
  'The transformed currents form a different source. We cannot require the field at P to stay unchanged.';
export const MSG_B_ELIMINATES =
  'Same current distribution + same point means the same field: B(P) = M B(P). Any component this operation reverses must therefore vanish.';
export const MSG_B_NEITHER =
  'The transformed currents form a different source AND P moves, so this operation tells us nothing about the field at P.';

export type ComponentStatus = 'reverses' | 'unchanged' | 'mixes';

export interface ComponentAnalysis {
  basis: BasisVector;
  /** e·n */
  along: number;
  status: ComponentStatus;
  /** M e: the transformed direction, in world (Cartesian) coordinates */
  reflected: Vec3;
}

/** Source check result; magnetic sources also report geometry and current directions separately. */
export type SourceCheck = InvarianceResult & {
  geometry?: { ok: boolean; reason: string };
  currents?: { state: CurrentState; reason: string };
};

export type ConclusionKind = 'eliminates' | 'relates' | 'differentSource' | 'neither' | 'excluded';

export interface ReflectionAnalysis {
  field: Field;
  op: Operation;
  /** 'E' or 'B' */
  letter: 'E' | 'B';
  /** field transformation F′(P′) = M F(P), in Cartesian world coordinates */
  M: Mat3;
  /** σ in J′(x′) = σ R J(x) (+1 reflect, −1 reverse currents first); 1 for electric */
  currentSign: 1 | -1;
  plane: ResolvedPlane;
  P: Vec3;
  Pprime: Vec3;
  excluded: string | null;
  source: SourceCheck;
  pFixed: boolean;
  /** n·P − d */
  offset: number;
  valid: boolean;
  basis: LocalBasis;
  components: ComponentAnalysis[];
  conclusion: ConclusionKind;
  message: string;
  /** The constraint (I − M)F = 0 written in the chosen basis, e.g. "E_x = 0" or "B_x = B_z = 0" (only meaningful if valid). */
  constraint: string;
  /** Orthonormal rows spanning the row space of I − M: the directions this operation can rule out. */
  constraintRows: Vec3[];
  /** The same rows with labels, for drawing "ruled out" markers. */
  ruledOut: { v: Vec3; label: string }[];
}

/** Status of a basis direction e under the field matrix M. */
export function statusUnder(M: Mat3, e: Vec3): ComponentStatus {
  const m = mulMV(M, e);
  if (vecNear(m, e, EPS)) return 'unchanged';
  if (vecNear(m, scale(e, -1), EPS)) return 'reverses';
  return 'mixes';
}

export function componentStatus(e: Vec3, n: Vec3): ComponentStatus {
  const c = dot(e, n);
  if (Math.abs(Math.abs(c) - 1) < EPS) return 'reverses';
  if (Math.abs(c) < EPS) return 'unchanged';
  return 'mixes';
}

/** Write E·n = 0 using the components of the chosen basis. */
export function constraintInBasis(n: Vec3, basis: LocalBasis, letter: 'E' | 'B' = 'E'): string {
  const terms = basis.vectors
    .map((b) => ({ sub: b.sub, c: dot(n, b.v) }))
    .filter((t) => Math.abs(t.c) > 1e-4);
  const E = letter;
  if (terms.length === 1) return `${E}_${terms[0].sub} = 0`;
  const scaleBy = terms[0].c;
  // normalise so the first coefficient is 1 → "E_x + 0.5 E_y = 0", or "E_x = E_y" for pairs
  if (terms.length === 2) {
    const k = -terms[1].c / scaleBy;
    const kk = Math.abs(k - 1) < 1e-4 ? '' : Math.abs(k + 1) < 1e-4 ? '−' : `${fmt(k)} `;
    return `${E}_${terms[0].sub} = ${kk}${E}_${terms[1].sub}`;
  }
  return terms
    .map((t, i) => {
      const c = t.c / scaleBy;
      const mag = Math.abs(Math.abs(c) - 1) < 1e-4 ? '' : `${fmt(Math.abs(c))} `;
      const sign = i === 0 ? (c < 0 ? '−' : '') : c < 0 ? ' − ' : ' + ';
      return `${sign}${mag}${E}_${t.sub}`;
    })
    .join('') + ' = 0';
}

export function analyzeReflection(
  source: AnySource, P: Vec3, spec: OperationSpec, basisKind: BasisKind,
): ReflectionAnalysis {
  const plane = resolvePlane(spec, P);
  return analyzePlane(source, P, plane, basisKind, spec.op ?? 'reflect');
}

/**
 * Rows spanning the row space of K = I − M (orthonormal). Basis directions that lie
 * in that space come first, so constraints read "B_x = 0" whenever possible.
 */
export function constraintRowsFor(M: Mat3, basis: LocalBasis): Vec3[] {
  const K = subM(IDENTITY, M);
  const Kv = (v: Vec3) => mulMV(K, v);
  // K is symmetric with eigenvalues 0 and 2 here; a basis vector is in its range iff K b = 2 b
  const preferred = basis.vectors.map((b) => b.v).filter((v) => vecNear(Kv(v), scale(v, 2), 1e-6));
  return orthonormalSpan([...preferred, ...K.filter((r) => norm(r) > 1e-9)]);
}

const sameLine = (a: Vec3, b: Vec3) => Math.abs(Math.abs(dot(a, b)) - 1) < 1e-6;

export function analyzePlane(
  source: AnySource, P: Vec3, plane: ResolvedPlane, basisKind: BasisKind, opIn: Operation = 'reflect',
): ReflectionAnalysis {
  const magnetic = isMagneticSource(source);
  const field: Field = magnetic ? 'magnetic' : 'electric';
  const op: Operation = magnetic ? opIn : 'reflect';
  const letter = magnetic ? 'B' : 'E';
  const M = fieldMatrix(field, plane.n, op);
  const Pprime = reflectPoint(P, plane);
  const excluded = excludedReason(source, P);
  const src: SourceCheck = magnetic ? magneticInvariance(source, plane, op) : sourceInvariance(source, plane);
  const pFixed = fixesPoint(P, plane);
  const basis = localBasis(basisKind, P);
  const components = basis.vectors.map((b) => ({
    basis: b,
    along: dot(b.v, plane.n),
    status: statusUnder(M, b.v),
    reflected: mulMV(M, b.v),
  }));
  const constraintRows = constraintRowsFor(M, basis);
  const aligned = (v: Vec3) => basis.vectors.find((b) => sameLine(b.v, v));
  let constraint: string;
  if (!magnetic) constraint = constraintInBasis(plane.n, basis);
  else if (constraintRows.every((r) => aligned(r))) constraint = `${constraintRows.map((r) => `B_${aligned(r)!.sub}`).join(' = ')} = 0`;
  else constraint = constraintRows.map((r) => constraintInBasis(r, basis, 'B')).join(' and ');
  const ruledOut = constraintRows.map((v) => {
    const b = aligned(v);
    if (b) return { v: b.v, label: `${letter}_${b.sub}(P) = 0` };
    if (!magnetic) return { v: plane.n, label: 'E·n̂ = 0 at P' };
    return { v, label: `B·${fmtVec(v)} = 0` };
  });
  let conclusion: ConclusionKind;
  if (excluded) conclusion = 'excluded';
  else if (src.invariant && pFixed) conclusion = 'eliminates';
  else if (src.invariant) conclusion = 'relates';
  else if (pFixed) conclusion = 'differentSource';
  else conclusion = 'neither';
  const message = magnetic
    ? {
        eliminates: MSG_B_ELIMINATES,
        relates: MSG_B_RELATES,
        differentSource: MSG_B_DIFFERENT_SOURCE,
        neither: MSG_B_NEITHER,
        excluded: `${excluded} Points on idealised surface or line currents are excluded from this exercise.`,
      }[conclusion]
    : {
        eliminates: MSG_ELIMINATES,
        relates: MSG_RELATES,
        differentSource: MSG_DIFFERENT_SOURCE,
        neither: MSG_NEITHER,
        excluded: `${excluded} Points on idealised charge surfaces or lines are excluded from this exercise.`,
      }[conclusion];
  return {
    field, op, letter, M, currentSign: magnetic ? currentSign(op) : 1,
    plane, P, Pprime, excluded, source: src, pFixed, offset: signedDistance(P, plane),
    valid: conclusion === 'eliminates', basis, components, conclusion, message,
    constraint, constraintRows, ruledOut,
  };
}

/**
 * For the "relates" case: F(P′) = M F(P), resolved in the local basis at P′ (left)
 * and at P (right). The transformation is applied in Cartesian world coordinates
 * first; the local bases at P and P′ generally differ.
 */
export function relationText(a: ReflectionAnalysis): string {
  if (a.field === 'magnetic') {
    const at = localBasis(a.basis.requested, a.Pprime);
    const L = a.letter;
    const rows = at.vectors.map((bp) => {
      const terms = a.basis.vectors
        .map((b) => ({ sub: b.sub, c: dot(bp.v, mulMV(a.M, b.v)) }))
        .filter((t) => Math.abs(t.c) > 1e-6);
      return { sub: bp.sub, terms };
    });
    if (at.used === a.basis.used && rows.every((r) => r.terms.length === 1 && Math.abs(Math.abs(r.terms[0].c) - 1) < 1e-6))
      return rows.map((r) => `${L}_${r.sub}(P′) = ${r.terms[0].c < 0 ? '−' : ''}${L}_${r.terms[0].sub}(P)`).join(',  ');
    return a.op === 'reflect' ? 'B(P′) = −B(P) + 2(B(P)·n̂) n̂' : 'B(P′) = B(P) − 2(B(P)·n̂) n̂';
  }
  const al = alignedAxis(a.plane.n);
  if (!al) return 'E(P′) = E(P) − 2(E(P)·n̂) n̂';
  const others = (['x', 'y', 'z'] as const).filter((c) => c !== al.axis);
  return `E_${al.axis}(P′) = −E_${al.axis}(P),  E_${others[0]}(P′) = E_${others[0]}(P),  E_${others[1]}(P′) = E_${others[1]}(P)`;
}

// ---------------------------------------------------------------------------
// Accumulated constraints
// ---------------------------------------------------------------------------

export interface KeptEvaluation {
  spec: OperationSpec;
  analysis: ReflectionAnalysis;
  /** true if this valid reflection did not add a new independent constraint */
  redundant: boolean;
  /** number of new independent constraints it added (0 when redundant) */
  added: number;
}

export interface Accumulated {
  kept: KeptEvaluation[];
  result: AllowedDirections;
  summary: string;
}

/**
 * Each valid operation fixing P gives (I − M) F = 0. Stack the rows of every
 * I − M and take the common nullspace. Electric: I − R = 2nnᵀ, one row n.
 * Magnetic reflection: I + R, two rows spanning the mirror plane.
 * Current reversal + reflection: I − R, one row n.
 */
export function accumulate(source: AnySource, P: Vec3, specs: OperationSpec[], basisKind: BasisKind): Accumulated {
  const rows: Vec3[] = [];
  const kept: KeptEvaluation[] = specs.map((spec) => {
    const analysis = analyzeReflection(source, P, spec, basisKind);
    let added = 0;
    if (analysis.valid) {
      const before = allowedDirections(rows).rank;
      rows.push(...analysis.constraintRows);
      added = allowedDirections(rows).rank - before;
    }
    return { spec, analysis, redundant: analysis.valid && added === 0, added };
  });
  const result = allowedDirections(rows);
  const letter = isMagneticSource(source) ? 'B' : 'E';
  return { kept, result, summary: describeAllowed(result, localBasis(basisKind, P), letter) };
}

/** Describe the remaining allowed directions, naming basis vectors when they line up. */
export function describeAllowed(res: AllowedDirections, basis: LocalBasis, letter: 'E' | 'B' = 'E'): string {
  if (letter === 'B') return describeAllowed(res, basis).replace(/\bE\b/g, 'B').replace(/E_/g, 'B_');
  const name = (v: Vec3): string => {
    for (const b of basis.vectors) {
      if (vecNear(v, b.v, 1e-6) || vecNear(v, [-b.v[0], -b.v[1], -b.v[2]], 1e-6)) return `e_${b.sub}`;
    }
    return fmtVec(v);
  };
  switch (res.kind) {
    case 'any':
      return 'No constraints yet: E may point in any direction.';
    case 'plane': {
      const n = res.constrained[0];
      return `One independent constraint: E lies in the plane perpendicular to ${name(n)} (${constraintInBasis(n, basis)}).`;
    }
    case 'line':
      return `Two independent constraints: E lies along ${name(res.allowed[0])} (the intersection of the two allowed planes).`;
    case 'zero':
      return 'Three independent constraints: E = 0 at P.';
  }
}
