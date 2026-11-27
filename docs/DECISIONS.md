# Decision log

Implementation choices that the specs left open, with the reason for each. Add new entries at the bottom and never renumber. If a decision is replaced, mark the old one "superseded by D-nn".

## Physics and geometry

- **D-01: The scene is z-up** (`THREE.Object3D.DEFAULT_UP = (0,0,1)`).
  The physics uses z as the axis of the cylinder, rod and disc, so the picture matches textbook figures.
- **D-02: Source invariance comes from exact rules for each source, not from sampling.**
  The spec required this. Each rule in `sourceInvariance` returns a specific reason. The tests also sample points of each source over 17 planes and check membership against the rules, to catch mistakes in them.
- **D-03: Drawing windows have no effect on the physics.**
  Infinite sources are drawn in a ±5 window with fade-out textures and ∞ labels. The symmetry code never reads the drawing sizes.
- **D-04: Numerical tolerance is EPS = 1e-6** (`physics/vec.ts`).
  It is used for "P fixed", for "normal aligned with an axis" and for rank decisions. Values from sliders are rounded to 0.1, so this is well clear of any rounding noise.
- **D-05: Excluded points are reported, never analysed.**
  This covers points on the sheet, strip or disc surface and on the rod line. Excluded points make no constraint and are skipped when kept reflections are combined. The wording names the field component, e.g. "the field component E_z", not "Ez".
- **D-06: Kept constraints are combined using Gram–Schmidt rank and nullspace** (`constraints.ts`).
  A repeated or parallel normal is marked "repeats an earlier constraint" and removes no further directions.
- **D-07: Degenerate planes fall back to a fixed choice with a visible note.**
  "Plane ⊃ z-axis and P" with P on the z-axis becomes x = 0. The OP planes with P = O become x = 0 and y = 0.
- **D-08: Local bases at coordinate singularities fall back to Cartesian with a note.**
  Examples are the z-axis for e_r/e_φ and the origin for spherical coordinates.

## Teaching flow and UI

- **D-09: Cartesian is the default basis everywhere** (spec 2 §1).
  This includes the sphere drill, whose correct answer reads "Only the radial direction (along OP)".
- **D-10: Wording convention.**
  E_y always means a field component. Bare x, y, z, r, θ, φ always mean coordinates. Every component conclusion also has a plain caption ("No electric-field component in the y-direction at P").
- **D-11: The four-step argument (`teaching.ts › deduce`) is the single source of explanation text.**
  Explore, Drill and the walkthrough all reuse it, so their wording cannot drift apart.
- **D-12: The spec-1 messages are kept as constants** (`MSG_*` in `analysis.ts`).
  They are shown inside the four-step text instead of as separate checks.
- **D-13: Drill and walkthrough conclusion questions make the learner name the failure.**
  The options are "Cannot conclude — P moves", "… the source changes" and "… AND P moves". This replaced a single "Cannot conclude" option, so learners must find the failed check instead of guessing.
- **D-14: No green for "unchanged".**
  A component parallel to the mirror is shown as grey text "unchanged by this mirror", with a caveat that this does not make it non-zero or allowed. The directions left by all kept mirrors are drawn in slate grey. This overrides the green in spec 1 because of spec 2 §6.
- **D-15: Ruled-out components are drawn as red dashed lines with ✕ marks** and the label "E_y(P) = 0 — ruled out".
  This happens for the current valid reflection and for every valid kept reflection, and the matching hypothetical arrow is hidden. **Reflect** still replays the before-and-after arrows.
- **D-16: Scope statements.**
  A single reflection's result holds "at P (and on the mirror plane), not off it". Area B results hold "throughout space". A and B are in separate boxes, with an explicit warning not to mix them.
- **D-17: The walkthrough is a third mode ("Guided")** next to Explore and Drill.
  - It has 6 pages: x=0, y=0, z=0, x=2, combine, and rotations.
  - A page unlocks only when the previous one is complete.
  - The ghost, P′ and the reflected arrow appear only after the matching prediction has been answered.
  - The kept list is built from earlier pages; it is not edited by hand.
- **D-18: The Reflect button is disabled in quiz modes until the current page or drill is answered**, so it cannot give away the answer.
- **D-19: Only the sphere's ghost is drawn as a wireframe.**
  The cylinder's wireframe was too dense to read, so the other ghosts are lighter translucent solids.
- **D-20: Drill option CSS classes are `is-right` / `is-wrong` / `is-dim`.**
  The names `.right` and `.wrong` clashed with the layout's `.right` grid-area class.

- **D-23: Hiding a plane only affects the view.**
  A hidden kept plane still counts in the accumulated constraints, and its red ✕ "ruled out" marker and the slate allowed-directions marker stay visible. Only the translucent plane is hidden. Visibility is stored by index in the kept list: removing a plane shifts the indices, and clearing the list resets visibility. Visibility also resets when the drill, walkthrough page or mode changes, and on "Open in Explore". The current-plane toggle persists across modes and combines with the walkthrough's own `hidePlane`.

- **D-24: Magnetic physics lives in its own module** (`physics/magnetic.ts`), and the analysis works with a general field matrix M.
  Electric uses M = R. Magnetic reflection uses M = −R, and reverse + reflect uses M = R. Constraints are the rows of I − M, so electric still gives exactly one row (n̂) and its wording and test strings are unchanged.
- **D-25: Electric and magnetic sources share one state shape** (`AnySource`), with separate state in `App` for each field.
  Switching fields clears the kept list and the plane visibility, and resets the operation to Reflect. It keeps P and each field's last source.
- **D-26: Current-source invariance is the geometry check plus a "reflection parity" of the current pattern** (+1, −1 or 0) under R.
  The operation's sign σ multiplies that parity. The source is unchanged only when geometry is unchanged and σ·parity = +1. "Different" (for example the sheet's current turned by a tilted mirror) is kept distinct from "reversed", so reverse + reflect cannot rescue it.
- **D-27: The toroid uses a = radius of the tube's centre circle and b = tube radius** (new optional field `b`).
  Its current is poloidal and runs counter-clockwise in each (r, z) half-plane: up on the outside, inward over the top. Choosing the toroid forces a ≥ 1.5 and b < a so the tube never self-intersects.
- **D-28: The magnetic exercises are drills in Magnetic mode**, not a second walkthrough.
  Exercises with two operations (B: loop; C: finite solenoid) are split into consecutive drills, because a drill has one scene. The Guided-walkthrough tab is hidden in Magnetic mode.
- **D-29: The two-stage animation interpolates linearly**, v → −v and then −v → M v.
  Its 3.8 s length is chosen so that a reversed component visibly shrinks through zero rather than rotating. Reflection alone uses one stage, v → M v. For electric this is exactly the old partial reflection.
- **D-30: Magnetic exclusions.**
  Points on surface or line currents are excluded: the sheet, the loop wire, the solenoid surface r = a (within |z| ≤ L when finite) and the toroid winding. The straight conductor is a volume current, so no point is excluded.

- **D-31: Reveals are locked in quiz modes until the questions are answered** (same rule as D-18).
  Spec 5 asks to compare the actual field *after* a prediction. Showing it earlier would give away drill answers. Both reveals reset when the drill, walkthrough page, mode or field changes, and on Retry. In Explore they persist.
- **D-32: The actual field is drawn in gold (`#f2b600`) with a dark outline, a double arrowhead and length 2.0**, against thin 1.3-long candidate arrows. Its label is a boxed, bold "Actual E at P". The gold colour is used for nothing else. A zero, undefined or unresolved field gets a gold ring at P and a status label instead of an arrow.
- **D-33: The reference field is computed independently of the symmetry engine.**
  `actualField.ts` imports only source parameters, vectors and quadrature. It has its own list of singular points (`singularReason`) rather than reusing `excludedReason`. Numerical integrals run over the *whole* source and give all three components; for example, E_φ of a disc comes out numerically zero rather than being set to zero. A test checks every valid symmetry constraint against these fields.
- **D-34: Normalisation:** 1/(4πε₀) = 1, μ₀/4π = 1, unit positive density or unit current in the drawn direction. Charge sign is not a UI control; `actualField(…, { sign })` exists for the reversal tests. Toroid: N·I = 1, and inside the tube B = −(2NI/s) e_φ, because the inner windings carry the current downwards (D-27).
- **D-35: Numerical method.**
  - Ring integrals use the periodic trapezoid rule with doubling.
  - Disc and finite solenoid use adaptive Gauss–Kronrod 7/15 over rings, with a breakpoint at P's radius or height. The inner tolerance is ten times tighter, and its error is added to the outer error estimate.
  - Every integral runs at relTol 1e-7 and 1e-9 and is accepted only if both converge and agree.
  - A result is reported as "zero" only if it is smaller than 10× its error *and* that error is below 1e-8 of ∫|integrand|. Otherwise a small or uncertain result (relative error > 1e-3) is "unresolved".
  - On-axis points use closed forms.
  - Results are cached (LRU, 200 entries). Worst cases near the source take under ~90 ms cold, and nothing is computed while the reveal is off.
- **D-36: "Your kept symmetries establish" counts the kept operations plus the current one**, with a line saying so, so that the statement matches drills (whose subject is the current operation) and responds to the current choice in Explore.

- **D-37: Spec 6 replaces the main reveal, but the numerical field code stays as a secondary check.**
  The panel's primary button now reveals the symbolic, symmetry-reduced form. The computed direction at P (spec 5) is kept behind a collapsed "Optional numerical check" with its own checkbox, off by default, locked in quiz modes and reset per question. The gold arrow appears only while that check is on. It is described as an illustration at one point, never as the source of the symbolic answer.
- **D-38: "Your deductions so far" is the old "symmetry result"** (kept operations plus the current one, D-36), shown in its own grey box with its own button. The reference form never reads the kept list.
- **D-39: The symbolic forms are hand-written templates per source** (`physics/fieldForm.ts`). They import only source kinds and `excludedReason` (to refuse a form on an ideal source). Tests cross-check each general form and each special location against the reflection engine, by trying every axis plane, the meridional plane and the OP planes, with and without current reversal. The rank and the remaining directions must match the template. This is verification only: the templates are not derived from the engine or from field values.
- **D-40: Special locations and their arguments.**
  - Sphere centre: E = 0.
  - Cylinder, wire and toroid axis: field = 0.
  - Rod, disc, loop and finite solenoid axis: along e_z. For the loop and finite solenoid, every meridional mirror is combined with current reversal.
  - Rod, loop and finite solenoid midplane, and the disc plane outside the rim: E_r(r, 0) e_r for the electric sources, B_z(r, 0) e_z for the magnetic ones.
  - Strip central plane y = 0, and the plane z = 0 beside the strip.
  - A point on an ideal source gets "no field value", with no formula.
  Each states its own argument and the sentence "… eliminates X at points in this plane. It does not remove the general dependence on …".
- **D-41: Notation.** In the rendered formula the field is a bold upright letter, its components are italic with subscripts, and the basis vectors are written ê. In running text, basis vectors stay `e_r` as elsewhere in the app. The form's coordinate system is always the source's natural one, labelled, with a note when the candidate arrows use a different basis.

## Tooling

- **D-21: Versions are pinned:** React 18.3.1, Vite 5.4.10, TypeScript 5.6.3 (strict, `noUnusedLocals`), three 0.169, R3F 8.17.10, drei 9.114.0, vitest 2.1.4.
- **D-22: Screenshot checks use puppeteer-core against system Chrome.**
  The scripts are temporary files outside the repo and are not part of the project.
