import { ReactNode } from 'react';
import { fmt } from '../physics/vec';

/** Render "E_x", "e_φ", "E·n̂" style strings with real subscripts. */
export function Sym({ text }: { text: string }) {
  const parts = text.split(/([EeBJP]_[a-zφθ]+)/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^([EeBJP])_([a-zφθ]+)$/);
        return m ? (
          <span key={i} className="sym">{m[1]}<sub>{m[2]}</sub></span>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

export function Section({ title, children, className = '' }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`section ${className}`}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function Seg<T extends string | number>({
  value, options, onChange, small,
}: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className={`seg ${small ? 'small' : ''}`}>
      {options.map((o) => (
        <button key={String(o.value)} title={o.title} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SliderRow({
  label, value, min, max, step, onChange, unit,
}: { label: ReactNode; value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string }) {
  return (
    <div className="slider-row">
      <label>{label}</label>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <input
        type="number"
        step={step}
        value={Number(fmt(value, 3))}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(v)) onChange(v);
        }}
      />
      {unit && <span className="unit">{unit}</span>}
    </div>
  );
}

export const Check = ({ ok }: { ok: boolean }) => <span className={`mark ${ok ? 'ok' : 'bad'}`}>{ok ? '✓' : '✗'}</span>;
