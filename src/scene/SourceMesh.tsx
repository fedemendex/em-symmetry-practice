import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { MagneticSourceParams, tubeRadius } from '../physics/magnetic';
import { AnySource, isMagneticSource } from '../physics/sources';
import { Vec3 } from '../physics/vec';
import { Arrow, COLORS, Label, useFadeTexture } from './primitives';

/** Half-size of the drawing window for infinite sources. Purely visual. */
export const WINDOW = 5;

interface Props {
  source: AnySource;
  ghost?: boolean;
  /** show "→ ∞" continuation labels */
  labels?: boolean;
  /** current arrows are drawn as sign·J (−1 = all currents reversed; values in between animate the reversal) */
  currentSign?: number;
}

/**
 * Draws the ideal charge distribution. Infinite directions fade out at the
 * window edge and carry "∞" labels. The drawing window never enters any
 * symmetry calculation.
 */
export function SourceMesh(props: Props) {
  return isMagneticSource(props.source)
    ? <CurrentSourceMesh {...props} source={props.source} />
    : <ChargeMesh {...props} />;
}

function ChargeMesh({ source: anySource, ghost = false, labels = true }: Props) {
  const source = anySource as Exclude<AnySource, MagneticSourceParams>;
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

// ---------------------------------------------------------------------------
// Current sources. Arrows are a visual sample of the current direction only;
// symmetry decisions never read them (see physics/magnetic.ts).
// ---------------------------------------------------------------------------

const ring = (r: number, z: number, n = 64): THREE.Vector3Tuple[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [r * Math.cos(t), r * Math.sin(t), z];
  });

const ephiAt = (phi: number): Vec3 => [-Math.sin(phi), Math.cos(phi), 0];
const atPhi = (r: number, phi: number, z: number): Vec3 => [r * Math.cos(phi), r * Math.sin(phi), z];

/** Sample current elements (position, unit direction) used only for drawing arrows. */
export function currentArrowSamples(source: MagneticSourceParams): { pos: Vec3; dir: Vec3; len: number }[] {
  const out: { pos: Vec3; dir: Vec3; len: number }[] = [];
  const angles = (k: number, off = 0) => Array.from({ length: k }, (_, i) => off + (2 * Math.PI * i) / k);
  switch (source.kind) {
    case 'wire':
      for (const z of [-4, -1.5, 1]) out.push({ pos: [0, 0, z], dir: [0, 0, 1], len: 1.1 });
      for (const p of angles(4, Math.PI / 4)) out.push({ pos: atPhi(source.a * 0.85, p, -3), dir: [0, 0, 1], len: 0.8 });
      break;
    case 'currentSheet':
      for (const x of [-3.5, -1, 1.5]) for (const y of [-3.5, -1.5, 0.5, 2.5]) out.push({ pos: [x, y, 0], dir: [1, 0, 0], len: 1 });
      break;
    case 'loop':
      for (const p of angles(8)) out.push({ pos: atPhi(source.a, p, 0), dir: ephiAt(p), len: Math.min(0.5, source.a * 0.6) });
      break;
    case 'solenoid':
      for (const z of [-3, -1, 1, 3]) for (const p of angles(3, z)) out.push({ pos: atPhi(source.a, p, z), dir: ephiAt(p), len: Math.min(0.5, source.a * 0.7) });
      break;
    case 'finiteSolenoid': {
      const zs = source.L > 1 ? [-source.L * 0.75, 0, source.L * 0.75] : [0];
      for (const z of zs) for (const p of angles(4, z)) out.push({ pos: atPhi(source.a, p, z), dir: ephiAt(p), len: Math.min(0.5, source.a * 0.7) });
      break;
    }
    case 'toroid': {
      const b = tubeRadius(source);
      // poloidal: around the tube, inside each meridional (r, z) half-plane
      for (const p of angles(6, Math.PI / 6))
        for (const t of [0, Math.PI / 2, Math.PI]) {
          const er: Vec3 = [Math.cos(p), Math.sin(p), 0];
          const pos: Vec3 = [er[0] * (source.a + b * Math.cos(t)), er[1] * (source.a + b * Math.cos(t)), b * Math.sin(t)];
          const dir: Vec3 = [-Math.sin(t) * er[0], -Math.sin(t) * er[1], Math.cos(t)];
          out.push({ pos, dir, len: Math.min(0.45, b * 0.9) });
        }
      break;
    }
  }
  return out;
}

function CurrentArrows({ source, ghost, sign }: { source: MagneticSourceParams; ghost: boolean; sign: number }) {
  const mag = Math.abs(sign);
  if (mag < 0.02) return null;
  const sg = Math.sign(sign);
  return (
    <group>
      {currentArrowSamples(source).map((a, i) => {
        const dir: Vec3 = [a.dir[0] * sg, a.dir[1] * sg, a.dir[2] * sg];
        // centre the arrow on the sample point so reversal flips it in place
        const origin: Vec3 = [a.pos[0] - (dir[0] * a.len * mag) / 2, a.pos[1] - (dir[1] * a.len * mag) / 2, a.pos[2] - (dir[2] * a.len * mag) / 2];
        return <Arrow key={i} origin={origin} dir={dir} length={a.len * mag} color={ghost ? COLORS.currentGhost : COLORS.current} radius={0.028} opacity={ghost ? 0.75 : 1} />;
      })}
    </group>
  );
}

function CurrentSourceMesh({ source, ghost = false, labels = true, currentSign = 1 }: Props & { source: MagneticSourceParams }) {
  const fadeV = useFadeTexture(false, true);
  const fadeUV = useFadeTexture(true, true);
  const color = ghost ? '#b39ae0' : COLORS.source;
  const common = { color, transparent: true, side: THREE.DoubleSide, depthWrite: false };
  const ext = WINDOW + 1.5;
  const lbl = labels && !ghost;
  const wireColor = ghost ? '#b39ae0' : '#6d5a91';
  let body: JSX.Element;
  switch (source.kind) {
    case 'wire':
      body = (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[source.a, source.a, 2 * ext, 40, 1, true]} />
            <meshStandardMaterial {...common} map={fadeV} opacity={ghost ? 0.15 : 0.3} />
          </mesh>
          {lbl && <Label position={[0, 0, ext + 0.3]} className="inf">z → +∞</Label>}
          {lbl && <Label position={[0, 0, -ext - 0.3]} className="inf">z → −∞</Label>}
        </group>
      );
      break;
    case 'currentSheet':
      body = (
        <group>
          <mesh>
            <planeGeometry args={[2 * ext, 2 * ext]} />
            <meshStandardMaterial {...common} map={fadeUV} opacity={ghost ? 0.12 : 0.28} />
          </mesh>
          {lbl && <Label position={[ext, -ext, 0]} className="inf">sheet continues to ∞</Label>}
        </group>
      );
      break;
    case 'loop':
      body = (
        <mesh>
          <torusGeometry args={[source.a, 0.035, 10, 96]} />
          <meshStandardMaterial {...common} color={wireColor} opacity={ghost ? 0.45 : 0.95} />
        </mesh>
      );
      break;
    case 'solenoid':
    case 'finiteSolenoid': {
      const inf = source.kind === 'solenoid';
      const half = inf ? ext : source.L;
      const zs: number[] = [];
      for (let z = -half; z <= half + 1e-9; z += inf ? 0.5 : Math.max(0.25, source.L / 8)) zs.push(z);
      body = (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[source.a, source.a, 2 * half, 40, 1, true]} />
            <meshStandardMaterial {...common} map={inf ? fadeV : undefined} opacity={ghost ? 0.1 : 0.18} />
          </mesh>
          {zs.map((z) => (
            <Line key={z} points={ring(source.a, z)} color={wireColor} lineWidth={1.2} transparent opacity={(ghost ? 0.4 : 0.8) * (inf ? Math.max(0, Math.min(1, (ext - Math.abs(z)) / 2)) : 1)} />
          ))}
          {lbl && inf && <Label position={[0, 0, ext + 0.3]} className="inf">z → +∞</Label>}
          {lbl && inf && <Label position={[0, 0, -ext - 0.3]} className="inf">z → −∞</Label>}
          {lbl && !inf && <Label position={[source.a + 0.4, 0, source.L]} className="src">z = L</Label>}
          {lbl && !inf && <Label position={[source.a + 0.4, 0, -source.L]} className="src">z = −L</Label>}
        </group>
      );
      break;
    }
    case 'toroid': {
      const b = tubeRadius(source);
      const polo = Array.from({ length: 24 }, (_, i) => (2 * Math.PI * i) / 24);
      body = (
        <group>
          <mesh>
            <torusGeometry args={[source.a, b, 24, 96]} />
            <meshStandardMaterial {...common} opacity={ghost ? 0.1 : 0.2} />
          </mesh>
          {polo.map((p) => {
            const pts: THREE.Vector3Tuple[] = Array.from({ length: 33 }, (_, i) => {
              const t = (2 * Math.PI * i) / 32;
              const r = source.a + b * Math.cos(t);
              return [r * Math.cos(p), r * Math.sin(p), b * Math.sin(t)];
            });
            return <Line key={p} points={pts} color={wireColor} lineWidth={1} transparent opacity={ghost ? 0.35 : 0.7} />;
          })}
        </group>
      );
      break;
    }
  }
  return (
    <group>
      {body}
      <CurrentArrows source={source} ghost={ghost} sign={currentSign} />
    </group>
  );
}
