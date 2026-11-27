# Symmetry practice: electric fields

A small client-side app for practising mirror-symmetry arguments for **electric** fields:
pick a charge distribution, move the observation point P, choose a mirror plane, and see
three separate checks — does the source stay the same, does P stay fixed, and what happens
to each candidate field component.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # physics unit tests (vitest)
npm run build    # type-check + production build into dist/
```

Stack: React + TypeScript + Vite, Three.js via React Three Fiber / drei. No backend.

## Modes

- **Explore** — free manipulation. Each reflection is shown as four steps
  (SOURCE → POINT → COMPONENT → CONCLUSION), then two separate result areas:
  **A · Components ruled out at this P** (this reflection / all kept reflections) and
  **B · Coordinates the field components can depend on** (continuous symmetries, all space).
- **Guided walkthrough** — sphere (a = 1), P = (2, 0, 0), Cartesian components, mirrors
  x = 0, y = 0, z = 0, x = 2, then the combined result and rotational symmetry. Every step
  asks for a prediction before revealing it.
- **Drill** — short multiple-choice questions on preset cases.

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

## Layout of the code

```
src/physics/   vec, reflection (formulas, plane specs), sources (invariance, exclusions,
               continuous symmetries), bases, constraints (rank/nullspace), analysis
src/drills.ts  drill scenarios; standard questions are generated from the physics module
src/scene/     3D scene (R3F)
src/ui/        panels
```

## Documentation

- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — every requirement with its status and location in the code.
- [docs/DECISIONS.md](docs/DECISIONS.md) — implementation decisions and why they were made.
- [docs/specs/](docs/specs/) — the original requests, kept word for word.
