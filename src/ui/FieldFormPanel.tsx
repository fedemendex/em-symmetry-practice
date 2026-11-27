import { Fragment } from 'react';
import { ActualField, CONVENTION } from '../physics/actualField';
import { BASIS_NAMES, BasisKind } from '../physics/bases';
import { Comparison, NORMALISED_NOTE, ORIGINAL_NOTE, REMINDER, fmtComponent } from '../physics/fieldCompare';
import { NormalisedComponent } from '../physics/fieldComponents';
import {
  SYSTEM_LABEL, SpecialForm, Term, cartesianEquivalent, formulaText, generalForm, specialForms, specialLocations,
} from '../physics/fieldForm';
import { AnySource } from '../physics/sources';
import { Vec3 } from '../physics/vec';
import { Section, Sym } from './common';

/** Typeset  F = F_a(u, v) ê_a + …  with real subscripts; bold upright vector, italic components. */
export function Formula({ L, terms, lhsArgs, zero = false, big = false }: { L: string; terms: Term[]; lhsArgs?: string[]; zero?: boolean; big?: boolean }) {
  const arg = (a: string) => <i>{a}</i>;
  return (
    <div className={`formula ${big ? 'big' : ''}`} role="math" aria-label={formulaText(L, terms, lhsArgs, zero)}>
      <b className="vec">{L}</b>
      {lhsArgs && lhsArgs.length > 0 && <>({lhsArgs.map((a, i) => <Fragment key={i}>{i > 0 && ', '}{arg(a)}</Fragment>)})</>}
      <span className="op"> = </span>
      {zero || !terms.length ? '0' : terms.map((t, i) => (
        <Fragment key={t.sub}>
          {i > 0 && <span className="op"> + </span>}
          <i>{L}</i><sub>{t.sub}</sub>({t.args.map((a, j) => <Fragment key={j}>{j > 0 && ', '}{arg(a)}</Fragment>)})
          {' '}<b className="vec">ê</b><sub>{t.sub}</sub>
        </Fragment>
      ))}
    </div>
  );
}

const list = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? 'none') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

function Special({ L, s }: { L: string; s: SpecialForm }) {
  return (
    <div className="special">
      <div className="cond">{s.condition}</div>
      {s.undefinedHere
        ? <div className="formula">No field value at P in this source model.</div>
        : <Formula L={L} terms={s.terms} lhsArgs={s.lhsArgs} zero={s.zero} />}
      <p className="small"><b>Argument at this location:</b> <Sym text={s.argument} /></p>
      <p className="small scope"><Sym text={s.explanation} /></p>
    </div>
  );
}

interface Props {
  source: AnySource;
  P: Vec3;
  /** basis of the candidate-arrow display (may differ from the source's natural one) */
  basis: BasisKind;
  /** drills / walkthrough: reveals are only offered after the learner has answered */
  locked: boolean;
  revealForm: boolean;
  setRevealForm: (v: boolean) => void;
  revealDeductions: boolean;
  setRevealDeductions: (v: boolean) => void;
  /** the learner's own kept operations (+ current), stated at P */
  cmp: Comparison;
  countedNote: string;
  // optional, secondary numerical check
  showNumeric: boolean;
  setShowNumeric: (v: boolean) => void;
  field: ActualField | null;
  showComponents: boolean;
  setShowComponents: (v: boolean) => void;
}

export function FieldFormPanel(p: Props) {
  const f = generalForm(p.source.kind);
  const L = f.letter;
  const specials = specialForms(p.source, p.P);
  const cart = cartesianEquivalent(f);
  const locs = specialLocations(p.source.kind);
  const eliminated = f.eliminated.map((e) => e.claim).join('; ');
  const lockTitle = 'Available after you answer — predict first';
  return (
    <Section title="Reference answer: symmetry-reduced field form" className="form-panel">
      <div className="reveal-row">
        <button className={p.revealForm ? 'on form' : 'primary'} disabled={p.locked} title={p.locked ? lockTitle : undefined}
          onClick={() => p.setRevealForm(!p.revealForm)}>
          {p.revealForm ? 'Hide symmetry-reduced field form' : 'Reveal symmetry-reduced field form'}
        </button>
        <button className={p.revealDeductions ? 'on ded' : ''} disabled={p.locked} title={p.locked ? lockTitle : undefined}
          onClick={() => p.setRevealDeductions(!p.revealDeductions)}>
          {p.revealDeductions ? 'Hide your deductions so far' : 'Show your deductions so far'}
        </button>
      </div>
      {p.locked && <p className="hint small">Answer the questions first; then compare your work with the reference answer.</p>}

      {p.revealDeductions && (
        <div className="cmp ded">
          <div className="rl-head">Your deductions so far</div>
          <div><Sym text={p.cmp.symmetry} /></div>
          <div className="small muted">{p.countedNote} These are component results at this P only; coordinate dependence comes from continuous symmetries and is not part of this list.</div>
        </div>
      )}

      {p.revealForm && (
        <div className="cmp form">
          <div className="sys">
            <b>Coordinate system for this formula:</b> {SYSTEM_LABEL[f.system]}
            {p.basis !== f.system && (
              <div className="small muted">
                The candidate arrows use the {BASIS_NAMES[p.basis]} basis. This formula uses the source’s natural {f.system} basis; both describe the same field.
              </div>
            )}
          </div>

          <h4>General field form</h4>
          <Formula L={L} terms={f.terms} big />
          <ul className="form-facts">
            <li><b>Eliminated component{f.eliminated.length > 1 || eliminated.includes(' and ') ? 's' : ''}:</b> <Sym text={eliminated} /></li>
            <li><b>Removed coordinate dependence:</b> {list(f.removed)}</li>
            <li><b>Remaining possible coordinate dependence:</b> {list(f.remaining)}</li>
          </ul>

          <div className="why">
            <div className="why-head">Component elimination <span className="muted">(mirror symmetries that fix P)</span></div>
            <ul>{f.eliminated.map((e) => <li key={e.claim}><b><Sym text={e.claim} /></b>: <Sym text={e.why} /></li>)}</ul>
            <div className="why-head">Coordinate independence <span className="muted">(continuous symmetries)</span></div>
            <ul>{f.coordinateReasons.map((e) => <li key={e.claim}><b>{e.claim}</b>: <Sym text={e.why} /></li>)}</ul>
            {f.caveats.length > 0 && (
              <>
                <div className="why-head">Not given by symmetry</div>
                <ul>{f.caveats.map((c) => <li key={c}><Sym text={c} /></li>)}</ul>
              </>
            )}
          </div>

          {cart && (
            <details className="small">
              <summary>Same general field in Cartesian components</summary>
              <div className="cart-eq">{cart.lines.map((l) => <div key={l}><Sym text={l} /></div>)}</div>
              <div className="muted">{cart.where} The direction factors depend on position, so these are not functions of r times fixed Cartesian vectors.</div>
            </details>
          )}

          <h4>Additional simplification at your P</h4>
          {specials.length
            ? specials.map((s) => <Special key={s.id} L={L} s={s} />)
            : <p className="small">None: your P is not at a special location for this source, so the general form is the answer here.</p>}
          <p className="small muted">
            {locs.length ? <>Special locations for this source: {list(locs)}.</> : 'This source has no special locations with an extra simplification (points on the source itself have no field value).'}
            {' '}A zero at one point or on one plane never means the component vanishes everywhere.
          </p>
          <p className="small reminder">{REMINDER}</p>
        </div>
      )}

      <details className="numeric" open={p.showNumeric}>
        <summary>Optional numerical check: computed direction of the actual field at P</summary>
        <label className="toggle">
          <input type="checkbox" checked={p.showNumeric} disabled={p.locked} onChange={(e) => p.setShowNumeric(e.target.checked)} /> show the computed direction at P (gold arrow)
        </label>
        {p.showNumeric && p.field && <NumericalCheck L={L} p={p} field={p.field} />}
      </details>
    </Section>
  );
}

function ComponentTable({ L, comps }: { L: string; comps: NormalisedComponent[] }) {
  return (
    <table className="nc">
      <thead><tr><th>basis vector</th><th>normalised component</th><th /></tr></thead>
      <tbody>
        {comps.map((c) => (
          <tr key={c.sub}>
            <td><Sym text={`e_${c.sub}`} /></td>
            <td><Sym text={`${L}_${c.sub}/|${L}|`} /></td>
            <td className="num">
              {c.value === null ? <span className="muted"><Sym text={c.undefinedReason ?? 'undefined'} /></span> : fmtComponent(c.value)}
              {c.zero && <span className="muted"> (zero at this P)</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Secondary: the physically computed field of the original source at this one P (not part of the reference answer). */
function NumericalCheck({ L, p, field }: { L: string; p: Props; field: ActualField }) {
  const d = p.cmp.decomposition;
  return (
    <div className="cmp act">
      <div className="small muted">A single computed vector at this P, from Coulomb / Biot–Savart. It illustrates the reference answer at one point; it is not how the symbolic form is obtained.</div>
      <div><Sym text={p.cmp.actual ?? ''} /></div>
      {d && (
        <>
          <label className="toggle">
            <input type="checkbox" checked={p.showComponents} onChange={(e) => p.setShowComponents(e.target.checked)} /> draw component decomposition
          </label>
          <ComponentTable L={L} comps={d.components} />
          {d.note && (<><div className="small"><b>Cartesian components</b> (always defined):</div><ComponentTable L={L} comps={d.cartesian} /></>)}
          <p className="small"><b>{NORMALISED_NOTE}</b></p>
        </>
      )}
      <div className="small muted">{field.method === 'numerical' ? <Sym text={field.reason} /> : 'Closed-form result for this ideal source.'} {CONVENTION[L as 'E' | 'B']}</div>
      <div className="small muted">{ORIGINAL_NOTE}</div>
      {p.cmp.notes.map((n, i) => <p key={i} className={`small ${n.startsWith('Inconsistency') ? 'warn-line' : ''}`}><Sym text={n} /></p>)}
    </div>
  );
}
