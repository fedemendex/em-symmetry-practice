# Symmetry practice: electric and magnetic fields

**Live app: https://fedemendex.github.io/em-symmetry-practice/**

A small client-side app for practising mirror-symmetry arguments for **electric** fields and,
in Magnetic mode, for **magnetic** fields of steady currents:
pick a charge distribution, move the observation point P, choose a mirror plane, and see
three separate checks — does the source stay the same, does P stay fixed, and what happens
to each candidate field component.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # physics unit tests (vitest), incl. reference-field checks
npm run build    # type-check + production build into dist/
```

Stack: React + TypeScript + Vite, Three.js via React Three Fiber / drei. No backend.

## Deploy (GitHub Pages)

`.github/workflows/deploy.yml` tests, builds and publishes `dist/` on every push to `main`.
One-time setup: in the GitHub repo, **Settings → Pages → Source: GitHub Actions**. The site then
appears at `https://<user>.github.io/<repo>/` (`base: './'` in `vite.config.ts` makes the build
work under that sub-path).

## Modes

- **Explore** — free manipulation. Each reflection is shown as four steps
  (SOURCE → POINT → COMPONENT → CONCLUSION), then two separate result areas:
  **A · Components ruled out at this P** (this reflection / all kept reflections) and
  **B · Coordinates the field components can depend on** (continuous symmetries, all space).
- **Guided walkthrough** — sphere (a = 1), P = (2, 0, 0), Cartesian components, mirrors
  x = 0, y = 0, z = 0, x = 2, then the combined result and rotational symmetry. Every step
  asks for a prediction before revealing it.
- **Drill** — short multiple-choice questions on preset cases. In Magnetic mode this holds the
  guided magnetic exercises A–E (wire, loop, infinite vs finite solenoid, current sheet, toroid).

Planes can be hidden without being deleted: use the **current mirror plane** checkbox in the toolbar, or the checkbox beside each kept reflection. Hiding a plane only changes what is drawn; the analysis is unchanged.

Wording convention: `E_y` is always a field component; bare `y`, `θ`, `φ` are coordinates.

## Physics conventions

- A mirror plane is `n̂·x = d` with unit normal `n̂`. The teal arrow is the normal, the
  translucent teal square is the plane.
- Points reflect as `P′ = P − 2(n̂·P − d) n̂`.
- E is a polar vector: `E′ = E − 2(E·n̂) n̂`. The component along `n̂` reverses; components
  parallel to the plane are unchanged.
- A reflection forces `E·n̂ = 0` at P **only** when the source is unchanged **and** P is
  fixed (P on the plane). Otherwise:
  - source unchanged, P moves → it only relates E(P) and E(P′);
  - P fixed, source changes → the reflected charges are a different source, so no constraint.
- For tilted normals the constraint `E·n̂ = 0` is a linear combination of Cartesian
  components (e.g. `E_x = E_y`); the app never claims a single component vanishes unless
  `n̂` lies along that basis vector.
- Local bases at P: Cartesian `(e_x, e_y, e_z)`, cylindrical `(e_r, e_φ, e_z)`, spherical
  `(e_r, e_θ, e_φ)` with θ the polar angle from +z. At coordinate singularities (on the
  z-axis, or at O) the undefined directions are replaced by Cartesian ones, with a note.
- Candidate arrows are hypothetical components being tested, not a computed field.

### Sources (all uniform, centred on O)

| Source | Region | Mirror planes that preserve it (analytic test) |
|---|---|---|
| Solid sphere, radius a | volume | any plane through O (`d = 0`) |
| Infinite cylinder, radius a, axis z | volume | `z = const`; any plane containing the z-axis |
| Infinite sheet z = 0 | surface | any plane with `n_z = 0`; the plane `z = 0` |
| Finite rod, z ∈ [−L, L] | line | planes containing the z-axis; `z = 0` |
| Disc, radius a, in z = 0 | surface | planes containing the z-axis; `z = 0` |
| Infinite strip, z = 0, \|y\| ≤ a | surface | `x = const`; `y = 0`; `z = 0` |

Invariance is decided from these geometric conditions (`src/physics/sources.ts`), never from
the finite drawing window. Tests cross-check each rule against exact membership of reflected
sample points.

Points on idealised surface or line charges (sheet, disc, strip, rod) are **excluded**: the
field there is discontinuous or divergent, so no conclusion is shown.

### Accumulating constraints

Kept reflections are re-evaluated whenever P or the source changes. The normals of the
currently valid ones are orthonormalised (Gram–Schmidt); the rank decides what remains:
rank 1 → E in a plane, rank 2 → E along a line, rank 3 → E = 0. Repeated or dependent
normals are flagged as redundant and do not remove extra directions. These are constraints
from the chosen reflections only, not necessarily all the source allows.

### Coordinate dependence

Kept separate from component elimination: continuous translations/rotations that preserve
the source remove coordinate dependence (cylinder: φ, z; rod and disc: φ only; strip: x;
sheet: x, y; sphere: θ, φ once E ∥ e_r is established). A vanishing component never
implies independence from a coordinate.

## Magnetic mode

Switch with **Electric E / Magnetic B** in the header (Electric is the default). Steady currents
in vacuum, no other sources. Cartesian components are still the default; labels read `B_x`, `B_φ`.

### Transformations (`src/physics/magnetic.ts`)

- `R = I − 2 n̂ n̂ᵀ`, `P′ = P − 2(n̂·P − d) n̂`.
- Current density is **polar**: `J′(x′) = R J(x)`.
- B is **axial**: `B′(P′) = −R B(P) = −B + 2(B·n̂) n̂`. Under reflection alone the components
  **parallel** to the mirror reverse and the **normal** component is unchanged.
- Operation **Reverse all currents, then reflect**: `J′ = −R J`, `B′ = R B`. Parallel components
  unchanged, normal component reverses. Reflect → Reverse is animated in two stages.
- Transformations are applied in Cartesian world coordinates; only then are they resolved in the
  local basis at P (and at P′ for the "P moves" relation).

### Source check

Three separate results: source geometry, current directions, complete current distribution.
Only the last one decides step 1 — the same circle carrying the opposite current is a different
source. The rules are analytic (`magneticInvariance`); the pink current arrows are a drawing
only. Tests cross-check every rule against sampled current elements.

| Source | Operations that restore the complete current distribution |
|---|---|
| Straight wire (axial current +z) | reflect in planes ⊃ z-axis; reverse + reflect in `z = const` |
| Current sheet z = 0 (current +x) | reflect in `z = 0` or any plane with `n_x = n_z = 0`; reverse + reflect in `x = const` |
| Circular loop | reflect in `z = 0`; reverse + reflect in planes ⊃ z-axis |
| Infinite solenoid | reflect in `z = const`; reverse + reflect in planes ⊃ z-axis |
| Finite solenoid | reflect in `z = 0`; reverse + reflect in planes ⊃ z-axis |
| Toroid (poloidal winding) | reflect in planes ⊃ z-axis; reverse + reflect in `z = 0` |

Points on surface or line currents (sheet, loop wire, solenoid and toroid windings) are excluded.
The straight conductor carries a volume current, so no point is excluded.

### Constraints

A valid operation (complete current distribution unchanged AND P fixed) with field matrix M gives
`(I − M) B = 0`. Kept operations stack these rows; the common nullspace is what remains. Magnetic
reflection alone (`M = −R`) removes two in-plane directions (B ∥ n̂); reverse + reflect (`M = R`)
removes the normal one (B in the mirror plane). Electric mode still uses `M = R` (`E·n̂ = 0`).

## Reference answer: symmetry-reduced field form

The **Reference answer** panel's main button, **Reveal symmetry-reduced field form**, shows the complete
symbolic answer for the source, written in its natural coordinates (sphere: spherical; axial sources:
cylindrical; sheets and strips: Cartesian). For example, for the finite rod: E = E_r(r, z) ê_r + E_z(r, z) ê_z.
Under the formula:

- the eliminated components, the coordinate dependence removed, and what remains;
- **Component elimination** (mirror arguments, including current reversal for the loop and solenoids)
  kept separate from **Coordinate independence** (rotations and translations);
- **Not given by symmetry**: for example, the toroid's μ₀NI/(2πr) comes from Ampère's law;
- an optional Cartesian equivalent, showing the position-dependent direction factors;
- **Additional simplification at your P** (midplane, axis, centre and so on), with its own argument and
  scope. A zero on one plane is never turned into a zero everywhere.

**Show your deductions so far** separately lists what your kept operations (plus the current one)
establish at P. Both reveals unlock in drills and the walkthrough only after answering, and they reset for every question.

The forms are deterministic templates (`src/physics/fieldForm.ts`), checked in tests against the reflection engine.

### Optional numerical check

A collapsed section at the bottom can draw the *computed* field direction at P as a gold arrow, for the
original source, with normalised length. It uses closed forms where available and numerical Coulomb/Biot–Savart
integration (with a refinement check) for the disc, loop and finite solenoid off their axis
(`actualField.ts`, `quadrature.ts`). A zero field shows "= 0", points on ideal sources show "undefined", and
an unresolved integral shows a status instead of an arrow. Units: 1/(4πε₀) = 1, μ₀/4π = 1, positive unit
density, unit current in the drawn direction.

## Layout of the code

```
src/physics/   vec, reflection (formulas, plane specs), sources (invariance, exclusions,
               continuous symmetries), magnetic (R, J/B transforms, current sources),
               bases, constraints (rank/nullspace), analysis,
               quadrature + actualField (reference field), fieldComponents (basis
               conversion), fieldCompare (symmetry-vs-actual text),
               fieldForm (symmetry-reduced symbolic forms: the reference answer)
src/drills.ts  drill scenarios; standard questions are generated from the physics module
src/scene/     3D scene (R3F)
src/ui/        panels
```

## Documentation

- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — every requirement with its status and location in the code.
- [docs/DECISIONS.md](docs/DECISIONS.md) — implementation decisions and why they were made.
- [docs/specs/](docs/specs/) — the original requests, kept word for word.
