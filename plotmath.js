/* ============================================================================
   RNOL Manual Plotting — core relative-motion math engine
   Validated against EZS "RNOL Plotting Exercises" worksheet (answers to
   exercises PDF) — Exercise 5a/b/c/d reproduced to within normal hand-
   plotting rounding tolerance (TCPA matched to the exact minute).

   Convention:
     - All positions are {x,y} in nautical miles, own ship fixed at origin.
     - x = East component, y = North component (screen-independent; the
       canvas renderer flips y for drawing).
     - Bearings are TRUE bearings in degrees (0-360), measured clockwise
       from north, plotted directly on the true compass rose — matching
       how the course's maneuvering board / plotting sheet is used.
     - Times are in minutes-since-some-epoch (e.g. minutes since midnight),
       so 15:12 -> 912. Use hmToMin()/minToHm() to convert.
   ========================================================================= */

(function (global) {
  'use strict';

  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;

  // ---- vector helpers --------------------------------------------------
  function v(x, y) { return { x, y }; }
  function add(a, b) { return v(a.x + b.x, a.y + b.y); }
  function sub(a, b) { return v(a.x - b.x, a.y - b.y); }
  function scale(a, k) { return v(a.x * k, a.y * k); }
  function dot(a, b) { return a.x * b.x + a.y * b.y; }
  function cross(a, b) { return a.x * b.y - a.y * b.x; }
  function norm(a) { return Math.hypot(a.x, a.y); }
  function unit(a) { const n = norm(a); return n < 1e-9 ? v(0, 0) : scale(a, 1 / n); }

  // polar (bearing in deg, range in nm) -> xy
  function p2xy(brg, rng) {
    const r = brg * D2R;
    return v(rng * Math.sin(r), rng * Math.cos(r));
  }

  // xy -> bearing in degrees [0,360)
  function bearingOf(pt) {
    let b = Math.atan2(pt.x, pt.y) * R2D;
    b = b % 360;
    if (b < 0) b += 360;
    return b;
  }

  function normDeg(d) { d = d % 360; if (d < 0) d += 360; return d; }

  // shortest signed delta from a to b, in (-180,180]
  function deltaCourse(a, b) {
    let d = normDeg(b - a);
    if (d > 180) d -= 360;
    return d;
  }

  // ---- time helpers ------------------------------------------------------
  function hmToMin(h, m) { return h * 60 + m; }
  function parseHm(s) {
    const m = /^(\d{1,2}):?(\d{2})$/.exec(String(s).trim());
    if (!m) return null;
    return (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) % 1440;
  }
  function minToHm(mins) {
    let m = Math.round(mins) % 1440;
    if (m < 0) m += 1440;
    const h = Math.floor(m / 60), mm = m % 60;
    return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  // ---- core: full plot report (steps 1-9) --------------------------------
  // plot1/plot2: {t: minutes, brg: deg, rng: nm}
  // own: {crs: deg, spd: kn}
  // Returns X,Y,Z (xy points), relative velocity R (nm/min, vector),
  // own true-motion vector removed to get target true vector Tv (nm/h),
  // CPA, TCPA (minutes-since-epoch), CRS, SPD of the echo, plus the
  // foot-of-perpendicular point (for drawing) and t_foot (param 0..1 at X..Y).
  function fullReport(own, plot1, plot2) {
    const X = p2xy(plot1.brg, plot1.rng);
    const Y = p2xy(plot2.brg, plot2.rng);
    const dtMin = plot2.t - plot1.t;
    const dtH = dtMin / 60;
    const XY = sub(Y, X);
    const L2 = dot(XY, XY);
    const R = scale(XY, 1 / dtMin); // nm per minute

    // Degenerate case: zero relative motion (steady bearing AND steady
    // range -> echo is "in company", same true course/speed as own ship).
    // There is no closing/opening; CPA is simply the current range and
    // TCPA is not applicable (flagged via tcpaNA, TCPA = null).
    let CPA, TCPA = null, foot = X, t_foot = 0, tcpaNA = false;
    if (L2 > 1e-9) {
      t_foot = -dot(X, XY) / L2;
      foot = add(X, scale(XY, t_foot));
      CPA = norm(foot);
      TCPA = plot1.t + t_foot * dtMin;
    } else {
      CPA = norm(X);
      tcpaNA = true;
    }

    const ov = p2xy(own.crs, own.spd); // nm/h
    const Z = sub(X, scale(ov, dtH));   // step 7/8: own OPPOSITE course & speed from X
    const Tv = scale(sub(Y, Z), 1 / dtH); // target true velocity, nm/h
    const CRS = bearingOf(Tv);
    const SPD = norm(Tv);
    // CPA already behind us: the closest point on the relative line lies
    // at or before the last plot, so the echo is now opening. The CPA/TCPA
    // values are then history, not a warning.
    const cpaPassed = !tcpaNA && TCPA <= plot2.t + 1e-9;

    return {
      X, Y, Z, R, Tv, foot, t_foot,
      dtMin, dtH,
      t1: plot1.t, t2: plot2.t,
      CPA, TCPA, CRS, SPD, tcpaNA, cpaPassed,
      ownCrs: own.crs, ownSpd: own.spd,
    };
  }

  // Position on the (old) relative track at an absolute time tAbs,
  // extrapolated linearly from the base report's X/R.
  function posOnRelLine(report, tAbs) {
    return add(report.X, scale(report.R, tAbs - report.t1));
  }

  // Generic point-on-line helper for chaining maneuvers: given a reference
  // point/time and a velocity (nm/min), extrapolate to tAbs.
  function posOnLine(point, tRef, velPerMin, tAbs) {
    return add(point, scale(velPerMin, tAbs - tRef));
  }

  // New CPA'/TCPA' given: a pivot point (xy, where the relative track
  // "kinks"), the absolute time at that pivot, and the NEW relative
  // velocity vector R2 (nm per MINUTE, matching R's units).
  function lineReport(pivotPos, pivotTAbs, R2perMin) {
    const L2 = dot(R2perMin, R2perMin);
    if (L2 < 1e-9) return { CPA: norm(pivotPos), TCPA: null, tcpaNA: true, foot: pivotPos, t_foot: 0, cpaPassed: false };
    const t_foot = -dot(pivotPos, R2perMin) / L2;
    const foot = add(pivotPos, scale(R2perMin, t_foot));
    // t_foot < 0: the closest point on the new line lies before the
    // pivot, i.e. after the manoeuvre the echo only opens.
    return { CPA: norm(foot), TCPA: pivotTAbs + t_foot, foot, t_foot, tcpaNA: false, cpaPassed: t_foot < 0 };
  }

  // ---- maneuver: course and/or speed change (own speed/course both free) -
  // Given base report, a pivot absolute time (midpoint of the turn), and
  // the NEW own course/speed, compute the new relative line & CPA'/TCPA'.
  function applyManeuver(report, pivotTAbs, newOwnCrs, newOwnSpd) {
    const pivotPos = posOnRelLine(report, pivotTAbs);
    const ov2 = p2xy(newOwnCrs, newOwnSpd); // nm/h
    const R2_h = sub(report.Tv, ov2);        // nm/h
    const R2 = scale(R2_h, 1 / 60);          // nm/min
    const res = lineReport(pivotPos, pivotTAbs, R2);
    return Object.assign({ pivotPos, newOwnCrs, newOwnSpd, R2 }, res);
  }

  // ---- solve: new own course for a desired CPA' (own speed held constant)
  // side: 'stbd' | 'port' | 'auto' (auto = smallest |course change|)
  // opts.cross: 'astern' | 'ahead' — keep only solutions where own ship
  //   passes astern of / ahead of the target.
  // A side or cross filter that leaves nothing returns [] — it never
  // falls back to the other side silently.
  // Solutions whose new relative speed is below MIN_REL_KN are dropped:
  // own ship then almost matches the target's velocity and the "CPA" lies
  // hours away, which is not a manoeuvre anyone would plot.
  // Returns array of candidate solutions sorted by |course change|, each:
  //   { course, deltaCourse, CPA, TCPA, pivotPos, tangentPoint, side, passes, relSpd }
  const MIN_REL_KN = 1;
  function passesOf(report, lr) {
    // Target ahead of own ship along the target's own course at CPA'
    // means own ship crosses the target's stern.
    return dot(lr.foot, report.Tv) > 0 ? 'astern' : 'ahead';
  }
  function solveCourseForCPA(report, pivotTAbs, ownSpd, desiredCPA, side, opts) {
    side = side || 'auto';
    opts = opts || {};
    const pivotPos = posOnRelLine(report, pivotTAbs);
    const L = norm(pivotPos);
    if (L <= desiredCPA + 1e-9) {
      return []; // pivot already inside/at the desired CPA circle — no tangent
    }
    const beta = Math.acos(desiredCPA / L);
    const thp = Math.atan2(pivotPos.x, pivotPos.y);
    const tangentAngles = [thp + beta, thp - beta];
    const results = [];

    for (const th of tangentAngles) {
      const T = v(desiredCPA * Math.sin(th), desiredCPA * Math.cos(th));
      const newdir = unit(sub(T, pivotPos));
      // Solve A*sin(theta)+B*cos(theta)=C for theta (own course), from
      // requiring (Tv - ownV(theta)) parallel to newdir with ownSpd fixed.
      const A = ownSpd * newdir.y;
      const B = -ownSpd * newdir.x;
      const C = cross(report.Tv, newdir);
      const Rm = Math.hypot(A, B); // == ownSpd
      if (Math.abs(C) > Rm + 1e-9) continue;
      const phi = Math.atan2(B, A);
      const baseAsin = Math.asin(Math.max(-1, Math.min(1, C / Rm)));
      for (const candAngle of [baseAsin, Math.PI - baseAsin]) {
        const th2 = candAngle - phi;
        const thetaDeg = normDeg(th2 * R2D);
        const ov2 = p2xy(thetaDeg, ownSpd);
        const rel = sub(report.Tv, ov2);
        const relN = unit(rel);
        const fwd = dot(relN, newdir);
        if (fwd < 0.999) continue; // must reproduce the SAME-direction tangent line
        const dCourse = deltaCourse(report.ownCrs, thetaDeg);
        const turnSide = dCourse >= 0 ? 'stbd' : 'port';
        const relSpd = norm(rel);
        if (relSpd < MIN_REL_KN) continue;
        const lr = lineReport(pivotPos, pivotTAbs, scale(rel, 1 / 60));
        if (results.some(r => Math.abs(deltaCourse(r.course, thetaDeg)) < 1e-6)) continue;
        results.push({
          course: thetaDeg,
          deltaCourse: dCourse,
          side: turnSide,
          passes: passesOf(report, lr),
          relSpd,
          CPA: lr.CPA,
          TCPA: lr.TCPA,
          pivotPos, tangentPoint: T,
        });
      }
    }

    results.sort((a, b) => Math.abs(a.deltaCourse) - Math.abs(b.deltaCourse));

    let out = results;
    if (opts.cross) out = out.filter(r => r.passes === opts.cross);
    if (side !== 'auto') out = out.filter(r => r.side === side);
    return out;
  }

  // ---- chained maneuver: course change, then revert when the target is
  // ABEAM of the (new) own heading. The revert turn begins `leadMin`
  // minutes before abeam (default 1) and takes `turnMin` minutes, so the
  // pivot is the turn's average instant: abeam - leadMin + turnMin/2.
  // Returns the full chain for drawing + the final CPA/TCPA.
  // NOTE: "abeam" means the TARGET's relative-position vector is
  // perpendicular to OWN SHIP'S HEADING — this is generally a different
  // instant from TCPA' (which is perpendicular to the relative-VELOCITY
  // vector). Conflating the two was a real bug caught while validating
  // Exercise 2c — see RNOL-Errata.md.
  function abeamRevertManeuver(report, pivot1TAbs, crs1, spd1, revertCrs, revertSpd, turnMin, leadMin) {
    if (leadMin == null) leadMin = 1;
    const pos1 = posOnRelLine(report, pivot1TAbs);
    const ov1 = p2xy(crs1, spd1);
    const R1 = scale(sub(report.Tv, ov1), 1 / 60); // nm/min
    const leg1 = lineReport(pos1, pivot1TAbs, R1);

    const hd = p2xy(crs1, 1);
    // position vector perpendicular to heading: dot(pos1 + R1*(t-pivot1), hd) = 0
    const denom = dot(R1, hd);
    const tAbeam = Math.abs(denom) > 1e-9
      ? pivot1TAbs - dot(pos1, hd) / denom
      : pivot1TAbs;

    const pivot2TAbs = tAbeam - leadMin + turnMin / 2;
    const pos2 = posOnLine(pos1, pivot1TAbs, R1, pivot2TAbs);
    const ov2 = p2xy(revertCrs, revertSpd);
    const R2 = scale(sub(report.Tv, ov2), 1 / 60);
    const leg2 = lineReport(pos2, pivot2TAbs, R2);

    return {
      pos1, R1, leg1, tAbeam, pivot2TAbs, pos2, R2, leg2,
      CPA: leg2.CPA, TCPA: leg2.TCPA,
    };
  }

  // ---- solve: new own SPEED for a desired CPA' (own course held constant)
  // Numeric root-find over speed (course direction fixed, speed varies
  // continuously, so unlike the course-solver this is a simple 1D search).
  function solveSpeedForCPA(report, pivotTAbs, ownCrs, desiredCPA, opts) {
    opts = opts || {};
    const spdMin = opts.min != null ? opts.min : 0;
    const spdMax = opts.max != null ? opts.max : 40;
    const steps = opts.steps || 400;
    const pivotPos = posOnRelLine(report, pivotTAbs);
    const dir = p2xy(ownCrs, 1);

    function cpaAt(spd) {
      const ov2 = scale(dir, spd);
      const R2 = scale(sub(report.Tv, ov2), 1 / 60);
      return lineReport(pivotPos, pivotTAbs, R2).CPA;
    }

    const samples = [];
    for (let i = 0; i <= steps; i++) {
      const s = spdMin + (spdMax - spdMin) * i / steps;
      samples.push([s, cpaAt(s) - desiredCPA]);
    }
    const roots = [];
    for (let i = 0; i < samples.length - 1; i++) {
      const [s0, f0] = samples[i], [s1, f1] = samples[i + 1];
      if (f0 === 0) { roots.push(s0); continue; }
      if ((f0 < 0) !== (f1 < 0)) {
        // bisection refine
        let a = s0, b = s1, fa = f0;
        for (let k = 0; k < 40; k++) {
          const m = (a + b) / 2;
          const fm = cpaAt(m) - desiredCPA;
          if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else { b = m; }
        }
        roots.push((a + b) / 2);
      }
    }
    const uniq = [];
    for (const r of roots) if (!uniq.some(u => Math.abs(u - r) < 1e-3)) uniq.push(r);
    uniq.sort((a, b) => Math.abs(a - report.ownSpd) - Math.abs(b - report.ownSpd));
    return uniq.map(spd => {
      const ov2 = scale(dir, spd);
      const R2 = scale(sub(report.Tv, ov2), 1 / 60);
      const lr = lineReport(pivotPos, pivotTAbs, R2);
      return { speed: spd, CPA: lr.CPA, TCPA: lr.TCPA, pivotPos, passes: passesOf(report, lr) };
    });
  }

  // ---- random exercise generator for free practice -----------------------
  function randomExercise(rng) {
    rng = rng || Math.random;
    const pick = (a, b) => a + rng() * (b - a);
    const ownCrs = Math.round(pick(0, 359));
    const ownSpd = Math.round(pick(5, 20) * 10) / 10;
    const t1 = Math.round(pick(0, 23)) * 60 + [0, 6, 12, 18, 24, 30][Math.floor(rng() * 6)];
    const dt = [6, 12, 18, 24][Math.floor(rng() * 4)];
    const brg1 = Math.round(pick(0, 359)) % 360;
    const rng1 = Math.round(pick(4, 14) * 10) / 10;
    // pick a target true course/speed, derive plot2 from physics so it's
    // always a valid, solvable, non-degenerate scenario
    const tgtCrs = Math.round(pick(0, 359));
    const tgtSpd = Math.round(pick(4, 18) * 10) / 10;
    const own = { crs: ownCrs, spd: ownSpd };
    const X = p2xy(brg1, rng1);
    const dtH = dt / 60;
    const ov = p2xy(ownCrs, ownSpd);
    const Z = sub(X, scale(ov, dtH));
    const Tv = p2xy(tgtCrs, tgtSpd);
    const Y = add(Z, scale(Tv, dtH));
    const yr = norm(Y);
    if (yr < 1 || yr > 20) return randomExercise(rng); // retry if off-scale
    // Round to what is shown on screen (whole degrees, 0.1 NM) so the
    // student's plot and the app's answer use the same numbers.
    const plot1 = { t: t1, brg: brg1, rng: rng1 };
    const plot2 = { t: t1 + dt, brg: Math.round(bearingOf(Y)) % 360, rng: Math.round(yr * 10) / 10 };
    // Practice targets should still be closing: retry when the CPA has
    // already passed by the second plot, or when there is no relative motion.
    const chk = fullReport(own, plot1, plot2);
    if (chk.tcpaNA || chk.cpaPassed) return randomExercise(rng);
    return { own, plot1, plot2 };
  }

  global.PlotMath = {
    p2xy, bearingOf, normDeg, deltaCourse,
    add, sub, scale, dot, cross, norm, unit,
    hmToMin, parseHm, minToHm,
    fullReport, posOnRelLine, posOnLine, lineReport,
    applyManeuver, abeamRevertManeuver, solveCourseForCPA, solveSpeedForCPA,
    randomExercise,
  };
})(typeof window !== 'undefined' ? window : globalThis);
