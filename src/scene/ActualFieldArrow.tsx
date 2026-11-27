import { Line } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { ActualField } from '../physics/actualField';
import { Decomposition } from '../physics/fieldComponents';
import { Vec3, add, normalize, scale } from '../physics/vec';
import { COLORS, Label } from './primitives';

/** Normalised length of the actual-field arrow (longer than the 1.3 used for hypothetical components). */
export const ACTUAL_LEN = 2.0;
const UP = new THREE.Vector3(0, 1, 0);
const V = (v: Vec3) => v as unknown as THREE.Vector3Tuple;

/** A thick gold arrow with a dark outline shell and a double head: never confused with the thin candidate arrows. */
function OutlinedArrow({ origin, dir, length }: { origin: Vec3; dir: Vec3; length: number }) {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...normalize(dir))), [dir[0], dir[1], dir[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = 0.055;
  const head = 0.34;
  const shaft = length - head;
  const part = (rad: number, out: number) => (
    <>
      <mesh position={[0, shaft / 2, 0]}>
        <cylinderGeometry args={[rad + out, rad + out, shaft, 16]} />
        <meshStandardMaterial color={out ? COLORS.actualEdge : COLORS.actual} side={out ? THREE.BackSide : THREE.FrontSide} />
      </mesh>
      <mesh position={[0, shaft + head / 2, 0]}>
        <coneGeometry args={[rad * 2.9 + out, head, 24]} />
        <meshStandardMaterial color={out ? COLORS.actualEdge : COLORS.actual} side={out ? THREE.BackSide : THREE.FrontSide} />
      </mesh>
      <mesh position={[0, shaft - head * 0.35, 0]}>
        <coneGeometry args={[rad * 2.4 + out, head * 0.7, 24]} />
        <meshStandardMaterial color={out ? COLORS.actualEdge : COLORS.actual} side={out ? THREE.BackSide : THREE.FrontSide} />
      </mesh>
    </>
  );
  return (
    <group position={V(origin)} quaternion={q}>
      {part(r, 0)}
      {part(r, 0.018)}
    </group>
  );
}

export function ActualFieldArrow({ P, field, decomposition, showComponents }: {
  P: Vec3; field: ActualField; decomposition: Decomposition | null; showComponents: boolean;
}) {
  const L = field.letter;
  if (field.status !== 'ok' || !decomposition) {
    const text = field.status === 'zero' ? `Actual ${L} = 0 at P (no direction)`
      : field.status === 'undefined' ? `Actual ${L}: undefined at P (on the ideal source)`
        : `Actual ${L}: not resolved at P`;
    return (
      <>
        <mesh position={V(P)}>
          <torusGeometry args={[0.22, 0.03, 10, 40]} />
          <meshStandardMaterial color={COLORS.actual} />
        </mesh>
        <Label position={P} className="actual" offset={[0, 44]}>{text}</Label>
      </>
    );
  }
  const u = decomposition.direction;
  // component decomposition: dashed gold legs along each defined basis vector, length = signed normalised component
  const legs = showComponents
    ? (decomposition.components.some((c) => !c.e) ? decomposition.cartesian : decomposition.components).filter((c) => c.e && !c.zero)
    : [];
  return (
    <group>
      <OutlinedArrow origin={P} dir={u} length={ACTUAL_LEN} />
      <Label position={add(P, scale(u, ACTUAL_LEN + 0.45))} className="actual">
        Actual {L} at P
      </Label>
      {legs.map((c) => {
        const end = add(P, scale(c.e!, c.value! * ACTUAL_LEN));
        return (
          <group key={c.sub}>
            <Line points={[V(P), V(end)]} color={COLORS.actual} lineWidth={3} dashed dashSize={0.1} gapSize={0.06} />
            <Line points={[V(end), V(add(P, scale(u, ACTUAL_LEN)))]} color={COLORS.actualEdge} lineWidth={1} dashed dashSize={0.05} gapSize={0.05} transparent opacity={0.5} />
            <Label position={add(P, scale(c.e!, c.value! * ACTUAL_LEN * 0.55))} className="actual-c" offset={[0, 16]}>
              {L}<sub>{c.sub}</sub>/|{L}| = {c.value!.toFixed(2).replace('-', '−')}
            </Label>
          </group>
        );
      })}
    </group>
  );
}
