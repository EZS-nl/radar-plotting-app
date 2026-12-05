/* RNOL plotting exercises — transcribed verbatim from
   "RNOL Plotting Exercises.pdf" (EZS worksheet). Answers cross-checked
   against "answers to exersises.pdf" — see plotmath.js header.
   The question texts and answer notes are in lang/*.js (ex.<n>.<q>.text). */
(function (global) {
  'use strict';

  const EXERCISES = [
    {
      id: 1,
      own: { crs: 82, spd: 11 },
      targets: [{
        name: 'S',
        plots: [
          { t: '06:12', brg: 50, rng: 9.0 },
          { t: '06:24', brg: 50, rng: 6.4 },
        ],
      }],
      questions: [
        { id: 'a', type: 'fullreport', target: 'S' },
        { id: 'b', type: 'solveCourse', target: 'S', pivot: '06:30', desiredCPA: 2.0, side: 'stbd' },
      ],
      answers: {
        a: { CPA: 0, TCPA: '06:54', CRS: 172, SPD: 7 },
        b: { CRS: 111 },
      },
    },
    {
      id: 2,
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
        { id: 'a', type: 'fullreport', target: 'A' },
        { id: 'b', type: 'maneuver', target: 'A', pivot: '16:44', turn: ['16:43', '16:45'], newCrs: 296, newSpd: 15 },
        { id: 'c', type: 'abeamRevert', target: 'A', revertCrs: 246, revertSpd: 15, turnMin: 2 },
      ],
      answers: {
        a: { CPA: 0.5, TCPA: '17:12', CRS: 325, SPD: 6.5 },
        b: { CPA: 5.1, TCPA: '17:10' },
        c: { CPA: 1.5, TCPA: '17:24' },
      },
    },
    {
      id: 3,
      own: { crs: 330, spd: 15 },
      targets: [{
        name: 'S',
        plots: [
          { t: '18:00', brg: 280, rng: 10.0 },
          { t: '18:12', brg: 280, rng: 7.0 },
        ],
      }],
      questions: [
        { id: 'a', type: 'fullreport', target: 'S' },
        { id: 'b', type: 'maneuver', target: 'S', pivot: '18:16', turn: ['18:14', '18:18'], newCrs: 330, newSpd: 10 },
      ],
      answers: {
        a: { CPA: 0, TCPA: '18:40', CRS: 35, SPD: 12.7 },
        b: { CPA: 1.7, TCPA: '18:43' },
      },
    },
    {
      id: 4,
      own: { crs: 70, spd: 10 },
      targets: [{
        name: 'A',
        plots: [
          { t: '21:00', brg: 110, rng: 10.0 },
          { t: '21:12', brg: 108, rng: 7.0 },
        ],
      }],
      questions: [
        { id: 'a', type: 'fullreport', target: 'A' },
        { id: 'b', type: 'solveCourse', target: 'A', pivot: '21:16', turn: ['21:15', '21:17'], desiredCPA: 2.0, side: 'auto', crossAstern: true },
      ],
      answers: {
        a: { CPA: 0.8, TCPA: '21:40', CRS: 336, SPD: 10.6 },
        b: { CRS: 96 },
      },
    },
    {
      id: 5,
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
        { id: 'a', type: 'fullreport', target: 'both' },
        { id: 'b', type: 'solveCourse', target: 'A', pivot: '15:15', turn: ['15:14', '15:16'], desiredCPA: 3.0, side: 'stbd' },
        { id: 'c', type: 'maneuverFollowup', target: 'A', usesCourseFrom: 'b' },
        { id: 'd', type: 'maneuverFollowup', target: 'B', usesCourseFrom: 'b' },
        {
          id: 'e',
          type: 'freshPlot', target: 'B',
          ownCourseFrom: 'b', // own course = the answer to (b): 202° in the key
          plots: [{ t: '15:16', brg: 203, rng: 5.3 }, { t: '15:22', brg: 198, rng: 4.0 }],
        },
        { id: 'f', type: 'freshPlotResult', target: 'B', usesPlotFrom: 'e' },
      ],
      answers: {
        a: {
          A: { CPA: 0, TCPA: '15:38', CRS: 290, SPD: 10.2 },
          B: { CPA: 0.8, TCPA: '15:40', CRS: 75, SPD: 14.0 },
        },
        b: { CRS: 202 },
        c: { TCPA: '15:43' },
        d: { CPA: 2.6, TCPA: '15:31' },
        e: { CRS: 73, SPD: 4.8 },
        f: { CPA: 1.6, TCPA: '15:39' },
      },
    },
    {
      id: 6,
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
        { id: 'a', type: 'fullreport', target: 'both' },
        { id: 'b', type: 'solveSpeed', target: 'A', pivot: '14:12', desiredCPA: 3.0 },
        { id: 'c', type: 'maneuverFollowup', target: 'A', usesSpeedFrom: 'b' },
        { id: 'd', type: 'maneuverFollowup', target: 'B', usesSpeedFrom: 'b' },
      ],
      answers: {
        a: {
          A: { CPA: 0.6, TCPA: '14:55', CRS: 72, SPD: 9.6 },
          B: { CPA: 4.0, TCPA: 'n/a', CRS: 125, SPD: 13.0 },
        },
        b: { SPD: 9.2 },
        c: { CPA: 3.0, TCPA: '15:01' },
        d: { CPA: 3.9, TCPA: '14:29' },
      },
    },
  ];

  global.RNOL_EXERCISES = EXERCISES;
})(typeof window !== 'undefined' ? window : globalThis);
