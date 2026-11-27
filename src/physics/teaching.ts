/**
 * Plain-language wording for the symmetry argument. Kept separate from the
 * geometry so every sentence the learner sees can be unit-tested.
 *
 * Conventions in all text:
 *  - "E_y" is always a FIELD COMPONENT, always written with E and a subscript.
 *  - bare "y", "φ", "θ" are always COORDINATES (positions), never components.
 */
import { Accumulated, ReflectionAnalysis, relationText } from './analysis';
import { BasisKind, LocalBasis } from './bases';
import { Source } from './sources';
import { EPS, Vec3, dot, fmt, fmtVec, norm } from './vec';

export const SOURCE_SHORT: Record<Source['kind'], string> = {
  sphere: 'Sphere', cylinder: 'Cylinder', sheet: 'Sheet', rod: 'Rod', disc: 'Disc', strip: 'Strip',
};

/** Plain name of a basis direction, e.g. "y-direction" or "azimuthal (e_φ) direction". */
export function directionWord(sub: string, basis: BasisKind): string {
  if (sub === 'x' || sub === 'y' || sub === 'z') return `${sub}-direction`;
  if (sub === 'r')
    return basis === 'spherical' ? 'radial (e_r, away from O) direction' : 'radial (e_r, away from the z-axis) direction';
  if (sub === 'φ') return 'azimuthal (e_φ, around the z-axis) direction';
  if (sub === 'θ') return 'polar (e_θ, towards −z along a meridian) direction';
  return `e_${sub} direction`;
}

export const componentCaption = (sub: string, basis: BasisKind): string =>
  `No electric-field component in the ${directionWord(sub, basis)} at P.`;

/** Express a unit vector in Cartesian terms, e.g. "−e_z" or "0.6 e_x + 0.8 e_y". */
export function cartesianExpr(v: Vec3): string {
  const names = ['x', 'y', 'z'];
  for (let i = 0; i < 3; i++) if (Math.abs(Math.abs(v[i]) - 1) < 1e-6) return `${v[i] < 0 ? '−' : ''}e_${names[i]}`;
  let s = '';
  v.forEach((c, i) => {
    if (Math.abs(c) < 0.005) return;
    const sign = c < 0 ? (s ? ' − ' : '−') : s ? ' + ' : '';
    s += `${sign}${fmt(Math.abs(c))} e_${names[i]}`;
  });
  return s;
}

export interface BasisRelation {
  rows: { sub: string; expr: string; aligned: boolean }[];
  coords: string;
  sameDirectionNote?: string;
}

/** How the local basis at P relates to e_x, e_y, e_z, plus P's coordinates in that system. */
export function basisRelation(basis: LocalBasis, P: Vec3): BasisRelation {
  const rows = basis.vectors.map((b) => ({ sub: b.sub, expr: cartesianExpr(b.v), aligned: !cartesianExpr(b.v).includes(' ') }));
  const [x, y, z] = P;
  const rho = Math.hypot(x, y);
  const r = Math.hypot(x, y, z);
  const phi = rho < EPS ? 'undefined' : `${fmt(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, 1)}°`;
  let coords = `x = ${fmt(x)}, y = ${fmt(y)}, z = ${fmt(z)}`;
  if (basis.requested === 'cylindrical') coords = `r = ${fmt(rho)}, φ = ${phi}, z = ${fmt(z)}`;
  if (basis.requested === 'spherical')
    coords = `r = ${fmt(r)}, θ = ${r < EPS ? 'undefined' : `${fmt((Math.acos(z / r) * 180) / Math.PI, 1)}°`}, φ = ${phi}`;
  const pairs = basis.used === 'cartesian' ? [] : rows.filter((row) => row.aligned && row.sub !== 'z');
  const sameDirectionNote = pairs.length
    ? `At this particular P: ${pairs.map((p) => `E_${p.sub} = ${p.expr.startsWith('−') ? '−' : ''}E_${p.expr.slice(-1)}`).join(', ')}. Each pair describes the same field direction (up to sign) here. At a different P the local basis turns and these pairs change.`
    : undefined;
  return { rows, coords, sameDirectionNote };
}

// ---------------------------------------------------------------------------
// The four-step argument for one reflection
// ---------------------------------------------------------------------------

export type StepKey = 'SOURCE' | 'POINT' | 'COMPONENT' | 'CONCLUSION';

export interface Deduction {
  steps: { key: StepKey; ok: boolean | null; text: string }[];
  /** "This reflection establishes: …" in plain language */
  establishes: string;
  /** where the conclusion is valid */
  scope: string;
}

export function deduce(a: ReflectionAnalysis, source: Source): Deduction {
  const name = SOURCE_SHORT[source.kind];
  const rev = a.components.find((c) => c.status === 'reverses');
  const basisKind = a.basis.used;
  const eq = a.plane.equation;

  const srcText = a.source.invariant
    ? `${name} unchanged: the reflected charges coincide with the original. ${a.source.reason}`
    : `${name} changes: the reflected charges do NOT coincide with the original. ${a.source.reason}`;
  const ptText = a.pFixed
    ? `P unchanged: P′ = P = ${fmtVec(a.P)} because P lies on the mirror plane ${eq}.`
    : `P moves: P′ = ${fmtVec(a.Pprime)} ≠ P = ${fmtVec(a.P)}, because P is not on the mirror plane ${eq}.`;
  const inPlane = a.components.filter((c) => c.status === 'unchanged').map((c) => `E_${c.basis.sub}`);
  const compText = rev
    ? `E_${rev.basis.sub} reverses: e_${rev.basis.sub} is the mirror's normal direction.${inPlane.length ? ` ${inPlane.join(' and ')} lie${inPlane.length === 1 ? 's' : ''} in the mirror and ${inPlane.length === 1 ? 'is' : 'are'} unchanged by it.` : ''}`
    : `No single E_${a.components.map((c) => c.basis.sub).join('/E_')} reverses on its own. The part of E along n̂ = ${fmtVec(a.plane.n)} reverses, i.e. the combination in ${a.constraint.replace(' = 0', '')}.`;

  const compName = rev ? `E_${rev.basis.sub}` : 'E·n̂';
  let concl: string;
  let establishes: string;
  let scope: string;
  switch (a.conclusion) {
    case 'excluded':
      concl = `${a.excluded} No conclusion is drawn at points on idealised charges.`;
      establishes = 'Nothing (P is excluded).';
      scope = '—';
      break;
    case 'eliminates':
      concl = `${name} unchanged. P unchanged. ${compName} reverses. Therefore ${compName}(P) = −${compName}(P), so ${compName}(P) = 0.`
        + (rev ? '' : ` In components: ${a.constraint}.`);
      establishes = rev ? `E_${rev.basis.sub} = 0 at P. ${componentCaption(rev.basis.sub, basisKind)}` : `${a.constraint} at P. No electric-field component along n̂ = ${fmtVec(a.plane.n)} at P.`;
      scope = `Established at P. The same mirror fixes every point of the plane ${eq}, so it also holds on that plane — not at points off it. It says nothing about how E varies with any coordinate.`;
      break;
    case 'relates':
      concl = `Step 2 fails: P moves. ${name} unchanged, but the reflection compares P with a different point P′. Relation: ${relationText(a)}. This does not force ${compName} to vanish at P.`;
      establishes = `Nothing about E at P alone — only a relation between E(P) and E(P′).`;
      scope = 'A relation between two points, not a constraint at P.';
      break;
    case 'differentSource':
      concl = `Step 1 fails: the ${name.toLowerCase()} changes. P is unchanged, but the reflected charges form a different source, so we cannot require the field at P to stay unchanged. ${compName} cannot be forced to zero by this mirror.`;
      establishes = 'Nothing about E at P.';
      scope = '—';
      break;
    case 'neither':
      concl = `Steps 1 and 2 both fail: the ${name.toLowerCase()} changes AND P moves. This reflection tells us nothing about E at P.`;
      establishes = 'Nothing about E at P.';
      scope = '—';
      break;
  }
  return {
    steps: [
      { key: 'SOURCE', ok: a.source.invariant, text: srcText },
      { key: 'POINT', ok: a.pFixed, text: ptText },
      { key: 'COMPONENT', ok: null, text: compText },
      { key: 'CONCLUSION', ok: a.conclusion === 'eliminates', text: concl },
    ],
    establishes,
    scope,
  };
}

// ---------------------------------------------------------------------------
// All kept reflections together, in plain language
// ---------------------------------------------------------------------------

function nameDirection(v: Vec3, basis: LocalBasis, P: Vec3): string {
  const names = ['x', 'y', 'z'];
  for (let i = 0; i < 3; i++) if (Math.abs(Math.abs(v[i]) - 1) < 1e-6) return `${names[i]}-direction`;
  for (const b of basis.vectors)
    if (Math.abs(Math.abs(dot(v, b.v)) - 1) < 1e-6) return `the ${directionWord(b.sub, basis.used)}`;
  if (norm(P) > EPS && Math.abs(Math.abs(dot(v, P)) / norm(P) - 1) < 1e-6) return 'radial direction (along OP)';
  return `direction ${fmtVec(v)}`;
}

export interface PlainAccumulated {
  ruledOut: string;
  remaining: string;
  technical: string;
}

export function plainAccumulated(acc: Accumulated, basis: LocalBasis, P: Vec3): PlainAccumulated {
  const independent = acc.kept.filter((k) => k.analysis.valid && !k.redundant).map((k) => `${k.analysis.constraint}`);
  const ruledOut = independent.length ? `${independent.join(' and ')}.` : 'No component ruled out yet.';
  const res = acc.result;
  let remaining: string;
  switch (res.kind) {
    case 'any':
      remaining = 'Every direction is still possible.';
      break;
    case 'plane': {
      const n = res.constrained[0];
      remaining = `Only directions perpendicular to the ${nameDirection(n, basis, P).replace(/^the /, '')} remain possible.`;
      break;
    }
    case 'line': {
      const d = res.allowed[0];
      const nm = nameDirection(d, basis, P);
      const radial = norm(P) > EPS && Math.abs(Math.abs(dot(d, P)) / norm(P) - 1) < 1e-6 && !nm.includes('radial');
      remaining = `Only the ${nm.replace(/^the /, '')} remains possible.${radial ? ' This is the radial direction (along OP) here.' : ''}`;
      break;
    }
    case 'zero':
      remaining = 'No direction remains: E = 0 at P.';
      break;
  }
  return { ruledOut, remaining, technical: `Rank of the kept normals = ${res.rank}; allowed directions form a ${['3D space', 'plane', 'line', 'point (E = 0)'][res.rank]}.` };
}
