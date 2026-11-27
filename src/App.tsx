import { useEffect, useMemo, useState } from 'react';
import { DRILLS, drillField } from './drills';
import { OperationSpec, accumulate, analyzeReflection } from './physics/analysis';
import { BasisKind } from './physics/bases';
import { Field, MagneticSourceParams } from './physics/magnetic';
import { anglesFromNormal, resolveNormal } from './physics/reflection';
import { AnySource, Source, isMagneticSource } from './physics/sources';
import { Vec3, normalize } from './physics/vec';
import { Scene, ViewKind } from './scene/Scene';
import { COLORS } from './scene/primitives';
import { ChecksPanel, DependencePanel, RuledOutPanel } from './ui/AnalysisPanel';
import { GUIDE } from './guide';
import { GuidePage, GuideState, GuideSteps, newGuideState, pageDone } from './ui/GuidePanel';
import { Seg } from './ui/common';
import { DrillList, DrillQuestion, DrillState, newDrillState } from './ui/DrillPanel';
import { DEFAULT_P, SetupPanel } from './ui/SetupPanel';
import { FieldFormPanel } from './ui/FieldFormPanel';
import { actualField } from './physics/actualField';
import { compare } from './physics/fieldCompare';

type Mode = 'explore' | 'guided' | 'drill';

const DEFAULT_SPEC: OperationSpec = { normal: { kind: 'axis', axis: 'x' }, mode: 'throughP', manualD: 0, op: 'reflect' };

export default function App() {
  const [mode, setMode] = useState<Mode>('explore');
  const [field, setField] = useState<Field>('electric');

  // explore state (one source per field, so switching back and forth keeps each choice)
  const [elecSource, setElecSource] = useState<Source>({ kind: 'strip', a: 1, L: 2 });
  const [magSource, setMagSource] = useState<MagneticSourceParams>({ kind: 'wire', a: 1, L: 2, b: 0.5 });
  const source: AnySource = field === 'electric' ? elecSource : magSource;
  const setSource = (s: AnySource) => (isMagneticSource(s) ? setMagSource(s) : setElecSource(s));
  const [P, setP] = useState<Vec3>(DEFAULT_P);
  const [spec, setSpec] = useState<OperationSpec>(DEFAULT_SPEC);
  const [basis, setBasis] = useState<BasisKind>('cartesian');
  const [candidate, setCandidate] = useState(0);
  const [showGhost, setShowGhost] = useState(true);
  const [kept, setKept] = useState<OperationSpec[]>([]);

  // view-only plane visibility: hiding a plane never changes the physics
  const [showCurrentPlane, setShowCurrentPlane] = useState(true);
  const [showCandidates, setShowCandidates] = useState(true);

  // reference answer (symbolic field form) and the learner's own deductions: independent reveals, reset per question
  const [revealForm, setRevealForm] = useState(false);
  const [revealDed, setRevealDed] = useState(false);
  // optional secondary numerical check of the actual field direction at P
  const [showNumeric, setShowNumeric] = useState(false);
  const [showActualComps, setShowActualComps] = useState(true);
  const [hiddenKept, setHiddenKept] = useState<Set<number>>(() => new Set());
  const toggleKeptPlane = (i: number) =>
    setHiddenKept((h) => {
      const n = new Set(h);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  const removeKept = (i: number) => {
    setKept((k) => k.filter((_, j) => j !== i));
    // shift hidden indices above i down by one
    setHiddenKept((h) => new Set([...h].filter((j) => j !== i).map((j) => (j > i ? j - 1 : j))));
  };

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

  const firstDrillOf = (f: Field) => DRILLS.findIndex((x) => drillField(x) === f);
  const switchField = (f: Field) => {
    if (f === field) return;
    setField(f);
    // kept operations and visibility belong to the other field's sources
    setKept([]);
    setHiddenKept(new Set());
    setSpec((sp) => ({ ...sp, op: 'reflect' }));
    setDrill(newDrillState(firstDrillOf(f)));
    if (f === 'magnetic' && mode === 'guided') setMode('drill');
  };
  const nextDrill = () => {
    const same = DRILLS.map((x, i) => [x, i] as const).filter(([x]) => drillField(x) === field).map(([, i]) => i);
    setDrill(newDrillState(same[(same.indexOf(drill.index) + 1) % same.length]));
  };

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
    const firstRev = probe.components.findIndex((c) => c.status === 'reverses');
    sc.candidate = probe.field === 'magnetic' && firstRev >= 0
      ? firstRev
      : probe.components.reduce((best, c, i, arr) => (Math.abs(c.along) > Math.abs(arr[best].along) + 1e-9 ? i : best), 0);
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
    // a new question (or mode / field) starts with every reveal hidden
    setRevealForm(false);
    setRevealDed(false);
    setShowNumeric(false);
  }, [drill.index, guide.page, mode, field]);
  useEffect(() => {
    // Retry clears the answers: hide the reveals again
    if (quiz && !quizDone) {
      setRevealForm(false);
      setRevealDed(false);
      setShowNumeric(false);
    }
  }, [quizDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // reference form (templates), the learner's deductions (kept + current) and the optional numerical check — all independent
  const revealLocked = quiz && !quizDone;
  const formOn = revealForm && !revealLocked;
  const dedOn = revealDed && !revealLocked;
  const actOn = showNumeric && !revealLocked;
  const letter = isMagneticSource(sc.source) ? 'B' : 'E';
  const counted = [...sc.kept, sc.spec];
  const accCmp = useMemo(() => accumulate(sc.source, sc.P, counted, sc.basis), [sc.source, sc.P, JSON.stringify(counted), sc.basis]); // eslint-disable-line react-hooks/exhaustive-deps
  const actual = actOn ? actualField(sc.source, sc.P) : null;
  const cmp = compare(actual, accCmp, sc.P, sc.basis, letter);
  const nValid = accCmp.kept.filter((k) => k.analysis.valid).length;
  const countedNote = `Counted: ${sc.kept.length} kept operation${sc.kept.length === 1 ? '' : 's'} plus the current one (${nValid} of ${counted.length} valid at this P).`;
  const actualPanel = (
    <FieldFormPanel
      source={sc.source} P={sc.P} basis={sc.basis} locked={revealLocked}
      revealForm={formOn} setRevealForm={setRevealForm} revealDeductions={dedOn} setRevealDeductions={setRevealDed}
      cmp={cmp} countedNote={countedNote}
      showNumeric={actOn} setShowNumeric={setShowNumeric} field={actual}
      showComponents={showActualComps} setShowComponents={setShowActualComps}
    />
  );

  useEffect(() => {
    // new drill: reset camera so the scenario is framed consistently
    if (quiz) camera('reset');
    // the kept list differs per mode / drill / page, so index-based visibility no longer applies
    if (quiz) setHiddenKept(new Set());
  }, [drill.index, guide.page, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const openInExplore = () => {
    const s = d.scenario;
    let normal = s.plane.normal;
    if (normal.kind === 'vector') {
      const a = anglesFromNormal(normalize(resolveNormal(normal, s.P).n));
      normal = { kind: 'angles', thetaDeg: Math.round(a.thetaDeg * 100) / 100, phiDeg: Math.round(a.phiDeg * 100) / 100 };
    }
    setField(isMagneticSource(s.source) ? 'magnetic' : 'electric');
    setSource(s.source);
    setP(s.P);
    setSpec({ ...s.plane, normal });
    setBasis(s.basis);
    setCandidate(s.candidate);
    setKept(s.kept ?? []);
    setHiddenKept(new Set());
    setMode('explore');
  };

  return (
    <div className="app">
      <header>
        <h1>Symmetry practice: {field} fields</h1>
        <Seg<Field> value={field} options={[{ value: 'electric', label: 'Electric E' }, { value: 'magnetic', label: 'Magnetic B' }]} onChange={switchField} />
        <Seg<Mode> value={mode}
          options={field === 'electric'
            ? [{ value: 'explore', label: 'Explore' }, { value: 'guided', label: 'Guided walkthrough' }, { value: 'drill', label: 'Drill' }]
            : [{ value: 'explore', label: 'Explore' }, { value: 'drill', label: 'Drill (exercises A–E)' }]}
          onChange={setMode} />
      </header>

      <aside className="left panel">
        {isGuide ? (
          <GuideSteps state={guide} setState={setGuide} />
        ) : isDrill ? (
          <DrillList state={drill} setState={setDrill} results={results} field={field} />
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
          showPlane={showCurrentPlane && !(isGuide && gp.scenario.hidePlane)}
          hiddenKept={hiddenKept}
          showConclusion={!quiz || quizDone}
          kept={acc.kept}
          allowed={!isDrill || rev('kept') ? acc.result : null}
          animNonce={animNonce}
          view={view}
          showCandidates={showCandidates}
          actual={actual ? { field: actual, decomposition: cmp.decomposition, showComponents: showActualComps } : null}
        />
        <div className="toolbar">
          <button className="primary" onClick={reflect} disabled={quiz && !quizDone}
            title={quiz && !quizDone ? 'Available after answering — predict first' : 'Animate the hypothetical arrows and the source through the mirror'}>
            ▶ Reflect
          </button>
          <label className="toggle">
            <input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} /> ghost of reflected source
          </label>
          <label className="toggle" title="Show or hide the current mirror plane (view only — the analysis is unchanged)">
            <input type="checkbox" checked={showCurrentPlane} onChange={(e) => setShowCurrentPlane(e.target.checked)} /> current mirror plane
          </label>
          <label className="toggle" title="Show or hide the hypothetical component arrows (view only)">
            <input type="checkbox" checked={showCandidates} onChange={(e) => setShowCandidates(e.target.checked)} /> candidate arrows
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
          {field === 'electric'
            ? <div><i style={{ background: COLORS.source }} /> charge (lighter ghost = reflected)</div>
            : <div><i style={{ background: COLORS.source }} /> conductor (lighter ghost = transformed)</div>}
          {field === 'magnetic' && <div><i style={{ background: COLORS.current }} /> current direction J (ghost: transformed J)</div>}
          <div><i style={{ background: COLORS.candidate }} /> hypothetical component being tested</div>
          <div><i style={{ background: COLORS.reflected }} /> same component after reflection</div>
          {field === 'electric'
            ? <div><i style={{ background: COLORS.unchanged }} /> parallel to mirror (unchanged by it — not necessarily allowed)</div>
            : <div><i style={{ background: COLORS.unchanged }} /> unchanged by this operation (not necessarily allowed)</div>}
          <div><i style={{ background: COLORS.zero }} /> ✕ component ruled out at P</div>
          <div><i style={{ background: COLORS.allowed }} /> directions left by all kept mirrors</div>
          {actual && <div className="full"><i className="actual" /> <b>computed {letter} at P</b> (optional numerical check; length normalised, not field strength)</div>}
          <div className="muted full">
            {field === 'magnetic' ? 'Blue/orange arrows are hypothetical B components, not the computed field.' : 'Arrows are hypotheses, not the computed field.'} A reversed arrow is not automatically a vanishing component.
          </div>
        </div>
      </main>

      <aside className="right panel">
        {isGuide ? (
          <>
            <GuidePage state={guide} setState={setGuide} onReflect={reflect} />
            {actualPanel}
            {guideDone && gp.isReflection && <ChecksPanel a={analysis} source={sc.source} basis="cartesian" candidate={sc.candidate} />}
            {guideDone && <RuledOutPanel a={analysis} source={sc.source} acc={acc} readOnly hideCurrent={!gp.isReflection} hidden={hiddenKept} onToggleHidden={toggleKeptPlane} />}
            {guideDone && !gp.isReflection && guide.page === GUIDE.length - 1 && <DependencePanel kind="sphere" />}
          </>
        ) : isDrill ? (
          <>
            <DrillQuestion
              drill={d}
              state={drill}
              setState={setDrill}
              onNextDrill={nextDrill}
              onOpenInExplore={openInExplore}
              onReflect={reflect}
            />
            {actualPanel}
            {done && <ChecksPanel a={analysis} source={sc.source} basis={sc.basis} candidate={sc.candidate} />}
          </>
        ) : (
          <>
            {actualPanel}
            <ChecksPanel a={analysis} source={source} basis={basis} setBasis={setBasis} candidate={candidate} setCandidate={setCandidate} />
            <RuledOutPanel
              a={analysis}
              source={source}
              acc={acc}
              onKeep={() => setKept((k) => [...k, spec])}
              onClear={() => { setKept([]); setHiddenKept(new Set()); }}
              onRemove={removeKept}
              hidden={hiddenKept}
              onToggleHidden={toggleKeptPlane}
            />
            <DependencePanel kind={source.kind} letter={field === 'electric' ? 'E' : 'B'} />
          </>
        )}
      </aside>
    </div>
  );
}
