/* ============================================================================
   RNOL Manual Plotting — canvas "maneuvering board" renderer + step engine.
   Depends on plotmath.js (PlotMath global).

   Label convention (matches real chartwork / the student's own convention):
   every plotted point gets a small circle around the dot, then a diagonal
   leader into a short horizontal line — the point's letter goes ABOVE that
   horizontal line, the time goes BELOW it. Course/speed vectors get the
   course written ABOVE the line and the speed BELOW it. CPA/TCPA use the
   same above/below pairing on their own leader.
   ========================================================================= */
(function (global) {
  'use strict';
  const PM = global.PlotMath;

  const COLORS = {
    grid: '#b9c3d6',
    gridFaint: '#dde3ef',
    rose: '#55607a',
    ownHeading: '#2c3550',
    approach: '#1a1f2b',
    cpa: '#1d3f8f',
    own: '#6b7280',
    target: '#1f7a4d',
    newLine: '#c0392b',
    newCpa: '#b9770e',
    circle: '#b9770e',
  };

  function pickRange(maxNm) {
    const niceSteps = [3, 5, 6, 8, 10, 12, 15, 16, 20, 24, 30, 40, 50, 60];
    for (const r of niceSteps) if (maxNm <= r * 0.92) return r;
    return Math.ceil(maxNm / 10) * 10;
  }

  function ringStep(range) {
    if (range <= 6) return 1;
    if (range <= 12) return 2;
    if (range <= 20) return 2;
    if (range <= 40) return 5;
    return 10;
  }

  const FONT = '600 11px -apple-system, Helvetica, Arial, sans-serif';
  const FONT_SUB = '600 8px -apple-system, Helvetica, Arial, sans-serif';

  class PlotBoard {
    constructor(canvas, captionEl, progressEl) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.captionEl = captionEl;
      this.progressEl = progressEl;
      this.steps = [];
      this.idx = -1;
      this.range = 10;
      this.ownCrs = 0;
      this._resizeObserver = new ResizeObserver(() => this.render());
      this._resizeObserver.observe(canvas);
    }

    setScenario(points, rangeHint) {
      let maxNm = 1;
      for (const p of points) maxNm = Math.max(maxNm, PM.norm(p));
      this.range = rangeHint || pickRange(maxNm);
    }

    // The own-ship triangle at the centre is rotated to point along this
    // course — it used to always point "up" regardless of own course,
    // which silently contradicted the heading line drawn right next to
    // it whenever own course wasn't 0°.
    setOwnCourse(crsDeg) {
      this.ownCrs = crsDeg || 0;
    }

    setSteps(steps) {
      this.steps = steps;
      this.idx = steps.length ? 0 : -1;
      this.render();
    }

    next() { if (this.idx < this.steps.length - 1) { this.idx++; this.render(); } }
    prev() { if (this.idx > 0) { this.idx--; this.render(); } }
    gotoLast() { this.idx = this.steps.length - 1; this.render(); }
    gotoFirst() { this.idx = this.steps.length ? 0 : -1; this.render(); }

    _api() {
      const self = this;
      const cnv = this.canvas;
      const dpr = Math.max(1, global.devicePixelRatio || 1);
      const Wcss = cnv.clientWidth || 560, Hcss = cnv.clientHeight || 560;
      if (cnv.width !== Math.round(Wcss * dpr) || cnv.height !== Math.round(Hcss * dpr)) {
        cnv.width = Math.round(Wcss * dpr);
        cnv.height = Math.round(Hcss * dpr);
      }
      const ctx = this.ctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = Wcss, H = Hcss;
      const cx = W / 2, cy = H / 2;
      const pxPerNm = (Math.min(W, H) / 2 * 0.90) / self.range;

      function toPx(pt) { return { x: cx + pt.x * pxPerNm, y: cy - pt.y * pxPerNm }; }

      function line(a, b, color, width, dash) {
        const A = toPx(a), B = toPx(b);
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = width || 1.6;
        if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.restore();
      }

      function rayThrough(p, dir, color, width, dash) {
        const n = PM.unit(dir);
        const big = self.range * 3;
        const a = PM.add(p, PM.scale(n, -big));
        const b = PM.add(p, PM.scale(n, big));
        line(a, b, color, width, dash);
      }

      function arrow(from, to, color, width) {
        line(from, to, color, width);
        const A = toPx(from), B = toPx(to);
        const ang = Math.atan2(B.y - A.y, B.x - A.x);
        const hs = 8;
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(B.x, B.y);
        ctx.lineTo(B.x - hs * Math.cos(ang - 0.4), B.y - hs * Math.sin(ang - 0.4));
        ctx.lineTo(B.x - hs * Math.cos(ang + 0.4), B.y - hs * Math.sin(ang + 0.4));
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      function dot(p, color, r) {
        const P = toPx(p);
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(P.x, P.y, r || 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }

      function label(p, text, color, dx, dy) {
        const P = toPx(p);
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = FONT;
        ctx.textBaseline = 'middle';
        ctx.fillText(text, P.x + (dx != null ? dx : 7), P.y + (dy != null ? dy : -7));
        ctx.restore();
      }

      // Draws "main" then a smaller "sub" suffix right after it, at the
      // given anchor (x,y), honouring ctx.textAlign/textBaseline as set by
      // the caller. Used for fix letters with a ship/target suffix (X, XA…).
      function mainSub(x, y, main, sub, color, align) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = FONT;
        const mw = ctx.measureText(main).width;
        let startX = x;
        if (align === 'right') startX = x - mw - (sub ? 5 : 0);
        else if (align === 'center') startX = x - (mw + (sub ? 5 : 0)) / 2;
        ctx.textAlign = 'left';
        ctx.fillText(main, startX, y);
        if (sub) {
          ctx.font = FONT_SUB;
          ctx.fillText(sub, startX + mw + 0.5, y + 3);
        }
        ctx.restore();
      }

      // ---- chartwork fix marker: circle round the dot, diagonal into a
      // short horizontal leader, point letter ABOVE the horizontal, time
      // (or any second line) BELOW it. ----
      function fix(p, mainLabel, subLabel, belowText, color, opts) {
        opts = opts || {};
        const P = toPx(p);
        const dirX = (P.x > W * 0.62) ? -1 : 1;
        const dirY = (P.y < H * 0.32) ? 1 : -1;
        const diagLen = opts.diagLen || 8, horizLen = opts.horizLen || 15;
        const mid = { x: P.x + dirX * diagLen, y: P.y + dirY * diagLen };
        const end = { x: mid.x + dirX * horizLen, y: mid.y };

        ctx.save();
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.3; ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(P.x, P.y, 3.4, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(P.x, P.y, 1.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(mid.x, mid.y); ctx.lineTo(end.x, end.y); ctx.stroke();
        ctx.restore();

        const tx = dirX > 0 ? mid.x + 2 : mid.x - 2;
        const align = dirX > 0 ? 'left' : 'right';
        ctx.save();
        ctx.textBaseline = 'alphabetic';
        mainSub(tx, mid.y - 3, mainLabel, subLabel, color, align);
        ctx.restore();
        if (belowText) {
          ctx.save();
          ctx.fillStyle = color;
          ctx.font = FONT_SUB;
          ctx.textAlign = align;
          ctx.textBaseline = 'hanging';
          ctx.fillText(belowText, tx, mid.y + 3);
          ctx.restore();
        }
      }

      // ---- course-above / speed-below label centred on a vector line ----
      function vectorLabel(from, to, aboveText, belowText, color) {
        const A = toPx(from), B = toPx(to);
        const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
        ctx.save();
        ctx.fillStyle = color; ctx.font = FONT; ctx.textAlign = 'center';
        if (aboveText) { ctx.textBaseline = 'bottom'; ctx.fillText(aboveText, mx, my - 3); }
        if (belowText) { ctx.textBaseline = 'top'; ctx.fillText(belowText, mx, my + 3); }
        ctx.restore();
      }

      function circle(radiusNm, color, dash) {
        const r = radiusNm * pxPerNm;
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 1.4;
        if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      function tickMark(p, color) {
        const P = toPx(p);
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(P.x - 5, P.y); ctx.lineTo(P.x + 5, P.y);
        ctx.moveTo(P.x, P.y - 5); ctx.lineTo(P.x, P.y + 5);
        ctx.stroke();
        ctx.restore();
      }

      return {
        ctx, W, H, cx, cy, pxPerNm, toPx,
        line, rayThrough, arrow, dot, label, fix, vectorLabel, circle, tickMark,
        colors: COLORS, range: self.range,
      };
    }

    _drawGrid(api) {
      const { ctx, cx, cy, pxPerNm, range } = api;
      const rStep = ringStep(range);
      // range rings
      for (let r = rStep; r <= range + 0.001; r += rStep) {
        ctx.save();
        ctx.strokeStyle = COLORS.gridFaint;
        ctx.setLineDash([2, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, r * pxPerNm, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      // outer solid rim
      ctx.save();
      ctx.strokeStyle = COLORS.rose; ctx.lineWidth = 1.6; ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(cx, cy, range * pxPerNm, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      // radial spokes every 30 deg (faint) + tick marks every 10deg at rim
      for (let d = 0; d < 360; d += 10) {
        const r = d * Math.PI / 180;
        const outer = range * pxPerNm;
        const x2 = cx + outer * Math.sin(r), y2 = cy - outer * Math.cos(r);
        if (d % 30 === 0) {
          ctx.save();
          ctx.strokeStyle = COLORS.gridFaint; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.restore();
        }
        const tin = outer - (d % 30 === 0 ? 9 : 5);
        const x1 = cx + tin * Math.sin(r), y1 = cy - tin * Math.cos(r);
        ctx.save();
        ctx.strokeStyle = COLORS.rose; ctx.lineWidth = d % 30 === 0 ? 1.6 : 1;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
        if (d % 30 === 0) {
          const lr = outer - 20;
          const lx = cx + lr * Math.sin(r), ly = cy - lr * Math.cos(r);
          ctx.save();
          ctx.fillStyle = COLORS.rose;
          ctx.font = '600 10.5px -apple-system, Helvetica, Arial, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(d).padStart(3, '0'), lx, ly);
          ctx.restore();
        }
      }
      // crosshair N-S / E-W through centre
      ctx.save();
      ctx.strokeStyle = COLORS.gridFaint; ctx.lineWidth = 1.2; ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(cx, cy - range * pxPerNm); ctx.lineTo(cx, cy + range * pxPerNm);
      ctx.moveTo(cx - range * pxPerNm, cy); ctx.lineTo(cx + range * pxPerNm, cy);
      ctx.stroke();
      ctx.restore();
      // Own ship is just the crosshair intersection — no ship icon. None
      // of the course's own plotting-sheet slides show one; the earlier
      // "always-pointing-up" triangle was my own invented addition, not
      // part of the taught notation.
    }

    render() {
      const api = this._api();
      const { ctx, W, H } = api;
      ctx.clearRect(0, 0, W, H);
      this._drawGrid(api);
      for (let i = 0; i <= this.idx && i < this.steps.length; i++) {
        try { this.steps[i].draw(api); } catch (e) { /* ignore draw errors for robustness */ }
      }
      if (this.captionEl) {
        this.captionEl.innerHTML = this.idx >= 0 && this.steps[this.idx]
          ? this.steps[this.idx].caption : '<span class="muted">No steps loaded.</span>';
      }
      if (this.progressEl) {
        this.progressEl.textContent = this.steps.length
          ? `Step ${this.idx + 1} / ${this.steps.length}` : '';
      }
    }
  }

  // ---- step builders -------------------------------------------------

  function fmtHm(t) { return PM.minToHm(t); }
  function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function fmt0(n) { return String(Math.round(n)).padStart(3, '0'); }

  function buildFullReportSteps(own, plot1, plot2, label) {
    const rep = PM.fullReport(own, plot1, plot2);
    const { X, Y, Z, foot, CPA, TCPA, CRS, SPD, tcpaNA } = rep;
    const sub = label || null; // ship/target suffix, e.g. "A" -> XA, YA, ZA
    const crsTxt = fmt0(own.crs) + '°', spdTxt = own.spd + ' kn';
    const steps = [
      {
        caption: `<b>Step 1</b> — Draw your own heading line through the centre (own course <b>${fmt0(own.crs)}°</b>, speed <b>${own.spd} kn</b>). Course above the line, speed below — as always.`,
        draw(api) {
          api.rayThrough({ x: 0, y: 0 }, PM.p2xy(own.crs, 1), api.colors.ownHeading, 2, [6, 4]);
          api.vectorLabel({ x: 0, y: 0 }, PM.p2xy(own.crs, api.range * 0.55), crsTxt, spdTxt, api.colors.ownHeading);
        }
      },
      {
        caption: `<b>Step 2</b> — Plot the first bearing &amp; range (mark <b>X</b>): ${fmtHm(plot1.t)} — ${fmt0(plot1.brg)}° / ${fmt1(plot1.rng)}′. Letter above the leader, time below.`,
        draw(api) {
          api.line({ x: 0, y: 0 }, X, api.colors.grid, 1, [2, 3]);
          api.fix(X, 'X', sub, fmtHm(plot1.t), api.colors.approach);
        }
      },
      {
        caption: `<b>Step 3</b> — Plot the last bearing &amp; range (mark <b>Y</b>): ${fmtHm(plot2.t)} — ${fmt0(plot2.brg)}° / ${fmt1(plot2.rng)}′. Use at least ${plot2.t - plot1.t} min between plots — the longer the better.`,
        draw(api) {
          api.line({ x: 0, y: 0 }, Y, api.colors.grid, 1, [2, 3]);
          api.fix(Y, 'Y', sub, fmtHm(plot2.t), api.colors.approach);
        }
      },
      {
        caption: `<b>Step 4</b> — Connect <b>X→Y</b> and extend the line well past both ends. This is the <b>relative approach line</b> — the echo's track as it appears on your radar.`,
        draw(api) { api.rayThrough(X, PM.sub(Y, X), api.colors.approach, 2.2); }
      },
      {
        caption: tcpaNA
          ? `<b>Step 5</b> — Steady bearing <i>and</i> steady range: the echo isn't moving on the relative plot at all (it's in company with you). The perpendicular distance from the centre is simply the current range: <b>CPA = ${fmt1(CPA)}′</b>.`
          : `<b>Step 5</b> — Drop a perpendicular from the centre (own ship) to the approach line. That distance is the <b>CPA = ${fmt1(CPA)} NM</b>. CPA above the leader, TCPA below.`,
        draw(api) {
          api.line({ x: 0, y: 0 }, foot, api.colors.cpa, 2, [1, 0]);
          api.fix(foot, 'CPA ' + fmt1(CPA) + '′', null, tcpaNA ? null : fmtHm(TCPA), api.colors.cpa, { horizLen: 20 });
        }
      },
      {
        caption: tcpaNA
          ? `<b>Step 6</b> — Since there's no closure, <b>TCPA does not apply</b> — the range simply stays constant.`
          : `<b>Step 6</b> — Using the relative speed (X→Y over ${plot2.t - plot1.t} min), extrapolate with dividers to find the time of closest approach: <b>TCPA = ${fmtHm(TCPA)}</b>.`,
        draw() { /* TCPA already shown below the CPA leader in step 5 */ }
      },
      {
        caption: `<b>Step 7</b> — From <b>X</b>, draw your own ship's <u>opposite</u> course &amp; speed (reciprocal of ${fmt0(own.crs)}°, same ${own.spd} kn, same Δt). This gives point <b>Z</b>.`,
        draw(api) {
          api.arrow(X, Z, api.colors.own, 2);
          api.fix(Z, 'Z', sub, null, api.colors.own);
        }
      },
      {
        caption: `<b>Step 8</b> — Z marks your own ship's reciprocal run over the same time interval as X→Y.`,
        draw() { /* Z already drawn in step 7 — this caption reinforces it */ }
      },
      {
        caption: `<b>Step 9</b> — Connect <b>Z→Y</b>: direction gives the echo's <b>true course</b>, length/Δt gives its <b>true speed</b>. Course above the line, speed below. Result: <b>CRS ${fmt0(CRS)}°, SPD ${fmt1(SPD)} kn</b>.`,
        draw(api) {
          api.arrow(Z, Y, api.colors.target, 2.4);
          api.vectorLabel(Z, Y, fmt0(CRS) + '°', fmt1(SPD) + ' kn', api.colors.target);
        }
      },
    ];
    return { steps, report: rep };
  }

  function buildManeuverSteps(report, pivotT, opts) {
    // opts: { kind:'course'|'speed'|'solveCourse'|'solveSpeed', newCrs, newSpd,
    //         desiredCPA, side, sub }
    const pivotPos = PM.posOnRelLine(report, pivotT);
    const sub = opts.sub || null;
    const steps = [{
      caption: `<b>Pivot</b> — mark point <b>P</b> on the existing approach line at the average manoeuvre time <b>${fmtHm(pivotT)}</b> (the midpoint of the turn/speed-change duration).`,
      draw(api) { api.fix(pivotPos, 'P', sub, fmtHm(pivotT), api.colors.circle); }
    }];

    let finalCourse, finalSpeed, finalCPA, finalTCPA, R2perMin, tangentPoint = null, circleR = null;

    if (opts.kind === 'course' || opts.kind === 'speed') {
      finalCourse = opts.kind === 'course' ? opts.newCrs : report.ownCrs;
      finalSpeed = opts.kind === 'speed' ? opts.newSpd : report.ownSpd;
      const man = PM.applyManeuver(report, pivotT, finalCourse, finalSpeed);
      finalCPA = man.CPA; finalTCPA = man.TCPA; R2perMin = man.R2;
    } else if (opts.kind === 'solveCourse') {
      const sols = PM.solveCourseForCPA(report, pivotT, report.ownSpd, opts.desiredCPA, opts.side || 'auto');
      const best = sols[0];
      if (best) {
        finalCourse = best.course; finalSpeed = report.ownSpd;
        finalCPA = best.CPA; finalTCPA = best.TCPA;
        tangentPoint = best.tangentPoint; circleR = opts.desiredCPA;
        R2perMin = PM.scale(PM.sub(report.Tv, PM.p2xy(finalCourse, finalSpeed)), 1 / 60);
      }
    } else if (opts.kind === 'solveSpeed') {
      const sols = PM.solveSpeedForCPA(report, pivotT, report.ownCrs, opts.desiredCPA);
      const best = sols[0];
      if (best) {
        finalCourse = report.ownCrs; finalSpeed = best.speed;
        finalCPA = best.CPA; finalTCPA = best.TCPA;
        R2perMin = PM.scale(PM.sub(report.Tv, PM.p2xy(finalCourse, finalSpeed)), 1 / 60);
      }
    }

    if (circleR != null) {
      steps.push({
        caption: `<b>Desired CPA circle</b> — draw a circle of radius <b>${fmt1(circleR)} NM</b> around own ship, then a tangent line from P to that circle (keeping the same passing side as the original situation).`,
        draw(api) {
          api.circle(circleR, api.colors.circle, [4, 3]);
          if (tangentPoint) api.fix(tangentPoint, 'T', sub, null, api.colors.circle);
        }
      });
    }

    if (R2perMin) {
      steps.push({
        caption: `<b>New relative approach line</b> — through P, continuing tangent to the circle (or in the new course/speed direction). This replaces the old approach line from the moment of the manoeuvre onward.`,
        draw(api) { api.rayThrough(pivotPos, R2perMin, api.colors.newLine, 2.2, [9, 5]); }
      });
      const lr = PM.lineReport(pivotPos, pivotT, R2perMin);
      steps.push({
        caption: `<b>New CPA′/TCPA′</b> — drop a perpendicular from own ship to the new line: <b>CPA′ = ${fmt1(lr.CPA)} NM</b>, <b>TCPA′ = ${fmtHm(lr.TCPA)}</b>. CPA′ above the leader, TCPA′ below.`,
        draw(api) {
          api.line({ x: 0, y: 0 }, lr.foot, api.colors.newCpa, 2);
          api.fix(lr.foot, 'CPA′ ' + fmt1(lr.CPA) + '′', null, fmtHm(lr.TCPA), api.colors.newCpa, { horizLen: 22 });
        }
      });
    }

    steps.push({
      caption: finalCourse != null
        ? `<b>Result</b> — new own course <b>${fmt0(finalCourse)}°</b>, speed <b>${fmt1(finalSpeed)} kn</b> → <b>CPA′ ${fmt1(finalCPA)} NM</b>, <b>TCPA′ ${fmtHm(finalTCPA)}</b>.`
        : `<b>No solution</b> — the requested CPA can't be met from this pivot point (own ship would already be inside that radius).`,
      draw() {}
    });

    return { steps, result: { course: finalCourse, speed: finalSpeed, CPA: finalCPA, TCPA: finalTCPA } };
  }

  global.PlotBoard = PlotBoard;
  global.PlotSteps = { buildFullReportSteps, buildManeuverSteps, pickRange };
})(typeof window !== 'undefined' ? window : globalThis);
