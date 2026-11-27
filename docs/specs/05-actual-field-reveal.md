# Spec 5 — Actual-field reveal (verbatim)

> The fifth request, kept word for word. Status: see [../REQUIREMENTS.md](../REQUIREMENTS.md).

Extend the existing symmetry app with an optional reveal of the ACTUAL electric or magnetic field at the observation point P.

Implement this in the existing app, preserving the current exploration and drill features.

## Purpose

The candidate-component arrows show hypothetical directions being tested. I also want to reveal the real field after making my prediction, so I can compare:

1. What the selected symmetry arguments establish.
2. What the actual field does.

Keep these two things clearly separate.

## Controls and presentation

Add two independent controls:

- “Reveal symmetry result”
- “Reveal actual field at P”

Keep both hidden until requested during a drill. Reset them when starting a new question.

In Explore mode, allow the actual field to stay visible while I move P or change source parameters.

When actual-field reveal is enabled:

- Draw one prominent arrow anchored at P.
- Label it “Actual E at P” or “Actual B at P”.
- Use a distinct colour and style from the candidate and reflected arrows.
- Offer an optional component decomposition in the selected coordinate basis.
- Allow me to hide candidate arrows to reduce clutter.

Initially show NORMALISED DIRECTION rather than physical magnitude. Label this explicitly:
“Arrow length is normalised; it does not represent field strength.”

Show signed normalised components:
- Cartesian: E_x/|E|, E_y/|E|, E_z/|E|, or the magnetic equivalents.
- Cylindrical/spherical: the corresponding local components.

Keep mathematical component labels distinct from coordinate values and basis-vector names.

## Calculate the field independently

The actual field must come from a physical field calculation, independent of the symmetry-constraint engine.

Do NOT:
- Pick an arbitrary vector from the allowed subspace.
- Assume every component not eliminated by symmetry is nonzero.
- Set actual components to zero merely because a kept reflection says so.
- Use the symmetry answers to manufacture the reference field.

Use analytical expressions where appropriate. Use accurate numerical Coulomb or Biot–Savart integration for sources that need it.

Support the actual source models already implemented:
- Uniformly charged sphere and infinite cylinder.
- Infinite charged sheet.
- Finite charged rod.
- Uniformly charged disc and infinite strip.
- Infinite axial-current conductor.
- Infinite current sheet.
- Circular current loop.
- Infinite and finite ideal solenoids.
- Ideal toroidal solenoid.

Respect finite conductor radii, uniform volume/surface charge assumptions, and the ideal continuous-winding models.

Do not approximate an infinite source by the finite drawing window.

Use the displayed charge sign and current direction. If strengths are not configurable, state the normalisation convention and default to positive charge or the displayed positive current.

## Numerical reliability

For numerical integrations:
- Check convergence by refining the integration.
- Use appropriate absolute and relative tolerances.
- Cache or otherwise avoid unnecessary expensive recalculations.
- Keep the interface responsive.
- Distinguish numerical uncertainty from a physically zero field.

If the calculation is unresolved, show a short status instead of a misleading direction.

Separate reference-field calculation, coordinate conversion, and rendering into testable modules.

## Zero fields and undefined points

If the actual field is zero:
- Display “E = 0” or “B = 0”.
- Do not draw a normalised arrow.
- Explain that direction is undefined for a zero vector.

Examples include the centre of a uniformly charged solid sphere and the exterior of an ideal infinite solenoid.

Treat points on ideal line currents or discontinuous charged/current sheets according to the mathematical source model. Do not invent a field direction there.

Points inside a volume charge or volume current distribution are not automatically invalid; use the appropriate interior expression.

At coordinate singularities, keep the actual Cartesian vector available and label any undefined cylindrical/spherical basis directions.

## Teaching feedback

Show two compact statements when revealed:

“Your kept symmetries establish: …”
“Actual field at this P: …”

For example, for a finite charged rod away from its midplane:
- Symmetry establishes E_phi = 0.
- The calculated field generally has radial and axial components.
- The arrow shows their actual relative sizes.

Moving P to the midplane should visibly make the axial component vanish.

Include this reminder:
“Not eliminated by symmetry means a component remains possible; it does not mean that component must be nonzero.”

The actual field belongs to the ORIGINAL source. Do not confuse it with the hypothetical reflected field or the field of a transformed source.

## Tests and verification

Add focused tests covering:
- Known analytic field directions and signs.
- Electric-field reversal when charge sign reverses.
- Magnetic-field reversal when all currents reverse.
- Zero-field handling without division by zero.
- Cartesian/local-basis conversion.
- Finite-rod midplane cancellation.
- Numerical calculations agreeing with analytic special cases, such as the axis of a disc or current loop.
- Reference fields satisfying valid symmetry constraints within numerical tolerance.

Build and run the app. Check that reveal remains optional, labels are readable, and the real-field arrow cannot be mistaken for a candidate arrow.

Keep this focused on field direction and component comparison. Physical magnitudes, field-line plots, and additional simulation controls can wait.
