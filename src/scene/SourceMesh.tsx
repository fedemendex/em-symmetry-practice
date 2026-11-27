import * as THREE from 'three';
import { Source } from '../physics/sources';
import { COLORS, Label, useFadeTexture } from './primitives';

/** Half-size of the drawing window for infinite sources. Purely visual. */
export const WINDOW = 5;

interface Props {
  source: Source;
  ghost?: boolean;
  /** show "→ ∞" continuation labels */
  labels?: boolean;
}

/**
 * Draws the ideal charge distribution. Infinite directions fade out at the
 * window edge and carry "∞" labels. The drawing window never enters any
 * symmetry calculation.
 */
export function SourceMesh({ source, ghost = false, labels = true }: Props) {
  const fadeU = useFadeTexture(true, false);
  const fadeV = useFadeTexture(false, true);
  const fadeUV = useFadeTexture(true, true);
  const color = ghost ? '#b39ae0' : COLORS.source;
  const opacity = ghost ? 0.22 : 0.5;
  const common = {
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    wireframe: ghost && source.kind === 'sphere',
  };
  const ext = WINDOW + 1.5; // drawn extent including the fade-out
  const lbl = labels && !ghost;

  switch (source.kind) {
    case 'sphere':
      return (
        <mesh>
          <sphereGeometry args={[source.a, ghost ? 16 : 48, ghost ? 12 : 32]} />
          <meshStandardMaterial {...common} />
        </mesh>
      );
    case 'cylinder':
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[source.a, source.a, 2 * ext, 48, 1, true]} />
            <meshStandardMaterial {...common} map={fadeV} opacity={ghost ? 0.18 : 0.4} />
          </mesh>
          {lbl && <Label position={[0, 0, ext + 0.3]} className="inf">z → +∞</Label>}
          {lbl && <Label position={[0, 0, -ext - 0.3]} className="inf">z → −∞</Label>}
        </group>
      );
    case 'sheet':
      return (
        <group>
          <mesh>
            <planeGeometry args={[2 * ext, 2 * ext]} />
            <meshStandardMaterial {...common} map={fadeUV} opacity={ghost ? 0.15 : 0.35} />
          </mesh>
          {lbl && <Label position={[ext, -ext, 0]} className="inf">sheet continues to ∞</Label>}
        </group>
      );
    case 'rod':
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 2 * source.L, 16]} />
            <meshStandardMaterial {...common} opacity={ghost ? 0.35 : 0.95} />
          </mesh>
          {lbl && <Label position={[0.35, 0, source.L]} className="src">z = L</Label>}
          {lbl && <Label position={[0.35, 0, -source.L]} className="src">z = −L</Label>}
        </group>
      );
    case 'disc':
      return (
        <mesh>
          <circleGeometry args={[source.a, 64]} />
          <meshStandardMaterial {...common} opacity={ghost ? 0.25 : 0.6} />
        </mesh>
      );
    case 'strip':
      return (
        <group>
          <mesh>
            <planeGeometry args={[2 * ext, 2 * source.a]} />
            <meshStandardMaterial {...common} map={fadeU} opacity={ghost ? 0.25 : 0.6} />
          </mesh>
          {lbl && <Label position={[ext + 0.4, 0, 0]} className="inf">x → +∞</Label>}
          {lbl && <Label position={[-ext - 0.4, 0, 0]} className="inf">x → −∞</Label>}
        </group>
      );
  }
}
