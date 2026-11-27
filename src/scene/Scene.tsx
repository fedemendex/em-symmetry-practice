import { Line, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { KeptEvaluation, ReflectionAnalysis } from '../physics/analysis';
import { AllowedDirections } from '../physics/constraints';
import { mulMV } from '../physics/magnetic';
import { describeNormal, partialReflectPoint, Plane } from '../physics/reflection';
import { AnySource } from '../physics/sources';
import { Vec3, add, norm, scale, sub } from '../physics/vec';
import { Sym } from '../ui/common';
import { Arrow, COLORS, E, Label, planeFrame } from './primitives';
import { SourceMesh, WINDOW } from './SourceMesh';
import { ActualFieldArrow } from './ActualFieldArrow';
import { ActualField } from '../physics/actualField';
import { Decomposition } from '../physics/fieldComponents';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

export type ViewKind = 'reset' | 'xy' | 'xz' | 'yz';

export interface SceneProps {
  source: AnySource;
  analysis: ReflectionAnalysis;
  candidate: number;
  showGhost: boolean;
  showPprime: boolean;
  showReflected: boolean;
  showPlane: boolean;
  /** indices into `kept` whose planes are hidden from view (view only; their constraints still apply) */
  hiddenKept: Set<number>;
  /** after the learner has seen the argument: mark components forced to zero */
  showConclusion: boolean;
  kept: KeptEvaluation[];
  allowed: AllowedDirections | null;
  animNonce: number;
  view: { kind: ViewKind; nonce: number };
  /** hypothetical candidate arrows (and their reflected copies); hide to reduce clutter */
  showCandidates: boolean;
  /** the computed field of the ORIGINAL source at P, when revealed */
  actual: { field: ActualField; decomposition: Decomposition | null; showComponents: boolean } | null;
}

const ANIM_SECONDS = 2.2;
const ANIM_SECONDS_TWO_STAGE = 3.8;
const V = (v: Vec3) => v as unknown as THREE.Vector3Tuple;
const smooth = (x: number) => x * x * (3 - 2 * x);
const lerpV = (a: Vec3, b: Vec3, t: number): Vec3 => add(scale(a, 1 - t), scale(b, t));

/** Animation state: stage 1 = reverse all currents (only for that operation), stage 2 = reflect. */
interface AnimState {
  /** reflection progress for positions, 0..1 */
  s: number;
  /** current sign on the ghost, 1 → −1 during reversal */
  c: number;
  /** progress inside the current stage, 0..1 */
  u: number;
  stage: 1 | 2;
}

export function Scene(props: SceneProps) {
  return (
    <Canvas camera={{ position: [10, 11, 7.5], fov: 40, near: 0.1, far: 200 }} dpr={[1, 2]}>
      <color attach="background" args={['#f5f6f8']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[6, 4, 10]} intensity={0.9} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} />
      <CameraRig view={props.view} focus={props.analysis.P} />
      <SceneContent {...props} />
    </Canvas>
  );
}

function CameraRig({ view, focus }: { view: SceneProps['view']; focus: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!controls) return;
    const pos: Record<ViewKind, THREE.Vector3Tuple> = {
      reset: [10, 11, 7.5],
      xy: [0, -0.01, 19],
      xz: [0, -19, 0],
      yz: [19, 0, 0],
    };
    // aim between O and P so both stay in frame
    const t = view.kind === 'reset' ? scale(focus, 0.4) : ([0, 0, 0] as Vec3);
    camera.position.set(pos[view.kind][0] + t[0], pos[view.kind][1] + t[1], pos[view.kind][2] + t[2]);
    controls.target.set(...V(t));
    controls.update();
  }, [view.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Axes() {
  const L = WINDOW + 0.5;
  const ticks: Vec3[] = [];
  for (let i = -5; i <= 5; i++) if (i !== 0) ticks.push([i, 0, 0], [0, i, 0], [0, 0, i]);
  return (
    <group>
      {(['x', 'y', 'z'] as const).map((ax, i) => {
        const end: Vec3 = [i === 0 ? L : 0, i === 1 ? L : 0, i === 2 ? L : 0];
        return (
          <group key={ax}>
            <Line points={[scale(end, -1) as THREE.Vector3Tuple, V(end)]} color={COLORS.axis} lineWidth={1.2} />
            <Arrow origin={scale(end, 0.97)} dir={scale(end, 1 / L)} length={0.3} color={COLORS.axis} radius={0.012} />
            <Label position={scale(end, 1.07)} className="axis">{ax}</Label>
          </group>
        );
      })}
      {ticks.map((t, k) => (
        <mesh key={k} position={V(t)}>
          <sphereGeometry args={[0.03, 8, 6]} />
          <meshBasicMaterial color={COLORS.axis} />
        </mesh>
      ))}
      <Label position={[0, 0, 0]} className="axis small" offset={[-10, 10]}>O</Label>
    </group>
  );
}

/** Group whose transform is a (partial) reflection x ↦ x − 2s(n·x − d)n. */
function ReflectedGroup({ plane, s, children }: { plane: Plane; s: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const [nx, ny, nz] = plane.n;
    const k = 2 * s;
    const m = new THREE.Matrix4().set(
      1 - k * nx * nx, -k * nx * ny, -k * nx * nz, k * plane.d * nx,
      -k * ny * nx, 1 - k * ny * ny, -k * ny * nz, k * plane.d * ny,
      -k * nz * nx, -k * nz * ny, 1 - k * nz * nz, k * plane.d * nz,
      0, 0, 0, 1,
    );
    if (ref.current) {
      ref.current.matrix.copy(m);
      ref.current.matrixWorldNeedsUpdate = true;
    }
  }, [plane.n[0], plane.n[1], plane.n[2], plane.d, s]); // eslint-disable-line react-hooks/exhaustive-deps
  return <group ref={ref} matrixAutoUpdate={false}>{children}</group>;
}

function PlaneView({ plane, P, faint }: { plane: Plane & { equation: string }; P: Vec3; faint?: boolean }) {
  const { u, v, quat } = useMemo(() => planeFrame(plane.n), [plane.n[0], plane.n[1], plane.n[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const off = plane.d - (plane.n[0] * P[0] + plane.n[1] * P[1] + plane.n[2] * P[2]);
  const F = add(P, scale(plane.n, off)); // foot of P on the plane
  const h = 2.6;
  const corner = (a: number, b: number): THREE.Vector3Tuple => V(add(F, add(scale(u, a * h), scale(v, b * h))));
  const outline = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)];
  // put the normal arrow in the plane quadrant nearest the origin (keeps it on screen),
  // and the plane's name in the opposite quadrant
  const quad = ([-1, 1] as const).flatMap((a) => ([-1, 1] as const).map((b) => [a, b] as const));
  const near = quad.reduce((best, q) => {
    const pt = add(F, add(scale(u, q[0] * h), scale(v, q[1] * h)));
    return norm(pt) < best.dist ? { q, dist: norm(pt) } : best;
  }, { q: quad[0], dist: Infinity }).q;
  const anchor = add(F, add(scale(u, 0.6 * near[0] * h), scale(v, 0.6 * near[1] * h)));
  const nameAt = add(F, add(scale(u, -0.6 * near[0] * h), scale(v, -0.85 * near[1] * h)));
  return (
    <group>
      <mesh position={V(F)} quaternion={quat}>
        <planeGeometry args={[2 * h, 2 * h]} />
        <meshStandardMaterial color={COLORS.plane} transparent opacity={faint ? 0.05 : 0.2} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Line points={outline} color={COLORS.plane} lineWidth={faint ? 1 : 2} dashed={faint} dashSize={0.25} gapSize={0.15} transparent opacity={faint ? 0.6 : 0.9} />
      {!faint && (
        <>
          <Arrow origin={anchor} dir={plane.n} length={1.3} color={COLORS.plane} radius={0.03} />
          <Label position={add(anchor, scale(plane.n, 1.55))} className="plane">
            normal n̂ = <Sym text={describeNormal(plane.n)} />
          </Label>
          <Label position={nameAt} className="plane">
            mirror plane: {plane.equation}
          </Label>
        </>
      )}
    </group>
  );
}

function SceneContent(p: SceneProps) {
  const { analysis: a, source, candidate } = p;
  const { P, Pprime, plane } = a;
  const moved = norm(sub(P, Pprime)) > 1e-6;
  const comp = a.components[candidate];
  const L = a.letter;
  const twoStage = a.op === 'reverseReflect';

  // ---- animation ----
  const [anim, setAnim] = useState<AnimState | null>(null);
  const startRef = useRef<number | 'pending' | null>(null);
  useEffect(() => {
    if (p.animNonce > 0) startRef.current = 'pending';
  }, [p.animNonce]);
  useFrame(({ clock }) => {
    if (startRef.current === null) return;
    if (startRef.current === 'pending') startRef.current = clock.elapsedTime;
    const t = (clock.elapsedTime - startRef.current) / (twoStage ? ANIM_SECONDS_TWO_STAGE : ANIM_SECONDS);
    if (t >= 1) {
      startRef.current = null;
      setAnim(null);
      return;
    }
    // hold briefly at the start, ease in-out, hold at the end
    const x = Math.min(1, Math.max(0, (t - 0.1) / 0.75));
    if (!twoStage) {
      const u = smooth(x);
      setAnim({ s: u, c: 1, u, stage: 2 });
    } else if (x < 0.5) {
      const u = smooth(x / 0.5);
      setAnim({ s: 0, c: 1 - 2 * u, u, stage: 1 });
    } else {
      const u = smooth((x - 0.5) / 0.5);
      setAnim({ s: u, c: -1, u, stage: 2 });
    }
  });
  const animating = anim !== null;
  const s = anim?.s ?? 0;
  // the tested field direction during the animation: v → (−v) → M v, interpolated linearly
  const v0 = comp.basis.v;
  const animVec: Vec3 = !anim ? v0
    : twoStage
      ? anim.stage === 1 ? lerpV(v0, scale(v0, -1), anim.u) : lerpV(scale(v0, -1), mulMV(a.M, v0), anim.u)
      : lerpV(v0, mulMV(a.M, v0), anim.u);

  const arrowLen = 1.3;
  const colorFor = (status: string) => (status === 'unchanged' && p.showReflected ? COLORS.unchanged : COLORS.candidate);

  // after a valid deduction: every direction whose component is forced to zero at P
  // (by the current reflection or by any valid kept reflection)
  const zeros: { v: Vec3; label: string }[] = [];
  if (p.showConclusion && !animating) {
    for (const an of [a, ...p.kept.map((k) => k.analysis)]) {
      if (!an.valid) continue;
      for (const { v, label } of an.ruledOut) {
        if (zeros.some((z) => Math.abs(Math.abs(z.v[0] * v[0] + z.v[1] * v[1] + z.v[2] * v[2]) - 1) < 1e-6)) continue;
        zeros.push({ v, label });
      }
    }
  }
  const isZeroed = (v: Vec3) => zeros.some((z) => Math.abs(Math.abs(v[0] * z.v[0] + v[1] * z.v[1] + v[2] * z.v[2]) - 1) < 1e-6);

  return (
    <group>
      <Axes />
      <SourceMesh source={source} />

      {/* ghost of reflected source: static or animated */}
      {(animating || (p.showGhost && !animating)) && (
        <ReflectedGroup plane={plane} s={animating ? s : 1}>
          <SourceMesh source={source} ghost currentSign={animating ? anim!.c : a.currentSign} />
        </ReflectedGroup>
      )}

      {p.showPlane && <PlaneView plane={plane} P={P} />}
      {p.kept.map((k, i) => (p.hiddenKept.has(i) ? null : <PlaneView key={i} plane={k.analysis.plane} P={P} faint />))}

      {/* P marker */}
      <mesh position={V(P)}>
        <sphereGeometry args={[0.085, 24, 16]} />
        <meshStandardMaterial color={COLORS.P} />
      </mesh>
      {moved || !p.showPprime || animating ? (
        <Label position={P} className="pt" offset={[-16, -16]}>P</Label>
      ) : (
        <Label position={P} className="fixed" offset={[-95, 20]}>P = P′ · P stays fixed</Label>
      )}
      {a.excluded && (
        <Label position={P} className="warn" offset={[0, 26]}>P is on the charge: excluded</Label>
      )}

      {/* hypothetical component arrows at P (a component already shown to vanish is drawn as a struck-out dashed line) */}
      {p.showCandidates && a.components.map((c, i) => {
        const sel = i === candidate;
        const len = sel ? arrowLen : arrowLen * 0.75;
        if (isZeroed(c.basis.v)) return null;
        return (
          <group key={c.basis.sub + i}>
            <Arrow origin={P} dir={c.basis.v} length={len} color={colorFor(c.status)} radius={sel ? 0.035 : 0.016} opacity={sel ? 1 : 0.5} />
            <Label position={add(P, scale(c.basis.v, len + 0.2))} className={sel ? 'cand' : 'cand dim'}>
              {sel ? <>hypothetical <E sub={c.basis.sub} big letter={L} /> being tested</> : <E sub={c.basis.sub} big letter={L} />}
            </Label>
          </group>
        );
      })}
      {zeros.map((z, zi) => (
        <group key={zi}>
          <Line points={[V(add(P, scale(z.v, -arrowLen))), V(add(P, scale(z.v, arrowLen)))]} color={COLORS.zero} lineWidth={2.5} dashed dashSize={0.12} gapSize={0.08} />
          {[1, -1].map((sg) => (
            <Label key={sg} position={add(P, scale(z.v, sg * arrowLen))} className="zero-x">✕</Label>
          ))}
          <Label position={add(P, scale(z.v, arrowLen + 0.35))} className="zero">
            <Sym text={z.label} /> — ruled out
          </Label>
        </group>
      ))}

      {/* P′ and reflected candidate (static) */}
      {p.showPprime && !animating && (
        moved ? (
          <>
            <mesh position={V(Pprime)}>
              <sphereGeometry args={[0.085, 24, 16]} />
              <meshStandardMaterial color={COLORS.Pprime} />
            </mesh>
            <Label position={Pprime} className="ptp" offset={[16, -16]}>P′</Label>
            <Line points={[V(P), V(Pprime)]} color={COLORS.Pprime} lineWidth={1.5} dashed dashSize={0.15} gapSize={0.1} />
          </>
        ) : (
          <>
            <mesh position={V(P)}>
              <sphereGeometry args={[0.17, 12, 8]} />
              <meshStandardMaterial color={COLORS.Pprime} wireframe />
            </mesh>
          </>
        )
      )}
      {p.showCandidates && p.showReflected && p.showPprime && !animating && comp.status !== 'unchanged' && !isZeroed(comp.basis.v) && (
        <>
          <Arrow origin={Pprime} dir={comp.reflected} length={arrowLen} color={COLORS.reflected} radius={0.035} />
          <Label position={add(Pprime, scale(comp.reflected, arrowLen + 0.25))} className="refl">
            same hypothetical <E sub={comp.basis.sub} big letter={L} />, {a.field === 'magnetic' ? 'transformed' : 'reflected'}
          </Label>
        </>
      )}
      {p.showCandidates && p.showReflected && p.showPprime && !animating && comp.status === 'unchanged' && moved && (
        <Arrow origin={Pprime} dir={comp.reflected} length={arrowLen} color={COLORS.unchanged} radius={0.035} />
      )}

      {/* animated point and arrow */}
      {animating && (
        <>
          <mesh position={V(partialReflectPoint(P, plane, s))}>
            <sphereGeometry args={[0.085, 24, 16]} />
            <meshStandardMaterial color={COLORS.Pprime} />
          </mesh>
          <Arrow
            origin={partialReflectPoint(P, plane, s)}
            dir={animVec}
            length={arrowLen * norm(animVec)}
            color={COLORS.reflected}
            radius={0.035}
          />
          <Arrow origin={P} dir={comp.basis.v} length={arrowLen} color={COLORS.candidate} radius={0.035} />
          {a.field === 'magnetic' && (
            <Label position={P} className="stage" offset={[0, 64]}>
              {twoStage
                ? anim!.stage === 1 ? '① reverse every current: J → −J, so B → −B' : `② reflect in ${plane.equation}: J → R J, B → −R B`
                : `reflect in ${plane.equation}: J → R J (polar), B → −R B (axial)`}
            </Label>
          )}
        </>
      )}

      {/* the actual field of the original source at P (independent of the symmetry analysis) */}
      {p.actual && <ActualFieldArrow P={P} field={p.actual.field} decomposition={p.actual.decomposition} showComponents={p.actual.showComponents} />}

      {/* allowed directions from kept reflections */}
      {p.allowed && p.kept.length > 0 && <AllowedView P={P} allowed={p.allowed} />}
    </group>
  );
}

function AllowedView({ P, allowed }: { P: Vec3; allowed: AllowedDirections }) {
  const quat = useMemo(
    () => (allowed.kind === 'plane' ? planeFrame(allowed.constrained[0]).quat : new THREE.Quaternion()),
    [allowed],
  );
  if (allowed.kind === 'plane')
    return (
      <mesh position={V(P)} quaternion={quat}>
        <circleGeometry args={[0.8, 48]} />
        <meshBasicMaterial color={COLORS.allowed} transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    );
  if (allowed.kind === 'line') {
    const d = allowed.allowed[0];
    return (
      <group>
        <Line points={[V(add(P, scale(d, -1.9))), V(add(P, scale(d, 1.9)))]} color={COLORS.allowed} lineWidth={6} transparent opacity={0.35} />
        <Label position={add(P, scale(d, -2.1))} className="allowed-l">only direction left by kept mirrors</Label>
      </group>
    );
  }
  if (allowed.kind === 'zero')
    return <Label position={P} className="allowed" offset={[0, -34]}>E = 0 here</Label>;
  return null;
}
