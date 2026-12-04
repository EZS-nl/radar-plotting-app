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

    setSteps(steps, startIdx) {
      this.steps = steps;
      this.idx = steps.length ? Math.min(Math.max(startIdx || 0, 0), steps.length - 1) : -1;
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

      // ---- chartwork arrowhead convention (as on the cheat sheet) ----
      // single: an original line or vector; double: a transferred line.
      function chevronPx(tip, dirPx, color, offset) {
        const n = PM.unit(dirPx);
        const perp = { x: -n.y, y: n.x };
        const size = 8;
        const base = PM.sub(tip, PM.scale(n, offset || 0));
        const back = PM.sub(base, PM.scale(n, size));
        const p1 = PM.add(back, PM.scale(perp, size * 0.52));
        const p2 = PM.sub(back, PM.scale(perp, size * 0.52));
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.setLineDash([]);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(base.x, base.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        ctx.restore();
      }
      function arrowsAt(tipNm, dirNm, color, mode) {
        if (!mode) return;
        const T = toPx(tipNm), F = toPx(PM.sub(tipNm, dirNm));
        const d = PM.sub(T, F);
        chevronPx(T, d, color, 0);
        if (mode === 'double') chevronPx(T, d, color, 8);
      }

      // Visible part of the line p + s*n inside the board's rim (s range).
      function clipToRim(p, n) {
        const R = self.range;
        const b = PM.dot(p, n), c = PM.dot(p, p) - R * R;
        const disc = b * b - c;
        if (disc <= 0) return null;
        const r = Math.sqrt(disc);
        return [-b - r, -b + r];
      }

      // Infinite line through p. arrows: null | 'single' | 'double' —
      // drawn just inside the rim in the direction of `dir`.
      function rayThrough(p, dir, color, width, dash, arrows) {
        const n = PM.unit(dir);
        const big = self.range * 3;
        const a = PM.add(p, PM.scale(n, -big));
        const b = PM.add(p, PM.scale(n, big));
        line(a, b, color, width, dash);
        if (!arrows) return;
        const span = clipToRim(p, n);
        if (!span) return;
        const tip = PM.add(p, PM.scale(n, span[1] - self.range * 0.06));
        arrowsAt(tip, n, color, arrows);
      }

      // One-directional ray from p, `len` NM long (e.g. own heading from
      // the centre, or the reciprocal course from X).
      function rayFrom(p, dir, len, color, width, dash, arrows) {
        const n = PM.unit(dir);
        const b = PM.add(p, PM.scale(n, len));
        line(p, b, color, width, dash);
        arrowsAt(b, n, color, arrows === undefined ? 'single' : arrows);
      }

      // Segment a->b with an arrowhead at b.
      function seg(a, b, color, width, dash, arrows) {
        line(a, b, color, width, dash);
        if (arrows) arrowsAt(b, PM.sub(b, a), color, arrows);
      }

      function arc(center, from, to, color) {
        const C = toPx(center), A = toPx(from), B = toPx(to);
        const r = Math.hypot(A.x - C.x, A.y - C.y);
        const a0 = Math.atan2(A.y - C.y, A.x - C.x), a1 = Math.atan2(B.y - C.y, B.x - C.x);
        let d = a1 - a0;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(C.x, C.y, r, a0, a0 + d, d < 0); ctx.stroke();
        ctx.restore();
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
        const dirX = opts.dirX || ((P.x > W * 0.62) ? -1 : 1);
        const dirY = opts.dirY || ((P.y < H * 0.32) ? 1 : -1);
        const diagLen = opts.diagLen || 8, horizLen = opts.horizLen || 15;
        const mid = { x: P.x + dirX * diagLen, y: P.y + dirY * diagLen };
        const end = { x: mid.x + dirX * horizLen, y: mid.y };

        ctx.save();
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.3; ctx.setLineDash([]);
        if (!opts.noDot) {
          ctx.beginPath(); ctx.arc(P.x, P.y, 3.4, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(P.x, P.y, 1.4, 0, Math.PI * 2); ctx.fill();
        }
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

      function circle(radiusNm, color, dash, centerNm) {
        const r = radiusNm * pxPerNm;
        const C = centerNm ? toPx(centerNm) : { x: cx, y: cy };
        ctx.save();
        ctx.strokeStyle = color; ctx.lineWidth = 1.4;
        if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(C.x, C.y, r, 0, Math.PI * 2); ctx.stroke();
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
        line, rayThrough, rayFrom, seg, arc, arrowsAt, arrow, dot, label, fix, vectorLabel, circle, tickMark,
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
      let failed = false;
      for (let i = 0; i <= this.idx && i < this.steps.length; i++) {
        try { this.steps[i].draw(api, this.idx); } catch (e) {
          // Don't hide it: a step that silently draws nothing looks like
          // a plotting mistake to the student.
          failed = true;
          console.error('PlotBoard: step ' + (i + 1) + ' failed to draw', e);
        }
      }
      if (this.captionEl) {
        this.captionEl.innerHTML = (this.idx >= 0 && this.steps[this.idx]
          ? this.steps[this.idx].caption : '<span class="muted">No steps loaded.</span>')
          + (failed ? '<div class="note">⚠ Part of this drawing failed — please report it.</div>' : '');
      }
      if (this.progressEl) {
        this.progressEl.textContent = this.steps.length
          ? `Step ${this.idx + 1} / ${this.steps.length}` : '';
      }
    }
  }

  // ---- step builders -------------------------------------------------
  // Step texts and order follow the RNOL cheat sheet (feature/cheatsheet
  // branch), which was checked line by line against the course slides:
  // own heading from the centre only; X; reciprocal from X (line only);
  // mark Z at the measured distance; Y; X→Y; CPA; TCPA; Z→Y transferred
  // to the centre for the course, measured with dividers for the speed.

  function fmtHm(t) { return t == null ? 'n/a' : PM.minToHm(t); }
  function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function fmt0(n) { return String(Math.round(n) % 360).padStart(3, '0'); }
  function nm(n) { return fmt1(n) + ' NM'; }
  // Distances inside a sum shown on screen get two decimals, so that the
  // sum adds up (1.38 × 5 = 6.9, where 1.4 × 5 would not).
  function fmt2(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function nm2(n) { return fmt2(n) + ' NM'; }
  // Bearings as given on the worksheet: 225.5° stays 225.5°.
  function fmtBrg(b) { return Math.abs(b - Math.round(b)) < 1e-9 ? fmt0(b) : String(Math.round(b * 10) / 10).padStart(5, '0'); }
  function fmtMin(m) { return String(Math.round(Math.abs(m))); }
  const COMPASS8 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function compass8(brg) { return COMPASS8[Math.round(PM.normDeg(brg) / 45) % 8]; }
  function fmtNum(n) { return String(Math.round(n * 10) / 10); }
  function lcFirst(str) { return str.charAt(0).toLowerCase() + str.slice(1); }
  // 4 of 12 min → "a third"; anything without a plain name stays "5/12".
  function fraction(part, whole) {
    const names = { '1/2': 'half', '1/3': 'a third', '2/3': 'two thirds', '1/4': 'a quarter', '3/4': 'three quarters', '1/6': 'a sixth', '5/6': 'five sixths' };
    const p = Math.round(part), w = Math.round(whole);
    if (Math.abs(part - p) > 1e-6 || Math.abs(whole - w) > 1e-6) return `${fmtNum(part)}/${fmtNum(whole)}`;
    const g = (a, b) => b ? g(b, a % b) : a;
    const k = g(p, w), key = `${p / k}/${w / k}`;
    return names[key] || key;
  }
  const CPA_ZERO = 0.05; // below this the line runs through own ship: CPA 0.0 NM

  // "1.38 × 60/12" plus "=" when the rounded figures give the shown speed
  // exactly, "≈" when the second decimal still shows through.
  function speedSum(dist, dtMin, spd) {
    const exact = fmt1(Number(fmt2(dist)) * 60 / dtMin) === fmt1(spd);
    return `${fmt2(dist)} × 60/${dtMin} ${exact ? '=' : '≈'}`;
  }

  // "Set dividers to X→Y (3.00 NM = 12 min) and step off from Y to the
  // foot (8.00 NM): 8.00 ÷ 3.00 × 12 ≈ 32 min after 16:41". runDist is the
  // relative run over dtMin, dist the distance stepped off, mins the
  // signed time from the reference point (negative: back, before it).
  function stepOff(runName, runDist, dtMin, fromName, toName, dist, mins, tRef) {
    const back = mins < 0;
    return `Set dividers to <b>${runName}</b> (${nm2(runDist)} = ${dtMin} min) and step off ${back ? 'back ' : ''}from <b>${fromName}</b> to ${toName} (${nm2(dist)}): ` +
      `${fmt2(dist)} ÷ ${fmt2(runDist)} × ${dtMin} ≈ ${fmtMin(mins)} min ${back ? 'before' : 'after'} ${fmtHm(tRef)}`;
  }

  // Leader on the transferred course line, near its outer end (course
  // above, speed below) — the same place as on the cheat sheet.
  function courseLeader(api, dir, crsTxt, spdTxt, color) {
    const tip = PM.scale(PM.unit(dir), api.range * 0.80);
    api.fix(tip, crsTxt, null, spdTxt, color, { noDot: true, horizLen: 18 });
  }

  // opts.midPlots: plots between the first and the last (worksheet
  // exercises give three); they are checked against X→Y in step 5.
  function buildFullReportSteps(own, plot1, plot2, label, opts) {
    opts = opts || {};
    const rep = PM.fullReport(own, plot1, plot2);
    const { X, Y, Z, foot, CPA, TCPA, CRS, SPD, tcpaNA, cpaPassed, dtMin } = rep;
    const sub = label || null; // ship/target suffix, e.g. "A" -> XA, YA, ZA
    const O = { x: 0, y: 0 };
    const ownDist = own.spd * dtMin / 60;
    const zyDist = PM.norm(PM.sub(Y, Z));
    const xyDist = PM.norm(PM.sub(Y, X));
    const cpaZero = !tcpaNA && CPA < CPA_ZERO;
    const steadyBrg = Math.abs(PM.deltaCourse(plot1.brg, plot2.brg)) < 0.5;
    const closing = plot2.rng < plot1.rng;
    const midPlots = opts.midPlots || [];
    const midPts = midPlots.map(p => PM.p2xy(p.brg, p.rng));
    const plotTxt = p => `${fmtHm(p.t)}, ${fmtBrg(p.brg)}°/${nm(p.rng)}`;

    let step5 = `<b>5.</b> Plot the <b>last</b> bearing/range → mark <b>Y</b>: ${fmtHm(plot2.t)} — ${fmtBrg(plot2.brg)}° / ${nm(plot2.rng)}.`;
    if (midPlots.length) {
      step5 += ` Plot the middle one${midPlots.length > 1 ? 's' : ''} too (${midPlots.map(plotTxt).join('; ')}): ` +
        (tcpaNA ? `it lands on X as well.` : `it should fall on the line X→Y. If it doesn't, the target is manoeuvring and the report isn't valid.`);
    }
    if (tcpaNA) step5 += ` <b>Y lands exactly on X.</b>`;

    let step6;
    if (tcpaNA) {
      step6 = `<b>6.</b> Y lies on X: there is <b>no relative approach line</b>. The echo isn't moving relative to you.`;
    } else if (cpaPassed) {
      step6 = `<b>6.</b> Connect <b>X→Y</b> and extend it past Y, and <b>back past X</b> as well. The range is opening, so CPA may already lie between X and Y, or behind X. This is the <b>relative approach line</b>.`;
    } else {
      step6 = `<b>6.</b> Connect <b>X→Y</b> and extend it well past Y, ${cpaZero ? 'on through' : 'beyond'} the centre. The echo moves from X towards Y, so CPA lies ahead of Y. This is the <b>relative approach line</b>.`;
    }

    let step7;
    if (tcpaNA) {
      step7 = `<b>7.</b> Steady bearing <i>and</i> steady range: the echo doesn't move on the relative plot (it's in company with you). The CPA is simply the current range: <b>CPA = ${nm(CPA)}</b>.`;
    } else if (cpaZero) {
      step7 = `<b>7.</b> The approach line runs straight through the centre (${steadyBrg ? `steady bearing ${fmtBrg(plot2.brg)}°` : 'bearing almost steady'}, range ${closing ? 'closing' : 'opening'}), so there is no perpendicular to drop: <b>CPA = 0.0 NM</b>${closing ? ', collision course' : ''}.`;
    } else {
      step7 = `<b>7.</b> Drop a perpendicular from the centre to that line → <b>CPA = ${nm(CPA)}</b> (above the leader).` +
        (cpaPassed ? ` <b>Note:</b> the foot of the perpendicular lies at or before <b>Y</b> (between X and Y, or behind X). The closest point is already <u>past</u> and the echo is opening.` : '');
    }

    let step8;
    if (tcpaNA) {
      step8 = `<b>8.</b> There's no closing speed, so <b>TCPA does not apply</b> — the range stays constant.`;
    } else {
      const toFoot = TCPA - plot2.t;
      step8 = `<b>8.</b> ` + stepOff('X→Y', xyDist, dtMin, 'Y', cpaZero ? 'the centre' : 'the foot of the perpendicular',
        PM.norm(PM.sub(foot, Y)), toFoot, plot2.t) + ` → <b>TCPA = ${fmtHm(TCPA)}</b> (below the leader).` +
        (cpaPassed ? ` That time is already behind you.` : '');
    }

    let step9 = `<b>9.</b> Connect <b>Z→Y</b>: ${nm2(zyDist)} in ${dtMin} min → ${speedSum(zyDist, dtMin, SPD)} <b>SPD ${fmt1(SPD)} kn</b>. Then transfer that direction to the centre, parallel, and read the <b>course</b> off the rose: <b>CRS ${fmt0(CRS)}°</b>.`;
    if (tcpaNA) step9 += ` That is <b>exactly own course and speed</b>: the target is in company.`;
    const steps = [
      {
        caption: `<b>1.</b> Draw own <b>heading</b> from the centre — a ray in the course direction only, not a line through the centre (<b>${fmt0(own.crs)}°</b>, <b>${own.spd} kn</b>). Course above, speed below.`,
        draw(api) {
          api.rayFrom(O, PM.p2xy(own.crs, 1), api.range * 0.92, api.colors.ownHeading, 1.6, [6, 4], 'single');
          courseLeader(api, PM.p2xy(own.crs, 1), fmt0(own.crs) + '°', own.spd + ' kn', api.colors.ownHeading);
        }
      },
      {
        caption: `<b>2.</b> Plot the <b>first</b> bearing/range → mark <b>X</b>: ${fmtHm(plot1.t)} — ${fmtBrg(plot1.brg)}° / ${nm(plot1.rng)} (always note the time).`,
        draw(api) {
          api.line(O, X, api.colors.grid, 1, [2, 3]);
          api.fix(X, 'X', sub, fmtHm(plot1.t), api.colors.approach);
        }
      },
      {
        caption: `<b>3.</b> From <b>X</b>, draw own ship's <u>opposite</u> course (${fmt0(own.crs + 180)}°) — just the line, longer than needed. The distance isn't measured off yet, so Z's place isn't known.`,
        draw(api) {
          api.rayFrom(X, PM.p2xy(own.crs + 180, 1), Math.max(ownDist * 1.6, 0.5), api.colors.own, 1.6, null, 'single');
        }
      },
      {
        caption: `<b>4.</b> Convert own speed to a <u>distance</u> over the same Δt as X→Y: ${own.spd} kn × ${dtMin}/60 h = <b>${nm(ownDist)}</b>. Measure that off along the line with dividers → mark <b>Z</b>.`,
        draw(api) {
          api.fix(Z, 'Z', sub, null, api.colors.own);
        }
      },
      {
        caption: step5,
        draw(api) {
          midPts.forEach(m => api.dot(m, api.colors.approach, 3));
          api.line(O, Y, api.colors.grid, 1, [2, 3]);
          api.fix(Y, 'Y', sub, fmtHm(plot2.t), api.colors.approach);
        }
      },
      {
        caption: step6,
        draw(api) { api.rayThrough(X, PM.sub(Y, X), api.colors.approach, 2.2, null, 'single'); }
      },
      {
        caption: step7,
        draw(api, shownIdx) {
          api.line(O, foot, api.colors.cpa, 2);
          // TCPA appears below the leader only once step 8 is on screen
          // (shownIdx = the step the board is showing). Steps appended
          // after these nine (a manoeuvre) count as "after step 8" too.
          const showT = !tcpaNA && shownIdx >= 7;
          api.fix(foot, 'CPA ' + nm(CPA), null, showT ? fmtHm(TCPA) : null, api.colors.cpa, { horizLen: 20 });
        }
      },
      {
        caption: step8,
        draw() { /* TCPA is written under the CPA leader from this step on */ }
      },
      {
        caption: step9,
        draw(api) {
          api.seg(Z, Y, api.colors.target, 2.4, null, 'single');
          if (SPD > 0.05) {
            const d = PM.sub(Y, Z);
            api.rayFrom(O, d, api.range * 0.92, api.colors.target, 1.4, [6, 4], 'double');
            courseLeader(api, d, fmt0(CRS) + '°', fmt1(SPD) + ' kn', api.colors.target);
          }
        }
      },
    ];
    return { steps, report: rep, points: [X, Y, Z, foot] };
  }

  // Existing plot as the starting frame for a manoeuvre: Z–X (in the same
  // X→Z direction as the full report), X, Y, the relative approach line
  // X→Y extended past Y, and the pivot P on it. The approach line is drawn
  // exactly as in the full report (step 6): P is plotted on it, so it must
  // read as a plotted line, not as faint grid.
  function existingFrame(api, report, sub, pivotPos, pivotT) {
    const xy = PM.sub(report.Y, report.X);
    api.rayThrough(report.X, xy, api.colors.approach, 2.2, null, 'single');
    // P is often only a few minutes past Y (or on it), so their labels would
    // collide. Each leader goes as square off the line as the diagonal
    // allows: P's and X's on the open side, Y's and Z's on Z's side (Z's
    // pointing away from the line). (Screen y runs down, hence the -y.)
    // (No relative motion, X = Y: any reference direction will do.)
    const f = PM.norm(xy) > 1e-9 ? PM.unit({ x: xy.x, y: -xy.y }) : { x: 1, y: 0 };
    const diags = [[1, -1], [-1, -1], [1, 1], [-1, 1]];
    const along = (d) => Math.abs(d[0] * f.x + d[1] * f.y);
    const side = (d) => Math.sign(f.x * d[1] - f.y * d[0]) || 1;
    const squarest = (s) => diags.filter((d) => side(d) === s).sort((a, b) => along(a) - along(b))[0];
    const xz = PM.sub(report.Z, report.X);
    const zSide = side([xz.x, -xz.y]);
    const zDir = squarest(zSide), yDir = zDir, pDir = squarest(-zSide);
    api.seg(report.X, report.Z, api.colors.own, 1.6, null, 'single');
    api.fix(report.Z, 'Z', sub, null, api.colors.own, { dirX: zDir[0], dirY: zDir[1] });
    api.fix(report.X, 'X', sub, fmtHm(report.t1), api.colors.approach, { dirX: pDir[0], dirY: pDir[1] });
    api.fix(report.Y, 'Y', sub, fmtHm(report.t2), api.colors.approach, { dirX: yDir[0], dirY: yDir[1] });
    api.fix(pivotPos, 'P', sub, fmtHm(pivotT), api.colors.circle, { dirX: pDir[0], dirY: pDir[1] });
  }

  function buildManeuverSteps(report, pivotT, opts) {
    // opts: { kind:'course'|'speed'|'solveCourse'|'solveSpeed', newCrs, newSpd,
    //         desiredCPA, side, cross, sub, turn }
    // turn: [start, end] in minutes when the manoeuvre takes time (P is its
    // average instant); left out when it takes effect at one moment.
    const pivotPos = PM.posOnRelLine(report, pivotT);
    const sub = opts.sub || null;
    const O = { x: 0, y: 0 };
    const dtH = report.dtH;
    const ownOld = { crs: report.ownCrs, spd: report.ownSpd };

    let finalCourse, finalSpeed, tangentPoint = null, circleR = null, noSolution = null;
    let best = null, alt = null; // chosen solution, and the one on the other tangent

    if (opts.kind === 'course' || opts.kind === 'speed' || opts.kind === 'both') {
      finalCourse = opts.newCrs != null ? opts.newCrs : report.ownCrs;
      finalSpeed = opts.newSpd != null ? opts.newSpd : report.ownSpd;
    } else if (opts.kind === 'solveCourse') {
      circleR = opts.desiredCPA;
      const sols = PM.solveCourseForCPA(report, pivotT, report.ownSpd, opts.desiredCPA, opts.side || 'auto', { cross: opts.cross });
      best = sols[0];
      if (best) {
        finalCourse = best.course; finalSpeed = report.ownSpd;
        tangentPoint = best.tangentPoint;
        alt = PM.solveCourseForCPA(report, pivotT, report.ownSpd, opts.desiredCPA, 'auto')
          .find(sl => PM.norm(PM.sub(sl.tangentPoint, best.tangentPoint)) > 1e-6) || null;
      } else {
        noSolution = PM.norm(pivotPos) <= opts.desiredCPA
          ? 'P already lies inside the desired-CPA circle.'
          : `No ${opts.side === 'stbd' ? 'starboard ' : opts.side === 'port' ? 'port ' : ''}course at this speed gives that CPA${opts.cross ? ' passing ' + opts.cross + ' of the target' : ''}.`;
      }
    } else if (opts.kind === 'solveSpeed') {
      circleR = opts.desiredCPA;
      // Each speed's tangent point is the foot of its new approach line.
      const footOf = (spd) => PM.lineReport(pivotPos, pivotT,
        PM.scale(PM.sub(report.Tv, PM.p2xy(report.ownCrs, spd)), 1 / 60)).foot;
      const sols = PM.solveSpeedForCPA(report, pivotT, report.ownCrs, opts.desiredCPA)
        .map(sl => Object.assign({ tangentPoint: footOf(sl.speed) }, sl));
      best = sols[0];
      if (best) {
        finalCourse = report.ownCrs; finalSpeed = best.speed;
        tangentPoint = best.tangentPoint;
        alt = sols.find(sl => PM.norm(PM.sub(sl.tangentPoint, best.tangentPoint)) > 1e-6) || null;
      } else {
        noSolution = 'No speed on this course gives that CPA.';
      }
    }

    const steps = [];
    const points = [report.X, report.Y, report.Z, pivotPos];

    const dtMin = report.dtMin;
    const afterY = pivotT - report.t2;
    const pAtY = report.tcpaNA || Math.abs(afterY) < 1e-6;
    let pCap = `<b>P</b> — Existing <b>Z</b>, <b>X</b>, <b>Y</b> (Z–X = own run over Δt). ` +
      (opts.turn
        ? `The manoeuvre runs ${fmtHm(opts.turn[0])}–${fmtHm(opts.turn[1])}, so its average instant is <b>${fmtHm(pivotT)}</b>. `
        : `The manoeuvre takes effect at <b>${fmtHm(pivotT)}</b>. `);
    if (report.tcpaNA) pCap += `The target hasn't moved on the plot, so <b>P = X = Y</b>.`;
    else if (pAtY) pCap += `That is the time of the last plot, so <b>P = Y</b>: there is nothing to extend.`;
    else pCap += `That is ${fmtNum(afterY)} min after Y, ${fraction(afterY, dtMin)} of X→Y's ${dtMin} min: extend X→Y <b>${nm2(PM.norm(PM.sub(pivotPos, report.Y)))}</b> past Y → mark <b>P</b>.`;
    if (circleR != null) pCap += ` Draw the desired-CPA circle, radius <b>${nm(circleR)}</b>, round own ship.`;

    steps.push({
      caption: pCap,
      draw(api) {
        existingFrame(api, report, sub, pivotPos, pivotT);
        if (circleR != null) api.circle(circleR, api.colors.circle, [4, 3]);
      }
    });

    if (finalCourse == null) {
      steps.push({ caption: `<b>No solution</b> — ${noSolution || 'the requested CPA can\'t be reached from P.'}`, draw() {} });
      return { steps, points, result: { course: undefined, speed: undefined, CPA: undefined, TCPA: undefined, noSolution } };
    }

    const R2perMin = PM.scale(PM.sub(report.Tv, PM.p2xy(finalCourse, finalSpeed)), 1 / 60);
    const Xp = PM.add(report.Z, PM.scale(PM.p2xy(finalCourse, finalSpeed), dtH)); // Z→X′ = new own run over Δt
    const lr = PM.lineReport(pivotPos, pivotT, R2perMin);
    points.push(Xp, lr.foot);
    const courseChanged = Math.abs(PM.deltaCourse(ownOld.crs, finalCourse)) > 1e-6;
    const speedChanged = Math.abs(finalSpeed - ownOld.spd) > 1e-6;
    const slower = finalSpeed < ownOld.spd;
    const solving = opts.kind === 'solveCourse' || opts.kind === 'solveSpeed';
    const newRun = PM.norm(R2perMin) * dtMin;           // |X′→Y|
    const footDist = PM.norm(PM.sub(lr.foot, pivotPos)); // P to the foot (T)

    function tangentCaption() {
      const T = tangentPoint || lr.foot;
      const tB = PM.bearingOf(T);
      const sideWord = (sd) => sd === 'stbd' ? 'starboard' : 'port';
      let why;
      if (opts.kind === 'solveSpeed') why = slower ? 'Slowing down' : 'Speeding up';
      else if (opts.cross) why = `Crossing the target's <b>${opts.cross === 'astern' ? 'stern' : 'bow'}</b>, a ${sideWord(best.side)} turn,`;
      else if (opts.side && opts.side !== 'auto') why = `A ${sideWord(best.side)} turn`;
      else why = `The smallest turn, to ${sideWord(best.side)},`;
      let cap = `<b>Tangent</b> — from <b>P</b> there are two tangents to the ${nm(circleR)} circle. ${why} needs the one passing <b>${compass8(tB)}</b> of own ship (<b>T</b> at about ${fmt0(tB)}°). Its direction is the new relative motion you need.`;
      const altT = alt ? alt.tangentPoint : null;
      if (altT) {
        const aB = fmt0(PM.bearingOf(altT));
        if (opts.kind === 'solveSpeed') cap += ` The other one (T ≈ ${aB}°) would need about ${fmt1(alt.speed)} kn.`;
        else if (opts.cross && alt.passes !== opts.cross) cap += ` The other one (T ≈ ${aB}°) has own ship crossing ${alt.passes === 'astern' ? 'astern' : 'ahead'} of the target, with a ${sideWord(alt.side)} turn to ${fmt0(alt.course)}°.`;
        else cap += ` The other one (T ≈ ${aB}°) would need a ${sideWord(alt.side)} turn to ${fmt0(alt.course)}°.`;
      } else {
        cap += ` The other one can't be reached ${opts.kind === 'solveSpeed' ? 'by a speed change alone' : 'at this speed'}.`;
      }
      return cap;
    }

    if (opts.kind === 'solveCourse' || opts.kind === 'solveSpeed') {
      steps.push({
        caption: tangentCaption(),
        draw(api) {
          const T = tangentPoint || lr.foot;
          api.line(pivotPos, T, api.colors.newLine, 1.6, [4, 3]);
          api.fix(T, 'T', null, null, api.colors.newLine, { dirX: -1, dirY: 1 });
        }
      });
      steps.push({
        caption: opts.kind === 'solveCourse'
          ? `<b>X′</b> — draw that tangent direction through <b>Y</b> as a construction line. Set dividers to <b>Z–X</b> (own speed unchanged) and swing from Z until they cut it. The arc can cut the line twice: take the cut <b>before Y</b>, so that X′→Y runs the same way as P→T → <b>X′</b>. Z→X′ swings ${best.side === 'stbd' ? 'clockwise' : 'anticlockwise'} from Z→X: a <b>${best.side === 'stbd' ? 'starboard' : 'port'}</b> turn.`
          : `<b>X′</b> — draw that tangent direction through <b>Y</b> as a construction line. Find where <b>Z–X</b>${slower ? '' : ', extended past X,'} (own course unchanged) crosses it → <b>X′</b>. ` +
            (slower ? `It lies between Z and X: a speed <b>reduction</b>.` : `It lies beyond X: a speed <b>increase</b>.`),
        draw(api) {
          api.rayThrough(report.Y, R2perMin, api.colors.newLine, 1, [2, 3]);
          if (opts.kind === 'solveCourse') api.arc(report.Z, report.X, Xp, api.colors.newLine);
          else api.line(report.Z, Xp, api.colors.own, 1, [2, 3]);
          api.seg(report.Z, Xp, api.colors.newLine, 1.8, null, 'single');
          api.fix(Xp, 'X′', sub, null, api.colors.newLine, { dirX: -1 });
        }
      });
      steps.push({
        caption: opts.kind === 'solveCourse'
          ? `<b>New course</b> — <b>Z→X′</b> isn't centred on own ship: transfer it to the centre, parallel, and read the <b>new course ${fmt0(finalCourse)}°</b> off the rose.`
          : `<b>New speed</b> — measure <b>Z–X′</b> with dividers: ${nm2(finalSpeed * dtH)} in ${dtMin} min → ${speedSum(finalSpeed * dtH, dtMin, finalSpeed)} <b>new speed ${fmt1(finalSpeed)} kn</b>.`,
        draw(api) {
          if (opts.kind === 'solveCourse') {
            const d = PM.sub(Xp, report.Z);
            api.rayFrom(O, d, api.range * 0.92, api.colors.newLine, 1.4, [6, 4], 'double');
            courseLeader(api, d, fmt0(finalCourse) + '°', fmt1(finalSpeed) + ' kn', api.colors.newLine);
          }
        }
      });
    } else {
      if (courseChanged) {
        steps.push({
          caption: `<b>New course</b> — read <b>${fmt0(finalCourse)}°</b> off the rose at the centre, then transfer that line, parallel, out to <b>Z</b>. Don't try to measure an angle at Z itself.`,
          draw(api) {
            const d = PM.p2xy(finalCourse, 1);
            api.rayFrom(O, d, api.range * 0.92, api.colors.newLine, 1, [2, 3], 'single');
            api.rayThrough(report.Z, d, api.colors.newLine, 1.2, [6, 4], 'double');
          }
        });
      }
      steps.push({
        caption: courseChanged && !speedChanged
          ? `<b>X′</b> — set dividers to <b>Z–X</b> (own speed unchanged) and swing from Z until they touch that line → <b>X′</b>.`
          : courseChanged
            ? `<b>X′</b> — new speed ${fmt1(finalSpeed)} kn over ${report.dtMin} min = ${nm(finalSpeed * dtH)}: measure that off from Z along the new course line → <b>X′</b>.`
            : `<b>X′</b> — ${fmt1(finalSpeed)} kn over ${dtMin} min = <b>${nm2(finalSpeed * dtH)}</b>: measure that from Z along Z→X → <b>X′</b>. ` +
              (slower ? `It lies between Z and X because the ship is slower.` : `It lies beyond X because the ship is faster.`),
        draw(api) {
          if (courseChanged) {
            if (!speedChanged) api.arc(report.Z, report.X, Xp, api.colors.newLine);
            api.seg(report.Z, Xp, api.colors.newLine, 1.8, null, 'single');
          }
          api.fix(Xp, 'X′', sub, null, api.colors.newLine, { dirX: -1 });
        }
      });
    }

    steps.push({
      caption: solving
        ? `<b>New approach line</b> — the tangent <b>P→T</b> is the new approach line. X′→Y should run parallel to it (a check on X′). Extend it past T.`
        : pAtY
          ? `<b>New approach line</b> — ${report.tcpaNA ? 'after the manoeuvre the echo starts to move on the plot, and <b>X′→Y</b> is its new relative motion. S' : 's'}ince <b>P = Y</b>, the new approach line is <b>X′→Y</b> itself, extended past Y.`
          : `<b>New approach line</b> — <b>X′→Y</b> fixes the direction (dotted). Carry that direction through <b>P</b> and extend: this is the new relative approach line from ${fmtHm(pivotT)} on.`,
      draw(api) {
        api.line(Xp, report.Y, api.colors.newLine, 1.2, [2, 3]);
        api.rayThrough(pivotPos, R2perMin, api.colors.newLine, 2.2, [9, 5], 'single');
      }
    });

    steps.push({
      caption: lr.tcpaNA
        ? `<b>New CPA′</b> — no relative motion after the manoeuvre: the range stays <b>${nm(lr.CPA)}</b>, TCPA′ does not apply.`
        : lr.cpaPassed
          ? `<b>New CPA′/TCPA′</b> — drop a perpendicular from own ship to the new line: <b>CPA′ = ${nm(lr.CPA)}</b>, <b>TCPA′ = ${fmtHm(lr.TCPA)}</b>. <b>Note:</b> the foot lies before P — after the manoeuvre the echo only opens; the range is smallest at P itself (${nm(PM.norm(pivotPos))}).`
          : (solving
            ? `<b>New CPA′/TCPA′</b> — CPA′ is the radius to T: <b>${nm(lr.CPA)}</b>, as chosen. For TCPA′, ` + lcFirst(stepOff('X′→Y', newRun, dtMin, 'P', '<b>T</b>', footDist, lr.TCPA - pivotT, pivotT))
            : `<b>New CPA′/TCPA′</b> — drop a perpendicular from own ship to the new line: <b>CPA′ = ${nm(lr.CPA)}</b>. For TCPA′, ` + lcFirst(stepOff('X′→Y', newRun, dtMin, 'P', 'the foot', footDist, lr.TCPA - pivotT, pivotT))) +
            ` → <b>TCPA′ = ${fmtHm(lr.TCPA)}</b>. CPA′ above the leader, TCPA′ below.`,
      draw(api) {
        api.line(O, lr.foot, api.colors.newCpa, 2);
        api.fix(lr.foot, 'CPA′ ' + nm(lr.CPA), null, lr.tcpaNA ? null : fmtHm(lr.TCPA), api.colors.newCpa, { horizLen: 22 });
      }
    });

    steps.push({
      caption: `<b>Result</b> — own course <b>${fmt0(finalCourse)}°</b>, speed <b>${fmt1(finalSpeed)} kn</b> → <b>CPA′ ${nm(lr.CPA)}</b>, <b>TCPA′ ${fmtHm(lr.TCPA)}</b>.`,
      draw() {}
    });

    return {
      steps, points,
      result: { course: finalCourse, speed: finalSpeed, CPA: lr.CPA, TCPA: lr.TCPA, tcpaNA: lr.tcpaNA, cpaPassed: lr.cpaPassed, pivotPos },
    };
  }

  global.PlotBoard = PlotBoard;
  global.PlotSteps = { buildFullReportSteps, buildManeuverSteps, existingFrame, pickRange, fmtHm, nm, nm2, stepOff };
})(typeof window !== 'undefined' ? window : globalThis);
