import { Html } from '@react-three/drei';
import { ReactNode, useMemo } from 'react';
import * as THREE from 'three';
import { Vec3, norm, normalize } from '../physics/vec';

export const COLORS = {
  P: '#1f2430',
  Pprime: '#e8790c',
  plane: '#14a3a3',
  source: '#8a6fb5',
  candidate: '#2f6fdf',
  reflected: '#e8790c',
  unchanged: '#22a04b',
  axis: '#7a7f8c',
  zero: '#c0392b',
  allowed: '#4b5563',
  current: '#c2185b',
  currentGhost: '#e48bb0',
  /** the ACTUAL field at P: bright gold with a dark outline (never used for hypothetical arrows) */
  actual: '#f2b600',
  actualEdge: '#2b2100',
};

const UP = new THREE.Vector3(0, 1, 0);

export function Arrow({
  origin, dir, color, radius = 0.025, opacity = 1, length,
}: { origin: Vec3; dir: Vec3; color: string; radius?: number; opacity?: number; length?: number }) {
  const len = length ?? norm(dir);
  const q = useMemo(() => {
    if (norm(dir) < 1e-6) return new THREE.Quaternion();
    return new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...normalize(dir)));
  }, [dir[0], dir[1], dir[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (len < 1e-3 || norm(dir) < 1e-6) return null;
  const head = Math.min(0.22, len * 0.4);
  const shaft = len - head;
  const transparent = opacity < 1;
  return (
    <group position={origin as unknown as THREE.Vector3Tuple} quaternion={q}>
      <mesh position={[0, shaft / 2, 0]}>
        <cylinderGeometry args={[radius, radius, shaft, 10]} />
        <meshStandardMaterial color={color} transparent={transparent} opacity={opacity} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, shaft + head / 2, 0]}>
        <coneGeometry args={[radius * 2.8, head, 16]} />
        <meshStandardMaterial color={color} transparent={transparent} opacity={opacity} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function Label({
  position, children, className = '', offset = [0, 0],
}: { position: Vec3; children: ReactNode; className?: string; offset?: [number, number] }) {
  return (
    <Html position={position as unknown as THREE.Vector3Tuple} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`scene-label ${className}`} style={{ transform: `translate(${offset[0]}px, ${offset[1]}px)` }}>
        {children}
      </div>
    </Html>
  );
}

/** e_x style label with a subscript; `big` gives the field component (E_x, or B_x with letter="B"). */
export const E = ({ sub, big, letter = 'E' }: { sub: string; big?: boolean; letter?: string }) => (
  <span>{big ? letter : 'e'}<sub>{sub}</sub></span>
);

/** RGBA canvas texture: white with alpha fading towards the edges (to suggest continuation). */
export function useFadeTexture(fadeU: boolean, fadeV: boolean) {
  return useMemo(() => {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const ramp = (t: number) => {
      // t in [0,1] across the texture; full opacity in the middle 60 %
      const e = Math.min(t, 1 - t) / 0.2;
      return Math.max(0, Math.min(1, e));
    };
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const a = (fadeU ? ramp(i / (size - 1)) : 1) * (fadeV ? ramp(j / (size - 1)) : 1);
        const k = (j * size + i) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
        img.data[k + 3] = Math.round(a * 255);
      }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }, [fadeU, fadeV]);
}

/** Orthonormal frame (u, v, n) for a plane with unit normal n. */
export function planeFrame(n: Vec3): { u: Vec3; v: Vec3; quat: THREE.Quaternion } {
  const nn = new THREE.Vector3(...n);
  const helper = Math.abs(n[2]) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(helper, nn).normalize();
  const v = new THREE.Vector3().crossVectors(nn, u).normalize();
  const m = new THREE.Matrix4().makeBasis(u, v, nn);
  return { u: u.toArray() as unknown as Vec3, v: v.toArray() as unknown as Vec3, quat: new THREE.Quaternion().setFromRotationMatrix(m) };
}
