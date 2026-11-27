import { Accumulated, ReflectionAnalysis } from '../physics/analysis';
import { BASIS_NAMES, BasisKind } from '../physics/bases';
import { Source, SourceKind, coordinateDependence } from '../physics/sources';
import { basisRelation, deduce, directionWord, plainAccumulated } from '../physics/teaching';
import { fmt, fmtVec } from '../physics/vec';
import { Check, Section, Seg, Sym } from './common';

interface ChecksProps {
  a: ReflectionAnalysis;
  source: Source;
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
  const rel = basisRelation(a.basis, a.P);
  const cand = a.components[candidate];
  const firstFail = ded.steps.findIndex((s, i) => i < 2 && s.ok === false);

  return (
    <Section title={<>This reflection <span className="eq-big">{a.plane.equation}</span></>} className="checks">
      <div className="coords">
        <div><span className="dot p" /> P = <b>{fmtVec(a.P)}</b></div>
        <div><span className="dot pp" /> P′ = <b>{fmtVec(a.Pprime)}</b></div>
        <div className="formula">P′ = P − 2(n̂·P − d) n̂ with n̂ = {fmtVec(a.plane.n)}, d = {fmt(a.plane.d)}</div>
      </div>
      {a.excluded && <div className="callout warn">{a.excluded} Points on idealised charge surfaces or lines are excluded from this exercise.</div>}

      {ded.steps.slice(0, 2).map((s, i) => (
        <div key={s.key} className={`check ${s.ok ? 'pass' : 'fail'} ${i === firstFail ? 'first-fail' : ''}`}>
          <div className="check-head">
            <span><span className="step">{i + 1} · {s.key}</span> {i === 0 ? 'Does the reflected charge distribution coincide with the original?' : 'Does P′ coincide with P?'}</span>
            <Check ok={!!s.ok} />
          </div>
          <p>{i === firstFail && <b className="fail-tag">This check fails. </b>}<Sym text={s.text} /></p>
        </div>
      ))}

      <div className="check neutral">
        <div className="check-head"><span><span className="step">3 · COMPONENT</span> Which component reverses?</span></div>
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
            <tr><th>hypothetical component</th><th>e·n̂</th><th>under this mirror</th></tr>
          </thead>
          <tbody>
            {a.components.map((c, i) => (
              <tr key={i} className={i === candidate ? 'sel' : ''} onClick={() => setCandidate?.(i)}>
                <td>{setCandidate && <input type="radio" readOnly checked={i === candidate} />} <Sym text={`E_${c.basis.sub}`} /></td>
                <td>{fmt(c.along)}</td>
                <td className={`st-${c.status}`}>{STATUS_TEXT[c.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">
          The selected row is the blue arrow in the scene. “Unchanged by this mirror” only means this mirror says nothing about that component —
          not that it is non-zero, and not that other mirrors allow it. Reversing is not vanishing: vanishing needs step 4.
        </p>
      </div>

      <div className={`check ${a.valid ? 'pass' : a.excluded ? 'neutral' : 'fail'}`}>
        <div className="check-head"><span><span className="step">4 · CONCLUSION</span> Can that component be forced to zero?</span></div>
        <p className="conclusion"><Sym text={ded.steps[3].text} /></p>
        {a.valid && cand.status !== 'reverses' && (
          <p className="small muted">
            Selected <Sym text={`E_${cand.basis.sub}`} />: {cand.status === 'unchanged' ? 'parallel to the mirror, so this mirror leaves it unconstrained.' : <>not forced to zero by itself; only the combination <Sym text={a.constraint} /> is.</>}
          </p>
        )}
      </div>
    </Section>
  );
}

/** Result area A: components ruled out at this P (current + accumulated). */
export function RuledOutPanel({
  a, source, acc, onKeep, onClear, onRemove, readOnly, hideCurrent,
}: {
  a: ReflectionAnalysis; source: Source; acc: Accumulated;
  onKeep?: () => void; onClear?: () => void; onRemove?: (i: number) => void; readOnly?: boolean; hideCurrent?: boolean;
}) {
  const ded = deduce(a, source);
  const plain = plainAccumulated(acc, a.basis, a.P);
  return (
    <Section title="A · Components ruled out at this P" className="result-a">
      {!hideCurrent && <div className="result-line">
        <div className="rl-head">This reflection establishes:</div>
        <div><Sym text={ded.establishes} /></div>
        {a.valid && <div className="scope"><b>Where:</b> <Sym text={ded.scope} /></div>}
      </div>}
      <div className="result-line">
        <div className="rl-head">All kept reflections together establish:</div>
        <div><Sym text={`${plain.ruledOut} ${plain.remaining}`} /></div>
        <div className="scope">Valid at P only (each kept mirror is re-checked whenever P or the source changes).</div>
        <div className="small muted">{plain.technical}</div>
      </div>
      {!readOnly && (
        <div className="btn-row">
          <button className="primary" onClick={onKeep}>Keep this reflection</button>
          <button onClick={onClear} disabled={acc.kept.length === 0}>Clear reflections</button>
        </div>
      )}
      {acc.kept.length > 0 && (
        <ul className="kept">
          {acc.kept.map((k, i) => (
            <li key={i} className={k.analysis.valid ? 'ok' : 'bad'}>
              <span className="eq">{k.analysis.plane.equation}</span>
              <span className="tags">
                <span title="source unchanged">source <Check ok={k.analysis.source.invariant} /></span>
                <span title="P fixed">P <Check ok={k.analysis.pFixed} /></span>
                {k.analysis.excluded && <span className="tag warn">P excluded</span>}
                {k.analysis.valid && (k.redundant ? <span className="tag">repeats an earlier constraint</span> : <span className="tag strong"><Sym text={k.analysis.constraint} /></span>)}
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
export function DependencePanel({ kind }: { kind: SourceKind }) {
  const dep = coordinateDependence(kind);
  return (
    <Section title="B · Coordinates the field components can depend on" className="result-b">
      <p className="small">
        Different question, different symmetry: continuous translations and rotations that leave the whole source unchanged.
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
      <p className="small muted">
        Do not mix A and B: <Sym text="E_y = 0" /> (no field component in the {directionWord('y', 'cartesian')}) does not mean the field is independent of the coordinate y.
      </p>
    </Section>
  );
}
