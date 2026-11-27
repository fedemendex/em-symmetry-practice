import { analyzeReflection, accumulate } from './physics/analysis';
import { deduce } from './physics/teaching';
import { BasisKind } from './physics/bases';
import { PlaneSpec, alignedAxis } from './physics/reflection';
import { Source } from './physics/sources';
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
  source: Source;
  P: Vec3;
  plane: PlaneSpec;
  basis: BasisKind;
  candidate: number;
  kept?: PlaneSpec[];
}

export interface Drill {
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

const scn = (source: Source, P: Vec3, plane: PlaneSpec, kept?: PlaneSpec[], basis: BasisKind = 'cartesian'): Scenario => ({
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

