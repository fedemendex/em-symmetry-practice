# Spec 2 — Teaching-flow improvements (verbatim)

> The second request, kept word for word. Status: see [../REQUIREMENTS.md](../REQUIREMENTS.md).

The app works visually, but I’m struggling to connect its labels and results to the symmetry argument. Improve the teaching flow without rebuilding the app.

## 1. Make Cartesian the default

Use Cartesian components initially, even for a sphere.

If I select spherical or cylindrical coordinates, show how the local basis relates to Cartesian directions at the current P.

Example: for a sphere at P = (2,0,0):
- e_r = e_x
- e_phi = e_y
- e_theta = −e_z

Explain that a Cartesian component and a spherical component can describe the same direction at this particular point.

## 2. Distinguish coordinates from field components

Audit every label:

- “E_phi = 0” means the azimuthal FIELD COMPONENT vanishes.
- “phi = 0” means an ANGULAR COORDINATE is zero.

Never abbreviate component conclusions to bare coordinate names.

Use plain-language captions such as:
“No electric-field component in the y-direction at P.”

Show spherical coordinates separately if needed. Use theta as the polar angle from +z.

## 3. Present each reflection as four explicit steps

Show:

1. SOURCE: Does the reflected charge distribution coincide with the original?
2. POINT: Does P′ coincide with P?
3. COMPONENT: Which component reverses?
4. CONCLUSION: Can that component be forced to zero?

For example:
“Sphere unchanged. P unchanged. E_y reverses.
Therefore E_y(P) = −E_y(P), so E_y(P) = 0.”

If either of the first two checks fails, explicitly identify that failure before giving the conclusion.

## 4. Make plane names clearer

Instead of only “along x”, label the control:
“Normal along x — mirror plane x = d, parallel to the yz-plane.”

Likewise for y and z.

Keep the plane equation prominently visible.

Explain:
“Through P guarantees that P stays fixed. It does not guarantee that the charges stay unchanged.”

## 5. Separate local direction constraints from coordinate dependence

Use two clearly distinct result areas:

A. “Components ruled out at this P”
B. “Coordinates the field components can depend on”

Do not imply that E_y = 0 means the field is independent of y.

Explain whether a conclusion applies only at the current point, on a particular symmetry plane, or throughout space. Do not generalise a single-point reflection automatically.

## 6. Clarify current versus accumulated conclusions

Show:
- “This reflection establishes: …”
- “All kept reflections together establish: …”

Use plain language before technical rank/nullspace information.

Example:
“E_x = 0 and E_y = 0. Only the z-direction remains possible.”

An “unchanged” candidate component is not necessarily nonzero or allowed by all other kept reflections. Avoid green labels that imply otherwise.

## 7. Clarify the arrows

Label the blue arrow:
“Hypothetical component being tested.”

A reversed arrow is not automatically a component that vanishes.

After a valid deduction, make the zero-component conclusion visually unmistakable while allowing replay of the hypothetical before/after arrows.

## 8. Add one guided walkthrough

Use the solid sphere, radius 1, P = (2,0,0), Cartesian basis.

Guide me through:
- x = 0: source unchanged, P moves → cannot eliminate E_x.
- y = 0: source unchanged, P fixed → E_y = 0.
- z = 0: source unchanged, P fixed → E_z = 0.
- x = 2: P fixed, source changes → cannot eliminate E_x.

Conclude:
“At this point, only the x-direction remains possible. This is the radial direction here.”

Then separately explain why rotational symmetry makes the radial strength depend only on r.

Show one step at a time, with a prediction before revealing the answer.

Keep the existing Explore mode available. Prioritise clear labels and a guided sequence over adding more controls.
