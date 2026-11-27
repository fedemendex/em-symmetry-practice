# Spec 1 — Initial build (verbatim)

> The original request, kept word for word. Status: see [../REQUIREMENTS.md](../REQUIREMENTS.md).

Build a simple interactive webapp to practise symmetry arguments for ELECTRIC fields.

I’m studying undergraduate electromagnetism. I understand coordinate dependence reasonably well, but struggle to visualise reflection planes, which component reverses, and whether the observation point P stays fixed.

The app should let me repeatedly manipulate these things and test my understanding.

Implement the working app, not just a design or scaffold.

## Stack and scope

Use React + TypeScript + Vite, with Three.js / React Three Fiber for the 3D scene. Use another approach if the repository already has a suitable stack.

Keep everything client-side. No backend, accounts, AI integration, or external services.

Electric fields only. No magnetic fields or time reversal.

Prioritise clear geometry, correct physics, and quick practice over decorative UI.

## Main screen

Show one large interactive 3D scene with a compact controls panel.

The scene contains:

- A selected charge distribution.
- Labelled Cartesian axes.
- A movable observation point P.
- A translucent reflection plane.
- The reflected point P′.
- Candidate electric-field directions and their reflections.
- An optional ghost of the reflected charge distribution.

Allow orbit, zoom, and reset camera. Include XY, XZ, and YZ camera presets.

Use consistent colours:
- Dark marker: P.
- Orange marker: P′.
- Teal: reflection plane.
- Muted purple: original charge distribution.
- Blue: candidate field component.
- Orange: its reflected version.
- Green: directions unchanged by the reflection.

Give overlapping P and P′ a clear “P stays fixed” label.

## Charge distributions

Provide these presets, centred at the origin unless specified:

1. Uniformly charged solid sphere, radius a.
2. Infinitely long uniformly charged cylinder, radius a, along z.
3. Infinite uniformly charged sheet in z = 0.
4. Uniformly charged finite rod along z, from −L to L.
5. Uniformly charged circular disc, radius a, in z = 0.
6. Uniformly charged infinite strip in z = 0, infinite along x, with −a ≤ y ≤ a.

Default to the infinite strip, a = 1, and P = (1.5, 0.6, 1.5).

Show infinite distributions using finite drawing windows, but clearly indicate continuation to infinity. Drawing cutoffs must never affect the symmetry calculations.

Include sliders for the relevant dimensions.

## Moving P

Allow numeric inputs and sliders for xP, yP, zP, with a visible coordinate readout.

Provide shortcuts:
- Set xP = 0.
- Set yP = 0.
- Set zP = 0.
- Return to default P.

Handle points on idealised charge surfaces or lines carefully. For this app, label those locations as excluded from the exercise rather than displaying misleading field conclusions.

## Choosing a reflection plane

Represent a plane by a unit normal n and an offset d:

n · x = d.

Provide simple normal presets:
- Normal along x: x = d.
- Normal along y: y = d.
- Normal along z: z = d.

Include an advanced option to change the normal’s orientation, so tilted planes are possible.

Provide three positioning modes:
- Through P: d = n · P.
- Through the origin: d = 0.
- Manual offset.

Default to normal along x and “Through P”.

Make the normal direction visible as an arrow. Explicitly distinguish the plane from its normal.

Add helpful plane shortcuts where relevant:
- A plane containing the z-axis and P.
- For a sphere, two perpendicular planes containing OP.

Handle degenerate cases such as P lying on the z-axis without producing undefined vectors.

## The core teaching interaction

For every selected reflection, show three separate checks:

1. Does the CHARGE DISTRIBUTION remain unchanged?
2. Does P remain fixed?
3. What happens to the electric-field components?

Always show the coordinates of P and P′.

A reflection is allowed to force a component to zero at P ONLY when both checks 1 and 2 pass.

If the source stays unchanged but P moves:
“This relates the fields at P and P′. It does not force this component to vanish at P.”

If P stays fixed but the source changes:
“The reflected charges form a different source. We cannot require the field at P to stay unchanged.”

If both stay unchanged:
“Same source + same point means the same field. Any component reversed by the reflection must therefore vanish.”

Highlight the specific failed condition rather than showing only “incorrect”.

Animate reflection on demand. Use a simple “Reflect” button and allow replay.

## Physics correctness

Use the exact reflection formulas:

P′ = P − 2(n · P − d)n

E′ = E − 2(E · n)n

For an electric field:
- The component perpendicular to the mirror plane reverses.
- Components parallel to it remain unchanged.

For a valid reflection fixing P, the resulting constraint is:

E · n = 0.

For tilted planes, Cartesian components generally MIX. Do not incorrectly claim that a single Ex, Ey, or Ez vanishes unless that follows from the plane’s normal.

Offer Cartesian, cylindrical, and spherical local basis displays, using this notation:
- e_x, e_y, e_z
- e_r, e_phi, e_z
- e_r, e_theta, e_phi

In spherical coordinates, theta is the polar angle from +z.

At coordinate singularities, explain that some local basis directions are undefined and use Cartesian directions instead.

Candidate arrows are hypothetical components being tested, not a calculated electric field. Label them accordingly. We do not need Coulomb integrals or actual field magnitudes.

Determine whether the SOURCE is invariant using the ideal geometry and charge density, not by comparing a finite set of sampled charges. Implement and test the relevant analytic symmetry conditions.

## Accumulating constraints

Let me “Keep this reflection” and add another plane.

Each retained reflection must continue to satisfy the source and fixed-point checks. Re-evaluate retained reflections when I move P or change the source.

Show what directions remain allowed:
- One independent constraint: E lies in a plane.
- Two independent constraints: E lies along their intersection.
- Three independent constraints: E = 0.

Repeated or redundant constraints must not eliminate additional directions. Use the rank/nullspace of the retained normal vectors.

Provide “Clear reflections”.

These are constraints established by the selected symmetries, not necessarily every constraint available for the source.

## Coordinate dependence

Keep coordinate dependence separate from component elimination.

Provide a compact “Coordinate dependence” section showing which continuous translations and rotations preserve the source, and what dependence can consequently be removed.

Examples:
- Infinite cylinder: remove phi and z.
- Finite rod and disc: remove phi; r and z remain possible.
- Infinite strip: remove x; y and z remain possible.
- Infinite sheet: remove x and y.
- Spherical symmetry: after establishing radial direction, the radial strength depends only on r.

Do not infer independence from a coordinate merely because its corresponding vector component vanishes.

## Practice mode

Provide two modes:

### Explore
All checks and explanations are visible.

### Drill
Ask one small question at a time, then reveal the result after I answer:

- Does the source stay unchanged?
- Does P stay fixed?
- Where does P move?
- Which direction reverses?
- Can we conclude that component is zero?

Use multiple-choice answers and short, specific feedback. Include “Cannot conclude” when appropriate.

Start with axis-aligned planes before introducing tilted planes. Keep electric-field exercises throughout.

Include preset drills covering:
- Infinite versus finite objects.
- A plane preserving the source but moving P.
- A plane fixing P but changing the source.
- A valid reflection eliminating a component.
- Special points on midplanes or axes.
- Combining two independent reflections.

Include these specific cases:
- Strip, P = (2,3,4), plane x = 2: source unchanged, P fixed, Ex = 0.
- Same P and strip, plane y = 0: source unchanged, P moves.
- Same P and strip, plane y = 3: P fixed, source changes.
- Strip, P = (2,0,4), plane y = 0: Ey = 0.
- Strip, P = (2,3,0), a = 1, plane z = 0: Ez = 0.
- Finite rod: arbitrary translation along z is not a symmetry.
- Sphere: two independent mirror planes through O and P leave only the radial direction.

## Delivery

Build and run the app. Add focused tests for the reflection formulas, source-invariance checks, and accumulation of independent constraints.

Check that the scene, labels, and controls work together without overlaps or confusing arrows.

Include a short README with the run command and the physics conventions.

Make reasonable implementation decisions yourself. Keep the app small and usable.
