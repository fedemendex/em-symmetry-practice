import { DRILLS, Drill, Question, drillField } from '../drills';
import { Field } from '../physics/magnetic';
import { Section, Sym } from './common';

export interface DrillState {
  index: number;
  /** selected option per question (null = unanswered) */
  answers: (number | null)[];
}

export const newDrillState = (index: number): DrillState => ({ index, answers: DRILLS[index].questions.map(() => null) });

const stripLead = (s: string) => s.replace(/^(Right[.:]\s*|No(\s*—|[.:])\s*|Not quite\.\s*)/, '');

/** Shows answered questions plus the first unanswered one: one step at a time. */
export function QuestionList({ questions, answers, onAnswer }: {
  questions: Question[]; answers: (number | null)[]; onAnswer: (qi: number, oi: number) => void;
}) {
  const current = answers.findIndex((a) => a === null);
  const shown = current === -1 ? questions.length : current + 1;
  return (
    <>
      <div className="progress">
        {questions.map((q, i) => {
          const a = answers[i];
          const cls = a === null ? (i === current ? 'cur' : '') : q.options[a].correct ? 'ok' : 'bad';
          return <span key={i} className={`pip ${cls}`} />;
        })}
      </div>
      {questions.slice(0, shown).map((q, qi) => {
        const ans = answers[qi];
        const answered = ans !== null;
        return (
          <div key={qi} className={`question ${answered ? 'answered' : 'active'}`}>
            <div className="q-prompt"><Sym text={q.prompt} /></div>
            <div className="options">
              {q.options.map((o, oi) => {
                const cls = !answered ? '' : o.correct ? 'is-right' : oi === ans ? 'is-wrong' : 'is-dim';
                return (
                  <button key={oi} className={`opt ${cls}`} disabled={answered} onClick={() => onAnswer(qi, oi)}>
                    <Sym text={o.label} />
                  </button>
                );
              })}
            </div>
            {answered && (
              <div className={`feedback ${q.options[ans].correct ? 'ok' : 'bad'}`}>
                <b>{q.options[ans].correct ? 'Correct.' : 'Not quite.'}</b> <Sym text={stripLead(q.options[ans].feedback)} />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

export function DrillList({ state, setState, results, field }: {
  state: DrillState; setState: (s: DrillState) => void; results: Record<string, { correct: number; total: number }>; field: Field;
}) {
  const groups = [...new Set(DRILLS.filter((d) => drillField(d) === field).map((d) => d.group))];
  return (
    <Section title={field === 'magnetic' ? 'Magnetic exercises' : 'Drills'}>
      <p className="hint">{field === 'magnetic'
        ? 'Work through A–E in order. Each exercise asks one prediction at a time: source, point, components, conclusion.'
        : 'Start at the top: axis-aligned planes first, tilted planes last.'}</p>
      {groups.map((g) => (
        <div key={g} className="drill-group">
          <div className="sub-label">{g}</div>
          {DRILLS.map((d, i) => d.group !== g ? null : (
            <button key={d.id} className={`drill-item ${i === state.index ? 'on' : ''}`} onClick={() => setState(newDrillState(i))}>
              <span>{d.title}</span>
              {results[d.id] && <span className="score">{results[d.id].correct}/{results[d.id].total}</span>}
            </button>
          ))}
        </div>
      ))}
    </Section>
  );
}

export function DrillQuestion({ drill, state, setState, onNextDrill, onOpenInExplore, onReflect }: {
  drill: Drill; state: DrillState; setState: (s: DrillState) => void;
  onNextDrill: () => void; onOpenInExplore: () => void; onReflect: () => void;
}) {
  const done = state.answers.every((a) => a !== null);
  const correctCount = state.answers.filter((a, i) => a !== null && drill.questions[i].options[a].correct).length;
  return (
    <Section title={drill.title}>
      <p className="intro">{drill.intro}</p>
      <QuestionList
        questions={drill.questions}
        answers={state.answers}
        onAnswer={(qi, oi) => setState({ ...state, answers: state.answers.map((x, j) => (j === qi ? oi : x)) })}
      />
      {done && (
        <div className="drill-done">
          <div><b>{correctCount}/{drill.questions.length}</b> correct.</div>
          <div className="btn-row">
            <button onClick={onReflect}>▶ Replay reflection</button>
            <button onClick={() => setState({ ...state, answers: state.answers.map(() => null) })}>Retry</button>
            <button onClick={onOpenInExplore}>Open in Explore</button>
            <button className="primary" onClick={onNextDrill}>Next drill →</button>
          </div>
        </div>
      )}
    </Section>
  );
}
