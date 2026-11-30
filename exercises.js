/* RNOL plotting exercises — transcribed verbatim from
   "RNOL Plotting Exercises.pdf" (EZS worksheet). Answers cross-checked
   against "answers to exersises.pdf" — see plotmath.js header. */
(function (global) {
  'use strict';

  const EXERCISES = [
    {
      id: 1,
      title: 'Exercise 1',
      own: { crs: 82, spd: 11 },
      targets: [{
        name: 'S',
        plots: [
          { t: '06:12', brg: 50, rng: 9.0 },
          { t: '06:24', brg: 50, rng: 6.4 },
        ],
      }],
      questions: [
        { id: 'a', text: 'Full report at 06:24 hrs', type: 'fullreport', target: 'S' },
      ],
      answers: { a: { CPA: 0, TCPA: '06:54', CRS: 172, SPD: 7 } },
    },
    {
      id: 2,
      title: 'Exercise 2',
      own: { crs: 246, spd: 15 },
      targets: [{
        name: 'A',
        plots: [
          { t: '16:29', brg: 225, rng: 11.0 },
          { t: '16:35', brg: 225.5, rng: 9.5 },
          { t: '16:41', brg: 226, rng: 8.0 },
        ],
      }],
      questions: [
        { id: 'a', text: 'Full report at 16:41 hrs', type: 'fullreport', target: 'A' },
        { id: 'b', text: 'At 16:43 a course change of 50° to starboard was implemented so own ship was heading 296 at 16:45. What will the new CPA and TCPA become?', type: 'maneuver', target: 'A', pivot: '16:44', newCrs: 296, newSpd: 15 },
        { id: 'c', text: '1 minute before ship A is seen abeam (bearing perpendicular to own heading), own ship is brought back to original heading of 246°; this course change also takes 2 minutes. What will the new CPA and TCPA become?', type: 'abeamRevert', target: 'A', revertCrs: 246, revertSpd: 15, turnMin: 2 },
      ],
      answers: {
        a: { CPA: 0.5, TCPA: '17:12', CRS: 325, SPD: 6.5 },
        b: { CPA: 5.1, TCPA: '17:10', note: 'Computed value (exact vector math, cross-checked via part c) comes out ≈ 5.8’ — a bigger gap than the usual hand-plot rounding. The course slide deck shows yet a THIRD value (4.9’) for this same quantity. TCPA matches exactly (17:10) in all three, so the line’s geometry/timing is solid; only the ruler-read CPA distance is inconsistent across sources. Shown here: the worksheet’s own answer-key PDF value. See RNOL-Errata.md.' },
        c: { CPA: 1.5, TCPA: '17:24' },
      },
    },
    {
      id: 3,
      title: 'Exercise 3',
      own: { crs: 330, spd: 15 },
      targets: [{
        name: 'S',
        plots: [
          { t: '18:00', brg: 280, rng: 10.0 },
          { t: '18:12', brg: 280, rng: 7.0 },
        ],
      }],
      questions: [
        { id: 'a', text: 'Full report at 18:12 hrs', type: 'fullreport', target: 'S' },
        { id: 'b', text: 'At 18:14 speed was reduced to 10 kts, on the log at 18:18. What will the new CPA and TCPA become?', type: 'maneuver', target: 'S', pivot: '18:16', newCrs: 330, newSpd: 10 },
      ],
      answers: {
        a: { CPA: 0, TCPA: '18:40', CRS: 35, SPD: 12.7 },
        b: { CPA: 1.7, TCPA: '18:43' },
      },
    },
    {
      id: 4,
      title: 'Exercise 4',
      own: { crs: 70, spd: 10 },
      targets: [{
        name: 'A',
        plots: [
          { t: '21:00', brg: 110, rng: 10.0 },
          { t: '21:12', brg: 108, rng: 7.0 },
        ],
      }],
      questions: [
        { id: 'a', text: 'Full report at 21:12 hrs', type: 'fullreport', target: 'A' },
        { id: 'b', text: 'Between 21:15 and 21:17 course was changed so own ship crosses the target’s stern at 2.0 miles. Which course is this?', type: 'solveCourse', target: 'A', pivot: '21:16', desiredCPA: 2.0, side: 'auto', crossAstern: true },
      ],
      answers: {
        a: { CPA: 0.8, TCPA: '21:40', CRS: 336, SPD: 10.6 },
        b: { CRS: 96 },
      },
    },
    {
      id: 5,
      title: 'Exercise 5',
      own: { crs: 150, spd: 10 },
      targets: [
        {
          name: 'A',
          plots: [
            { t: '15:00', brg: 130, rng: 12.0 },
            { t: '15:06', brg: 130, rng: 10.1 },
            { t: '15:12', brg: 130, rng: 8.2 },
          ],
        },
        {
          name: 'B',
          plots: [
            { t: '15:00', brg: 210, rng: 10.0 },
            { t: '15:06', brg: 209, rng: 8.5 },
            { t: '15:12', brg: 208, rng: 7.0 },
          ],
        },
      ],
      questions: [
        { id: 'a', text: 'Full report A and B at 15:12 hrs', type: 'fullreport', target: 'both' },
        { id: 'b', text: 'Between 15:14 and 15:16 course was changed so CPA to A would become 3.0′. What is the new course?', type: 'solveCourse', target: 'A', pivot: '15:15', desiredCPA: 3.0, side: 'stbd' },
        { id: 'c', text: 'What is the new TCPA of A?', type: 'maneuverFollowup', target: 'A', usesCourseFrom: 'b' },
        { id: 'd', text: 'What is the new CPA and TCPA of B?', type: 'maneuverFollowup', target: 'B', usesCourseFrom: 'b' },
        {
          id: 'e', text: 'The echo of B didn’t follow its predicted track — new plots: 15:16 205°/5.3′, 15:22 198°/4.0′ (own ship now on the new course from b). Which manoeuvre did B make?',
          type: 'freshPlot', target: 'B',
          ownOverride: 'fromB', // own course = answer to (b)
          plots: [{ t: '15:16', brg: 203, rng: 5.3 }, { t: '15:22', brg: 198, rng: 4.0 }],
        },
        { id: 'f', text: 'What are the new CPA and TCPA (of B, on its new track)?', type: 'freshPlotResult', target: 'B', usesPlotFrom: 'e' },
      ],
      answers: {
        a: {
          A: { CPA: 0, TCPA: '15:38', CRS: 290, SPD: 10.2 },
          B: { CPA: 0.8, TCPA: '15:40', CRS: 75, SPD: 14.0 },
        },
        b: { CRS: 202 },
        c: { TCPA: '15:43' },
        d: { CPA: 2.6, TCPA: '15:31' },
        e: { CRS: 73, SPD: 4.8, note: 'Live computed (own crs 202, spd 10, fresh plot 15:16 at 203°/5.3′ → 15:22 at 198°/4.0′) gives 72.3° / 4.83 kn — matches closely.' },
        f: { CPA: 1.6, TCPA: '15:39', note: 'Live computed gives CPA 1.36′ / TCPA 15:39 — TCPA exact, CPA within normal rounding.' },
      },
    },
    {
      id: 6,
      title: 'Exercise 6',
      own: { crs: 125, spd: 13 },
      targets: [
        {
          name: 'A',
          plots: [
            { t: '14:00', brg: 168, rng: 9.6 },
            { t: '14:06', brg: 167.5, rng: 8.5 },
            { t: '14:12', brg: 167, rng: 7.5 },
          ],
        },
        {
          name: 'B',
          plots: [
            { t: '14:00', brg: 230, rng: 4.0 },
            { t: '14:06', brg: 230, rng: 4.0 },
            { t: '14:12', brg: 230, rng: 4.0 },
          ],
        },
      ],
      questions: [
        { id: 'a', text: 'Full report A and B at 14:12 hrs', type: 'fullreport', target: 'both' },
        { id: 'b', text: 'Which speed change at 14:12 is necessary to obtain a CPA of 3.0′ to A?', type: 'solveSpeed', target: 'A', pivot: '14:12', desiredCPA: 3.0 },
        { id: 'c', text: 'What will CPA and TCPA to A become?', type: 'maneuverFollowup', target: 'A', usesSpeedFrom: 'b' },
        { id: 'd', text: 'What will CPA and TCPA to B become?', type: 'maneuverFollowup', target: 'B', usesSpeedFrom: 'b' },
      ],
      answers: {
        a: {
          A: { CPA: 0.6, TCPA: '14:55', CRS: 72, SPD: 9.6 },
          B: { CPA: 4.0, TCPA: 'n/a', CRS: 125, SPD: 13.0, note: 'Steady bearing AND steady range (230°/4.0′ all three plots) — B is in company, same true course/speed as own ship, zero closure. CPA = current range, no TCPA. (The archived answer key’s “CPA 3.1” does not fit this constant-bearing-constant-range data and looks like a mismatch from a different edition of this exercise — trust the computed 4.0′.)' },
        },
        b: { SPD: 9.2 },
        c: { CPA: 3.0, TCPA: '15:01' },
        d: { CPA: 3.9, TCPA: '14:29' },
      },
    },
  ];

  global.RNOL_EXERCISES = EXERCISES;
})(typeof window !== 'undefined' ? window : globalThis);
