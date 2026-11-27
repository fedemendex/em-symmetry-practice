# Requirements and status

There have been two requests so far. The full text of each is kept in `docs/specs/`:

- [01-initial-build.md](specs/01-initial-build.md): build the app.
- [02-teaching-flow.md](specs/02-teaching-flow.md): improve the teaching flow without rebuilding.

Status key:
- ✅ done
- ◐ done, with a caveat (see the note)
- ↻ superseded by a later request (see the note)

Last verified 2026-11-27: 36 tests pass, `npm run build` is clean, and the browser smoke test (all drills plus the whole walkthrough) shows no console errors.

## Spec 1 — Initial build

| # | Requirement | Status | Where / note |
|---|---|---|---|
| 1.1 | React + TS + Vite + R3F, client-side only, electric fields only | ✅ | `package.json` |
| 1.2 | Scene: source, labelled axes, P, translucent plane, P′, candidate + reflected arrows, optional ghost | ✅ | `src/scene/Scene.tsx`, `SourceMesh.tsx` |
| 1.3 | Orbit / zoom / reset; XY, XZ, YZ presets | ✅ | `App.tsx` toolbar, `CameraRig` |
| 1.4 | Colour scheme | ◐ | `COLORS` in `primitives.tsx`. Green for "unchanged" was replaced by grey text, following spec 2 §6 (see D-14) |
| 1.5 | "P stays fixed" label when P = P′ | ✅ | `Scene.tsx` |
| 1.6 | Six source presets; default strip a=1, P=(1.5,0.6,1.5) | ✅ | `physics/sources.ts`, `SetupPanel.tsx` |
| 1.7 | Infinite sources drawn in a finite window, with continuation clearly shown | ✅ | Fade textures and ∞ labels. Drawing never affects the symmetry calculations (D-03) |
| 1.8 | Sliders for dimensions | ✅ | `SetupPanel.tsx` |
| 1.9 | P: numeric inputs + sliders + readout; x/y/z = 0 and default shortcuts | ✅ | `SliderRow` (range + number) |
| 1.10 | Points on surface or line charges marked as excluded | ✅ | `excludedReason` in `sources.ts` |
| 1.11 | Plane n·x = d; x/y/z presets; tilted normal option | ✅ | `physics/reflection.ts` |
| 1.12 | Modes through P / through O / manual; default normal x + through P | ✅ | |
| 1.13 | Normal drawn as an arrow, distinct from the plane | ✅ | `PlaneView` |
| 1.14 | Shortcuts: plane ⊃ z-axis and P; two perpendicular OP planes for the sphere | ✅ | `zAxisAndP`, `OP` normal specs |
| 1.15 | Degenerate cases (P on the z-axis, P = O) | ✅ | Fall back to x = 0 / y = 0 with a note (D-07) |
| 1.16 | Three checks with the exact messages; P and P′ always shown | ↻ | Became the four steps of spec 2 §3. The exact messages are kept as constants in `analysis.ts` |
| 1.17 | Highlight the specific failed condition | ✅ | `.first-fail` plus "This check fails." |
| 1.18 | Animated Reflect button with replay | ✅ | Partial reflection matrix, s ∈ [0,1] |
| 1.19 | Exact formulas P′ and E′; E·n = 0 constraint; tilted planes mix components | ✅ | `reflection.ts`, `analysis.ts`; tested |
| 1.20 | Cartesian / cylindrical / spherical bases, θ from +z, singularity fallback | ✅ | `physics/bases.ts` |
| 1.21 | Arrows labelled as hypothetical, not computed fields | ✅ | "hypothetical E_x being tested" |
| 1.22 | Source invariance decided analytically, and tested | ✅ | `sourceInvariance`. Tests cross-check it against sampled membership (D-02) |
| 1.23 | Keep / clear reflections; re-check on change; rank/nullspace; redundancy | ✅ | `physics/constraints.ts`, `accumulate` |
| 1.24 | Coordinate-dependence section, separate from components | ✅ | Became result area B (`DependencePanel`) |
| 1.25 | Explore and Drill modes; one question at a time; "Cannot conclude" | ✅ | `src/drills.ts`, `DrillPanel.tsx` |
| 1.26 | Axis-aligned drills first, tilted last; all required drill cases | ✅ | 19 drills in 6 groups; tested to have exactly one correct option each |
| 1.27 | Tests for formulas, invariance, accumulation | ✅ | `src/physics/*.test.ts` |
| 1.28 | No overlapping labels or confusing arrows | ◐ | Mostly fine. Some labels near P can overlap at certain camera angles (known issue K-1) |
| 1.29 | README with run command and conventions | ✅ | `README.md` |

## Spec 2 — Teaching flow

| # | Requirement | Status | Where / note |
|---|---|---|---|
| 2.1 | Cartesian is the default (even for the sphere); show how the local basis relates to Cartesian at P | ✅ | `basisRelation` in `physics/teaching.ts`. At (2,0,0): e_r = e_x, e_θ = −e_z, e_φ = e_y |
| 2.2 | Coordinates vs components; no bare coordinate names; plain captions; θ from +z | ✅ | `componentCaption`, `directionWord`. Coordinates of P are labelled "positions, not field components" |
| 2.3 | Four steps SOURCE / POINT / COMPONENT / CONCLUSION; failed check named first | ✅ | `deduce()` in `teaching.ts`, `ChecksPanel` |
| 2.4 | Clear plane names; equation prominent; the "through P" sentence | ✅ | `SetupPanel.tsx` radio list, `.eq-big` |
| 2.5 | Result areas A (components ruled out at P) and B (coordinate dependence); scope of each conclusion | ✅ | `RuledOutPanel`, `DependencePanel` |
| 2.6 | "This reflection establishes" vs "All kept reflections together establish"; plain words before rank; no misleading green | ✅ | `plainAccumulated` |
| 2.7 | Blue arrow labelled hypothetical; zero conclusion unmistakable; replay still possible | ✅ | Red dashed ✕ "E_y(P) = 0 — ruled out" markers (D-15) |
| 2.8 | Guided sphere walkthrough (x=0, y=0, z=0, x=2 → radial; then rotations); predict before reveal; Explore kept | ✅ | `src/guide.ts`, `GuidePanel.tsx`, "Guided" mode |

## Known issues

- **K-1:** Scene labels near P (e.g. "P stays fixed" and arrow labels) can overlap at some camera angles. Rotating the view separates them.
