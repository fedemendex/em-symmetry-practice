import { BasisKind, BasisVector, LocalBasis, localBasis } from './bases';
import { AllowedDirections, allowedDirections } from './constraints';
import {
  PlaneSpec, ResolvedPlane, alignedAxis, fixesPoint, reflectPoint, reflectVector, resolvePlane, signedDistance,
} from './reflection';
import { InvarianceResult, Source, excludedReason, sourceInvariance } from './sources';
import { EPS, Vec3, dot, fmt, fmtVec, vecNear } from './vec';

export const MSG_RELATES =
  'This relates the fields at P and P′. It does not force this component to vanish at P.';
export const MSG_DIFFERENT_SOURCE =
  'The reflected charges form a different source. We cannot require the field at P to stay unchanged.';
export const MSG_ELIMINATES =
  'Same source + same point means the same field. Any component reversed by the reflection must therefore vanish.';
export const MSG_NEITHER =
  'The reflected charges form a different source AND P moves, so this reflection tells us nothing about the field at P.';

export type ComponentStatus = 'reverses' | 'unchanged' | 'mixes';

export interface ComponentAnalysis {
  basis: BasisVector;
  /** e·n */
  along: number;
  status: ComponentStatus;
  reflected: Vec3;
}

export type ConclusionKind = 'eliminates' | 'relates' | 'differentSource' | 'neither' | 'excluded';

export interface ReflectionAnalysis {
  plane: ResolvedPlane;
  P: Vec3;
  Pprime: Vec3;
  excluded: string | null;
  source: InvarianceResult;
  pFixed: boolean;
  /** n·P − d */
  offset: number;
  valid: boolean;
  basis: LocalBasis;
  components: ComponentAnalysis[];
  conclusion: ConclusionKind;
  message: string;
  /** The constraint E·n = 0 written in the chosen basis (only meaningful if valid). */
  constraint: string;
}

export function componentStatus(e: Vec3, n: Vec3): ComponentStatus {
  const c = dot(e, n);
  if (Math.abs(Math.abs(c) - 1) < EPS) return 'reverses';
  if (Math.abs(c) < EPS) return 'unchanged';
  return 'mixes';
}

/** Write E·n = 0 using the components of the chosen basis. */
export function constraintInBasis(n: Vec3, basis: LocalBasis): string {
  const terms = basis.vectors
    .map((b) => ({ sub: b.sub, c: dot(n, b.v) }))
    .filter((t) => Math.abs(t.c) > 1e-4);
  if (terms.length === 1) return `E_${terms[0].sub} = 0`;
  const scaleBy = terms[0].c;
  // normalise so the first coefficient is 1 → "E_x + 0.5 E_y = 0", or "E_x = E_y" for pairs
  if (terms.length === 2) {
    const k = -terms[1].c / scaleBy;
    const kk = Math.abs(k - 1) < 1e-4 ? '' : Math.abs(k + 1) < 1e-4 ? '−' : `${fmt(k)} `;
    return `E_${terms[0].sub} = ${kk}E_${terms[1].sub}`;
  }
  return terms
    .map((t, i) => {
      const c = t.c / scaleBy;
      const mag = Math.abs(Math.abs(c) - 1) < 1e-4 ? '' : `${fmt(Math.abs(c))} `;
      const sign = i === 0 ? (c < 0 ? '−' : '') : c < 0 ? ' − ' : ' + ';
      return `${sign}${mag}E_${t.sub}`;
    })
    .join('') + ' = 0';
}

export function analyzeReflection(
  source: Source, P: Vec3, spec: PlaneSpec, basisKind: BasisKind,
): ReflectionAnalysis {
  const plane = resolvePlane(spec, P);
  return analyzePlane(source, P, plane, basisKind);
}

export function analyzePlane(
  source: Source, P: Vec3, plane: ResolvedPlane, basisKind: BasisKind,
): ReflectionAnalysis {
  const Pprime = reflectPoint(P, plane);
  const excluded = excludedReason(source, P);
  const src = sourceInvariance(source, plane);
  const pFixed = fixesPoint(P, plane);
  const basis = localBasis(basisKind, P);
  const components = basis.vectors.map((b) => ({
    basis: b,
    along: dot(b.v, plane.n),
    status: componentStatus(b.v, plane.n),
    reflected: reflectVector(b.v, plane.n),
  }));
  let conclusion: ConclusionKind;
  if (excluded) conclusion = 'excluded';
  else if (src.invariant && pFixed) conclusion = 'eliminates';
  else if (src.invariant) conclusion = 'relates';
  else if (pFixed) conclusion = 'differentSource';
  else conclusion = 'neither';
  const message = {
    eliminates: MSG_ELIMINATES,
    relates: MSG_RELATES,
    differentSource: MSG_DIFFERENT_SOURCE,
    neither: MSG_NEITHER,
    excluded: `${excluded} Points on idealised charge surfaces or lines are excluded from this exercise.`,
  }[conclusion];
  return {
    plane, P, Pprime, excluded, source: src, pFixed, offset: signedDistance(P, plane),
    valid: conclusion === 'eliminates', basis, components, conclusion, message,
    constraint: constraintInBasis(plane.n, basis),
  };
}

/** For the "relates" case: E(P′) = reflection of E(P), spelled out for axis-aligned planes. */
export function relationText(a: ReflectionAnalysis): string {
  const al = alignedAxis(a.plane.n);
  if (!al) return 'E(P′) = E(P) − 2(E(P)·n̂) n̂';
  const others = (['x', 'y', 'z'] as const).filter((c) => c !== al.axis);
  return `E_${al.axis}(P′) = −E_${al.axis}(P),  E_${others[0]}(P′) = E_${others[0]}(P),  E_${others[1]}(P′) = E_${others[1]}(P)`;
}

// ---------------------------------------------------------------------------
// Accumulated constraints
// ---------------------------------------------------------------------------

export interface KeptEvaluation {
  spec: PlaneSpec;
  analysis: ReflectionAnalysis;
  /** true if this valid reflection did not add a new independent constraint */
  redundant: boolean;
}

export interface Accumulated {
  kept: KeptEvaluation[];
  result: AllowedDirections;
  summary: string;
}

export function accumulate(source: Source, P: Vec3, specs: PlaneSpec[], basisKind: BasisKind): Accumulated {
  const normals: Vec3[] = [];
  const kept: KeptEvaluation[] = specs.map((spec) => {
    const analysis = analyzeReflection(source, P, spec, basisKind);
    let redundant = false;
    if (analysis.valid) {
      const before = allowedDirections(normals).rank;
      normals.push(analysis.plane.n);
      redundant = allowedDirections(normals).rank === before;
    }
    return { spec, analysis, redundant };
  });
  const result = allowedDirections(normals);
  return { kept, result, summary: describeAllowed(result, localBasis(basisKind, P)) };
}

/** Describe the remaining allowed directions, naming basis vectors when they line up. */
export function describeAllowed(res: AllowedDirections, basis: LocalBasis): string {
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
