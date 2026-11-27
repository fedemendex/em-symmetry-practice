import { useEffect, useMemo, useState } from 'react';
import { DRILLS } from './drills';
import { accumulate, analyzeReflection } from './physics/analysis';
import { BasisKind } from './physics/bases';
import { PlaneSpec, anglesFromNormal, resolveNormal } from './physics/reflection';
import { Source } from './physics/sources';
import { Vec3, normalize } from './physics/vec';
import { Scene, ViewKind } from './scene/Scene';
import { COLORS } from './scene/primitives';
import { ChecksPanel, DependencePanel, RuledOutPanel } from './ui/AnalysisPanel';
import { GUIDE } from './guide';
import { GuidePage, GuideState, GuideSteps, newGuideState, pageDone } from './ui/GuidePanel';
import { Seg } from './ui/common';
import { DrillList, DrillQuestion, DrillState, newDrillState } from './ui/DrillPanel';
import { DEFAULT_P, SetupPanel } from './ui/SetupPanel';

type Mode = 'explore' | 'guided' | 'drill';

const DEFAULT_SPEC: PlaneSpec = { normal: { kind: 'axis', axis: 'x' }, mode: 'throughP', manualD: 0 };

export default function App() {
  const [mode, setMode] = useState<Mode>('explore');

  // explore state
  const [source, setSource] = useState<Source>({ kind: 'strip', a: 1, L: 2 });
  const [P, setP] = useState<Vec3>(DEFAULT_P);
  const [spec, setSpec] = useState<PlaneSpec>(DEFAULT_SPEC);
  const [basis, setBasis] = useState<BasisKind>('cartesian');
  const [candidate, setCandidate] = useState(0);
  const [showGhost, setShowGhost] = useState(true);
  const [kept, setKept] = useState<PlaneSpec[]>([]);

  // shared scene controls
  const [animNonce, setAnimNonce] = useState(0);
  const [view, setView] = useState<{ kind: ViewKind; nonce: number }>({ kind: 'reset', nonce: 0 });
  const camera = (kind: ViewKind) => setView((v) => ({ kind, nonce: v.nonce + 1 }));
  const reflect = () => setAnimNonce((n) => n + 1);

  // drill state
  const [drill, setDrill] = useState<DrillState>(() => newDrillState(0));
  const [results, setResults] = useState<Record<string, { correct: number; total: number }>>({});
  const d = DRILLS[drill.index];

  // guided walkthrough state
  const [guide, setGuide] = useState<GuideState>(newGuideState);
  const gp = GUIDE[guide.page];
  const guideDone = pageDone(guide, guide.page);
  const guideKept = useMemo(() => {
    const before = gp.scenario.kept ?? [];
    if (!gp.isReflection || !guideDone) return before;
    const r = analyzeReflection(gp.scenario.source, gp.scenario.P, gp.scenario.plane, 'cartesian');
    return r.valid ? [...before, gp.scenario.plane] : before;
  }, [gp, guideDone]);

  const isDrill = mode === 'drill';
  const isGuide = mode === 'guided';
  const quiz = isDrill || isGuide;
  const sc = isDrill
    ? { source: d.scenario.source, P: d.scenario.P, spec: d.scenario.plane, basis: d.scenario.basis, candidate: d.scenario.candidate, kept: d.scenario.kept ?? [] }
    : isGuide
      ? { source: gp.scenario.source, P: gp.scenario.P, spec: gp.scenario.plane, basis: gp.scenario.basis, candidate: 0, kept: guideKept }
      : { source, P, spec, basis, candidate, kept };

  if (quiz) {
    // in drills, test the component the mirror acts on most strongly
    const probe = analyzeReflection(sc.source, sc.P, sc.spec, sc.basis);
    sc.candidate = probe.components.reduce((best, c, i, arr) => (Math.abs(c.along) > Math.abs(arr[best].along) + 1e-9 ? i : best), 0);
  }
  const analysis = useMemo(() => analyzeReflection(sc.source, sc.P, sc.spec, sc.basis), [sc.source, sc.P, sc.spec, sc.basis]);
  const acc = useMemo(() => accumulate(sc.source, sc.P, sc.kept, sc.basis), [sc.source, sc.P, sc.kept, sc.basis]);

  // drill / guide reveal logic: nothing is shown before the learner has predicted it
  const done = drill.answers.every((a) => a !== null);
  const quizAnswers = isGuide ? guide.answers[guide.page] : drill.answers;
  const quizQuestions = isGuide ? gp.questions : d.questions;
  const quizDone = isGuide ? guideDone : done;
  const revealed = new Set<string>();
  quizAnswers.forEach((a, i) => a !== null && (quizQuestions[i].reveals ?? []).forEach((r) => revealed.add(r)));
  const rev = (r: string) => !quiz || quizDone || revealed.has(r);

  useEffect(() => {
    if (!done) return;
    const correct = drill.answers.filter((a, i) => a !== null && d.questions[i].options[a].correct).length;
    setResults((r) => ({ ...r, [d.id]: { correct, total: d.questions.length } }));
  }, [done, drill.index]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // new drill: reset camera so the scenario is framed consistently
    if (quiz) camera('reset');
  }, [drill.index, guide.page, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const openInExplore = () => {
    const s = d.scenario;
    let normal = s.plane.normal;
    if (normal.kind === 'vector') {
      const a = anglesFromNormal(normalize(resolveNormal(normal, s.P).n));
      normal = { kind: 'angles', thetaDeg: Math.round(a.thetaDeg * 100) / 100, phiDeg: Math.round(a.phiDeg * 100) / 100 };
    }
    setSource(s.source);
    setP(s.P);
    setSpec({ ...s.plane, normal });
    setBasis(s.basis);
    setCandidate(s.candidate);
    setKept(s.kept ?? []);
    setMode('explore');
  };

  return (
    <div className="app">
      <header>
        <h1>Symmetry practice: electric fields</h1>
        <Seg<Mode> value={mode} options={[{ value: 'explore', label: 'Explore' }, { value: 'guided', label: 'Guided walkthrough' }, { value: 'drill', label: 'Drill' }]} onChange={setMode} />
      </header>

      <aside className="left panel">
        {isGuide ? (
          <GuideSteps state={guide} setState={setGuide} />
        ) : isDrill ? (
          <DrillList state={drill} setState={setDrill} results={results} />
        ) : (
          <SetupPanel
            source={source}
            setSource={setSource}
            P={P}
            setP={setP}
            spec={spec}
            setSpec={setSpec}
            plane={analysis.plane}
            keepPlanes={(specs) => setKept((k) => [...k, ...specs])}
          />
        )}
      </aside>

      <main className="scene-wrap">
        <Scene
          source={sc.source}
          analysis={analysis}
          candidate={sc.candidate}
          showGhost={showGhost && rev('ghost')}
          showPprime={rev('pprime')}
          showReflected={rev('reflected')}
          showPlane={!(isGuide && gp.scenario.hidePlane)}
          showConclusion={!quiz || quizDone}
          kept={acc.kept}
          allowed={!isDrill || rev('kept') ? acc.result : null}
          animNonce={animNonce}
          view={view}
        />
        <div className="toolbar">
          <button className="primary" onClick={reflect} disabled={quiz && !quizDone}
            title={quiz && !quizDone ? 'Available after answering — predict first' : 'Animate the hypothetical arrows and the source through the mirror'}>
            ▶ Reflect
          </button>
          <label className="toggle">
            <input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} /> ghost of reflected source
          </label>
          <span className="spacer" />
          <span className="muted small">View:</span>
          <button onClick={() => camera('xy')}>XY</button>
          <button onClick={() => camera('xz')}>XZ</button>
          <button onClick={() => camera('yz')}>YZ</button>
          <button onClick={() => camera('reset')}>Reset</button>
        </div>
        <div className="legend">
          <div><i style={{ background: COLORS.P }} /> P (observation point)</div>
          <div><i style={{ background: COLORS.Pprime }} /> P′ (image of P)</div>
          <div><i style={{ background: COLORS.plane }} /> mirror plane; arrow = its normal n̂</div>
          <div><i style={{ background: COLORS.source }} /> charge (lighter ghost = reflected)</div>
          <div><i style={{ background: COLORS.candidate }} /> hypothetical component being tested</div>
          <div><i style={{ background: COLORS.reflected }} /> same component after reflection</div>
          <div><i style={{ background: COLORS.unchanged }} /> parallel to mirror (unchanged by it — not necessarily allowed)</div>
          <div><i style={{ background: COLORS.zero }} /> ✕ component ruled out at P</div>
          <div><i style={{ background: COLORS.allowed }} /> directions left by all kept mirrors</div>
          <div className="muted full">Arrows are hypotheses, not the computed field. A reversed arrow is not automatically a vanishing component.</div>
        </div>
      </main>

      <aside className="right panel">
        {isGuide ? (
          <>
            <GuidePage state={guide} setState={setGuide} onReflect={reflect} />
            {guideDone && gp.isReflection && <ChecksPanel a={analysis} source={sc.source} basis="cartesian" candidate={sc.candidate} />}
            {guideDone && <RuledOutPanel a={analysis} source={sc.source} acc={acc} readOnly hideCurrent={!gp.isReflection} />}
            {guideDone && !gp.isReflection && guide.page === GUIDE.length - 1 && <DependencePanel kind="sphere" />}
          </>
        ) : isDrill ? (
          <>
            <DrillQuestion
              drill={d}
              state={drill}
              setState={setDrill}
              onNextDrill={() => setDrill(newDrillState((drill.index + 1) % DRILLS.length))}
              onOpenInExplore={openInExplore}
              onReflect={reflect}
            />
            {done && <ChecksPanel a={analysis} source={sc.source} basis={sc.basis} candidate={sc.candidate} />}
          </>
        ) : (
          <>
            <ChecksPanel a={analysis} source={source} basis={basis} setBasis={setBasis} candidate={candidate} setCandidate={setCandidate} />
            <RuledOutPanel
              a={analysis}
              source={source}
              acc={acc}
              onKeep={() => setKept((k) => [...k, spec])}
              onClear={() => setKept([])}
              onRemove={(i) => setKept((k) => k.filter((_, j) => j !== i))}
            />
            <DependencePanel kind={source.kind} />
          </>
        )}
      </aside>
    </div>
  );
}
