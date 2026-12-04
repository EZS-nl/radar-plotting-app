# RNOL Plotting Trainer: architecture and conventions

Read this before changing the app. It covers how the code is laid out, the
conventions the maths and the drawing share, the plotting method the app
teaches, and the rules for the step captions.

The app is a static PWA with no build step and no dependencies. Open
`index.html` (or serve the folder) and it runs. The scripts load as plain
browser globals, in this order:

| File | Global | What it does |
|---|---|---|
| `plotmath.js` | `PlotMath` | Pure relative-motion maths: full report, manoeuvres, the solvers, the random exercise generator. No DOM. |
| `exercises.js` | `RNOL_EXERCISES` | The EZS worksheet exercises as data: own ship, plots, questions, the answer key and the errata notes. |
| `board.js` | `PlotBoard`, `PlotSteps` | `PlotBoard` draws the plotting sheet on a canvas and steps through a list of steps. `PlotSteps` builds those steps, with a caption and a `draw(api)` each, for a full report (`buildFullReportSteps`) and a manoeuvre (`buildManeuverSteps`). |
| `app.js` | none | UI controller for the four tabs (Learn, Exercises, Maneuver Lab, Random Practice). `computeQuestion` maps each exercise question type to step builders. It also has a few one-off step lists (the abeam-revert question, Ex 2c). |
| `sw.js` | none | Offline cache (network first). |
| `RNOL-Errata.md` | none | Places where the course's answer key doesn't fit its own worksheet data. Served with the app. |

## Conventions

- **Coordinates.** Positions are `{x, y}` in nautical miles. Own ship is fixed
  at the origin, x points East and y points North. The canvas flips y when it
  draws.
- **Bearings and courses** are true, in degrees 0–360, clockwise from North.
  `PlotMath.p2xy(brg, rng)` turns a bearing and range into a point.
- **Times** are minutes since midnight (15:12 → 912). Use `hmToMin`,
  `parseHm` and `minToHm`. A time wraps at 1440.
- **Velocities.** `report.R` (relative motion) is in NM per **minute**.
  `report.Tv` (the target's true motion) and own velocities are in NM per
  **hour**. Mixing the two is the usual bug.
- **Point names.** These follow the course:
  - **X** is the first plot and **Y** the last. Δt is the time between them (`dtMin`).
  - **Z** is X minus own ship's run over Δt (own course reversed from X).
    Z→Y is the target's true motion.
  - The **relative approach line** is X→Y, extended.
  - The **foot** is the foot of the perpendicular from own ship to that line.
    Its distance is **CPA** and its time is **TCPA**.
  - **P** is the point on X→Y extended where the manoeuvre takes effect. With a turn that takes time, that is the average (mid) time of the turn.
  - **T** is where the tangent from P touches the desired-CPA circle (solve questions only).
  - **X′** is Z plus own ship's *new* run over Δt. X′→Y is the new relative motion, and the new approach line runs through P parallel to it.
  - Primes (′, ″) mark values after the first and second manoeuvre.
- **Report flags** returned by `fullReport` and `lineReport`:
  - `tcpaNA` means there is no relative motion (X = Y). CPA is then the current range and TCPA doesn't apply.
  - `cpaPassed` means the foot lies at or before Y (before P after a manoeuvre), so the range is opening.
  - CPA is shown as 0.0 NM when the line runs through own ship (`CPA < 0.05`).

## The RNOL method, as the app teaches it

A full report always has the same nine steps, in the course's order:

1. Own heading from the centre, as a ray, with course and speed.
2. First plot → **X** (note the time).
3. Own *opposite* course from X, as a line only.
4. Own run over Δt, measured off with dividers → **Z**.
5. Last plot → **Y**.
6. X→Y, extended: the relative approach line.
7. Perpendicular from the centre → **CPA**.
8. Step off X→Y (= Δt) with dividers from Y to the foot → **TCPA**.
9. Z→Y gives the target's speed (distance × 60/Δt). Transfer it to the centre to read the target's **course**.

A manoeuvre continues on the same plot:

- Mark **P** on X→Y extended.
- Find **X′**:
  - For a given new course or speed, lay the new course off from Z and use the new run over Δt.
  - In a solve question, draw the tangent P→T to the desired-CPA circle. Draw its direction through Y, then find X′ on it: an arc of radius Z–X for a new course, or a point on Z–X for a new speed.
- The new approach line runs through **P** parallel to X′→Y. Drop a perpendicular to it for **CPA′**. Step off X′→Y (the new Δt distance) from P to get **TCPA′**.

## Code rules

- **The full report has exactly nine steps.** Step 7's `draw` holds TCPA
  back until step 8 is on screen (`shownIdx >= 7`), and `offsetSteps` in
  `app.js` and the Lab's `setSteps(all, n)` rely on that count. Extend a step's
  caption instead of adding a step.
- **Captions are generated from data.** One template serves the Learn tab,
  all worksheet exercises, the Lab and Random practice. When the wording
  depends on the case (closing or opening range, CPA 0, X = Y, P = Y, slower
  or faster, port or starboard), branch on the report and solver results
  (`cpaPassed`, `tcpaNA`, `CPA`, `pivotT === report.t2`, the solution's
  `side` and `passes`). Don't add strings for one exercise.
- **Question data lives in `exercises.js`.** Facts about the question go
  there as fields, such as the turn window or which side to pass. The
  builders read those fields.
- **Releases.** Bump `APP_VERSION` in `app.js` and `CACHE` in `sw.js` to the
  same version, in the same commit as the change. Otherwise students keep the
  old cached files.
- **Git.** The repo uses git-flow (git-flow-next):
  - `main` and `develop` are the base branches.
  - `feature/` and `bugfix/` start from develop. `hotfix/` starts from main.
  - Version tags are `v<CalVer>`, for example `v2026.2.2`.
  - Never name a branch `fix/`.

## Writing step captions

These rules come from a review of every caption against the worksheet
(issues #1–#7):

- **Say what to do and where to measure from.** For TCPA: "set dividers to
  X→Y (2.6 NM = 12 min) and step off from **Y** to the foot", followed by the
  numbers.
- **Every sum on screen must add up.** If a speed comes from 1.38 NM, show
  1.38, not 1.4. Show the distance to two decimals in a sum, or compute from
  the rounded value.
- **Don't give a reason that doesn't hold for the case.** For example,
  "extend both ways" is only needed when the range is opening.
- **Name the choice when there are two.** There are two tangents from P, and
  an arc from Z can cut a line twice. Say which one, and why.
- **Don't describe a construction that isn't there.**
  - With CPA 0 there is no perpendicular to drop.
  - With X = Y there is no line.
  - With P = Y there is nothing to extend.
- **In a solve question, P→T is the new approach line.** CPA′ is then the
  radius by construction, so spend the step on TCPA′ instead.
- **Use the course's terms.** Write X, Y, Z, P, T, X′, CPA and TCPA, the
  relative approach line, and dividers, as the course slides do.

## Checking a change

There are no automated tests. Before you finish:

- Walk every exercise question in the browser, plus the Learn tab, a Lab
  manoeuvre of each kind, and a Random practice exercise.
- Check that the board still draws the same points.
- Check the captions against the worksheet numbers and the answer pills.
