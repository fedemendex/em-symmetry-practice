import { Accumulated, ReflectionAnalysis } from '../physics/analysis';
import { BASIS_NAMES, BasisKind } from '../physics/bases';
import { OPERATION_NAMES } from '../physics/magnetic';
import { AnyKind, AnySource, coordinateDependence } from '../physics/sources';
import { basisRelation, deduce, directionWord, magneticSourceLines, operationSequence, plainAccumulated } from '../physics/teaching';
import { fmt, fmtVec } from '../physics/vec';
import { Check, Section, Seg, Sym } from './common';

interface ChecksProps {
  a: ReflectionAnalysis;
  source: AnySource;
  basis: BasisKind;
  setBasis?: (b: BasisKind) => void;
  candidate: number;
  setCandidate?: (i: number) => void;
}

const STATUS_TEXT = {
  reverses: 'reverses',
  unchanged: 'unchanged by this mirror',
  mixes: 'mixes with others',
};

/** The four-step argument for the current reflection. */
export function ChecksPanel({ a, source, basis, setBasis, candidate, setCandidate }: ChecksProps) {
  const ded = deduce(a, source);
  const L = a.letter;
  const magnetic = a.field === 'magnetic';
  const rel = basisRelation(a.basis, a.P, L);
  const cand = a.components[candidate];
  const firstFail = ded.steps.findIndex((s, i) => i < 2 && s.ok === false);
  const statusText = magnetic ? { ...STATUS_TEXT, unchanged: 'unchanged by this operation' } : STATUS_TEXT;
  const seq = magnetic ? operationSequence(a) : null;

  return (
    <Section title={<>{magnetic ? 'This operation' : 'This reflection'} <span className="eq-big">{a.op === 'reverseReflect' ? 'reverse + ' : ''}{a.plane.equation}</span></>} className="checks">
      <div className="coords">
        <div><span className="dot p" /> P = <b>{fmtVec(a.P)}</b></div>
        <div><span className="dot pp" /> P′ = <b>{fmtVec(a.Pprime)}</b></div>
        <div className="formula">P′ = P − 2(n̂·P − d) n̂ with n̂ = {fmtVec(a.plane.n)}, d = {fmt(a.plane.d)}</div>
      </div>
      {a.excluded && <div className="callout warn"><Sym text={a.message} /></div>}

      {seq && (
        <div className="op-seq">
          <div className="small"><b>Operation:</b> {OPERATION_NAMES[a.op].toLowerCase().replace(/^./, (c) => c.toUpperCase())}{a.op === 'reflect' ? ` in ${a.plane.equation}` : ` (${a.plane.equation})`}</div>
          <ol>{seq.steps.map((t, i) => <li key={i}><Sym text={t} /></li>)}</ol>
          <div className="small"><Sym text={seq.net} /></div>
          <div className="formula">{seq.formulas.slice(0, 3).join('   ·   ')}</div>
          {a.op === 'reverseReflect' && <div className="small muted">{seq.formulas[3]}</div>}
        </div>
      )}

      {ded.steps.slice(0, 2).map((s, i) => (
        <div key={s.key} className={`check ${s.ok ? 'pass' : 'fail'} ${i === firstFail ? 'first-fail' : ''}`}>
          <div className="check-head">
            <span><span className="step">{i + 1} · {s.key}</span> {i === 0 ? (magnetic ? 'Is the complete current distribution unchanged?' : 'Does the reflected charge distribution coincide with the original?') : 'Does P′ coincide with P?'}</span>
            <Check ok={!!s.ok} />
          </div>
          {magnetic && i === 0 ? <MagneticSourceCheck a={a} failTag={i === firstFail} /> : (
            <p>{i === firstFail && <b className="fail-tag">This check fails. </b>}<Sym text={s.text} /></p>
          )}
        </div>
      ))}

      <div className="check neutral">
        <div className="check-head"><span><span className="step">3 · COMPONENT{magnetic ? 'S' : ''}</span> {magnetic ? 'Which directions reverse, remain unchanged, or mix?' : 'Which component reverses?'}</span></div>
        <p><Sym text={ded.steps[2].text} /></p>
        <div className="basis-row">
          <span className="small muted">Components in:</span>
          {setBasis ? (
            <Seg<BasisKind> small value={basis}
              options={(['cartesian', 'cylindrical', 'spherical'] as BasisKind[]).map((b) => ({ value: b, label: b, title: BASIS_NAMES[b] }))}
              onChange={setBasis} />
          ) : <span className="small">{basis}</span>}
        </div>
        {a.basis.note && <p className="note"><Sym text={a.basis.note} /></p>}
        {a.basis.requested !== 'cartesian' && (
          <div className="basis-rel">
            <div className="small"><b>Coordinates of P</b> (positions, not field components): {rel.coords}</div>
            <div className="small"><b>Local unit vectors at this P</b> in Cartesian terms:</div>
            <ul>
              {rel.rows.map((r) => <li key={r.sub}><Sym text={`e_${r.sub} = ${r.expr}`} /></li>)}
            </ul>
            {rel.sameDirectionNote && <div className="small"><Sym text={rel.sameDirectionNote} /></div>}
          </div>
        )}
        <table className="comp-table">
          <thead>
            <tr><th>hypothetical component</th><th>e·n̂</th><th>{magnetic ? 'under this operation' : 'under this mirror'}</th></tr>
          </thead>
          <tbody>
            {a.components.map((c, i) => (
              <tr key={i} className={i === candidate ? 'sel' : ''} onClick={() => setCandidate?.(i)}>
                <td>{setCandidate && <input type="radio" readOnly checked={i === candidate} />} <Sym text={`${L}_${c.basis.sub}`} /></td>
                <td>{fmt(c.along)}</td>
                <td className={`st-${c.status}`}>{statusText[c.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {magnetic ? (
          <p className="small muted">
            The selected row is the blue arrow in the scene (a hypothetical component, not a computed field). “Unchanged by this operation” only means
            this operation says nothing about that component — not that it is non-zero, and not that other operations allow it. Reversing is not
            vanishing: vanishing needs step 4.
          </p>
        ) : (
          <p className="small muted">
            The selected row is the blue arrow in the scene. “Unchanged by this mirror” only means this mirror says nothing about that component —
            not that it is non-zero, and not that other mirrors allow it. Reversing is not vanishing: vanishing needs step 4.
          </p>
        )}
      </div>

      <div className={`check ${a.valid ? 'pass' : a.excluded ? 'neutral' : 'fail'}`}>
        <div className="check-head"><span><span className="step">4 · CONCLUSION</span> {magnetic ? 'Which components or combinations must vanish?' : 'Can that component be forced to zero?'}</span></div>
        <p className="conclusion"><Sym text={ded.steps[3].text} /></p>
        {a.valid && cand.status !== 'reverses' && (
          <p className="small muted">
            Selected <Sym text={`${L}_${cand.basis.sub}`} />: {cand.status === 'unchanged'
              ? (magnetic ? 'unchanged by this operation, so it leaves this component unconstrained.' : 'parallel to the mirror, so this mirror leaves it unconstrained.')
              : <>not forced to zero by itself; only the combination <Sym text={a.constraint} /> is.</>}
          </p>
        )}
      </div>
    </Section>
  );
}

/** Step 1 for currents: geometry, current directions and the complete distribution, reported separately. */
function MagneticSourceCheck({ a, failTag }: { a: ReflectionAnalysis; failTag: boolean }) {
  const lines = magneticSourceLines(a);
  const g = a.source.geometry!;
  const c = a.source.currents!;
  return (
    <div className="src-lines">
      <div className="src-line"><Check ok={g.ok} /> <b>{lines.geometry}</b> <span className="small"><Sym text={g.reason} /></span></div>
      <div className="src-line">
        {c.state === 'notApplicable' ? <span className="mark na">–</span> : <Check ok={c.state === 'same'} />} <b>{lines.currents}</b> <span className="small"><Sym text={c.reason} /></span>
      </div>
      <div className="src-line total"><Check ok={a.source.invariant} /> <b>{lines.complete}</b> {failTag && <b className="fail-tag">This check fails.</b>}
        <div className="small muted">Only this line decides the SOURCE check: the same geometry with different current directions is a different source.</div>
      </div>
    </div>
  );
}

/** Result area A: components ruled out at this P (current + accumulated). */
export function RuledOutPanel({
  a, source, acc, onKeep, onClear, onRemove, readOnly, hideCurrent, hidden, onToggleHidden,
}: {
  a: ReflectionAnalysis; source: AnySource; acc: Accumulated;
  onKeep?: () => void; onClear?: () => void; onRemove?: (i: number) => void; readOnly?: boolean; hideCurrent?: boolean;
  /** indices of kept planes hidden in the scene (view only) */
  hidden?: Set<number>; onToggleHidden?: (i: number) => void;
}) {
  const ded = deduce(a, source);
  const magnetic = a.field === 'magnetic';
  const plain = plainAccumulated(acc, a.basis, a.P, a.letter);
  const word = magnetic ? 'operation' : 'reflection';
  return (
    <Section title="A · Components ruled out at this P" className="result-a">
      {!hideCurrent && <div className="result-line">
        <div className="rl-head">This {word} establishes:</div>
        <div><Sym text={ded.establishes} /></div>
        {a.valid && <div className="scope"><b>Where:</b> <Sym text={ded.scope} /></div>}
      </div>}
      <div className="result-line">
        <div className="rl-head">{magnetic ? 'All kept operations establish:' : 'All kept reflections together establish:'}</div>
        <div><Sym text={`${plain.ruledOut} ${plain.remaining}`} /></div>
        <div className="scope">Valid at P only (each kept {magnetic ? 'operation' : 'mirror'} is re-checked whenever P or the source changes).</div>
        <div className="small muted">{plain.technical}</div>
      </div>
      {!readOnly && (
        <div className="btn-row">
          <button className="primary" onClick={onKeep}>Keep this {word}</button>
          <button onClick={onClear} disabled={acc.kept.length === 0}>Clear {word}s</button>
        </div>
      )}
      {acc.kept.length > 0 && (
        <ul className="kept">
          {acc.kept.map((k, i) => (
            <li key={i} className={`${k.analysis.valid ? 'ok' : 'bad'} ${hidden?.has(i) ? 'plane-hidden' : ''}`}>
              {onToggleHidden && (
                <input type="checkbox" className="plane-vis" checked={!hidden?.has(i)} onChange={() => onToggleHidden(i)}
                  title={hidden?.has(i) ? 'Show this plane in the scene' : 'Hide this plane from the scene (its constraint still counts)'} />
              )}
              <span className="eq">{k.analysis.op === 'reverseReflect' ? 'reverse + ' : ''}{k.analysis.plane.equation}</span>
              <span className="tags">
                <span title="source unchanged">source <Check ok={k.analysis.source.invariant} /></span>
                <span title="P fixed">P <Check ok={k.analysis.pFixed} /></span>
                {k.analysis.excluded && <span className="tag warn">P excluded</span>}
                {k.analysis.valid && (k.redundant
                  ? <span className="tag">repeats an earlier constraint</span>
                  : <>
                    <span className="tag strong"><Sym text={k.analysis.constraint} /></span>
                    {k.added < k.analysis.constraintRows.length && <span className="tag">partly repeats earlier constraints (+{k.added})</span>}
                  </>)}
                {!k.analysis.valid && !k.analysis.excluded && <span className="tag">no constraint</span>}
              </span>
              {!readOnly && <button className="x" onClick={() => onRemove?.(i)} title="remove">×</button>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Result area B: coordinate dependence (continuous symmetries, throughout space). */
export function DependencePanel({ kind, letter = 'E' }: { kind: AnyKind; letter?: 'E' | 'B' }) {
  const dep = coordinateDependence(kind);
  return (
    <Section title="B · Coordinates the field components can depend on" className="result-b">
      <p className="small">
        Different question, different symmetry: continuous translations and rotations that leave the whole source unchanged{letter === 'B' ? ' — current directions included' : ''}.
        Conclusions here hold <b>throughout space</b>.
      </p>
      <table className="dep-table">
        <tbody>
          {dep.symmetries.map((s) => (
            <tr key={s.label}>
              <td><Check ok={s.preserves} /></td>
              <td>{s.label}</td>
              <td className="muted">{s.why}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Removes dependence on the coordinate{dep.removes.includes(' and ') ? 's' : ''}: {dep.removes}.<br />
        <b>The field components may still depend on the coordinates: {dep.remaining}.</b>
      </p>
      {dep.note && <p className="note"><Sym text={dep.note} /></p>}
      {letter === 'B' ? (
        <p className="small muted">
          Do not mix result areas A and B: <Sym text="B_φ = 0" /> (no field component in the {directionWord('φ', 'cylindrical')}) does not mean the field is independent of the coordinate φ.
        </p>
      ) : (
        <p className="small muted">
          Do not mix A and B: <Sym text="E_y = 0" /> (no field component in the {directionWord('y', 'cartesian')}) does not mean the field is independent of the coordinate y.
        </p>
      )}
    </Section>
  );
}
