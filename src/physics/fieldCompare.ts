/**
 * Teaching text that puts two separate things side by side:
 *   1. what the counted symmetry operations establish (from the symmetry engine), and
 *   2. what the actual field of the original source does at P (from `actualField`).
 * It only compares them; neither is ever derived from the other.
 */
import { ActualField } from './actualField';
import { Accumulated } from './analysis';
import { BasisKind, localBasis } from './bases';
import { Decomposition, decompose } from './fieldComponents';
import { plainAccumulated } from './teaching';
import { Vec3, dot, norm } from './vec';

export const REMINDER = 'Not eliminated by symmetry means a component remains possible; it does not mean that component must be nonzero.';
export const NORMALISED_NOTE = 'Arrow length is normalised; it does not represent field strength.';
export const ORIGINAL_NOTE =
  'This is the field of the ORIGINAL source at P. It is not the hypothetical reflected arrow, and not the field of the reflected (ghost) source.';

const WORD: Record<string, string> = { r: 'radial', φ: 'azimuthal', θ: 'polar', z: 'axial' };

/** Normalised component for display: 3 decimals, small non-zero values in exponent form, no "−0". */
export function fmtComponent(v: number): string {
  if (v === 0) return '0';
  if (Math.abs(v) < 5e-4) return (v < 0 ? '−' : '') + Math.abs(v).toExponential(1);
  const s = v.toFixed(3);
  return (s.startsWith('-') ? '−' + s.slice(1) : s).replace(/0+$/, '').replace(/\.$/, '');
}

export interface Comparison {
  symmetry: string;
  /** null when the actual field was not computed (not revealed) */
  actual: string | null;
  /** extra observations: components possible but zero here, consistency, why a zero is not a symmetry result */
  notes: string[];
  /** false only if the actual field violates a valid symmetry constraint (would indicate a bug) */
  consistent: boolean;
  decomposition: Decomposition | null;
}

export function relErrOf(f: ActualField): number {
  return f.vector && norm(f.vector) > 0 ? f.err / norm(f.vector) : 0;
}

export function describeActual(f: ActualField, d: Decomposition | null): string {
  const L = f.letter;
  if (f.status === 'zero') return `${L} = 0 at this P. A zero vector has no direction, so no arrow is drawn. ${f.reason}`;
  if (f.status === 'undefined') return `No field value: ${f.reason} No direction is shown.`;
  if (f.status === 'unresolved') return `Not resolved. ${f.reason}`;
  const comps = d!.components;
  const nonzero = comps.filter((c) => c.e && !c.zero);
  const zeros = comps.filter((c) => c.e && c.zero);
  const names = (cs: typeof comps) => cs.map((c) => `${L}_${c.sub}`);
  const words = d!.basis === 'cartesian' ? '' : ` (${nonzero.map((c) => WORD[c.sub]).join(' and ')})`;
  let text: string;
  if (nonzero.length === 1) {
    const c = nonzero[0];
    text = `${L} points along ${c.value! > 0 ? '+' : '−'}e_${c.sub}${words}`;
  } else {
    text = `${L} has ${names(nonzero).join(', ').replace(/, ([^,]*)$/, ' and $1')} components${words}: ${nonzero.map((c) => `${L}_${c.sub}/|${L}| = ${fmtComponent(c.value!)}`).join(', ')}`;
  }
  if (zeros.length) text += `; ${names(zeros).join(' = ')} = 0 at this P`;
  text += '.';
  if (d!.note) {
    text += ` ${d!.note} Cartesian: ${d!.cartesian.map((c) => `${L}_${c.sub}/|${L}| = ${fmtComponent(c.value!)}`).join(', ')}.`;
  }
  return text;
}

/**
 * @param f    the actual field, or null if it has not been revealed (only the symmetry statement is built)
 * @param acc  accumulated symmetry result for the operations being counted (kept + current)
 */
export function compare(f: ActualField | null, acc: Accumulated, P: Vec3, basisKind: BasisKind, letter: 'E' | 'B' = f?.letter ?? 'E'): Comparison {
  const L = letter;
  const basis = localBasis(basisKind, P);
  const plain = plainAccumulated(acc, basis, P, L);
  const symmetry = `${plain.ruledOut} ${plain.remaining}`;
  const notes: string[] = [];
  const res = acc.result;
  let consistent = true;
  let d: Decomposition | null = null;

  if (!f) return { symmetry, actual: null, notes, consistent, decomposition: null };
  if (f.status === 'ok' && f.vector) {
    const rel = relErrOf(f);
    d = decompose(f.vector, P, basisKind, rel);
    const tol = Math.max(1e-6, 3 * rel);
    // 1. every valid constraint must hold for the actual field
    for (const c of res.constrained) {
      if (Math.abs(dot(d.direction, c)) > tol) consistent = false;
    }
    if (res.kind === 'zero') consistent = false;
    if (!consistent)
      notes.push(`Inconsistency: the computed field breaks a constraint that the counted symmetries require (this indicates a bug — please report this P and source).`);
    // 2. components that symmetry leaves open, compared with what actually happens
    const ruledOut = (e: Vec3) => res.constrained.reduce((s, c) => s + dot(e, c) ** 2, 0) > 1 - 1e-6;
    const openZero = d.components.filter((c) => c.e && !ruledOut(c.e) && c.zero);
    const openNonzero = d.components.filter((c) => c.e && !ruledOut(c.e) && !c.zero);
    if (openZero.length)
      notes.push(`${openZero.map((c) => `${L}_${c.sub}`).join(' and ')} ${openZero.length > 1 ? 'are' : 'is'} not ruled out by the counted symmetries, yet ${openZero.length > 1 ? 'they are' : 'it is'} 0 at this P. That zero comes from the actual source (or a symmetry not counted here), not from these arguments.`);
    if (openNonzero.length && res.rank > 0)
      notes.push(`${openNonzero.map((c) => `${L}_${c.sub}`).join(' and ')} survive${openNonzero.length > 1 ? '' : 's'} the symmetry argument and ${openNonzero.length > 1 ? 'are' : 'is'} actually non-zero here; the arrow shows the actual relative sizes.`);
  } else if (f.status === 'zero') {
    if (res.kind !== 'zero')
      notes.push(`The counted symmetries do not force ${L} = 0 here; the zero comes from the actual source (for example from Gauss’s or Ampère’s law), not from these symmetry arguments.`);
    else notes.push(`The counted symmetries also force ${L} = 0 here.`);
  }
  return { symmetry, actual: describeActual(f, d), notes, consistent, decomposition: d };
}
