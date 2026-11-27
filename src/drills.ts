import { OperationSpec, analyzeReflection, accumulate } from './physics/analysis';
import { deduce } from './physics/teaching';
import { formulaText, generalForm, generalFormulaText } from './physics/fieldForm';
import { BasisKind } from './physics/bases';
import { Field, MagneticSourceParams, Operation } from './physics/magnetic';
import { PlaneSpec, alignedAxis } from './physics/reflection';
import { AnySource, Source } from './physics/sources';
import { Vec3, dot, fmtVec, scale, sub } from './physics/vec';

export type Reveal = 'pprime' | 'ghost' | 'reflected' | 'kept';

export interface Option {
  label: string;
  correct: boolean;
  feedback: string;
}

export interface Question {
  prompt: string;
  options: Option[];
  explanation: string;
  reveals?: Reveal[];
}

export interface Scenario {
  source: AnySource;
  P: Vec3;
  plane: OperationSpec;
  basis: BasisKind;
  candidate: number;
  kept?: OperationSpec[];
}

export interface Drill {
  /** defaults to 'electric' */
  field?: Field;
  id: string;
  group: string;
  title: string;
  intro: string;
  scenario: Scenario;
  questions: Question[];
}

const axisPlane = (axis: 'x' | 'y' | 'z', d: number): PlaneSpec => ({ normal: { kind: 'axis', axis }, mode: 'manual', manualD: d });
const vecPlane = (v: Vec3, d: number): PlaneSpec => ({ normal: { kind: 'vector', v }, mode: 'manual', manualD: d });
const src = (kind: Source['kind'], a = 1, L = 2): Source => ({ kind, a, L });

const yesNo = (correctYes: boolean, yesFb: string, noFb: string): Option[] => [
  { label: 'Yes', correct: correctYes, feedback: yesFb },
  { label: 'No', correct: !correctYes, feedback: noFb },
];

/** Deterministic shuffle so options don't always appear in the same slot. */
function shuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed + 7;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** CONCLUSION question: forces the learner to name WHICH check failed. */
export function concludeQuestion(sc: Scenario, prefix = ''): Question {
  const r = analyzeReflection(sc.source, sc.P, sc.plane, 'cartesian');
  const al = alignedAxis(r.plane.n);
  const comp = al ? `E_${al.axis}` : 'E·n̂';
  const conclusion = deduce(r, sc.source).steps[3].text;
  const opts: { label: string; key: string }[] = [
    { label: `Yes — ${comp}(P) = 0`, key: 'eliminates' },
    { label: 'Cannot conclude — P moves (P′ ≠ P)', key: 'relates' },
    { label: r.conclusion === 'neither' ? 'Cannot conclude — the source changes AND P moves' : 'Cannot conclude — the source changes', key: r.conclusion === 'neither' ? 'neither' : 'differentSource' },
    { label: `No — ${comp} must be non-zero at P`, key: 'nonzero' },
  ];
  return {
    prompt: `${prefix}Can ${comp} be forced to zero at P?`,
    options: opts.map((o) => ({
      label: o.label,
      correct: o.key === r.conclusion,
      feedback: o.key === 'nonzero'
        ? `A reflection can never prove a component is non-zero; a failed check only means no information. ${conclusion}`
        : conclusion,
    })),
    explanation: conclusion,
  };
}

/** The five standard questions, generated from the physics module so answers are always consistent. */
export function reflectionQuestions(sc: Scenario, seed = 0): Question[] {
  const r = analyzeReflection(sc.source, sc.P, sc.plane, 'cartesian');
  const eq = r.plane.equation;
  const al = alignedAxis(r.plane.n);

  const qSource: Question = {
    prompt: `Reflect in the plane ${eq}. Does the charge distribution stay unchanged?`,
    options: yesNo(
      r.source.invariant,
      r.source.invariant ? `Right. ${r.source.reason}` : `No — ${r.source.reason}`,
      r.source.invariant ? `It does stay unchanged: ${r.source.reason}` : `Right. ${r.source.reason}`,
    ),
    explanation: r.source.reason,
    reveals: ['ghost'],
  };

  const off = r.offset;
  const qFixed: Question = {
    prompt: `Does P = ${fmtVec(sc.P)} stay fixed under reflection in ${eq}?`,
    options: yesNo(
      r.pFixed,
      r.pFixed ? 'Right: P lies on the mirror plane (n·P − d = 0).' : `No: n·P − d = ${off.toFixed(2)} ≠ 0, so P is not on the plane and moves.`,
      r.pFixed ? 'P lies on the mirror plane (n·P − d = 0), so it does not move.' : `Right: n·P − d = ${off.toFixed(2)} ≠ 0.`,
    ),
    explanation: 'A point stays fixed exactly when it lies on the mirror plane.',
  };

  // Where does P move?
  const correctPt = r.Pprime;
  const candidates: Vec3[] = [
    correctPt,
    sc.P,
    sub(sc.P, scale(r.plane.n, 2 * dot(r.plane.n, sc.P))), // reflected in the parallel plane through O
    scale(sc.P, -1),
    sub(sc.P, scale(r.plane.n, dot(r.plane.n, sc.P) - r.plane.d)), // projection onto plane (forgot the 2)
  ];
  const seen = new Set<string>();
  const ptOptions: Option[] = [];
  for (const c of candidates) {
    const label = fmtVec(c);
    if (seen.has(label)) continue;
    seen.add(label);
    const isCorrect = label === fmtVec(correctPt);
    ptOptions.push({
      label: isCorrect && r.pFixed ? `${label} — P stays where it is` : label,
      correct: isCorrect,
      feedback: isCorrect
        ? `Right: P′ = P − 2(n·P − d)n = ${label}.`
        : `Not quite. Use P′ = P − 2(n·P − d)n with n = ${fmtVec(r.plane.n)}, d = ${r.plane.d.toFixed(2)}: P′ = ${fmtVec(correctPt)}.`,
    });
    if (ptOptions.length === 4) break;
  }
  const qWhere: Question = {
    prompt: 'Where does P go? (P′ = ?)',
    options: shuffle(ptOptions, seed),
    explanation: `P′ = ${fmtVec(correctPt)}${r.pFixed ? ' = P.' : '.'}`,
    reveals: ['pprime'],
  };

  // Which direction reverses?
  const fbRev = `E′ = E − 2(E·n̂)n̂: only the component along the normal n̂ = ${fmtVec(r.plane.n)} reverses; directions lying in the mirror plane are unchanged.`;
  const dirOptions: Option[] = al
    ? [
        ...(['x', 'y', 'z'] as const).map((c) => ({
          label: `e_${c}`,
          correct: c === al.axis,
          feedback: c === al.axis ? `Right. ${fbRev}` : `e_${c} lies in the plane ${eq}, so it is unchanged. ${fbRev}`,
        })),
        { label: 'None of them', correct: false, feedback: `The normal direction always reverses. ${fbRev}` },
      ]
    : [
        { label: 'e_x', correct: false, feedback: `For a tilted plane e_x is not the normal: it mixes with other directions. ${fbRev}` },
        { label: 'e_z', correct: false, feedback: `Not e_z by itself. ${fbRev}` },
        { label: `Only the direction along n̂ = ${fmtVec(r.plane.n)}`, correct: true, feedback: `Right. ${fbRev}` },
        { label: 'Every direction', correct: false, feedback: `That would be inversion through a point, not a mirror. ${fbRev}` },
      ];
  const qDir: Question = {
    prompt: 'Which candidate field direction reverses under this reflection?',
    options: dirOptions,
    explanation: fbRev,
    reveals: ['reflected'],
  };

  const qConclude = concludeQuestion(sc);
  return [qSource, qFixed, qWhere, qDir, qConclude];
}

function reflectionDrill(id: string, group: string, title: string, intro: string, sc: Scenario, extra: Question[] = []): Drill {
  return { id, group, title, intro, scenario: sc, questions: [...reflectionQuestions(sc, id.length), ...extra] };
}

const scn = (source: AnySource, P: Vec3, plane: OperationSpec, kept?: OperationSpec[], basis: BasisKind = 'cartesian'): Scenario => ({
  source, P, plane, basis, candidate: 0, kept,
});

/** Two-reflection drills: check each, then ask for the combined allowed directions. */
function combineDrill(id: string, group: string, title: string, intro: string, source: Source, P: Vec3, planes: PlaneSpec[], basis: BasisKind,
  options: Option[], extra: Question[] = []): Drill {
  const per = planes.map((p) => {
    const r = analyzeReflection(source, P, p, basis);
    return {
      prompt: `Is the reflection in ${r.plane.equation} usable at P (source unchanged AND P fixed)?`,
      options: yesNo(
        r.valid,
        r.valid ? `Right: ${r.source.reason} P lies on the plane.` : `No: ${!r.source.invariant ? r.source.reason : 'P does not lie on this plane.'}`,
        r.valid ? `It is usable: ${r.source.reason} P lies on the plane.` : 'Right.',
      ),
      explanation: r.valid ? `Gives ${r.constraint}.` : 'Gives no constraint at P.',
    } as Question;
  });
  const acc = accumulate(source, P, planes, basis);
  const combined: Question = {
    prompt: 'Keeping all these reflections, which directions remain allowed for E at P?',
    options,
    explanation: `${acc.summary} (Rank of the kept normals = ${acc.result.rank}.)`,
    reveals: ['kept'],
  };
  return { id, group, title, intro, scenario: { source, P, plane: planes[planes.length - 1], basis, candidate: 0, kept: planes }, questions: [...per, combined, ...extra] };
}

const G1 = '1 · Axis-aligned basics';
const G2 = '2 · Infinite vs finite';
const G3 = '3 · Special points';
const G4 = '4 · Combining reflections';
const G5 = '5 · Coordinate dependence';
const G6 = '6 · Tilted planes';

const P234: Vec3 = [2, 3, 4];

export const DRILLS: Drill[] = [
  reflectionDrill('strip-x2', G1, 'Strip, plane x = 2', 'Infinite strip (a = 1), P = (2, 3, 4). Mirror plane x = 2.',
    scn(src('strip'), P234, axisPlane('x', 2))),
  reflectionDrill('strip-y0', G1, 'Strip, plane y = 0 (P moves)', 'Same strip and P = (2, 3, 4). Mirror plane y = 0.',
    scn(src('strip'), P234, axisPlane('y', 0))),
  reflectionDrill('strip-y3', G1, 'Strip, plane y = 3 (source changes)', 'Same strip and P = (2, 3, 4). Mirror plane y = 3.',
    scn(src('strip'), P234, axisPlane('y', 3))),

  reflectionDrill('sheet-x', G2, 'Infinite sheet, plane x = 2', 'Infinite sheet in z = 0, P = (2, 1, 1.5). Mirror plane x = 2.',
    scn(src('sheet'), [2, 1, 1.5], axisPlane('x', 2))),
  reflectionDrill('disc-x', G2, 'Finite disc, plane x = 2', 'Disc of radius a = 1 in z = 0, P = (2, 1, 1.5). Same plane x = 2 — but now the source is finite.',
    scn(src('disc'), [2, 1, 1.5], axisPlane('x', 2))),
  reflectionDrill('cyl-z', G2, 'Infinite cylinder, plane z = 3', 'Infinite cylinder (a = 1) along z, P = (1, 2, 3). Mirror plane z = 3.',
    scn(src('cylinder'), [1, 2, 3], axisPlane('z', 3))),
  reflectionDrill('rod-z', G2, 'Finite rod, plane z = 1', 'Finite rod from z = −2 to 2, P = (1, 2, 1). Mirror plane z = 1.',
    scn(src('rod'), [1, 2, 1], axisPlane('z', 1))),

  reflectionDrill('strip-y0-mid', G3, 'Strip midplane: P = (2, 0, 4)', 'Infinite strip (a = 1), P = (2, 0, 4) on the midplane y = 0.',
    scn(src('strip'), [2, 0, 4], axisPlane('y', 0))),
  reflectionDrill('strip-z0', G3, 'Strip plane: P = (2, 3, 0)', 'Infinite strip (a = 1), P = (2, 3, 0): in the plane of the strip but outside it.',
    scn(src('strip'), [2, 3, 0], axisPlane('z', 0))),
  reflectionDrill('rod-mid', G3, 'Rod midplane: P = (1.5, 0, 0)', 'Finite rod (L = 2), P = (1.5, 0, 0) on the perpendicular bisector.',
    scn(src('rod'), [1.5, 0, 0], axisPlane('z', 0))),

  combineDrill('strip-two', G4, 'Strip: x = 2 and y = 0', 'Infinite strip, P = (2, 0, 4). Keep both mirror planes x = 2 and y = 0.',
    src('strip'), [2, 0, 4], [axisPlane('x', 2), axisPlane('y', 0)], 'cartesian', [
      { label: 'Only along e_z (E = E_z e_z)', correct: true, feedback: 'Right: E_x = 0 and E_y = 0 leave only the intersection direction e_z.' },
      { label: 'Any direction in the xy-plane', correct: false, feedback: 'The constraints remove e_x and e_y; what is left is e_z.' },
      { label: 'Any direction', correct: false, feedback: 'Two independent valid reflections remove two directions.' },
      { label: 'E = 0', correct: false, feedback: 'Only two independent constraints: a line remains. E = 0 needs three.' },
    ]),
  combineDrill('strip-repeat', G4, 'Strip: x = 2 kept twice', 'Infinite strip, P = (2, 0, 4). Keep x = 2, then keep x = 2 again.',
    src('strip'), [2, 0, 4], [axisPlane('x', 2), axisPlane('x', 2)], 'cartesian', [
      { label: 'E lies in the plane ⟂ e_x (only E_x = 0)', correct: true, feedback: 'Right: a repeated constraint is redundant — the rank is still 1.' },
      { label: 'Only along e_z', correct: false, feedback: 'The same normal twice does not remove a second direction. Rank = 1.' },
      { label: 'E = 0', correct: false, feedback: 'Repeated constraints never eliminate more directions.' },
    ]),
  combineDrill('disc-axis', G4, 'Disc axis: P = (0, 0, 2)', 'Disc (a = 1), P = (0, 0, 2) on the axis. Keep x = 0 and y = 0.',
    src('disc'), [0, 0, 2], [axisPlane('x', 0), axisPlane('y', 0)], 'cartesian', [
      { label: 'Only along e_z', correct: true, feedback: 'Right: on the axis, E_x = E_y = 0, so E points along the axis.' },
      { label: 'Only along e_r', correct: false, feedback: 'On the z-axis e_r is undefined (r = 0). The allowed direction is e_z.' },
      { label: 'E = 0', correct: false, feedback: 'z = 2 is not a mirror plane of the disc (it does not fix the source), so E_z survives.' },
    ]),
  combineDrill('sphere-two', G4, 'Sphere: two planes through O and P', 'Solid sphere (a = 1), P = (1, 2, 2). Keep two perpendicular planes that both contain the line OP.',
    src('sphere'), [1, 2, 2], [
      { normal: { kind: 'OP', which: 1 }, mode: 'origin', manualD: 0 },
      { normal: { kind: 'OP', which: 2 }, mode: 'origin', manualD: 0 },
    ], 'cartesian', [
      { label: 'Only the radial direction (along OP)', correct: true, feedback: 'Right: both planes contain OP, so their intersection is the radial line.' },
      { label: 'Any direction ⟂ e_r', correct: false, feedback: 'That is the opposite: the two normals (e_φ and e_θ) are what is removed.' },
      { label: 'Any direction', correct: false, feedback: 'Both reflections are valid and independent, so two directions are removed.' },
      { label: 'E = 0', correct: false, feedback: 'Only two independent planes contain OP — no third normal is available.' },
    ], [
      {
        prompt: 'Now add rotational symmetry about O. What follows?',
        options: [
          { label: 'E = E_r(r) e_r', correct: true, feedback: 'Right: rotations about O map any point at radius r to any other, so the radial strength depends only on r.' },
          { label: 'E_r is the same everywhere', correct: false, feedback: 'Rotations cannot change r, so dependence on r remains.' },
          { label: 'E_r depends on r, θ and φ', correct: false, feedback: 'Rotations about every axis through O remove θ and φ dependence.' },
        ],
        explanation: 'Mirror planes fix the direction; continuous rotations remove θ, φ dependence.',
      },
    ]),

  {
    id: 'rod-translate', group: G5, title: 'Finite rod: translations', intro: 'Finite rod from z = −2 to 2, P = (1, 0, 0.5). Think about continuous symmetries, not mirror planes.',
    scenario: scn(src('rod'), [1, 0, 0.5], { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0 }, undefined, 'cylindrical'),
    questions: [
      {
        prompt: 'Is translation along z by an arbitrary distance a symmetry of the finite rod?',
        options: yesNo(false, 'No: shifting moves the ends z = ±L. Only an infinitely long line or cylinder is unchanged.', 'Right: the ends at z = ±L would move.'),
        explanation: 'Finite objects are not translation-invariant.',
      },
      {
        prompt: 'Which cylindrical coordinates may E still depend on?',
        options: [
          { label: 'r and z', correct: true, feedback: 'Right: rotation about z removes φ; nothing removes z.' },
          { label: 'r only', correct: false, feedback: 'That would need translation invariance along z, which a finite rod lacks.' },
          { label: 'z only', correct: false, feedback: 'Moving away from the rod changes the field: r-dependence remains.' },
          { label: 'r, φ and z', correct: false, feedback: 'Rotation about the z-axis is a symmetry, so φ-dependence is removed.' },
        ],
        explanation: 'Rod: rotations about z only → E(r, z).',
      },
      {
        prompt: 'The plane containing the z-axis and P gives E_φ = 0. Does that, by itself, show E is independent of φ?',
        options: [
          { label: 'No — φ-independence comes from rotational symmetry', correct: true, feedback: 'Right: a vanishing component and independence from a coordinate are different statements with different symmetry origins.' },
          { label: 'Yes — a zero component means no dependence', correct: false, feedback: 'No: E_φ = 0 says nothing about how E_r and E_z vary with φ. That needs rotation invariance.' },
        ],
        explanation: 'Keep component elimination (mirrors) separate from coordinate dependence (continuous symmetries).',
      },
    ],
  },
  {
    id: 'strip-dependence', group: G5, title: 'Strip: what dependence survives?', intro: 'Infinite strip (a = 1), P = (2, 3, 4).',
    scenario: scn(src('strip'), P234, axisPlane('x', 2)),
    questions: [
      {
        prompt: 'Which translations leave the infinite strip unchanged?',
        options: [
          { label: 'Along x only', correct: true, feedback: 'Right: the strip is infinite along x but has finite width in y and sits in z = 0.' },
          { label: 'Along x and y', correct: false, feedback: 'The strip has finite width 2a in y; that is the infinite sheet.' },
          { label: 'None', correct: false, feedback: 'It is infinite along x, so any x-translation maps it to itself.' },
        ],
        explanation: 'Translation along x only.',
      },
      {
        prompt: 'E_x = 0 everywhere (planes x = const). Which coordinates may E depend on?',
        options: [
          { label: 'y and z', correct: true, feedback: 'Right: x-translation invariance removes x; y and z remain.' },
          { label: 'z only', correct: false, feedback: 'Translation along y is not a symmetry (finite width), so y-dependence remains.' },
          { label: 'x, y and z', correct: false, feedback: 'Translation along x is a symmetry, so x-dependence is removed.' },
        ],
        explanation: 'E = E_y(y, z) e_y + E_z(y, z) e_z.',
      },
    ],
  },

  {
    id: 'rod-form', group: G5, title: 'Rod: general form vs the midplane',
    intro: 'Finite rod from z = −2 to 2, P = (1.5, 0, 0) in the midplane. Separate the GENERAL field form (all of space) from what holds only at points like this P.',
    scenario: scn(src('rod'), [1.5, 0, 0], axisPlane('z', 0), undefined, 'cylindrical'),
    questions: [
      {
        prompt: 'Combining all symmetries of the finite rod, what is the general symmetry-reduced field form?',
        options: [
          { label: generalFormulaText(generalForm('rod')), correct: true, feedback: 'Right: a meridional reflection eliminates E_φ; rotations about z remove φ-dependence; nothing removes z.' },
          { label: formulaText('E', [{ sub: 'r', args: ['r'] }]), correct: false, feedback: 'That is the infinite cylinder. A finite rod has no translation symmetry along z, so E_z and z-dependence remain possible.' },
          { label: formulaText('E', [{ sub: 'r', args: ['r', 'z'] }]), correct: false, feedback: 'E_z is not eliminated in general: only the mirror z = 0 removes it, and only at points in that plane.' },
          { label: formulaText('E', [{ sub: 'r', args: ['r', 'φ', 'z'] }, { sub: 'φ', args: ['r', 'φ', 'z'] }, { sub: 'z', args: ['r', 'φ', 'z'] }]), correct: false, feedback: 'Rotations about the z-axis remove φ-dependence, and the meridional mirror eliminates E_φ.' },
        ],
        explanation: 'General: E = E_r(r, z) e_r + E_z(r, z) e_z.',
      },
      {
        prompt: 'P lies in the midplane z = 0. What does the mirror z = 0 add AT THIS P?',
        options: [
          { label: formulaText('E', [{ sub: 'r', args: ['r', '0'] }], ['r', 'φ', '0']), correct: true, feedback: 'Right: in the plane z = 0 the reflection eliminates E_z. Off that plane E_z(r, z) remains possible.' },
          { label: 'E_z = 0 everywhere, so E = E_r(r) e_r', correct: false, feedback: 'A zero on one plane is not a zero everywhere: z = 0 fixes only the points in that plane.' },
          { label: 'Nothing: E_z survives here', correct: false, feedback: 'z = 0 swaps the rod’s ends (source unchanged) and fixes P, so it eliminates E_z at P.' },
        ],
        explanation: 'Reflection in z = 0 eliminates E_z at points in this plane. It does not remove the general dependence on z.',
      },
    ],
  },
  reflectionDrill('cyl-tilt', G6, 'Cylinder: plane containing the z-axis and P', 'Infinite cylinder, P = (1, 1, 2). The mirror plane contains the z-axis and P, so its normal is tilted from the x and y axes.',
    { ...scn(src('cylinder'), [1, 1, 2], vecPlane([-1, 1, 0], 0)), basis: 'cartesian' },
    [
      {
        prompt: 'In Cartesian components, what does E·n̂ = 0 say here?',
        options: [
          { label: 'E_x = 0', correct: false, feedback: 'n̂ = (−0.71, 0.71, 0) is not along e_x. The components mix.' },
          { label: 'E_y = 0', correct: false, feedback: 'n̂ is not along e_y. The components mix.' },
          { label: 'E_x = E_y', correct: true, feedback: 'Right: −0.71E_x + 0.71E_y = 0. In cylindrical components this is simply E_φ = 0.' },
          { label: 'E_x = −E_y', correct: false, feedback: 'Check the sign: n̂ = (−1, 1, 0)/√2 gives −E_x + E_y = 0.' },
        ],
        explanation: 'Tilted normal ⇒ a linear combination of Cartesian components vanishes. In the cylindrical basis it is E_φ = 0.',
      },
    ]),
  reflectionDrill('sheet-tilt', G6, 'Sheet: tilted vertical plane', 'Infinite sheet, P = (1, −1, 2). Mirror plane through O with normal (1, 1, 0)/√2.',
    scn(src('sheet'), [1, -1, 2], vecPlane([1, 1, 0], 0))),
  reflectionDrill('strip-tilt', G6, 'Strip: tilted plane through P', 'Infinite strip, P = (1, 1, 1). Mirror plane through P with normal (1, 1, 0)/√2.',
    scn(src('strip'), [1, 1, 1], { normal: { kind: 'vector', v: [1, 1, 0] }, mode: 'throughP', manualD: 0 })),
];


// ---------------------------------------------------------------------------
// Magnetic guided exercises (A–E). Questions are generated from the physics
// module, one prediction at a time: SOURCE → POINT → COMPONENTS → CONCLUSION.
// ---------------------------------------------------------------------------

const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function magneticQuestions(sc: Scenario): Question[] {
  const r = analyzeReflection(sc.source, sc.P, sc.plane, sc.basis);
  const ded = deduce(r, sc.source);
  const eq = r.plane.equation;
  const opPhrase = r.op === 'reflect' ? `Reflect in ${eq}` : `Reverse all currents, then reflect in ${eq}`;
  const g = r.source.geometry!;
  const cur = r.source.currents!;

  const qGeom: Question = {
    prompt: `${opPhrase}. Do the currents occupy the same places as before (source geometry)?`,
    options: yesNo(g.ok, g.ok ? `Right. ${g.reason}` : `No — ${g.reason}`, g.ok ? `It does: ${g.reason}` : `Right. ${g.reason}`),
    explanation: g.reason,
    reveals: ['ghost'],
  };

  const key = !g.ok ? 'moved' : cur.state;
  const completeOpts: { label: string; k: string }[] = [
    { label: 'Yes — same places, same current directions', k: 'same' },
    { label: 'No — same places, but every current is reversed', k: 'reversed' },
    ...(key === 'different' ? [{ label: 'No — same places, but the currents point in other directions', k: 'different' }] : []),
    { label: 'No — the currents are now in different places', k: 'moved' },
  ];
  const qComplete: Question = {
    prompt: 'Is the COMPLETE current distribution — positions AND directions — unchanged?',
    options: completeOpts.map((o) => ({
      label: o.label,
      correct: o.k === key,
      feedback: `${ded.steps[0].text}`,
    })),
    explanation: ded.steps[0].text,
  };

  const qPoint: Question = {
    prompt: `Does P = ${fmtVec(sc.P)} stay fixed (P′ = P)?`,
    options: yesNo(r.pFixed, ded.steps[1].text, ded.steps[1].text),
    explanation: ded.steps[1].text,
    reveals: ['pprime'],
  };

  const B = (sub: string) => `B_${sub}`;
  const rev = r.components.filter((c) => c.status === 'reverses').map((c) => B(c.basis.sub));
  const unch = r.components.filter((c) => c.status === 'unchanged').map((c) => B(c.basis.sub));
  const rule = r.op === 'reflect'
    ? 'Reflection alone: B is axial, so components parallel to the mirror reverse and the normal component is unchanged.'
    : 'Reverse + reflect: components parallel to the mirror are unchanged and the normal component reverses.';
  const qComp: Question = {
    prompt: 'Which hypothetical B components reverse under this operation?',
    options: [
      { label: listJoin(rev), correct: true, feedback: `Right. ${rule}` },
      { label: listJoin(unch), correct: false, feedback: `That is the opposite rule. ${rule}` },
      { label: 'None of them', correct: false, feedback: rule },
      { label: 'All three', correct: false, feedback: `That would be B → −B (current reversal alone). ${rule}` },
    ],
    explanation: rule,
    reveals: ['reflected'],
  };

  const zeroRev = `${rev.join(' = ')} = 0`;
  const zeroUnch = `${unch.join(' = ')} = 0`;
  const remain = (xs: string[]) => (xs.length === 1 ? `only ${xs[0]} remains possible` : `${listJoin(xs)} remain possible`);
  const conclKey = r.conclusion;
  const conclusionText = ded.steps[3].text;
  const qConclude: Question = {
    prompt: 'Conclusion: which components must vanish at P?',
    options: [
      { label: `${zeroRev} — ${remain(unch)}`, correct: conclKey === 'eliminates', feedback: conclusionText },
      { label: `${zeroUnch} — ${remain(rev)}`, correct: false, feedback: `That applies the wrong component rule for this operation. ${conclusionText}` },
      { label: 'Cannot conclude — the current source changes', correct: conclKey === 'differentSource' || conclKey === 'neither', feedback: conclusionText },
      { label: 'Cannot conclude — P moves', correct: conclKey === 'relates', feedback: conclusionText },
    ],
    explanation: conclusionText,
    reveals: ['kept'],
  };
  return [qGeom, qComplete, qPoint, qComp, qConclude];
}

const mag = (kind: MagneticSourceParams['kind'], a = 1, L = 2, b = 0.5): MagneticSourceParams => ({ kind, a, L, b });
const opPlane = (axis: 'x' | 'y' | 'z', d: number, op: Operation = 'reflect'): OperationSpec => ({ ...axisPlane(axis, d), op });
const MG = 'Magnetic · guided exercises A–E';
const PM: Vec3 = [2, 0, 1];

function magneticDrill(id: string, title: string, intro: string, sc: Scenario, extra: Question[] = []): Drill {
  return { field: 'magnetic', id, group: MG, title, intro, scenario: sc, questions: [...magneticQuestions(sc), ...extra] };
}

export const MAGNETIC_DRILLS: Drill[] = [
  magneticDrill('m-wire', 'A · Straight wire, mirror y = 0',
    'Infinite straight conductor along z (radius 0.5) with axial current along +z. P = (2, 0, 1). Cartesian components.',
    scn(mag('wire', 0.5), PM, opPlane('y', 0)), [
      {
        prompt: 'At this P, which cylindrical component is B_y?',
        options: [
          { label: 'B_r', correct: false, feedback: 'At P = (2, 0, 1), e_r = e_x (pointing away from the z-axis). e_y is the azimuthal direction here.' },
          { label: 'B_φ', correct: true, feedback: 'Right: at P = (2, 0, 1), e_φ = e_y, so B_y is the azimuthal component B_φ at this point.' },
          { label: 'B_z', correct: false, feedback: 'e_z is the same in both bases; e_y is the azimuthal direction e_φ here.' },
        ],
        explanation: 'At this P, B_y = B_φ: only the azimuthal direction remains possible.',
      },
    ]),
  magneticDrill('m-loop-1', 'B · Loop (1/2): reflect in y = 0',
    'Circular loop, radius 1, in z = 0, current along +e_φ. P = (2, 0, 1). Cylindrical components (at this P: e_r = e_x, e_φ = e_y). Reflection alone.',
    scn(mag('loop'), PM, opPlane('y', 0), undefined, 'cylindrical')),
  magneticDrill('m-loop-2', 'B · Loop (2/2): reverse currents, then reflect',
    'Same loop and P. Now reverse every current first, then reflect in y = 0. For steady currents, reversing every current reverses B. Combining this with reflection can restore the original current source.',
    scn(mag('loop'), PM, opPlane('y', 0, 'reverseReflect'), undefined, 'cylindrical')),
  magneticDrill('m-sol-inf', 'C · Infinite solenoid, mirror z = 1',
    'Infinite ideal solenoid, radius 1, along z. P = (2, 0, 1). Cylindrical components. Mirror z = 1 (through P, perpendicular to the axis).',
    scn(mag('solenoid'), PM, opPlane('z', 1), undefined, 'cylindrical')),
  magneticDrill('m-sol-fin', 'C · Finite solenoid, mirror z = 1',
    'Finite ideal solenoid, radius 1, ends at z = −2 and z = 2. Same P = (2, 0, 1) and the same mirror z = 1 — but now the source is finite.',
    scn(mag('finiteSolenoid', 1, 2), PM, opPlane('z', 1), undefined, 'cylindrical')),
  magneticDrill('m-sol-fin-v', 'C · Finite solenoid: reverse + vertical mirror',
    'Same finite solenoid and P. The z = 1 mirror failed, so try a different route: reverse all currents, then reflect in the vertical plane y = 0 (it contains the axis and P).',
    scn(mag('finiteSolenoid', 1, 2), PM, opPlane('y', 0, 'reverseReflect'), undefined, 'cylindrical')),
  magneticDrill('m-sheet', 'D · Current sheet, mirror y = 3',
    'Infinite current sheet in z = 0, current along +x. P = (2, 3, 1). Cartesian components.',
    scn(mag('currentSheet'), [2, 3, 1], opPlane('y', 3))),
  magneticDrill('m-toroid', 'E · Toroid, mirror through the axis and P',
    'Toroidal solenoid: centre circle radius 2 in z = 0, tube radius 0.6. P = (2, 0, 0.3), off the axis and away from the winding (inside the tube). Mirror y = 0 contains the z-axis and P. Cylindrical components.',
    scn(mag('toroid', 2, 2, 0.6), [2, 0, 0.3], { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0, op: 'reflect' }, undefined, 'cylindrical'), [
      {
        prompt: 'How do the toroid’s current arrows differ from the circular loop’s?',
        options: [
          { label: 'Toroid: around the tube’s cross-section; loop: around the z-axis', correct: true, feedback: 'Right. The toroid’s current is poloidal (in each (r, z) half-plane, around the tube); the loop’s current is azimuthal (along e_φ).' },
          { label: 'Both circulate around the z-axis', correct: false, feedback: 'Only the loop does. Look at the arrows: the toroid’s winding goes around the tube, in planes that contain the z-axis.' },
          { label: 'Toroid: along the z-axis; loop: around the z-axis', correct: false, feedback: 'The toroid’s current winds around the tube, alternately up and down, never along the z-axis as a whole.' },
        ],
        explanation: 'Poloidal (toroid) vs azimuthal (loop) current.',
      },
      {
        prompt: 'So why does the same mirror (through the axis) fail for the loop but work for the toroid?',
        options: [
          { label: 'It reverses an azimuthal current but keeps a poloidal one', correct: true, feedback: 'Right. A mirror containing the axis reverses circulation around the axis (loop: current reversed), but maps each (r, z) winding onto an identical winding (toroid: unchanged).' },
          { label: 'The toroid has a different geometry, so the mirror misses it', correct: false, feedback: 'Both geometries are unchanged by this mirror. The difference is entirely in the current directions.' },
          { label: 'It works for both', correct: false, feedback: 'For the loop the same circle carries the opposite current: a changed source (exercise B).' },
        ],
        explanation: 'Same geometry check, different current check. Never infer magnetic symmetry from the conductor’s shape alone.',
      },
    ]),
  {
    field: 'magnetic', id: 'm-loop-form', group: MG, title: 'F · Loop: symmetry-reduced field form',
    intro: 'Circular loop, radius 1, in z = 0, current along +e_φ. P = (2, 0, 0) in the loop’s plane. Put the whole symmetry argument together.',
    scenario: scn(mag('loop'), [2, 0, 0], opPlane('z', 0), undefined, 'cylindrical'),
    questions: [
      {
        prompt: 'What is the general symmetry-reduced form of the loop’s field?',
        options: [
          { label: generalFormulaText(generalForm('loop')), correct: true, feedback: 'Right: reverse-currents-then-reflect in a meridional plane eliminates B_φ; rotations about z remove φ-dependence; z-dependence remains.' },
          { label: formulaText('B', [{ sub: 'φ', args: ['r', 'z'] }]), correct: false, feedback: 'That is the toroid. For the loop the meridional mirror reverses the current, and after current reversal B_φ (not B_r, B_z) is the one eliminated.' },
          { label: formulaText('B', [{ sub: 'z', args: ['r'] }]), correct: false, feedback: 'That is the infinite solenoid. A single loop has no translation symmetry along z.' },
        ],
        explanation: 'General: B = B_r(r, z) e_r + B_z(r, z) e_z.',
      },
      {
        prompt: 'Which operation eliminates B_φ for the loop?',
        options: [
          { label: 'Reverse all currents, then reflect in the plane through the axis and P', correct: true, feedback: 'Right: reflection alone reverses the circulating current; reversing currents restores the source, and the combined operation reverses B_φ.' },
          { label: 'Reflection alone in the plane through the axis and P', correct: false, feedback: 'That reflection reverses the loop’s current, so it gives a different source and proves nothing by itself.' },
          { label: 'Rotation about the z-axis', correct: false, feedback: 'Rotations remove φ-DEPENDENCE; they do not eliminate a component.' },
        ],
        explanation: 'Component elimination needs the current-reversal argument; coordinate independence comes from rotations.',
      },
      {
        prompt: 'P is in the midplane z = 0. What extra simplification holds here?',
        options: [
          { label: formulaText('B', [{ sub: 'z', args: ['r', '0'] }], ['r', 'φ', '0']), correct: true, feedback: 'Right: reflection in z = 0 keeps the loop and its current, and reverses the B components parallel to the mirror, so B_r = 0 in this plane only.' },
          { label: 'B_r = 0 everywhere', correct: false, feedback: 'Only points in z = 0 are fixed by that mirror. Above and below the loop B_r is generally non-zero.' },
          { label: formulaText('B', [{ sub: 'r', args: ['r', '0'] }], ['r', 'φ', '0']), correct: false, feedback: 'B is an axial vector: the mirror z = 0 reverses the components PARALLEL to it (B_r, B_φ), not B_z.' },
        ],
        explanation: 'Reflection in z = 0 eliminates B_r at points in this plane. It does not remove the general dependence on z.',
      },
    ],
  },
  {
    field: 'magnetic', id: 'm-toroid-form', group: MG, title: 'F · Toroid: what symmetry does and does not give',
    intro: 'Toroidal solenoid: centre circle radius 2 in z = 0, tube radius 0.6. P = (2, 0, 0.3) inside the tube.',
    scenario: scn(mag('toroid', 2, 2, 0.6), [2, 0, 0.3], { normal: { kind: 'zAxisAndP' }, mode: 'throughP', manualD: 0, op: 'reflect' }, undefined, 'cylindrical'),
    questions: [
      {
        prompt: 'What is the general symmetry-reduced form of the toroid’s field?',
        options: [
          { label: generalFormulaText(generalForm('toroid')), correct: true, feedback: 'Right: the meridional mirror keeps the poloidal winding and eliminates B_r and B_z; rotations remove φ; nothing removes z.' },
          { label: formulaText('B', [{ sub: 'φ', args: ['r'] }]), correct: false, feedback: 'No symmetry of the toroid is a translation along z, so z-dependence is not removed by symmetry.' },
          { label: formulaText('B', [{ sub: 'r', args: ['r', 'z'] }, { sub: 'z', args: ['r', 'z'] }]), correct: false, feedback: 'That is the loop. The toroid’s current is poloidal, so the same mirror eliminates B_r and B_z instead.' },
        ],
        explanation: 'General: B = B_φ(r, z) e_φ.',
      },
      {
        prompt: 'Where does B_φ = μ₀NI/(2πr) inside the tube come from?',
        options: [
          { label: 'Ampère’s law applied after the symmetry argument', correct: true, feedback: 'Right: symmetry gives B_φ(r, z) e_φ; Ampère’s law around a circle r = const then shows B_φ does not depend on z inside the tube.' },
          { label: 'From the symmetry argument alone', correct: false, feedback: 'Symmetry alone leaves B_φ(r, z). The 1/r law, and its z-independence, need Ampère’s law.' },
        ],
        explanation: 'Symmetry first, then Ampère’s law.',
      },
    ],
  },
];

/** Electric drills keep their order; magnetic drills follow and are shown only in Magnetic mode. */
DRILLS.push(...MAGNETIC_DRILLS);
export const drillField = (d: Drill): Field => d.field ?? 'electric';
