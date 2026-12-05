/* RNOL Plotting Trainer — app controller */
(function () {
  'use strict';
  const PM = window.PlotMath;
  const PS = window.PlotSteps;
  const I = window.I18n;
  const t = (k, p) => I.t(k, p);
  // Shown in the footer; keep in step with CACHE in sw.js.
  const APP_VERSION = 'v2026.2.5';
  I.init();

  // Static markup (data-i18n) plus the version number, which sits inside
  // the translated footer.
  function applyStatic() {
    I.apply(document);
    const verEl = document.getElementById('app-version');
    if (verEl) verEl.textContent = APP_VERSION;
    const sel = document.getElementById('lang-select');
    if (sel) sel.value = I.lang;
  }
  applyStatic();

  // Each tab registers a function that rebuilds its texts and steps, so a
  // language switch re-renders what is on screen (keeping the step).
  const rebuilders = [];
  function keepStep(board, fn) {
    const i = board.idx;
    fn();
    if (i > 0) board.setSteps(board.steps, i);
  }
  I.onChange(() => { applyStatic(); rebuilders.forEach(fn => fn()); });
  const langSel = document.getElementById('lang-select');
  if (langSel) langSel.addEventListener('change', () => I.setLang(langSel.value));

  // ---------- tab switching ----------
  document.querySelectorAll('nav.tabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('nav.tabs button').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
    });
  });

  // ---------- generic board wiring helper ----------
  function wireBoard(prefix) {
    const canvas = document.getElementById(prefix + '-canvas');
    const caption = document.getElementById(prefix + '-caption');
    const progress = document.getElementById(prefix + '-progress');
    const board = new PlotBoard(canvas, caption, progress);
    const nextBtn = document.getElementById(prefix + '-next');
    const prevBtn = document.getElementById(prefix + '-prev');
    const firstBtn = document.getElementById(prefix + '-first');
    const lastBtn = document.getElementById(prefix + '-last');
    if (nextBtn) nextBtn.addEventListener('click', () => board.next());
    if (prevBtn) prevBtn.addEventListener('click', () => board.prev());
    if (firstBtn) firstBtn.addEventListener('click', () => board.gotoFirst());
    if (lastBtn) lastBtn.addEventListener('click', () => board.gotoLast());
    return board;
  }

  function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function fmt0(n) { return String(Math.round(n) % 360).padStart(3, '0'); }
  function hm(tm) { return tm == null ? t('na') : PM.minToHm(tm); }

  // Shift a set of steps' draw() calls so steps that check "which step is
  // on screen" (step 7 holding TCPA back until step 8) count from their
  // own first step when they are appended after other steps.
  function offsetSteps(steps, offset) {
    return steps.map(st => Object.assign({}, st, { draw: (api, shown) => st.draw(api, shown - offset) }));
  }

  // Answer pills for a full report or manoeuvre result.
  function resultPills(r, prefix) {
    prefix = prefix || '';
    const pills = [];
    if (r.course != null) pills.push([t('pill.newCourse'), fmt0(r.course) + '°']);
    if (r.speed != null) pills.push([t('pill.newSpeed'), fmt1(r.speed) + ' kn']);
    if (r.CPA != null) pills.push([prefix + 'CPA', fmt1(r.CPA) + ' NM']);
    if (r.CPA != null) pills.push([prefix + 'TCPA', r.tcpaNA ? t('na') : hm(r.TCPA)]);
    if (r.CRS != null) pills.push(['CRS', fmt0(r.CRS) + '°']);
    if (r.SPD != null) pills.push(['SPD', fmt1(r.SPD) + ' kn']);
    let html = '<div class="answer-box">' + pills.map(([k, v]) => `<div class="pill"><span class="muted">${k}</span><b>${v}</b></div>`).join('') + '</div>';
    if (r.cpaPassed) html += '<div class="note">⚠ ' + t('pill.cpaPassed') + '</div>';
    return html;
  }

  // ====================================================================
  // LEARN TAB — fixed worked example from the course slides
  // ====================================================================
  const learnBoard = wireBoard('learn');
  function buildLearn() {
    // Same worked example as the cheat sheet: PPT7 slide 46, "Exercise
    // for now" — own 140°/8 kn, 10:20 180°/6 NM, 10:32 185°/4 NM.
    const own = { crs: 140, spd: 8 };
    const p1 = { t: 620, brg: 180, rng: 6.0 };
    const p2 = { t: 632, brg: 185, rng: 4.0 };
    const { steps } = PS.buildFullReportSteps(own, p1, p2);
    learnBoard.setScenario([], 8);
    learnBoard.setOwnCourse(own.crs);
    learnBoard.setSteps(steps);

    document.getElementById('learn-summary').innerHTML = t('learn.summary', {
      crs: fmt0(own.crs), spd: own.spd,
      t1: hm(p1.t), b1: fmt0(p1.brg), r1: fmt1(p1.rng),
      t2: hm(p2.t), b2: fmt0(p2.brg), r2: fmt1(p2.rng),
    });
  }
  buildLearn();
  rebuilders.push(() => keepStep(learnBoard, buildLearn));

  // ====================================================================
  // EXERCISES TAB
  // ====================================================================
  const EX = window.RNOL_EXERCISES;
  const exSelect = document.getElementById('ex-select');
  function fillExSelect() {
    const cur = exSelect.value;
    exSelect.innerHTML = '';
    EX.forEach((ex, i) => {
      const opt = document.createElement('option');
      opt.value = i; opt.textContent = t('ex.title', { n: ex.id });
      exSelect.appendChild(opt);
    });
    if (cur !== '') exSelect.value = cur;
  }
  fillExSelect();

  const exBoard = wireBoard('ex');
  let exState = {}; // per-exercise computed chain state, built as questions are answered in order
  let exPlotted = null;           // the question last shown on the board
  const exRevealed = new Set();   // questions whose answers are showing

  function timeStr(tm) { return typeof tm === 'string' ? tm : PM.minToHm(tm); }
  function parseT(tm) { return typeof tm === 'string' ? PM.parseHm(tm) : tm; }
  const qKey = (ex, q, part) => `ex.${ex.id}.${q.id}.${part}`;

  function renderExercise(idx) {
    const ex = EX[idx];
    exState = { report: {} };
    exRevealed.clear();
    exPlotted = null;
    const host = document.getElementById('ex-body');
    host.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'card';
    head.innerHTML = `<h3>${t('ex.ownShip', { title: t('ex.title', { n: ex.id }) })}</h3>
      <div class="row">
        <div class="field"><label>${t('lbl.course')}</label><div>${fmt0(ex.own.crs)}°</div></div>
        <div class="field"><label>${t('lbl.speed')}</label><div>${ex.own.spd} kn</div></div>
      </div>`;
    host.appendChild(head);

    ex.targets.forEach(tg => {
      const card = document.createElement('div');
      card.className = 'card';
      let rows = tg.plots.map(p => `<tr><td>${p.t}</td><td>${fmt0(p.brg)}</td><td>${fmt1(p.rng)}</td></tr>`).join('');
      card.innerHTML = `<h3>${t('ex.target', { name: tg.name })}</h3>
        <table class="plots"><tr><th>${t('tbl.time')}</th><th>${t('tbl.bearing')}</th><th>${t('tbl.range')}</th></tr>${rows}</table>`;
      host.appendChild(card);
      // precompute base full report per target (first & last plot)
      const first = tg.plots[0], last = tg.plots[tg.plots.length - 1];
      exState.report[tg.name] = PM.fullReport(ex.own,
        { t: parseT(first.t), brg: first.brg, rng: first.rng },
        { t: parseT(last.t), brg: last.brg, rng: last.rng });
    });

    // Eagerly resolve any solveCourse/solveSpeed questions first, so that
    // later 'maneuverFollowup' questions have their dependency available
    // regardless of the order the student clicks things in.
    ex.questions.forEach(q => {
      if (q.type === 'solveCourse' || q.type === 'solveSpeed') computeQuestion(ex, q);
    });

    ex.questions.forEach(q => {
      const block = document.createElement('div');
      block.className = 'card qa-block';
      const qid = `${idx}-${q.id}`;
      block.innerHTML = `<div class="qtext"><span class="badge">${q.id}</span> ${t(qKey(ex, q, 'text'))}</div>
        <div class="row">
          <button class="btn small" data-act="plot" data-q="${qid}">${t('btn.show')}</button>
          <button class="btn secondary small" data-act="reveal" data-q="${qid}">${t('btn.reveal')}</button>
        </div>
        <div class="answer-host" id="ans-${qid}"></div>`;
      host.appendChild(block);

      block.querySelector('[data-act="plot"]').addEventListener('click', () => plotQuestion(ex, q, idx));
      block.querySelector('[data-act="reveal"]').addEventListener('click', () => revealAnswer(ex, q, idx));
    });

    // auto-show first question's plot
    if (ex.questions.length) plotQuestion(ex, ex.questions[0], idx);
  }

  // Plots between the first and the last (the worksheet gives three).
  function midPlotsOf(tg) {
    return tg.plots.slice(1, -1).map(p => ({ t: parseT(p.t), brg: p.brg, rng: p.rng }));
  }
  // A question's turn window (e.g. 16:43–16:45), in minutes, if it has one.
  function turnOf(q) { return q && q.turn ? q.turn.map(parseT) : undefined; }

  function computeQuestion(ex, q) {
    // Returns { steps, result } where result has whichever of
    // {CPA,TCPA,CRS,SPD,course,speed} apply.
    const reportOf = (name) => exState.report[name];

    if (q.type === 'fullreport') {
      if (q.target === 'both') {
        const names = ex.targets.map(tg => tg.name);
        const combos = names.map(n => {
          const tg = ex.targets.find(x => x.name === n);
          const first = tg.plots[0], last = tg.plots[tg.plots.length - 1];
          return PS.buildFullReportSteps(ex.own,
            { t: parseT(first.t), brg: first.brg, rng: first.rng },
            { t: parseT(last.t), brg: last.brg, rng: last.rng }, n, { midPlots: midPlotsOf(tg) });
        });
        return { multi: combos };
      }
      const tg = ex.targets.find(x => x.name === q.target);
      const first = tg.plots[0], last = tg.plots[tg.plots.length - 1];
      const built = PS.buildFullReportSteps(ex.own,
        { t: parseT(first.t), brg: first.brg, rng: first.rng },
        { t: parseT(last.t), brg: last.brg, rng: last.rng }, q.target, { midPlots: midPlotsOf(tg) });
      return built;
    }

    if (q.type === 'maneuver') {
      const rep = reportOf(q.target);
      const built = PS.buildManeuverSteps(rep, parseT(q.pivot), { kind: 'both', newCrs: q.newCrs, newSpd: q.newSpd, sub: q.target, turn: turnOf(q) });
      exState['maneuver_' + q.id] = built.result;
      return built;
    }

    if (q.type === 'solveCourse') {
      const rep = reportOf(q.target);
      const built = PS.buildManeuverSteps(rep, parseT(q.pivot), { kind: 'solveCourse', desiredCPA: q.desiredCPA, side: q.side, cross: q.crossAstern ? 'astern' : undefined, sub: q.target, turn: turnOf(q) });
      exState['solveCourse_' + q.id] = built.result;
      return built;
    }

    if (q.type === 'solveSpeed') {
      const rep = reportOf(q.target);
      const built = PS.buildManeuverSteps(rep, parseT(q.pivot), { kind: 'solveSpeed', desiredCPA: q.desiredCPA, sub: q.target, turn: turnOf(q) });
      exState['solveSpeed_' + q.id] = built.result;
      return built;
    }

    if (q.type === 'maneuverFollowup') {
      const rep = reportOf(q.target);
      let pivotQ = ex.questions.find(qq => qq.id === (q.usesCourseFrom || q.usesSpeedFrom));
      const prevResult = exState['solveCourse_' + (q.usesCourseFrom || '')] || exState['solveSpeed_' + (q.usesSpeedFrom || '')];
      const newCrs = q.usesCourseFrom ? (prevResult ? prevResult.course : rep.ownCrs) : rep.ownCrs;
      const newSpd = q.usesSpeedFrom ? (prevResult ? prevResult.speed : rep.ownSpd) : rep.ownSpd;
      const pivot = parseT(pivotQ.pivot);
      if (pivotQ.target === q.target && (pivotQ.type === 'solveCourse' || pivotQ.type === 'solveSpeed')) {
        // Same target as the solve question (5c, 6c): its plot already
        // holds the answer. Start from that finished construction and show
        // only CPA′/TCPA′.
        const solved = computeQuestion(ex, pivotQ);
        const n = solved.steps.length; // ..., New approach line, CPA′/TCPA′, Result
        if (solved.result.course != null) {
          const before = solved.steps.slice(0, n - 2);
          const what = pivotQ.type === 'solveCourse' ? t('fu.what.course', { crs: fmt0(solved.result.course) }) : t('fu.what.speed', { spd: fmt1(solved.result.speed) });
          const steps = [
            { caption: t('fu.from', { id: pivotQ.id, target: q.target, what }),
              draw(api) { before.forEach((st, i) => st.draw(api, i)); } },
            solved.steps[n - 2], solved.steps[n - 1],
          ];
          return { steps, points: solved.points, result: solved.result };
        }
      }
      const built = PS.buildManeuverSteps(rep, pivot, { kind: 'both', newCrs, newSpd, sub: q.target, turn: turnOf(pivotQ) });
      return built;
    }

    if (q.type === 'abeamRevert') {
      const rep = reportOf(q.target);
      // find the preceding 'maneuver' question in this exercise to get crs1/spd1/pivot1
      const idx2 = ex.questions.indexOf(q);
      const prevQ = ex.questions[idx2 - 1];
      const pivot1 = parseT(prevQ.pivot);
      const lead = 1;
      const chain = PM.abeamRevertManeuver(rep, pivot1, prevQ.newCrs, prevQ.newSpd, q.revertCrs, q.revertSpd, q.turnMin, lead);
      const abeamPos = PM.posOnLine(chain.pos1, pivot1, chain.R1, chain.tAbeam);
      const dt = rep.dtMin;
      const run1 = PM.norm(chain.R1) * dt, run2 = PM.norm(chain.R2) * dt;
      const abeamBrg = PM.bearingOf(abeamPos);
      const toPort = PM.deltaCourse(prevQ.newCrs, abeamBrg) < 0;
      const beamA = fmt0(prevQ.newCrs + 90), beamB = fmt0(prevQ.newCrs + 270);
      const beamLine = Number(beamA) < Number(beamB) ? `${beamA}°–${beamB}°` : `${beamB}°–${beamA}°`;
      const turnStart = chain.tAbeam - lead;
      const p2IsAbeam = Math.abs(chain.pivot2TAbs - chain.tAbeam) < 1e-6;
      const backToOriginal = q.revertCrs === rep.ownCrs && q.revertSpd === rep.ownSpd;
      const leg2 = chain.leg2;
      const steps = [
        { caption: t('ab.leg1', { crs: fmt0(prevQ.newCrs), pivot: timeStr(prevQ.pivot) }),
          draw(api) { PS.existingFrame(api, rep, q.target, chain.pos1, pivot1); api.rayThrough(chain.pos1, chain.R1, api.colors.newLine, 2, [9, 5], 'single'); } },
        { caption: t('ab.abeam', {
            beam: beamLine, target: q.target, side: t(toPort ? 'side.port' : 'side.stbd'), brg: fmt0(abeamBrg),
            out: PS.nm(PM.norm(abeamPos)), past: PS.nm2(PM.norm(PM.sub(abeamPos, chain.pos1))),
            stepoff: PS.stepOff('X′→Y', run1, dt, 'P', t('to.point'), PM.norm(PM.sub(abeamPos, chain.pos1)), chain.tAbeam - pivot1, pivot1),
            time: hm(chain.tAbeam), cpaTime: hm(chain.leg1.TCPA),
          }),
          draw(api) { api.line({ x: 0, y: 0 }, abeamPos, api.colors.grid, 1, [2, 3]); api.fix(abeamPos, t('lbl.abeam'), null, hm(chain.tAbeam), api.colors.circle, { dirX: -1, dirY: 1, horizLen: 24 }); } },
        { caption: t(p2IsAbeam ? 'ab.p2.abeam' : 'ab.p2.mark', { crs: fmt0(q.revertCrs), start: hm(turnStart), lead, turn: q.turnMin, p2: hm(chain.pivot2TAbs) }) + ' ' +
            (backToOriginal
              ? t('ab.p2.back', { crs: fmt0(q.revertCrs), spd: q.revertSpd, target: q.target })
              : t('ab.p2.other', { crs: fmt0(q.revertCrs), spd: q.revertSpd })),
          draw(api) { api.fix(chain.pos2, 'P2', null, hm(chain.pivot2TAbs), api.colors.circle, { dirX: 1, dirY: -1 }); api.rayThrough(chain.pos2, chain.R2, api.colors.newCpa, 2.2, [9, 5], 'single'); } },
        { caption: t('ab.result', {
            cpa: fmt1(chain.CPA), tcpa: hm(chain.TCPA),
            stepoff: PS.stepOff(backToOriginal ? 'X→Y' : t('run.new'), run2, dt, 'P2', t('to.footShort'), PM.norm(PM.sub(leg2.foot, chain.pos2)), chain.TCPA - chain.pivot2TAbs, chain.pivot2TAbs, true),
          }),
          draw(api) { api.line({ x: 0, y: 0 }, chain.leg2.foot, api.colors.newCpa, 2); api.fix(chain.leg2.foot, 'CPA″ ' + fmt1(chain.CPA) + ' NM', null, hm(chain.TCPA), api.colors.newCpa, { horizLen: 22 }); } },
      ];
      return { steps, points: [rep.X, rep.Y, rep.Z, chain.pos1, chain.pos2, abeamPos, chain.leg2.foot], result: { CPA: chain.CPA, TCPA: chain.TCPA, cpaPassed: chain.leg2.cpaPassed } };
    }

    if (q.type === 'freshPlot' || q.type === 'freshPlotResult') {
      // Own ship is on the course found in an earlier question. Use the
      // worksheet's answer for it (e.g. 202° for 5b), so the student
      // plots with the same numbers as the answer key; fall back to the
      // app's own result if the key has none.
      const srcQ = q.type === 'freshPlotResult' ? ex.questions.find(qq => qq.id === q.usesPlotFrom) : q;
      const fromId = srcQ.ownCourseFrom;
      const official = fromId && ex.answers[fromId] && ex.answers[fromId].CRS;
      const computed = fromId && exState['solveCourse_' + fromId];
      const ownOverrideCrs = official != null ? official : (computed ? computed.course : ex.own.crs);
      const own2 = { crs: ownOverrideCrs, spd: ex.own.spd };
      // 'freshPlotResult' (e.g. 5f) has no plots of its own — it reuses the
      // plot pair from the question named in usesPlotFrom (e.g. 5e).
      const srcPlots = q.type === 'freshPlotResult'
        ? ex.questions.find(qq => qq.id === q.usesPlotFrom).plots
        : q.plots;
      const built = PS.buildFullReportSteps(own2,
        { t: parseT(srcPlots[0].t), brg: srcPlots[0].brg, rng: srcPlots[0].rng },
        { t: parseT(srcPlots[1].t), brg: srcPlots[1].brg, rng: srcPlots[1].rng },
        q.target + "'");
      const rep2 = built.report;
      if (q.type === 'freshPlot') {
        exState.freshReport = rep2;
        let steps = built.steps.slice();
        if (official != null && computed && Math.abs(PM.deltaCourse(official, computed.course)) >= 0.5) {
          steps[0] = Object.assign({}, steps[0], { caption: steps[0].caption + ' ' +
            t('fp.ownNote', { key: fmt0(official), id: fromId, crs: fmt0(computed.course) }) });
        }
        // The question asks which manoeuvre the target made: compare its
        // course and speed with the first report.
        const old = exState.report[q.target];
        if (old) {
          const dC = PM.deltaCourse(old.CRS, rep2.CRS);
          const ratio = rep2.SPD / old.SPD;
          const courseTxt = Math.abs(dC) < 10 ? t('fp.course.keep') : t('fp.course.turn', { deg: Math.round(Math.abs(dC)), side: t(dC > 0 ? 'side.stbd' : 'side.port') });
          const spd = Math.round(rep2.SPD);
          const speedTxt = ratio < 0.8 ? t('fp.speed.slow', { spd }) : ratio > 1.2 ? t('fp.speed.fast', { spd }) : t('fp.speed.keep');
          steps.push({ caption: t('fp.compare', { target: q.target, oc: fmt0(old.CRS), os: fmt1(old.SPD), nc: fmt0(rep2.CRS), ns: fmt1(rep2.SPD), course: courseTxt, speed: speedTxt }), draw() {} });
        }
        return Object.assign({}, built, { steps });
      }
      // freshPlotResult (5f): the plot of the earlier question is already
      // done, so start from it and show only steps 7 and 8.
      const s = built.steps;
      const shift = (st, by) => Object.assign({}, st, { draw: (api, shown) => st.draw(api, shown + by) });
      const steps = [
        { caption: t('fp.from', { id: q.usesPlotFrom, target: q.target }),
          draw(api) { s.slice(0, 6).forEach((st, i) => st.draw(api, i)); } },
        shift(s[6], 5), shift(s[7], 5),
      ];
      return Object.assign({}, built, { steps });
    }

    return null;
  }

  function plotQuestion(ex, q, idx) {
    const built = computeQuestion(ex, q);
    if (!built) return;
    exPlotted = q;
    if (built.multi) {
      // "both" targets: concatenate steps with a divider
      let allSteps = [];
      built.multi.forEach((b, i) => {
        if (i > 0) allSteps.push({ caption: t('ex.nowTarget', { name: ex.targets[i].name }), draw() {} });
        allSteps = allSteps.concat(offsetSteps(b.steps, allSteps.length));
      });
      exBoard.setScenario(built.multi.flatMap(b => b.points));
      exBoard.setOwnCourse(ex.own.crs);
      exBoard.setSteps(allSteps);
    } else {
      const pts = built.points || (built.report ? [built.report.X, built.report.Y, built.report.Z] : []);
      exBoard.setScenario(pts.length ? pts : [{ x: 5, y: 5 }]);
      exBoard.setOwnCourse(ex.own.crs);
      exBoard.setSteps(built.steps);
    }
  }

  function revealAnswer(ex, q, idx) {
    const built = computeQuestion(ex, q);
    const host = document.getElementById(`ans-${idx}-${q.id}`);
    const official = ex.answers[q.id];
    exRevealed.add(q.id);

    // noteKey: dictionary key of the worksheet note for this answer, if any.
    function pillRow(computed, official, noteKey) {
      const keys = ['CPA', 'TCPA', 'CRS', 'SPD', 'course', 'speed'];
      let html = '<div class="answer-box">';
      keys.forEach(k => {
        const cv = computed ? computed[k] : undefined;
        if (cv == null && !(k === 'TCPA' && computed && computed.tcpaNA)) return;
        const label = k === 'course' ? t('lbl.course') : k === 'speed' ? t('lbl.speed') : k;
        const val = (k === 'TCPA') ? (computed.tcpaNA ? t('na') : hm(cv)) : (typeof cv === 'number' ? (k === 'CRS' || k === 'course' ? fmt0(cv) + '°' : fmt1(cv) + (k === 'SPD' || k === 'speed' ? ' kn' : ' NM')) : cv);
        html += `<div class="pill"><span class="muted">${t('pill.computed', { label })}</span><b>${val}</b></div>`;
      });
      html += '</div>';
      if (computed && computed.cpaPassed) html += '<div class="note">⚠ ' + t('pill.computedPassed') + '</div>';
      if (computed && computed.noSolution) html += `<div class="note">⚠ ${computed.noSolution}</div>`;
      if (official) {
        html += '<div class="answer-box">';
        Object.keys(official).forEach(k => {
          const val = typeof official[k] === 'number' ? (k === 'CRS' ? fmt0(official[k]) + '°' : fmt1(official[k]) + (k === 'SPD' ? ' kn' : (k === 'TCPA' ? '' : ' NM'))) : (official[k] === 'n/a' ? t('na') : official[k]);
          html += `<div class="pill official"><span class="muted">${t('pill.answer', { label: k })}</span><b>${val}</b></div>`;
        });
        html += '</div>';
        if (noteKey && I.has(noteKey)) html += `<div class="note">⚠ ${t(noteKey)}</div>`;
      }
      return html;
    }

    let computed = null;
    if (built) {
      if (built.multi) {
        host.innerHTML = built.multi.map((b, i) => {
          const name = ex.targets[i].name;
          const off = official && official[name] ? official[name] : null;
          return `<div class="muted" style="margin-top:6px;font-weight:700;">${t('ex.target', { name })}</div>` + pillRow(b.report, off, `ex.${ex.id}.${q.id}.${name}.note`);
        }).join('');
        return;
      }
      computed = built.result || (built.report ? built.report : null);
    }
    host.innerHTML = pillRow(computed, official, qKey(ex, q, 'note'));
  }

  exSelect.addEventListener('change', () => renderExercise(Number(exSelect.value)));
  renderExercise(0);
  rebuilders.push(() => {
    const step = exBoard.idx, q = exPlotted, revealed = [...exRevealed];
    fillExSelect();
    const idx = Number(exSelect.value), ex = EX[idx];
    renderExercise(idx);
    revealed.forEach(id => revealAnswer(ex, ex.questions.find(qq => qq.id === id), idx));
    if (q) plotQuestion(ex, q, idx);
    if (step > 0) exBoard.setSteps(exBoard.steps, step);
  });

  // ====================================================================
  // MANEUVER LAB TAB — free-form entry
  // ====================================================================
  const labBoard = wireBoard('lab');
  let labReport = null, labFullSteps = null;
  let labInputs = null, labManeuver = null; // what was computed, to rebuild it in another language

  // Times may cross midnight (23:54 → 00:06): a later time that looks
  // more than 12 h earlier is taken as the next day.
  function afterRef(tm, ref) { return (tm != null && ref != null && ref - tm > 720) ? tm + 1440 : tm; }

  function numIn(id) {
    const el = document.getElementById(id);
    const raw = el.value.trim();
    const n = Number(raw);
    return raw === '' || !isFinite(n) ? null : n;
  }

  function readLabInputs() {
    const g = id => document.getElementById(id);
    const t1 = PM.parseHm(g('lab-t1').value);
    const t2 = afterRef(PM.parseHm(g('lab-t2').value), t1);
    return {
      own: { crs: numIn('lab-own-crs'), spd: numIn('lab-own-spd') },
      p1: { t: t1, brg: numIn('lab-b1'), rng: numIn('lab-r1') },
      p2: { t: t2, brg: numIn('lab-b2'), rng: numIn('lab-r2') },
    };
  }

  function runLab(own, p1, p2) {
    const built = PS.buildFullReportSteps(own, p1, p2);
    labReport = built.report;
    labFullSteps = built.steps;
    labBoard.setScenario(built.points);
    labBoard.setOwnCourse(own.crs);
    labBoard.setSteps(built.steps);
    document.getElementById('lab-maneuver-section').style.display = 'block';
    document.getElementById('lab-maneuver-result').innerHTML = '';
    document.getElementById('lab-result').innerHTML = resultPills(labReport);
  }

  function runManeuver(pivot, opts) {
    const built = PS.buildManeuverSteps(labReport, pivot, opts);
    const all = (labFullSteps || []).concat(offsetSteps(built.steps, 0));
    labBoard.setScenario(built.points);
    // open on the manoeuvre's first step, not back at step 1
    labBoard.setSteps(all, (labFullSteps || []).length);
    const r = built.result;
    document.getElementById('lab-maneuver-result').innerHTML = r.course != null
      ? resultPills(Object.assign({}, r), '')
      : `<div class="note">⚠ ${r.noSolution || t('lab.noSolDefault')}</div>`;
  }

  document.getElementById('lab-compute').addEventListener('click', () => {
    const { own, p1, p2 } = readLabInputs();
    const missing = [own.crs, own.spd, p1.brg, p1.rng, p2.brg, p2.rng].some(v => v == null);
    if (missing) { alert(t('lab.alert.fill')); return; }
    if (p1.t == null || p2.t == null || p2.t <= p1.t) {
      alert(t('lab.alert.times'));
      return;
    }
    labInputs = { own, p1, p2 };
    labManeuver = null;
    runLab(own, p1, p2);
  });

  document.getElementById('lab-maneuver-kind').addEventListener('change', (e) => {
    document.querySelectorAll('.lab-maneuver-field').forEach(el => el.style.display = 'none');
    const kind = e.target.value;
    document.querySelectorAll(`.lab-maneuver-field[data-kind~="${kind}"]`).forEach(el => el.style.display = 'flex');
  });

  document.getElementById('lab-apply-maneuver').addEventListener('click', () => {
    if (!labReport) return;
    const kind = document.getElementById('lab-maneuver-kind').value;
    const pivot = afterRef(PM.parseHm(document.getElementById('lab-pivot').value), labReport.t1);
    if (pivot == null) { alert(t('lab.alert.pivot')); return; }
    if (pivot < labReport.t2) { alert(t('lab.alert.pivotEarly', { t2: hm(labReport.t2) })); return; }
    let opts = { kind };
    if (kind === 'course') opts.newCrs = numIn('lab-new-crs');
    if (kind === 'speed') opts.newSpd = numIn('lab-new-spd');
    if (kind === 'solveCourse') { opts.desiredCPA = numIn('lab-desired-cpa-c'); opts.side = document.getElementById('lab-side').value; }
    if (kind === 'solveSpeed') opts.desiredCPA = numIn('lab-desired-cpa-s');
    if ([opts.newCrs, opts.newSpd, opts.desiredCPA].some(v => v === null)) { alert(t('lab.alert.value')); return; }

    labManeuver = { pivot, opts };
    runManeuver(pivot, opts);
  });

  rebuilders.push(() => {
    if (!labInputs) return;
    const step = labBoard.idx;
    runLab(labInputs.own, labInputs.p1, labInputs.p2);
    if (labManeuver) runManeuver(labManeuver.pivot, labManeuver.opts);
    if (step > 0) labBoard.setSteps(labBoard.steps, step);
  });

  // ====================================================================
  // RANDOM PRACTICE TAB
  // ====================================================================
  const randBoard = wireBoard('rand');
  let randScenario = null, randRevealed = false;

  function showScenario() {
    document.getElementById('rand-scenario').innerHTML = `
      <div class="row">
        <div class="field"><label>${t('lbl.ownCourse')}</label><div><b>${fmt0(randScenario.own.crs)}°</b></div></div>
        <div class="field"><label>${t('lbl.ownSpeed')}</label><div><b>${randScenario.own.spd} kn</b></div></div>
      </div>
      <table class="plots">
        <tr><th>${t('tbl.time')}</th><th>${t('tbl.bearing')}</th><th>${t('tbl.range')}</th></tr>
        <tr><td>${hm(randScenario.plot1.t)}</td><td>${fmt0(randScenario.plot1.brg)}</td><td>${fmt1(randScenario.plot1.rng)}</td></tr>
        <tr><td>${hm(randScenario.plot2.t)}</td><td>${fmt0(randScenario.plot2.brg)}</td><td>${fmt1(randScenario.plot2.rng)}</td></tr>
      </table>`;
  }
  function newRandom() {
    randScenario = PM.randomExercise();
    randRevealed = false;
    showScenario();
    document.getElementById('rand-result').innerHTML = '';
    randBoard.setSteps([]);
  }
  function revealRandom() {
    const built = PS.buildFullReportSteps(randScenario.own, randScenario.plot1, randScenario.plot2);
    randRevealed = true;
    randBoard.setScenario(built.points);
    randBoard.setOwnCourse(randScenario.own.crs);
    randBoard.setSteps(built.steps);
    document.getElementById('rand-result').innerHTML = resultPills(built.report);
  }
  document.getElementById('rand-new').addEventListener('click', newRandom);
  document.getElementById('rand-reveal').addEventListener('click', () => { if (randScenario) revealRandom(); });
  newRandom();
  rebuilders.push(() => {
    showScenario();
    if (randRevealed) keepStep(randBoard, revealRandom);
  });

  // ---------- install for offline use ----------
  // The header button installs directly where the browser offers it
  // (Chrome, Edge, Android). Elsewhere (iPhone, iPad, Safari, Firefox) it
  // opens a dialog with the steps for this device first, then the others.
  let deferredInstall = null;
  const installBtn = document.getElementById('install-btn');
  const installDlg = document.getElementById('install-dialog');
  const installNow = document.getElementById('install-now');
  const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

  // ios | android | safari (macOS) | firefox (desktop) | chromium (desktop Chrome/Edge)
  function detectPlatform() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    if (/Firefox/.test(ua)) return 'firefox';
    if (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)) return 'safari';
    return 'chromium';
  }
  const PLATFORMS = ['ios', 'android', 'chromium', 'safari', 'firefox'];

  async function offlineReady() {
    if (!('serviceWorker' in navigator) || !window.caches) return null;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || !reg.active) return false;
      return !!(await caches.match('./index.html')) || !!(await caches.match('index.html'));
    } catch (e) { return null; }
  }

  async function renderInstall() {
    const here = detectPlatform();
    const order = [here].concat(PLATFORMS.filter(p => p !== here));
    const section = (p) => `<h3>${t('inst.p.' + p)}</h3><ol>${t('inst.s.' + p)}</ol>`;
    document.getElementById('install-body').innerHTML =
      `<p>${t('inst.intro')}</p>` + section(here) +
      `<details><summary>${t('inst.others')}</summary>${order.slice(1).map(section).join('')}</details>`;
    installNow.style.display = deferredInstall ? '' : 'none';
    const st = document.getElementById('install-status');
    if (isStandalone()) { st.textContent = t('inst.status.installed'); st.className = 'install-status ok'; return; }
    const ready = await offlineReady();
    st.className = 'install-status' + (ready ? ' ok' : '');
    st.textContent = ready === null ? t('inst.status.unknown') : t(ready ? 'inst.status.ready' : 'inst.status.notReady');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
  });
  window.addEventListener('appinstalled', () => { deferredInstall = null; if (installBtn) installBtn.style.display = 'none'; if (installDlg && installDlg.open) closeDlg(); });
  const closeDlg = () => { if (installDlg.close) installDlg.close(); else installDlg.removeAttribute('open'); };
  async function promptInstall() {
    if (!deferredInstall) return false;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    return true;
  }
  if (installBtn) {
    if (isStandalone()) installBtn.style.display = 'none';
    installBtn.addEventListener('click', async () => {
      if (await promptInstall()) return;
      await renderInstall();
      if (installDlg.showModal) installDlg.showModal(); else installDlg.setAttribute('open', '');
    });
  }
  if (installNow) installNow.addEventListener('click', async () => { await promptInstall(); closeDlg(); });
  const installClose = document.getElementById('install-close');
  if (installClose) installClose.addEventListener('click', closeDlg);
  rebuilders.push(() => { if (installDlg && installDlg.open) renderInstall(); });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
