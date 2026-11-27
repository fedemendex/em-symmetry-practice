import { ResolvedPlane, PlaneSpec, PositionMode, anglesFromNormal } from '../physics/reflection';
import { SOURCE_INFO, Source, SourceKind } from '../physics/sources';
import { Vec3, fmt, fmtVec } from '../physics/vec';
import { Section, Seg, SliderRow } from './common';

export const DEFAULT_P: Vec3 = [1.5, 0.6, 1.5];

interface Props {
  source: Source;
  setSource: (s: Source) => void;
  P: Vec3;
  setP: (p: Vec3) => void;
  spec: PlaneSpec;
  setSpec: (s: PlaneSpec) => void;
  plane: ResolvedPlane;
  keepPlanes: (specs: PlaneSpec[]) => void;
}

const KINDS: SourceKind[] = ['strip', 'sphere', 'cylinder', 'sheet', 'rod', 'disc'];

export function SetupPanel({ source, setSource, P, setP, spec, setSpec, plane, keepPlanes }: Props) {
  const info = SOURCE_INFO[source.kind];
  const setCoord = (i: number, v: number) => setP(P.map((x, j) => (j === i ? v : x)) as unknown as Vec3);
  const normalKind = spec.normal.kind;
  const axisSel = spec.normal.kind === 'axis' ? spec.normal.axis : null;
  const axial = source.kind === 'cylinder' || source.kind === 'rod' || source.kind === 'disc' || source.kind === 'sphere';

  return (
    <>
      <Section title="Charge distribution">
        <div className="source-grid">
          {KINDS.map((k) => (
            <button key={k} className={k === source.kind ? 'on' : ''} onClick={() => setSource({ ...source, kind: k })}>
              {SOURCE_INFO[k].name}
            </button>
          ))}
        </div>
        <p className="hint">{info.description}</p>
        {info.usesA && <SliderRow label={info.aLabel} value={source.a} min={0.3} max={3} step={0.1} onChange={(a) => setSource({ ...source, a })} />}
        {info.usesL && <SliderRow label="half-length L" value={source.L} min={0.5} max={4} step={0.1} onChange={(L) => setSource({ ...source, L })} />}
      </Section>

      <Section title={<>Observation point P <span className="readout">{fmtVec(P)}</span></>}>
        {(['x', 'y', 'z'] as const).map((c, i) => (
          <SliderRow key={c} label={<>{c}<sub>P</sub></>} value={P[i]} min={-4} max={4} step={0.1} onChange={(v) => setCoord(i, v)} />
        ))}
        <div className="btn-row">
          <button onClick={() => setCoord(0, 0)}>x<sub>P</sub> = 0</button>
          <button onClick={() => setCoord(1, 0)}>y<sub>P</sub> = 0</button>
          <button onClick={() => setCoord(2, 0)}>z<sub>P</sub> = 0</button>
          <button onClick={() => setP(DEFAULT_P)}>Default P</button>
        </div>
      </Section>

      <Section title="Mirror plane  n̂·x = d">
        <div className="sub-label">Choose the normal n̂ (the teal arrow, perpendicular to the plane — not the plane itself)</div>
        <div className="radio-list">
          {([
            ['x', 'Normal along x', 'mirror plane x = d, parallel to the yz-plane'],
            ['y', 'Normal along y', 'mirror plane y = d, parallel to the xz-plane'],
            ['z', 'Normal along z', 'mirror plane z = d, parallel to the xy-plane'],
            ['tilted', 'Tilted normal (advanced)', 'n̂ set by two angles; Cartesian components will mix'],
          ] as const).map(([v, head, sub]) => {
            const on = v === 'tilted' ? normalKind === 'angles' || normalKind === 'vector' : axisSel === v;
            return (
              <button key={v} className={`radio-item ${on ? 'on' : ''}`} onClick={() => {
                if (v === 'tilted') setSpec({ ...spec, normal: { kind: 'angles', ...roundAngles(anglesFromNormal(plane.n)) } });
                else setSpec({ ...spec, normal: { kind: 'axis', axis: v } });
              }}>
                <b>{head}</b> — {sub}
              </button>
            );
          })}
        </div>
        {spec.normal.kind === 'angles' && (
          <div className="tilt">
            <SliderRow label="θₙ (from +z)" value={spec.normal.thetaDeg} min={0} max={180} step={1} unit="°"
              onChange={(t) => spec.normal.kind === 'angles' && setSpec({ ...spec, normal: { ...spec.normal, thetaDeg: t } })} />
            <SliderRow label="φₙ (from +x)" value={spec.normal.phiDeg} min={0} max={360} step={1} unit="°"
              onChange={(f) => spec.normal.kind === 'angles' && setSpec({ ...spec, normal: { ...spec.normal, phiDeg: f } })} />
          </div>
        )}
        {(axial || source.kind === 'sphere') && (
          <div className="btn-row">
            {axial && (
              <button className={normalKind === 'zAxisAndP' ? 'on' : ''} onClick={() => setSpec({ ...spec, normal: { kind: 'zAxisAndP' } })}>
                Plane ⊃ z-axis and P
              </button>
            )}
            {source.kind === 'sphere' && (
              <>
                <button className={spec.normal.kind === 'OP' && spec.normal.which === 1 ? 'on' : ''} onClick={() => setSpec({ normal: { kind: 'OP', which: 1 }, mode: 'origin', manualD: 0 })}>
                  OP plane 1
                </button>
                <button className={spec.normal.kind === 'OP' && spec.normal.which === 2 ? 'on' : ''} onClick={() => setSpec({ normal: { kind: 'OP', which: 2 }, mode: 'origin', manualD: 0 })}>
                  OP plane 2 (⟂ 1)
                </button>
                <button onClick={() => keepPlanes([1, 2].map((w) => ({ normal: { kind: 'OP', which: w as 1 | 2 }, mode: 'origin', manualD: 0 })))}>
                  Keep both OP planes
                </button>
              </>
            )}
          </div>
        )}

        <div className="sub-label">Position</div>
        <Seg<PositionMode>
          value={spec.mode}
          options={[
            { value: 'throughP', label: 'through P', title: 'd = n̂·P' },
            { value: 'origin', label: 'through O', title: 'd = 0' },
            { value: 'manual', label: 'manual d' },
          ]}
          onChange={(mode) => setSpec({ ...spec, mode, manualD: mode === 'manual' ? Number(fmt(plane.d)) : spec.manualD })}
        />
        {spec.mode === 'manual' && (
          <SliderRow label="offset d" value={spec.manualD} min={-4} max={4} step={0.1} onChange={(d) => setSpec({ ...spec, manualD: d })} />
        )}
        <p className="hint small">
          {spec.mode === 'throughP'
            ? 'Through P guarantees that P stays fixed. It does not guarantee that the charges stay unchanged.'
            : spec.mode === 'origin'
              ? 'Through O: good for sources centred on O, but P stays fixed only if P happens to lie on this plane.'
              : 'Manual offset: neither P staying fixed nor the charges staying unchanged is guaranteed.'}
        </p>
        <div className="plane-readout">
          <div className="eq-big">{plane.equation}</div>
          <div><span className="k">normal n̂</span> {fmtVec(plane.n)} <span className="k">offset d</span> {fmt(plane.d)}</div>
        </div>
        {plane.note && <p className="note">{plane.note}</p>}
      </Section>
    </>
  );
}

function roundAngles(a: { thetaDeg: number; phiDeg: number }) {
  return { thetaDeg: Math.round(a.thetaDeg), phiDeg: Math.round(a.phiDeg) % 360 };
}
