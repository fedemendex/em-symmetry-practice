/**
 * Symmetry-reduced FIELD FORM of each source: the reference answer.
 *
 * Deterministic, source-specific templates. Nothing here samples field values,
 * calls the numerical field code, or depends on which reflections the learner
 * has kept. Tests cross-check the templates against the reflection engine.
 *
 * Two separate kinds of deduction are kept apart throughout:
 *  - COMPONENT ELIMINATION (discrete mirror symmetries that fix P), and
 *  - COORDINATE INDEPENDENCE (continuous translations / rotations of the source).
 */
import { MagneticKind, isMagneticKind } from './magnetic';
import { AnyKind, AnySource, excludedReason } from './sources';
import { EPS, Vec3 } from './vec';

export type NaturalSystem = 'spherical' | 'cylindrical' | 'cartesian';

export const SYSTEM_LABEL: Record<NaturalSystem, string> = {
  spherical: 'Spherical coordinates (r, θ, φ) about O; here r is the distance from O.',
  cylindrical: 'Cylindrical coordinates (r, φ, z) about the z-axis; here r is the distance from the z-axis.',
  cartesian: 'Cartesian coordinates (x, y, z).',
};
export const SYSTEM_COORDS: Record<NaturalSystem, string[]> = {
  spherical: ['r', 'θ', 'φ'],
  cylindrical: ['r', 'φ', 'z'],
  cartesian: ['x', 'y', 'z'],
};

/** One remaining term  F_sub(args) e_sub. */
export interface Term {
  sub: string;
  args: string[];
}

export interface Reason {
  claim: string;
  why: string;
}

export interface FieldForm {
  letter: 'E' | 'B';
  kind: AnyKind;
  system: NaturalSystem;
  terms: Term[];
  /** component elimination: "E_φ = 0" and the mirror argument */
  eliminated: Reason[];
  /** coordinates the components cannot depend on */
  removed: string[];
  /** coordinates the components may still depend on */
  remaining: string[];
  /** coordinate independence: which continuous symmetry removes which coordinate */
  coordinateReasons: Reason[];
  /** what symmetry does NOT give (a subsequent Gauss/Ampère step, a missing translation, …) */
  caveats: string[];
}

export interface SpecialForm {
  id: 'centre' | 'axis' | 'midplane' | 'stripCentre' | 'stripPlane' | 'onSource';
  /** where it applies, e.g. "P lies in the midplane z = 0" */
  condition: string;
  /** arguments of the left-hand side, e.g. ['r', 'φ', '0'] → E(r, φ, 0) */
  lhsArgs: string[];
  /** remaining terms; empty with `zero` means the field itself vanishes */
  terms: Term[];
  zero?: boolean;
  /** P lies on an ideal surface / line source: no field value, no form */
  undefinedHere?: boolean;
  /** the (possibly different) symmetry argument that applies at this location */
  argument: string;
  /** scope: what this does and does not establish */
  explanation: string;
}

export function naturalSystem(kind: AnyKind): NaturalSystem {
  if (kind === 'sphere') return 'spherical';
  if (kind === 'sheet' || kind === 'strip' || kind === 'currentSheet') return 'cartesian';
  return 'cylindrical';
}

// ---------------------------------------------------------------------------
// Shared wording
// ---------------------------------------------------------------------------

const E_RULE = 'A reflection that leaves the charges unchanged and fixes P reverses the field component perpendicular to the mirror; a component equal to its own negative is zero.';
const B_RULE = 'B is an axial vector: a reflection that leaves the currents unchanged reverses the B components PARALLEL to the mirror; at a fixed point P they must vanish.';
const B_REVERSAL = (what: string) =>
  `Reflection in the plane containing the z-axis and P maps the ${what} onto itself but reverses its circulating current (e_φ is perpendicular to that mirror), so reflection alone gives a different source. Reversing every current as well restores the original source. Reversing all currents reverses B, so the combined operation reverses only the B component PERPENDICULAR to the mirror: B_φ = −B_φ at P, hence B_φ = 0.`;
const ROT_Z = (L: string, what: string) =>
  `Rotations about the z-axis leave the ${what} unchanged and carry any point to any other point with the same r and z, so the components ${L}_r, ${L}_φ, ${L}_z (taken along the rotated local basis) cannot depend on φ.`;
const TRANS = (axis: string, what: string) =>
  `Translations along ${axis} leave the ${what} unchanged, so no component can depend on ${axis}.`;

const term = (sub: string, ...args: string[]): Term => ({ sub, args });

// ---------------------------------------------------------------------------
// General forms (complete reference answer, independent of the kept reflections)
// ---------------------------------------------------------------------------

export function generalForm(kind: AnyKind): FieldForm {
  return isMagneticKind(kind) ? magneticForm(kind) : electricForm(kind);
}

function electricForm(kind: Exclude<AnyKind, MagneticKind>): FieldForm {
  const L = 'E';
  const base = { letter: L, kind, system: naturalSystem(kind) } as const;
  switch (kind) {
    case 'sphere':
      return {
        ...base,
        terms: [term('r', 'r')],
        eliminated: [
          { claim: 'E_θ = 0', why: `Reflection in the plane containing O and P that is perpendicular to the meridional plane leaves the sphere unchanged and fixes P; its normal is e_θ. ${E_RULE}` },
          { claim: 'E_φ = 0', why: 'Reflection in the meridional plane (containing the z-axis, O and P) leaves the sphere unchanged and fixes P; its normal is e_φ, so E_φ reverses and vanishes.' },
        ],
        removed: ['θ', 'φ'],
        remaining: ['r'],
        coordinateReasons: [
          { claim: 'No θ- or φ-dependence', why: 'Rotations about every axis through O leave the sphere unchanged and carry any point at distance r to any other point at the same r. So E_r is the same everywhere on each sphere of radius r.' },
        ],
        caveats: ['How E_r depends on r (∝ r inside, ∝ 1/r² outside) is a subsequent Gauss’s-law result, not a symmetry result.'],
      };
    case 'cylinder':
      return {
        ...base,
        terms: [term('r', 'r')],
        eliminated: [
          { claim: 'E_φ = 0', why: `Reflection in the plane containing the z-axis and P leaves the cylinder unchanged and fixes P; its normal is e_φ. ${E_RULE}` },
          { claim: 'E_z = 0', why: 'Reflection in the plane z = z_P (through P, perpendicular to the axis) leaves the cylinder unchanged only because it is infinitely long; its normal is e_z, so E_z reverses and vanishes.' },
        ],
        removed: ['φ', 'z'],
        remaining: ['r'],
        coordinateReasons: [
          { claim: 'No φ-dependence', why: ROT_Z(L, 'cylinder') },
          { claim: 'No z-dependence', why: TRANS('z', 'infinitely long cylinder') },
        ],
        caveats: ['The r-dependence of E_r is a subsequent Gauss’s-law result.'],
      };
    case 'sheet':
      return {
        ...base,
        terms: [term('z', 'z')],
        eliminated: [
          { claim: 'E_x = 0', why: `Reflection in the plane x = x_P (through P, perpendicular to the sheet) leaves the infinite sheet unchanged and fixes P; its normal is e_x. ${E_RULE}` },
          { claim: 'E_y = 0', why: 'Reflection in the plane y = y_P does the same with normal e_y, so E_y vanishes.' },
        ],
        removed: ['x', 'y'],
        remaining: ['z'],
        coordinateReasons: [{ claim: 'No x- or y-dependence', why: 'Translations along x and along y leave the infinite sheet unchanged, so no component can depend on x or y.' }],
        caveats: [
          'Reflection in z = 0 relates the two sides, E_z(−z) = −E_z(z); it does not make E_z vanish off the sheet.',
          'That E_z is constant on each side is a subsequent Gauss’s-law result.',
        ],
      };
    case 'rod':
      return {
        ...base,
        terms: [term('r', 'r', 'z'), term('z', 'r', 'z')],
        eliminated: [{ claim: 'E_φ = 0', why: `A meridional reflection (in the plane containing the rod and P) leaves the rod unchanged and fixes P; its normal is e_φ. ${E_RULE}` }],
        removed: ['φ'],
        remaining: ['r', 'z'],
        coordinateReasons: [{ claim: 'No φ-dependence', why: ROT_Z(L, 'rod') }],
        caveats: ['Translation along z is NOT a symmetry of a finite rod (its ends z = ±L would move), so z-dependence remains, and E_z is not eliminated in general.'],
      };
    case 'disc':
      return {
        ...base,
        terms: [term('r', 'r', 'z'), term('z', 'r', 'z')],
        eliminated: [{ claim: 'E_φ = 0', why: `A meridional reflection (in the plane containing the z-axis and P) leaves the disc unchanged and fixes P; its normal is e_φ. ${E_RULE}` }],
        removed: ['φ'],
        remaining: ['r', 'z'],
        coordinateReasons: [{ claim: 'No φ-dependence', why: ROT_Z(L, 'disc') }],
        caveats: ['Translation along z is not a symmetry (the charge would leave z = 0), so z-dependence remains. The mirror z = 0 only relates z to −z.'],
      };
    case 'strip':
      return {
        ...base,
        terms: [term('y', 'y', 'z'), term('z', 'y', 'z')],
        eliminated: [{ claim: 'E_x = 0', why: `Reflection in the plane x = x_P (through P, across the strip’s length) leaves the infinite strip unchanged and fixes P; its normal is e_x. ${E_RULE}` }],
        removed: ['x'],
        remaining: ['y', 'z'],
        coordinateReasons: [{ claim: 'No x-dependence', why: TRANS('x', 'strip (infinite along x)') }],
        caveats: ['The strip has finite width, so y-dependence remains; the mirrors y = 0 and z = 0 only relate (y, z) to (−y, z) and (y, −z).'],
      };
  }
}

function magneticForm(kind: MagneticKind): FieldForm {
  const L = 'B';
  const base = { letter: L, kind, system: naturalSystem(kind) } as const;
  switch (kind) {
    case 'wire':
      return {
        ...base,
        terms: [term('φ', 'r')],
        eliminated: [{
          claim: 'B_r = 0 and B_z = 0',
          why: `Reflection in the plane containing the z-axis and P leaves the conductor and its axial current unchanged (the current lies in the mirror). ${B_RULE} B_r and B_z are parallel to that mirror.`,
        }],
        removed: ['φ', 'z'],
        remaining: ['r'],
        coordinateReasons: [
          { claim: 'No φ-dependence', why: ROT_Z(L, 'conductor and its current') },
          { claim: 'No z-dependence', why: TRANS('z', 'infinite conductor and its current') },
        ],
        caveats: ['The r-dependence of B_φ is a subsequent Ampère’s-law result.'],
      };
    case 'currentSheet':
      return {
        ...base,
        terms: [term('y', 'z')],
        eliminated: [{
          claim: 'B_x = 0 and B_z = 0',
          why: `Reflection in the plane y = y_P (through P; it contains the current direction +x and the sheet normal) leaves the sheet and its current unchanged. ${B_RULE} B_x and B_z are parallel to that mirror.`,
        }],
        removed: ['x', 'y'],
        remaining: ['z'],
        coordinateReasons: [{ claim: 'No x- or y-dependence', why: 'Translations along x and along y leave the infinite sheet and its uniform current unchanged.' }],
        caveats: [
          'The sheet is NOT rotationally symmetric about its normal: the current picks out +x.',
          'Reflection in z = 0 relates the two sides, B_y(−z) = −B_y(z). That B_y is constant on each side is a subsequent Ampère’s-law result.',
        ],
      };
    case 'loop':
      return {
        ...base,
        terms: [term('r', 'r', 'z'), term('z', 'r', 'z')],
        eliminated: [{ claim: 'B_φ = 0', why: B_REVERSAL('loop') }],
        removed: ['φ'],
        remaining: ['r', 'z'],
        coordinateReasons: [{ claim: 'No φ-dependence', why: ROT_Z(L, 'loop and its circulating current') }],
        caveats: ['Translation along z is not a symmetry of a single loop, so z-dependence remains.'],
      };
    case 'finiteSolenoid':
      return {
        ...base,
        terms: [term('r', 'r', 'z'), term('z', 'r', 'z')],
        eliminated: [{ claim: 'B_φ = 0', why: B_REVERSAL('solenoid') }],
        removed: ['φ'],
        remaining: ['r', 'z'],
        coordinateReasons: [{ claim: 'No φ-dependence', why: ROT_Z(L, 'solenoid and its azimuthal current') }],
        caveats: ['Translation along z is not a symmetry of a finite solenoid (the ends z = ±L would move), so z-dependence remains and B_r is not eliminated in general.'],
      };
    case 'solenoid':
      return {
        ...base,
        terms: [term('z', 'r')],
        eliminated: [
          { claim: 'B_φ = 0', why: B_REVERSAL('solenoid') },
          {
            claim: 'B_r = 0',
            why: `Reflection in the plane z = z_P (through P, perpendicular to the axis) leaves the infinite solenoid and its azimuthal current unchanged (e_φ lies in that mirror). ${B_RULE} B_r and B_φ are parallel to that mirror.`,
          },
        ],
        removed: ['φ', 'z'],
        remaining: ['r'],
        coordinateReasons: [
          { claim: 'No φ-dependence', why: ROT_Z(L, 'solenoid and its azimuthal current') },
          { claim: 'No z-dependence', why: TRANS('z', 'infinite solenoid and its current') },
        ],
        caveats: ['That B_z is uniform inside and zero outside is a subsequent Ampère’s-law result (with B → 0 far away); symmetry alone gives B_z(r).'],
      };
    case 'toroid':
      return {
        ...base,
        terms: [term('φ', 'r', 'z')],
        eliminated: [{
          claim: 'B_r = 0 and B_z = 0',
          why: `Reflection in the plane containing the z-axis and P leaves the toroid and its poloidal winding unchanged (the winding currents in that half-plane lie in the mirror; the others map onto identical windings). ${B_RULE} B_r and B_z are parallel to that mirror.`,
        }],
        removed: ['φ'],
        remaining: ['r', 'z'],
        coordinateReasons: [{ claim: 'No φ-dependence', why: ROT_Z(L, 'toroid and its winding') }],
        caveats: [
          'Symmetry alone does NOT remove z-dependence: the toroid has no translation symmetry along z.',
          'The familiar B_φ = μ₀NI/(2πr) inside the tube (and B = 0 outside) is a subsequent Ampère’s-law result, not a symmetry result. Its sign follows the winding sense; with this app’s winding B points along −e_φ inside.',
        ],
      };
  }
}

// ---------------------------------------------------------------------------
// Special locations
// ---------------------------------------------------------------------------

/** All special locations a source has (shown even when P is not at one of them). */
export function specialLocations(kind: AnyKind): string[] {
  switch (kind) {
    case 'sphere': return ['the centre O'];
    case 'cylinder': case 'wire': case 'toroid': return ['the z-axis (r = 0)'];
    case 'rod': return ['the midplane z = 0', 'the z-axis beyond the ends (r = 0, |z| > L)'];
    case 'disc': return ['the plane z = 0 outside the rim (r > a)', 'the z-axis (r = 0)'];
    case 'strip': return ['the central plane y = 0', 'the plane z = 0 beside the strip (|y| > a)'];
    case 'loop': case 'finiteSolenoid': return ['the midplane z = 0', 'the z-axis (r = 0)'];
    case 'sheet': case 'currentSheet': case 'solenoid': return [];
  }
}

const inPlane = (L: string, c: string, plane: string, coord: string) =>
  `Reflection in ${plane} eliminates ${L}_${c} at points in this plane. It does not remove the general dependence on ${coord}.`;

/** Further simplifications that hold only at P's location (never generalised to all space). */
export function specialForms(source: AnySource, P: Vec3): SpecialForm[] {
  const ex = excludedReason(source, P);
  const L = isMagneticKind(source.kind) ? 'B' : 'E';
  if (ex)
    return [{
      id: 'onSource', condition: 'P lies on the ideal source', lhsArgs: [], terms: [], undefinedHere: true,
      argument: ex,
      explanation: 'The mathematical source model gives no field value at this point, so no reduced form is stated here. Do not invent a direction; the general form applies off the source.',
    }];
  const [x, y, z] = P;
  const s = Math.hypot(x, y);
  const onAxis = s < EPS;
  const onZ0 = Math.abs(z) < EPS;
  const out: SpecialForm[] = [];
  const axisAlongZ = (what: string, extra = ''): SpecialForm => ({
    id: 'axis', condition: 'P lies on the z-axis (r = 0)', lhsArgs: ['r = 0', 'z'], terms: [term('z', '0', 'z')],
    argument: `On the axis EVERY plane containing the z-axis contains P, so two independent mirrors are available instead of one.${extra} Using x = 0 and y = 0 eliminates ${L}_x and ${L}_y, so ${L} points along the axis.`,
    explanation: `This holds only on the axis, where e_r and e_φ are undefined. Off the axis the general form applies; the ${what} has no symmetry that removes the radial component there.`,
  });
  const axisZero = (argument: string): SpecialForm => ({
    id: 'axis', condition: 'P lies on the z-axis (r = 0)', lhsArgs: ['r = 0', 'z'], terms: [], zero: true,
    argument,
    explanation: `This holds only on the axis (where e_r and e_φ are undefined). Off the axis the general form applies and ${L} need not vanish.`,
  });
  switch (source.kind) {
    case 'sphere':
      if (Math.hypot(x, y, z) < EPS)
        out.push({
          id: 'centre', condition: 'P is the centre O', lhsArgs: ['O'], terms: [], zero: true,
          argument: 'Every plane through O contains P = O and leaves the sphere unchanged. Three mutually perpendicular ones (x = 0, y = 0, z = 0) reverse E_x, E_y and E_z in turn, so all three vanish.',
          explanation: 'This holds only at the centre, where e_r, θ and φ are undefined. Elsewhere the general form E_r(r) e_r applies.',
        });
      break;
    case 'cylinder':
      if (onAxis) out.push(axisZero('Every plane containing the z-axis contains P and leaves the cylinder unchanged: x = 0 and y = 0 eliminate E_x and E_y, and z = z_P eliminates E_z.'));
      break;
    case 'rod':
      if (onZ0)
        out.push({
          id: 'midplane', condition: 'P lies in the midplane z = 0', lhsArgs: ['r', 'φ', '0'], terms: [term('r', 'r', '0')],
          argument: 'Reflection in z = 0 swaps the rod’s two ends, so it leaves the rod unchanged, and it fixes P. Its normal is e_z, so E_z reverses and vanishes at P.',
          explanation: inPlane(L, 'z', 'z = 0', 'z'),
        });
      if (onAxis) out.push(axisAlongZ('finite rod'));
      break;
    case 'disc':
      if (onZ0)
        out.push({
          id: 'midplane', condition: 'P lies in the plane z = 0, outside the rim', lhsArgs: ['r', 'φ', '0'], terms: [term('r', 'r', '0')],
          argument: 'Reflection in z = 0 leaves the disc (which lies in that plane) unchanged and fixes P. Its normal is e_z, so E_z reverses and vanishes at P.',
          explanation: inPlane(L, 'z', 'z = 0', 'z'),
        });
      if (onAxis) out.push(axisAlongZ('disc'));
      break;
    case 'strip':
      if (Math.abs(y) < EPS)
        out.push({
          id: 'stripCentre', condition: 'P lies in the strip’s central plane y = 0', lhsArgs: ['x', '0', 'z'], terms: [term('z', '0', 'z')],
          argument: 'Reflection in y = 0 swaps the strip’s two edges, so it leaves the strip unchanged, and it fixes P. Its normal is e_y, so E_y reverses and vanishes at P.',
          explanation: inPlane(L, 'y', 'y = 0', 'y'),
        });
      if (onZ0)
        out.push({
          id: 'stripPlane', condition: 'P lies in the plane z = 0, beside the strip', lhsArgs: ['x', 'y', '0'], terms: [term('y', 'y', '0')],
          argument: 'Reflection in z = 0 leaves the strip (which lies in that plane) unchanged and fixes P. Its normal is e_z, so E_z reverses and vanishes at P.',
          explanation: inPlane(L, 'z', 'z = 0', 'z'),
        });
      break;
    case 'wire':
      if (onAxis)
        out.push(axisZero('Every plane containing the z-axis contains P and leaves the axial current unchanged. Reflection in x = 0 reverses B_y and B_z (parallel to that mirror); reflection in y = 0 reverses B_x and B_z. The axis lies inside the conductor (a volume current), so B is defined there and equals 0.'));
      break;
    case 'toroid':
      if (onAxis)
        out.push(axisZero('Every plane containing the z-axis contains P and leaves the poloidal winding unchanged. Reflection in x = 0 reverses B_y and B_z (parallel to that mirror); reflection in y = 0 reverses B_x and B_z. So B = 0 on the axis.'));
      break;
    case 'loop':
    case 'finiteSolenoid': {
      const what = source.kind === 'loop' ? 'loop' : 'finite solenoid';
      if (onZ0)
        out.push({
          id: 'midplane', condition: 'P lies in the midplane z = 0', lhsArgs: ['r', 'φ', '0'], terms: [term('z', 'r', '0')],
          argument: `Reflection in z = 0 ${source.kind === 'loop' ? 'maps the loop onto itself' : 'swaps the solenoid’s two ends'} and keeps the azimuthal current (e_φ lies in the mirror), and it fixes P. ${B_RULE} So B_r (and B_φ) vanish at P. No current reversal is needed here.`,
          explanation: inPlane(L, 'r', 'z = 0', 'z'),
        });
      if (onAxis)
        out.push(axisAlongZ(what, ' Each of them reverses the circulating current, so each is combined with current reversal (as for B_φ); the combined operation reverses the component perpendicular to its mirror.'));
      break;
    }
    case 'sheet':
    case 'currentSheet':
    case 'solenoid':
      break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Plain-text rendering (tests, aria labels) and the Cartesian equivalent
// ---------------------------------------------------------------------------

export const termText = (L: string, t: Term) => `${L}_${t.sub}(${t.args.join(', ')}) e_${t.sub}`;

export function formulaText(L: string, terms: Term[], lhsArgs?: string[], zero = false): string {
  const lhs = lhsArgs && lhsArgs.length ? `${L}(${lhsArgs.join(', ')})` : L;
  return `${lhs} = ${zero || !terms.length ? '0' : terms.map((t) => termText(L, t)).join(' + ')}`;
}

export const generalFormulaText = (f: FieldForm) => formulaText(f.letter, f.terms);

/**
 * The same general field written in Cartesian components. The natural basis
 * vectors turn with position, so each Cartesian component picks up
 * position-dependent direction factors (x/r, y/r, …).
 */
export function cartesianEquivalent(f: FieldForm): { lines: string[]; where: string } | null {
  if (f.system === 'cartesian') return null;
  const L = f.letter;
  const fn = (sub: string) => {
    const t = f.terms.find((x) => x.sub === sub);
    return t ? `${L}_${sub}(${t.args.join(', ')})` : null;
  };
  const sum = (parts: [string | null, string, 1 | -1][]) => {
    const p = parts.filter(([F]) => F);
    if (!p.length) return '0';
    return p.map(([F, factor, sg], i) => `${i === 0 ? (sg < 0 ? '−' : '') : sg < 0 ? ' − ' : ' + '}${F}${factor ? ' · ' + factor : ''}`).join('');
  };
  if (f.system === 'spherical') {
    const Fr = fn('r');
    return {
      lines: [`${L}_x = ${sum([[Fr, 'x/r', 1]])}`, `${L}_y = ${sum([[Fr, 'y/r', 1]])}`, `${L}_z = ${sum([[Fr, 'z/r', 1]])}`],
      where: 'where r = √(x² + y² + z²), the distance from O.',
    };
  }
  const Fr = fn('r'), Fp = fn('φ'), Fz = fn('z');
  return {
    lines: [
      `${L}_x = ${sum([[Fr, 'x/r', 1], [Fp, 'y/r', -1]])}`,
      `${L}_y = ${sum([[Fr, 'y/r', 1], [Fp, 'x/r', 1]])}`,
      `${L}_z = ${sum([[Fz, '', 1]])}`,
    ],
    where: 'where r = √(x² + y²), the distance from the z-axis.',
  };
}
