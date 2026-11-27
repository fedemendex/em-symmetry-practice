import { GUIDE } from '../guide';
import { Section, Sym } from './common';
import { QuestionList } from './DrillPanel';

export interface GuideState {
  page: number;
  answers: (number | null)[][];
}

export const newGuideState = (): GuideState => ({ page: 0, answers: GUIDE.map((p) => p.questions.map(() => null)) });

export const pageDone = (s: GuideState, i: number) => s.answers[i].every((a) => a !== null);

export function GuideSteps({ state, setState }: { state: GuideState; setState: (s: GuideState) => void }) {
  return (
    <Section title="Guided walkthrough">
      <p className="hint">
        Solid sphere, radius 1, P = (2, 0, 0), Cartesian components. For each mirror: predict, then reveal.
      </p>
      <ol className="guide-steps">
        {GUIDE.map((p, i) => {
          const reachable = i === 0 || pageDone(state, i - 1);
          return (
            <li key={i}>
              <button className={`drill-item ${i === state.page ? 'on' : ''}`} disabled={!reachable} onClick={() => setState({ ...state, page: i })}>
                <span>{p.title}</span>
                {pageDone(state, i) && <span className="score">✓</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="how-to small">
        <b>Reading the argument</b>
        <ol>
          <li><b>SOURCE</b> — does the reflected charge distribution coincide with the original?</li>
          <li><b>POINT</b> — does P′ coincide with P?</li>
          <li><b>COMPONENT</b> — which field component reverses?</li>
          <li><b>CONCLUSION</b> — only if 1 and 2 both pass: that component equals minus itself, so it is zero at P.</li>
        </ol>
      </div>
      <button onClick={() => setState(newGuideState())}>Restart walkthrough</button>
    </Section>
  );
}

export function GuidePage({ state, setState, onReflect }: {
  state: GuideState; setState: (s: GuideState) => void; onReflect: () => void;
}) {
  const page = GUIDE[state.page];
  const done = pageDone(state, state.page);
  const last = state.page === GUIDE.length - 1;
  return (
    <Section title={`Step ${state.page + 1} of ${GUIDE.length} · ${page.title}`}>
      <p className="intro"><Sym text={page.intro} /></p>
      <QuestionList
        questions={page.questions}
        answers={state.answers[state.page]}
        onAnswer={(qi, oi) =>
          setState({ ...state, answers: state.answers.map((row, i) => (i === state.page ? row.map((x, j) => (j === qi ? oi : x)) : row)) })}
      />
      {done && (
        <div className="drill-done">
          <div className="takeaway"><b>Takeaway:</b> <Sym text={page.takeaway} /></div>
          <div className="btn-row">
            {page.isReflection && <button onClick={onReflect}>▶ Replay reflection (hypothetical arrows)</button>}
            {!last && <button className="primary" onClick={() => setState({ ...state, page: state.page + 1 })}>Next step →</button>}
            {last && <span className="small">End of the walkthrough. Try the same moves yourself in Explore, or test yourself in Drill.</span>}
          </div>
        </div>
      )}
    </Section>
  );
}
