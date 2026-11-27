# Requirements and status

There have been six requests so far. The full text of each is kept in `docs/specs/`:

- [01-initial-build.md](specs/01-initial-build.md): build the app.
- [02-teaching-flow.md](specs/02-teaching-flow.md): improve the teaching flow without rebuilding.
- [03-plane-visibility.md](specs/03-plane-visibility.md): show or hide individual planes without deleting them.
- [04-magnetic-fields.md](specs/04-magnetic-fields.md): add a magnetic-field mode for steady currents.
- [05-actual-field-reveal.md](specs/05-actual-field-reveal.md): optionally reveal the actual field at P, next to the symmetry result.
- [06-symbolic-field-form.md](specs/06-symbolic-field-form.md): replace that main numerical reveal with the symmetry-reduced symbolic field form.

Status key:
- ✅ done
- ◐ done, with a caveat (see the note)
- ↻ superseded by a later request (see the note)

Last verified 2026-11-27: 194 tests pass (28 electric + 8 teaching + 44 magnetic + 37 actual-field + 77 field-form), `tsc -b` is clean, and a headless-Chrome check (rod general form and midplane, toroid, drill lock and reset) shows no console errors.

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

## Spec 3 — Plane visibility

| # | Requirement | Status | Where / note |
|---|---|---|---|
| 3.1 | Toggle individual planes in the view without deleting them | ✅ | Each kept plane has a checkbox in the kept list (`RuledOutPanel`). The current mirror plane has a "current mirror plane" checkbox in the toolbar (`App.tsx`). Only the drawing changes, not the analysis (D-23) |

## Spec 4 — Magnetic fields

| # | Requirement | Status | Where / note |
|---|---|---|---|
| 4.1 | Electric / Magnetic switch, Electric default; B components; Cartesian default | ✅ | Header toggle in `App.tsx` (D-25) |
| 4.2 | Six current sources with clear current-direction arrows; toroid vs loop visibly different | ✅ | `MAGNETIC_INFO` in `physics/magnetic.ts`; `CurrentSourceMesh` in `SourceMesh.tsx` |
| 4.3 | R, P′, J′ = R J (polar), B′ = −R B (axial) in a separate testable module | ✅ | `physics/magnetic.ts`, `magnetic.test.ts` |
| 4.4 | Transform in world coordinates, then resolve; handle P vs P′ bases | ✅ | `relationText` resolves M in the bases at P and at P′ |
| 4.5 | Source check covers positions AND directions; three separate feedback lines; only the complete result decides | ✅ | `magneticInvariance` (D-26), `MagneticSourceCheck` panel |
| 4.6 | Analytic rules; sampled arrows only illustrate | ✅ | Cross-checked against sampled current elements in tests |
| 4.7 | Animated ghost with reflected current arrows | ✅ | `ReflectedGroup` + `currentSign` |
| 4.8 | Operation selector: Reflect / Reverse all currents, then reflect; explanation; J′ = −R J, B′ = R B; shown in sequence | ✅ | `SetupPanel` operation section; `operationSequence`; two-stage animation (D-29) |
| 4.9 | Four steps for the chosen operation, with the required wording | ✅ | `deduceMagnetic` in `teaching.ts`; tested against the spec's wire sentence |
| 4.10 | Constraints (I − M)B = 0, stacked; redundancy; plain language first | ✅ | `accumulate`, `plainAccumulatedB`; partly-redundant operations are tagged |
| 4.11 | Coordinate dependence separate, with current directions included | ✅ | `magneticCoordinateDependence`; sheet not rotation-symmetric; toroid B_φ(r, z) note |
| 4.12 | Guided exercises A–E using the Drill interaction | ✅ | `MAGNETIC_DRILLS` in `drills.ts` (D-28) |
| 4.13 | Tests listed in §10; electric behaviour preserved | ✅ | `magnetic.test.ts`; all 36 earlier tests unchanged |
| 4.14 | No field-magnitude calculation; client-side only | ↻ | Spec 5 adds a reference-field calculation, but only its direction is shown; still client-side only |

## Spec 5 — Actual-field reveal

| # | Requirement | Status | Where / note |
|---|---|---|---|
| 5.1 | Two independent controls, "Reveal symmetry result" and "Reveal actual field at P" | ↻ | Spec 6: the main reveal is now the symbolic form; "Your deductions so far" replaces "symmetry result"; the computed direction is a collapsed optional check in `ui/FieldFormPanel.tsx` |
| 5.2 | Hidden until requested in drills; reset for every new question | ✅ | Reset on drill/page/mode/field change and on Retry; locked until answered (D-31) |
| 5.3 | Explore: actual field stays visible while P or the source changes | ✅ | Reveal state persists in Explore |
| 5.4 | One prominent arrow at P, labelled "Actual E/B at P", distinct colour and style | ✅ | `scene/ActualFieldArrow.tsx`: thick gold, dark outline, double head, boxed label (D-32) |
| 5.5 | Optional component decomposition; hide candidate arrows | ✅ | "draw component decomposition" checkbox; "candidate arrows" toolbar toggle |
| 5.6 | Normalised direction, with the exact label; signed normalised components in the selected basis | ✅ | `NORMALISED_NOTE`; component table separates basis vector, component label and coordinates of P |
| 5.7 | Independent physical calculation; analytic where appropriate, numerical Coulomb/Biot–Savart otherwise | ✅ | `physics/actualField.ts` never imports the symmetry engine (D-33) |
| 5.8 | All twelve source models; finite radii; ideal windings; no drawing-window approximation | ✅ | Closed forms for infinite sources; numerical disc, loop, finite solenoid off axis |
| 5.9 | Displayed sign / direction; normalisation stated | ✅ | `CONVENTION`; `sign` option for tests (D-34) |
| 5.10 | Convergence by refinement, tolerances, caching, responsiveness, zero vs uncertain | ✅ | `refined`, `classifyNumerical`, LRU cache (D-35) |
| 5.11 | Unresolved → short status, no arrow | ✅ | Status `unresolved` |
| 5.12 | Separate modules for calculation, conversion, rendering | ✅ | `actualField.ts`, `fieldComponents.ts`, `fieldCompare.ts`, `ActualFieldArrow.tsx` |
| 5.13 | Zero field: "E = 0"/"B = 0", no arrow, direction undefined explained | ✅ | Ring marker at P instead of an arrow |
| 5.14 | Points on ideal lines/sheets: no invented direction; volume interiors valid | ✅ | `singularReason` (status `undefined`) |
| 5.15 | Coordinate singularities: Cartesian kept, undefined basis directions labelled | ✅ | `basisAt` / `decompose` |
| 5.16 | Two compact statements, comparison, reminder, ORIGINAL-source note | ✅ | `fieldCompare.ts` |
| 5.17 | Tests listed in the spec | ✅ | `actualField.test.ts` (37 tests) |
| 5.18 | Build, run, check labels and distinctness | ◐ | Checked in headless Chrome. Labels near P can still overlap at some camera angles (K-1) |

## Spec 6 — Symmetry-reduced field form

| # | Requirement | Status | Where / note |
|---|---|---|---|
| 6.1 | Main reveal "Reveal symmetry-reduced field form", replacing the numerical one | ✅ | `ui/FieldFormPanel.tsx`; the numerical direction survives only as a collapsed "Optional numerical check" (D-37) |
| 6.2 | Prominent rendered expression: remaining components, their coordinate dependence, basis vectors | ✅ | `Formula` component (serif, bold vector, ê basis vectors) |
| 6.3 | Eliminated components, removed and remaining coordinate dependence, short why | ✅ | Facts list under the formula |
| 6.4 | No numerical P values substituted; no normalised components or magnitudes in this reveal | ✅ | The formula is built from templates only |
| 6.5 | "General field form" vs "Additional simplification at your P"; scope sentence; never generalise a local zero | ✅ | `specialForms` (midplanes, axes, centre, strip planes, on-source); each states its own argument and scope |
| 6.6 | Natural coordinate system, labelled; distinguished from the candidate-arrow basis | ✅ | `naturalSystem`, `SYSTEM_LABEL`; note when the arrow basis differs |
| 6.7 | No incorrect transfer of dependence between bases | ✅ | Optional collapsed Cartesian equivalent with direction factors x/r, y/r, z/r (`cartesianEquivalent`) |
| 6.8 | The 12 expected general forms | ✅ | `generalForm`; tested verbatim against the spec's list |
| 6.9 | Toroid: z-dependence kept; μ₀NI/(2πr) flagged as Ampère | ✅ | `caveats` ("Not given by symmetry") |
| 6.10 | "Component elimination" separated from "Coordinate independence"; current-reversal argument for loop and finite solenoid | ✅ | Two headed lists per form |
| 6.11 | Complete reference answer, independent of kept reflections; "Your deductions so far" kept separate | ✅ | Separate button and box (D-38) |
| 6.12 | Deterministic source-specific templates; no sampling of numerical values | ✅ | `physics/fieldForm.ts` imports neither `actualField` nor the analysis engine (D-39) |
| 6.13 | Guided examples and tests updated | ✅ | New final walkthrough question; drills "Rod: general form vs the midplane", "F · Loop", "F · Toroid"; `fieldForm.test.ts` (77 tests, including an engine cross-check of every general form and special location) |

## Known issues

- **K-1:** Scene labels near P (e.g. "P stays fixed" and arrow labels) can overlap at some camera angles. Rotating the view separates them. The magnetic animation's stage caption can also cover the hypothetical-arrow label for a moment.
- **K-2:** In Magnetic mode, result area "B · Coordinates…" shares the letter B with the magnetic field. The panel text says "result areas A and B" to disambiguate.
