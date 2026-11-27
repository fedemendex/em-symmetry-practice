# Spec 4 — Magnetic fields (verbatim)

> The fourth request, kept word for word. Status: see [../REQUIREMENTS.md](../REQUIREMENTS.md).

Extend the existing symmetry practice app so I can study magnetic fields as well as electric fields.

Implement the extension in the existing app. Preserve the electric-field functionality.

My goal is to understand:
- Which transformations preserve the current distribution.
- Whether the observation point P stays fixed.
- How magnetic-field components transform.
- Which components must therefore vanish.
- How these conclusions differ from coordinate independence.

Keep the teaching flow simple and explicit.

## 1. Add Electric / Magnetic modes

Default to Electric so existing behaviour remains familiar.

In Magnetic mode:
- Use B_x, B_y, B_z, or the selected cylindrical/spherical components.
- Show CURRENT SOURCES rather than charge distributions.
- Clearly display current-direction arrows.
- Keep Cartesian as the default basis.

Never infer magnetic symmetry from the conductor’s shape alone.

Use steady currents in vacuum, with no other field sources or imposed background field.

## 2. Magnetic sources

Provide these presets:

1. Infinite straight cylindrical conductor along z, with axial current along +z.
2. Infinite uniform current sheet in z = 0, carrying current along +x.
3. Circular current loop of radius a in z = 0, centred at the origin.
4. Infinite ideal solenoid along z.
5. Finite ideal solenoid along z, centred at the origin.
6. Ideal toroidal solenoid centred on the z-axis.

Treat solenoids as continuous current distributions, ignoring winding pitch and connecting leads.

For the toroidal solenoid, current winds around the tube’s cross-section. This is different from current circulating around a single circular loop.

Show this difference clearly with current arrows.

Do not turn an isolated finite charged rod into a finite steady-current wire without modelling its return circuit. Use the finite solenoid for the finite/infinite magnetic comparison.

## 3. Implement the correct transformations

Let the reflection plane be:

n · x = d

where n is a unit normal.

Define the polar-vector reflection matrix:

R = I − 2 n nᵀ

The reflected point is:

P′ = P − 2(n · P − d)n

Current density is a POLAR vector:

J′(x′) = R J(x)

Magnetic field is an AXIAL vector:

B′(P′) = −R B(P)
        = −B(P) + 2(B(P) · n)n

Therefore, under reflection alone:
- Magnetic components PARALLEL to the mirror plane reverse.
- The component PERPENDICULAR to the plane remains unchanged.

Keep these formulas in a separate, testable physics module.

Apply transformations in Cartesian world coordinates before resolving them into a selected local basis. Handle basis changes between P and P′ correctly.

## 4. Check the complete current source

The source-invariance check must verify both:
- The positions of the currents.
- Their directions and strengths.

A reflected loop can occupy exactly the same circle while carrying the opposite current. That is a changed source.

Show separate feedback:
- “Source geometry unchanged.”
- “Current directions unchanged.”
- “Complete current distribution unchanged.”

Only the complete-current result should determine whether the source check passes.

Use analytic symmetry rules for the ideal sources. Sampled arrows are visual illustrations, not the source-invariance algorithm.

Animate the reflected current arrows and show the ghost source.

## 5. Add an optional combined operation

Provide an operation selector:

- Reflect.
- Reverse all currents, then reflect.

Default to reflection alone.

Explain the second option as:
“For steady currents, reversing every current reverses B. Combining this with reflection can restore the original current source.”

This is the current-reversal/time-reversal argument used in my course. No simulation of time-dependent dynamics is needed.

For the combined operation:

J′(x′) = −R J(x)
B′(P′) = R B(P)

Therefore:
- Components parallel to the mirror plane remain unchanged.
- The perpendicular component reverses.

Evaluate whether the COMPLETE COMBINED OPERATION restores the current distribution and fixes P.

Do not apply the reflection-alone component rule to the combined operation.

Show the operations in sequence so I can follow both sign changes.

## 6. Keep the four-step teaching flow

For the chosen operation, show:

1. SOURCE: Is the complete current distribution unchanged?
2. POINT: Is P′ = P?
3. COMPONENTS: Which directions reverse, remain unchanged, or mix?
4. CONCLUSION: Which components or combinations must vanish?

For example, for a straight wire and a vertical mirror plane through its axis and P:

“Current unchanged. P unchanged.
B_r and B_z reverse.
Therefore B_r = B_z = 0.
B_phi is unchanged by this reflection.”

If P moves:
“This operation relates fields at different points. It does not force a component to vanish at the original P.”

If the current source changes:
“The transformed currents form a different source. We cannot require the field at P to stay unchanged.”

Use full component labels such as B_phi = 0. Never abbreviate this to phi = 0.

Keep candidate arrows explicitly hypothetical.

## 7. Update accumulated constraints correctly

The electric-mode accumulator currently uses constraints of the form:

E · n = 0

Do NOT reuse that constraint automatically for magnetic reflections.

For any valid operation fixing P, with field transformation matrix M:

B = M B
(I − M) B = 0

Stack the constraint matrices from kept operations and calculate their common nullspace.

For magnetic reflection alone:
- M = −R.
- The allowed field direction is perpendicular to the mirror plane.
- A single valid reflection eliminates TWO independent in-plane directions.

For current reversal followed by reflection:
- M = R.
- The allowed field lies in the mirror plane.
- A single valid combined operation eliminates the perpendicular component.

Handle redundant constraints correctly.

Show plain-language results before rank/nullspace information:
“Only the azimuthal direction remains possible.”
or:
“B_phi = 0; radial and axial components remain possible.”

Re-evaluate kept operations whenever P or the source changes.

Keep “This operation establishes…” separate from “All kept operations establish…”.

## 8. Separate coordinate dependence

Continue displaying coordinate dependence separately from component elimination.

Important examples:

- Infinite axial-current wire: rotations remove phi; translations remove z.
- Circular loop and finite solenoid: rotations remove phi; z-dependence remains possible.
- Infinite solenoid: rotations remove phi; translations remove z.
- Current sheet along x: translations remove x and y.
- Toroidal solenoid: rotations remove phi; there is no translation symmetry along z.

A uniform current sheet is not rotationally symmetric about its normal: the current selects a direction.

For the toroid, symmetry alone gives B_phi(r,z). Any further simplification using Ampère’s law is a separate deduction.

## 9. Add short guided magnetic exercises

Show one prediction at a time, using the existing Drill interaction.

### A. Infinite straight wire

Axial current along +z, P = (2,0,1).

Reflect in y = 0:
- Source unchanged.
- P fixed.
- B_x and B_z reverse.
- Only B_y remains possible.

At this point, B_y is the cylindrical azimuthal component B_phi.

### B. Circular current loop

Loop in z = 0, radius 1, P = (2,0,1).

Reflect in y = 0:
- Geometry unchanged.
- Circulating current reversed.
- P fixed.
- Reflection alone cannot impose an unchanged-field constraint.

Then reverse all currents and reflect:
- Complete source restored.
- P fixed.
- B_phi reverses overall, so B_phi = 0.
- B_r and B_z remain possible.

### C. Infinite versus finite solenoid

Use P = (2,0,1), radius 1, and finite-solenoid ends at z = −2 and z = 2.

Reflect in z = 1:
- Infinite solenoid: source unchanged and P fixed, eliminating B_r and B_phi.
- Finite solenoid: source moves, so this reflection cannot establish those zeros.

For the finite solenoid, explain separately how current reversal plus a vertical reflection eliminates B_phi.

### D. Current sheet

Sheet in z = 0, current along +x, P = (2,3,1).

Reflect in y = 3:
- Source unchanged.
- P fixed.
- B_x and B_z reverse.
- Only B_y remains possible.

### E. Toroidal solenoid

Choose an off-axis P away from the winding.

A reflection through the axis and P preserves the ideal poloidal current pattern.
B_r and B_z reverse; B_phi remains possible.

Contrast its current arrows with those of the circular loop.

## 10. Verification and delivery

Add focused tests for:
- Polar-current versus axial-field reflection.
- The combined current-reversal operation.
- Same geometry but reversed currents.
- Fixed versus moving observation points.
- Accumulation of magnetic constraints.
- The guided examples above.
- Preservation of existing electric-mode behaviour.

Keep the app client-side. No AI, backend, or accounts.

Do not add field-magnitude calculations yet. The focus is symmetry, reflections, and determining the allowed form of B.

Build and run the updated app, and document the magnetic conventions briefly.
