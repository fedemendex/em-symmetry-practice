import { Question, Scenario, concludeQuestion } from './drills';
import { analyzeReflection } from './physics/analysis';
import { PlaneSpec, alignedAxis } from './physics/reflection';
import { Source } from './physics/sources';
import { deduce } from './physics/teaching';
import { formulaText, generalForm, generalFormulaText } from './physics/fieldForm';
import { Vec3, fmtVec } from './physics/vec';

export interface GuidePage {
  title: string;
  intro: string;
  scenario: Scenario & { hidePlane?: boolean };
  questions: Question[];
  /** shown after all questions on the page are answered */
  takeaway: string;
  /** reflection pages: whether the result panel should show the four-step argument */
  isReflection: boolean;
}

const sphere: Source = { kind: 'sphere', a: 1, L: 2 };
const P: Vec3 = [2, 0, 0];
const plane = (axis: 'x' | 'y' | 'z', d: number): PlaneSpec => ({ normal: { kind: 'axis', axis }, mode: 'manual', manualD: d });

/** SOURCE → POINT → COMPONENT → CONCLUSION, each a prediction before the reveal. */
export function guideQuestions(sc: Scenario): Question[] {
  const r = analyzeReflection(sc.source, sc.P, sc.plane, 'cartesian');
  const ded = deduce(r, sc.source);
  const eq = r.plane.equation;
  const al = alignedAxis(r.plane.n)!;
  return [
    {
      prompt: `1 · SOURCE — Predict: after reflecting in ${eq}, does the reflected sphere coincide with the original?`,
      options: [
        { label: 'Yes, it lands exactly on itself', correct: r.source.invariant, feedback: ded.steps[0].text },
        { label: 'No, it lands somewhere else', correct: !r.source.invariant, feedback: ded.steps[0].text },
      ],
      explanation: ded.steps[0].text,
      reveals: ['ghost'],
    },
    {
      prompt: `2 · POINT — Predict: does P′ coincide with P = ${fmtVec(sc.P)}?`,
      options: [
        { label: 'Yes, P′ = P', correct: r.pFixed, feedback: ded.steps[1].text },
        { label: 'No, P moves', correct: !r.pFixed, feedback: ded.steps[1].text },
      ],
      explanation: ded.steps[1].text,
      reveals: ['pprime'],
    },
    {
      prompt: `3 · COMPONENT — Which field component reverses under the mirror ${eq}?`,
      options: (['x', 'y', 'z'] as const).map((c) => ({
        label: `E_${c}`,
        correct: c === al.axis,
        feedback: c === al.axis
          ? `${ded.steps[2].text} (Reversing is not the same as vanishing — that is step 4.)`
          : `E_${c} lies parallel to the mirror ${eq}, so it is unchanged. ${ded.steps[2].text}`,
      })),
      explanation: ded.steps[2].text,
      reveals: ['reflected'],
    },
    concludeQuestion(sc, '4 · CONCLUSION — '),
  ];
}

const reflPage = (title: string, intro: string, p: PlaneSpec, keptBefore: PlaneSpec[]): GuidePage => {
  const scenario: Scenario = { source: sphere, P, plane: p, basis: 'cartesian', candidate: 0, kept: keptBefore };
  const r = analyzeReflection(sphere, P, p, 'cartesian');
  return {
    title, intro, scenario, questions: guideQuestions(scenario), isReflection: true,
    takeaway: deduce(r, sphere).establishes,
  };
};

const Y0 = plane('y', 0);
const Z0 = plane('z', 0);

export const GUIDE: GuidePage[] = [
  reflPage('Mirror x = 0', 'Solid sphere of radius 1 centred at O, P = (2, 0, 0). We use Cartesian components E_x, E_y, E_z throughout. First mirror: the plane x = 0 (normal along x, parallel to the yz-plane).', plane('x', 0), []),
  reflPage('Mirror y = 0', 'Same sphere and P. Now the plane y = 0 (normal along y, parallel to the xz-plane). It passes through O and through P.', Y0, []),
  reflPage('Mirror z = 0', 'Now z = 0 (normal along z, parallel to the xy-plane). The mirror y = 0 from the previous step is kept.', Z0, [Y0]),
  reflPage('Mirror x = 2', 'Finally x = 2: a plane chosen to pass through P. Kept so far: y = 0 and z = 0. "Through P" guarantees P stays fixed — does it guarantee the charges stay unchanged?', plane('x', 2), [Y0, Z0]),
  {
    title: 'Combine the kept mirrors',
    intro: 'Only y = 0 and z = 0 passed both checks. x = 0 failed the POINT check and x = 2 failed the SOURCE check, so they add nothing.',
    scenario: { source: sphere, P, plane: Z0, basis: 'cartesian', candidate: 0, kept: [Y0, Z0], hidePlane: true },
    isReflection: false,
    questions: [
      {
        prompt: 'Predict: with E_y(P) = 0 and E_z(P) = 0, which directions remain possible for E at P?',
        options: [
          { label: 'Only the x-direction', correct: true, feedback: 'E_y = 0 and E_z = 0 at P. Only the x-direction remains possible. At P = (2, 0, 0) that is the radial direction (along OP).' },
          { label: 'Any direction in the yz-plane', correct: false, feedback: 'The opposite: the y- and z-directions are the ones ruled out. Only the x-direction remains.' },
          { label: 'Any direction', correct: false, feedback: 'Two independent valid mirrors rule out two directions. Only the x-direction remains.' },
          { label: 'E = 0', correct: false, feedback: 'E_x was never ruled out: x = 0 moved P, and x = 2 changed the sphere. Only the x-direction remains.' },
        ],
        explanation: 'Only the x-direction remains.',
      },
    ],
    takeaway: 'At this point, only the x-direction remains possible. This is the radial direction here. This is a statement about the field DIRECTION at P = (2, 0, 0) only — it says nothing yet about how strong E is, or how E changes from point to point.',
  },
  {
    title: 'A different symmetry: rotations',
    intro: 'Mirrors told us the direction at one point. Coordinate dependence needs a different tool: continuous rotations about O, which leave the sphere unchanged.',
    scenario: { source: sphere, P, plane: Z0, basis: 'cartesian', candidate: 0, kept: [Y0, Z0], hidePlane: true },
    isReflection: false,
    questions: [
      {
        prompt: 'Rotate the whole picture by 90° about the z-axis: the sphere is unchanged, and P = (2, 0, 0) is carried to Q = (0, 2, 0). Predict the field at Q.',
        options: [
          { label: 'Same strength as at P, pointing along the y-direction (radial at Q)', correct: true, feedback: 'The rotated source is the same source, so the rotated field is the same field: the arrow at P rotates into an equally long arrow at Q, pointing away from O.' },
          { label: 'Along the x-direction, like at P', correct: false, feedback: 'The field arrow rotates with everything else. At Q the radial direction is the y-direction.' },
          { label: 'Nothing can be said: Q is a different point', correct: false, feedback: 'A continuous symmetry of the source DOES relate different points — that is exactly how it constrains coordinate dependence.' },
        ],
        explanation: 'Rotations carry the field at P to the field at Q.',
      },
      {
        prompt: 'At P we found E_y = 0. Does that mean the field is independent of the coordinate y?',
        options: [
          { label: 'No — a zero component is not independence from a coordinate', correct: true, feedback: 'E_y(P) = 0 is about one component at one point. E = E_r(r) e_r does depend on y, through r = √(x² + y² + z²).' },
          { label: 'Yes — E_y = 0 removes y-dependence', correct: false, feedback: 'No. A component vanishing (from a mirror) and a coordinate dropping out (from a continuous symmetry) are different statements.' },
        ],
        explanation: 'Components vs coordinates.',
      },
      {
        prompt: 'Putting the mirrors and the rotations together: what is the sphere’s symmetry-reduced field form (valid everywhere except O)?',
        options: [
          { label: generalFormulaText(generalForm('sphere')), correct: true, feedback: 'Right: mirrors through O and P eliminate E_θ and E_φ; rotations about O remove θ- and φ-dependence.' },
          { label: formulaText('E', [{ sub: 'r', args: ['r', 'θ', 'φ'] }]), correct: false, feedback: 'Rotations about every axis through O remove θ- and φ-dependence; only r remains.' },
          { label: formulaText('E', [{ sub: 'x', args: ['r'] }]), correct: false, feedback: 'At P = (2, 0, 0) the radial direction happens to be e_x, but at other points it is not. In Cartesian components E_x = E_r(r) · x/r.' },
          { label: formulaText('E', [{ sub: 'r', args: ['r'] }, { sub: 'θ', args: ['r'] }]), correct: false, feedback: 'The plane through O and P perpendicular to the meridional plane eliminates E_θ.' },
        ],
        explanation: 'E = E_r(r) e_r. At the centre O the separate argument (three mirrors through O) gives E = 0.',
      },
    ],
    takeaway: 'Rotations about O map any point at distance r to any other point at the same r without changing the sphere, so the radial strength is the same all over each sphere of radius r: E = E_r(r) e_r. The mirrors fixed the direction (radial); the rotations fixed the coordinate dependence (r only).',
  },
];
