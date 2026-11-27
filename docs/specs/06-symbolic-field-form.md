# Spec 6 — Symmetry-reduced field form (verbatim)

> The sixth request, kept word for word. It replaces the main numerical reveal of spec 5. Status: see [../REQUIREMENTS.md](../REQUIREMENTS.md).

The reveal feature is not showing what I intended. I want the SYMBOLIC FORM OF THE FIELD established by symmetry, not a numerically calculated vector at P.

Replace the main numerical reveal with:

“Reveal symmetry-reduced field form”

## Main result

Display a prominent rendered mathematical expression showing:

- Which field components remain possible.
- Which coordinates each remaining scalar component can depend on.
- The corresponding basis vectors.

For example, for a finite charged rod:

E = E_r(r,z)e_r + E_z(r,z)e_z

Below it, show:

- Eliminated component: E_phi = 0.
- Removed coordinate dependence: phi.
- Remaining possible coordinate dependence: r and z.
- Why: axial rotations remove phi-dependence; a meridional reflection eliminates E_phi.

Do not substitute numerical values for P into this general expression.

Do not display normalised component values or physical magnitudes in this reveal.

## General result versus special locations

Show two distinct results when relevant:

1. “General field form”
2. “Additional simplification at your P”

Example: finite rod

General:
E = E_r(r,z)e_r + E_z(r,z)e_z

If P lies in the midplane:
E(r,phi,0) = E_r(r,0)e_r

Explain:
“Reflection in z=0 eliminates E_z at points in this plane. It does not remove the general dependence on z.”

Never generalise a zero at one point or on one plane into a component vanishing everywhere.

If a special point needs a different argument, show that argument explicitly.

## Coordinate systems

Present the general formula in the source’s natural coordinate system, clearly labelled:

- Sphere: spherical.
- Axial wires, rods, discs, loops, solenoids and toroids: cylindrical.
- Sheets and strips: Cartesian.

This result can use a different basis from the current candidate-arrow display. Clearly distinguish them.

Do not incorrectly transfer coordinate dependencies between bases. For example, a spherical field written in Cartesian components generally acquires position-dependent direction factors.

An equivalent formula in the selected basis is optional; correctness and clarity come first.

## Expected general forms

Electric sources:

- Spherically symmetric charge:
  E = E_r(r)e_r
- Infinite uniform charged cylinder:
  E = E_r(r)e_r
- Infinite sheet in z=0:
  E = E_z(z)e_z
- Finite axial charged rod:
  E = E_r(r,z)e_r + E_z(r,z)e_z
- Uniform charged disc in z=0:
  E = E_r(r,z)e_r + E_z(r,z)e_z
- Infinite charged strip along x:
  E = E_y(y,z)e_y + E_z(y,z)e_z

Magnetic sources:

- Infinite straight axial-current conductor:
  B = B_phi(r)e_phi
- Infinite sheet carrying current along x:
  B = B_y(z)e_y
- Circular current loop:
  B = B_r(r,z)e_r + B_z(r,z)e_z
- Finite ideal solenoid:
  B = B_r(r,z)e_r + B_z(r,z)e_z
- Infinite ideal solenoid:
  B = B_z(r)e_z
- Ideal toroidal solenoid:
  B = B_phi(r,z)e_phi

For the toroid, symmetry alone does not remove z-dependence. The familiar B_phi = mu_0 NI/(2 pi r) is a subsequent Ampère’s-law result.

## Explain the deductions

Under each formula, separate:

“Component elimination”
from
“Coordinate independence”

Give short explanations for each deduction. Include the appropriate current-reversal argument for magnetic loops and finite solenoids.

The reveal should show the complete reference answer for the source, independently of which reflections I have kept.

Keep “Your deductions so far” separate, so I can compare my work with the reference answer.

Use deterministic source-specific rules/templates. No AI or general-purpose symbolic algebra system is necessary.

Do not infer the symbolic answer by sampling numerical field values.

Update the guided examples and tests to verify these symbolic results and their special-location conditions.
