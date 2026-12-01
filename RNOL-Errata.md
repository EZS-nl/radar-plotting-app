# RNOL Plotting — Errata

Discrepancies found in the EZS RNOL plotting course materials themselves —
cases where the worksheet's own plot data and the instructor's answer key
don't agree, within normal hand-plotting rounding tolerance. Checked using
exact relative-motion vector math (implemented in `plotmath.js` in this repository)
applied directly to each exercise's own stated own-ship course/speed and
plot bearings/ranges — not a second opinion, just the same method the
course teaches, done without ruler-reading imprecision.

Sources: `RNOL Plotting Exercises.pdf` (the worksheet, with the actual
numbers), `answers to exersises.pdf` (the instructor's answer key), and
`PPT7.pdf` (the lesson slides, used only where it adds a third data point).

Everywhere not listed below, the computed values reproduced the answer key
closely — in most cases TCPA matched to the exact minute — so the method
and the materials agree well overall. These are the exceptions.

## 1. Exercise 6a, Ship B — answer key doesn't fit the worksheet's own data

The worksheet gives Ship B's three plots as **230°/4.0′ at 14:00, 14:06 and
14:12 — identical every time**. That's a steady-bearing-steady-range
situation: zero relative motion, i.e. B is in company with own ship (same
true course and speed). Computing B's true motion from this data gives
125°/13.0 kn — exactly own ship's own course and speed (TC 125°, SPD 13
kts), confirming the plot data is self-consistent.

For a target with zero relative velocity there is no closing or opening:
**CPA is simply the current range (4.0′) and TCPA does not apply.**

The answer key instead lists **"CPA 3.1, TCPA ///"**. "TCPA ///" (n/a) fits
the zero-closure situation, but a CPA of 3.1′ isn't reachable from constant
230°/4.0′ data — the closest-approach distance for a point that never moves
(in the relative frame) is necessarily the range itself. Most likely
explanation: the answer key was written for a different edition of this
exercise with different Ship B ranges, and wasn't updated when the
worksheet's numbers changed.

## 2. Exercise 2b — the course materials disagree with themselves

For "at 16:43 a course change of 50° to starboard was implemented, own ship
heading 296° at 16:45", the lesson slides and the answer key give different
numbers for the same quantity:

| Source | CPA | TCPA |
|---|---|---|
| Lesson slides (`PPT7.pdf`, ~slide 77) | 4.9′ | 17:10 |
| Answer key (`answers to exersises.pdf`) | 5.1′ | 17:10 |

Both agree on TCPA to the exact minute. Computing it directly from the
worksheet's own stated numbers (own TC 246°/15 kn, Ship A's plots, the
296° heading from 16:44) gives a third value, ≈5.8′, also with TCPA 17:10.
Three sources, three different CPA readings, all agreeing only on the
timing — this looks like an accumulated ruler-reading drift across editions
of the material rather than a single clear "correct" number. Worth
flagging to students that this particular CPA figure shouldn't be trusted
to better than half a mile.

## 3. Exercise 1b — the answer key leaves out the 6 minutes

Exercise 1b (desired CPA 2 NM; 6 minutes to calculate and change course;
new course at time P) has P at **06:30**, 6 minutes after the last plot.
A tangent from P at 06:30 to the 2 NM circle, turning to starboard, gives a
new course of **111°** (CPA′ 2.0 NM at 06:59).

The answer key gives **105°**. That is the course you get when the tangent
is drawn from 06:24, the last plot itself, so the key leaves out the 6
minutes the question asks you to allow for. The app uses 111° and notes
the key's 105° as an erratum.
