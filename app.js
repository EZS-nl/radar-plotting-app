/* RNOL Plotting Trainer — app controller */
(function () {
  'use strict';
  const PM = window.PlotMath;
  const PS = window.PlotSteps;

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
  function fmt0(n) { return String(Math.round(n)).padStart(3, '0'); }

  // ====================================================================
  // LEARN TAB — fixed worked example from the course slides
  // ====================================================================
  const learnBoard = wireBoard('learn');
  (function initLearn() {
    const own = { crs: 40, spd: 6 };
    const p1 = { t: 720, brg: 54, rng: 6.0 };
    const p2 = { t: 726, brg: 42, rng: 4.2 };
    const { steps, report } = PS.buildFullReportSteps(own, p1, p2);
    learnBoard.setScenario([report.X, report.Y, report.Z], 8);
    learnBoard.setOwnCourse(own.crs);
    learnBoard.setSteps(steps);

    document.getElementById('learn-summary').innerHTML =
      `Own heading <b>${fmt0(own.crs)}°</b>, speed <b>${own.spd} kn</b> &nbsp;|&nbsp; ` +
      `12:00 — ${fmt0(p1.brg)}°/${fmt1(p1.rng)}′ &nbsp;→&nbsp; 12:06 — ${fmt0(p2.brg)}°/${fmt1(p2.rng)}′`;
  })();

  // ====================================================================
  // EXERCISES TAB
  // ====================================================================
  const EX = window.RNOL_EXERCISES;
  const exSelect = document.getElementById('ex-select');
  EX.forEach((ex, i) => {
    const opt = document.createElement('option');
    opt.value = i; opt.textContent = ex.title;
    exSelect.appendChild(opt);
  });

  const exBoard = wireBoard('ex');
  let exState = {}; // per-exercise computed chain state, built as questions are answered in order

  function timeStr(t) { return typeof t === 'string' ? t : PM.minToHm(t); }
  function parseT(t) { return typeof t === 'string' ? PM.parseHm(t) : t; }

  function renderExercise(idx) {
    const ex = EX[idx];
    exState = { report: {} };
    const host = document.getElementById('ex-body');
    host.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'card';
    head.innerHTML = `<h3>${ex.title} — own ship</h3>
      <div class="row">
        <div class="field"><label>Course</label><div>${fmt0(ex.own.crs)}°</div></div>
        <div class="field"><label>Speed</label><div>${ex.own.spd} kn</div></div>
      </div>`;
    host.appendChild(head);

    ex.targets.forEach(tg => {
      const t = document.createElement('div');
      t.className = 'card';
      let rows = tg.plots.map(p => `<tr><td>${p.t}</td><td>${fmt0(p.brg)}</td><td>${fmt1(p.rng)}</td></tr>`).join('');
      t.innerHTML = `<h3>Target ${tg.name}</h3>
        <table class="plots"><tr><th>Time</th><th>Bearing</th><th>Range (′)</th></tr>${rows}</table>`;
      host.appendChild(t);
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
      block.innerHTML = `<div class="qtext"><span class="badge">${q.id}</span> ${q.text}</div>
        <div class="row">
          <button class="btn small" data-act="plot" data-q="${qid}">Show on board</button>
          <button class="btn secondary small" data-act="reveal" data-q="${qid}">Reveal answer</button>
        </div>
        <div class="answer-host" id="ans-${qid}"></div>`;
      host.appendChild(block);

      block.querySelector('[data-act="plot"]').addEventListener('click', () => plotQuestion(ex, q, idx));
      block.querySelector('[data-act="reveal"]').addEventListener('click', () => revealAnswer(ex, q, idx));
    });

    // auto-show first question's plot
    if (ex.questions.length) plotQuestion(ex, ex.questions[0], idx);
  }

  function computeQuestion(ex, q) {
    // Returns { steps, result } where result has whichever of
    // {CPA,TCPA,CRS,SPD,course,speed} apply.
    const reportOf = (name) => exState.report[name];

    if (q.type === 'fullreport') {
      if (q.target === 'both') {
        const names = ex.targets.map(t => t.name);
        const combos = names.map(n => {
          const tg = ex.targets.find(t => t.name === n);
          const first = tg.plots[0], last = tg.plots[tg.plots.length - 1];
          return PS.buildFullReportSteps(ex.own,
            { t: parseT(first.t), brg: first.brg, rng: first.rng },
            { t: parseT(last.t), brg: last.brg, rng: last.rng }, n);
        });
        return { multi: combos };
      }
      const tg = ex.targets.find(t => t.name === q.target);
      const first = tg.plots[0], last = tg.plots[tg.plots.length - 1];
      const built = PS.buildFullReportSteps(ex.own,
        { t: parseT(first.t), brg: first.brg, rng: first.rng },
        { t: parseT(last.t), brg: last.brg, rng: last.rng }, q.target);
      return built;
    }

    if (q.type === 'maneuver') {
      const rep = reportOf(q.target);
      const built = PS.buildManeuverSteps(rep, parseT(q.pivot), { kind: q.newSpd !== rep.ownSpd && q.newCrs === rep.ownCrs ? 'speed' : 'course', newCrs: q.newCrs, newSpd: q.newSpd, sub: q.target });
      exState['maneuver_' + q.id] = built.result;
      return built;
    }

    if (q.type === 'solveCourse') {
      const rep = reportOf(q.target);
      const built = PS.buildManeuverSteps(rep, parseT(q.pivot), { kind: 'solveCourse', desiredCPA: q.desiredCPA, side: q.side, sub: q.target });
      exState['solveCourse_' + q.id] = built.result;
      return built;
    }

    if (q.type === 'solveSpeed') {
      const rep = reportOf(q.target);
      const built = PS.buildManeuverSteps(rep, parseT(q.pivot), { kind: 'solveSpeed', desiredCPA: q.desiredCPA, sub: q.target });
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
      const built = PS.buildManeuverSteps(rep, pivot, { kind: 'course', newCrs, newSpd, sub: q.target });
      return built;
    }

    if (q.type === 'abeamRevert') {
      const rep = reportOf(q.target);
      // find the preceding 'maneuver' question in this exercise to get crs1/spd1/pivot1
      const idx2 = ex.questions.indexOf(q);
      const prevQ = ex.questions[idx2 - 1];
      const pivot1 = parseT(prevQ.pivot);
      const chain = PM.abeamRevertManeuver(rep, pivot1, prevQ.newCrs, prevQ.newSpd, q.revertCrs, q.revertSpd, q.turnMin);
      const steps = [
        { caption: `<b>Pivot 1</b> — course change to ${fmt0(prevQ.newCrs)}° at ${timeStr(prevQ.pivot)} (as in the previous question).`, draw(api) { api.dot(chain.pos1, api.colors.circle, 4); api.rayThrough(chain.pos1, chain.R1, api.colors.newLine, 2, [9, 5]); } },
        { caption: `<b>Abeam instant</b> — the target's relative position is perpendicular to own ship's ${fmt0(prevQ.newCrs)}° heading at <b>${PM.minToHm(chain.tAbeam)}</b>. (Not the same instant as CPA′ — that's a common mix-up.)`, draw(api) { api.dot(PM.posOnLine(chain.pos1, pivot1, chain.R1, chain.tAbeam), api.colors.circle, 4.5); } },
        { caption: `<b>Pivot 2</b> — revert to ${fmt0(q.revertCrs)}° starting 1 min before abeam, taking ${q.turnMin} min (average instant = the abeam instant itself).`, draw(api) { api.dot(chain.pos2, api.colors.circle, 4.5); api.rayThrough(chain.pos2, chain.R2, api.colors.newLine, 2.2, [9, 5]); } },
        { caption: `<b>Result</b> — <b>CPA″ = ${fmt1(chain.CPA)} NM</b>, <b>TCPA″ = ${PM.minToHm(chain.TCPA)}</b>.`, draw(api) { api.line({ x: 0, y: 0 }, chain.leg2.foot, api.colors.newCpa, 2); api.dot(chain.leg2.foot, api.colors.newCpa, 4.5); } },
      ];
      return { steps, result: { CPA: chain.CPA, TCPA: chain.TCPA } };
    }

    if (q.type === 'freshPlot' || q.type === 'freshPlotResult') {
      const ownOverrideCrs = (() => {
        const r = exState['solveCourse_b'];
        return r ? r.course : ex.own.crs;
      })();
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
      if (q.type === 'freshPlot') exState.freshReport = built.report;
      return built;
    }

    return null;
  }

  function plotQuestion(ex, q, idx) {
    const built = computeQuestion(ex, q);
    if (!built) return;
    if (built.multi) {
      // "both" targets: concatenate steps with a divider
      let allSteps = [];
      built.multi.forEach((b, i) => {
        if (i > 0) allSteps.push({ caption: `<b>— now target ${ex.targets[i].name} —</b>`, draw() {} });
        allSteps = allSteps.concat(b.steps);
      });
      const pts = built.multi.flatMap(b => [b.report.X, b.report.Y, b.report.Z]);
      exBoard.setScenario(pts);
      exBoard.setOwnCourse(ex.own.crs);
      exBoard.setSteps(allSteps);
    } else {
      const pts = [];
      if (built.report) pts.push(built.report.X, built.report.Y, built.report.Z);
      if (built.result && built.result.pivotPos !== undefined) pts.push(built.result.pivotPos);
      exBoard.setScenario(pts.length ? pts : [{ x: 5, y: 5 }]);
      exBoard.setOwnCourse(ex.own.crs);
      exBoard.setSteps(built.steps);
    }
  }

  function revealAnswer(ex, q, idx) {
    const built = computeQuestion(ex, q);
    const host = document.getElementById(`ans-${idx}-${q.id}`);
    const official = ex.answers[q.id];

    function pillRow(computed, official) {
      const keys = ['CPA', 'TCPA', 'CRS', 'SPD', 'course', 'speed'];
      let html = '<div class="answer-box">';
      keys.forEach(k => {
        const cv = computed ? computed[k] : undefined;
        if (cv == null) return;
        const label = k === 'course' ? 'Course' : k === 'speed' ? 'Speed' : k;
        const val = (k === 'TCPA') ? PM.minToHm(cv) : (typeof cv === 'number' ? (k === 'CRS' || k === 'course' ? fmt0(cv) + '°' : fmt1(cv) + (k === 'SPD' || k === 'speed' ? ' kn' : '′')) : cv);
        html += `<div class="pill"><span class="muted">computed ${label}</span><b>${val}</b></div>`;
      });
      html += '</div>';
      if (official) {
        html += '<div class="answer-box">';
        Object.keys(official).forEach(k => {
          if (k === 'note') return;
          const val = typeof official[k] === 'number' ? (k === 'CRS' ? fmt0(official[k]) + '°' : fmt1(official[k]) + (k === 'SPD' ? ' kn' : (k === 'TCPA' ? '' : '′'))) : official[k];
          html += `<div class="pill official"><span class="muted">official ${k}</span><b>${val}</b></div>`;
        });
        html += '</div>';
        if (official.note) html += `<div class="note">⚠ ${official.note}</div>`;
      }
      return html;
    }

    let computed = null;
    if (built) {
      if (built.multi) {
        host.innerHTML = built.multi.map((b, i) => {
          const name = ex.targets[i].name;
          const off = official && official[name] ? official[name] : null;
          return `<div class="muted" style="margin-top:6px;font-weight:700;">Target ${name}</div>` + pillRow(b.report, off);
        }).join('');
        return;
      }
      computed = built.result || (built.report ? built.report : null);
    }
    host.innerHTML = pillRow(computed, official);
  }

  exSelect.addEventListener('change', () => renderExercise(Number(exSelect.value)));
  renderExercise(0);

  // ====================================================================
  // MANEUVER LAB TAB — free-form entry
  // ====================================================================
  const labBoard = wireBoard('lab');
  const labForm = document.getElementById('lab-form');
  let labReport = null, labFullSteps = null;

  function readLabInputs() {
    const g = id => document.getElementById(id);
    return {
      own: { crs: Number(g('lab-own-crs').value), spd: Number(g('lab-own-spd').value) },
      p1: { t: PM.parseHm(g('lab-t1').value), brg: Number(g('lab-b1').value), rng: Number(g('lab-r1').value) },
      p2: { t: PM.parseHm(g('lab-t2').value), brg: Number(g('lab-b2').value), rng: Number(g('lab-r2').value) },
    };
  }

  document.getElementById('lab-compute').addEventListener('click', () => {
    const { own, p1, p2 } = readLabInputs();
    if (p1.t == null || p2.t == null || p2.t <= p1.t) {
      alert('Check the times — second plot must be later than the first (format HH:MM).');
      return;
    }
    const built = PS.buildFullReportSteps(own, p1, p2);
    labReport = built.report;
    labFullSteps = built.steps;
    labBoard.setScenario([labReport.X, labReport.Y, labReport.Z]);
    labBoard.setOwnCourse(own.crs);
    labBoard.setSteps(built.steps);
    document.getElementById('lab-maneuver-section').style.display = 'block';
    document.getElementById('lab-result').innerHTML =
      `<div class="answer-box">
        <div class="pill"><span class="muted">CPA</span><b>${fmt1(labReport.CPA)}′</b></div>
        <div class="pill"><span class="muted">TCPA</span><b>${PM.minToHm(labReport.TCPA)}</b></div>
        <div class="pill"><span class="muted">CRS</span><b>${fmt0(labReport.CRS)}°</b></div>
        <div class="pill"><span class="muted">SPD</span><b>${fmt1(labReport.SPD)} kn</b></div>
      </div>`;
  });

  document.getElementById('lab-maneuver-kind').addEventListener('change', (e) => {
    document.querySelectorAll('.lab-maneuver-field').forEach(el => el.style.display = 'none');
    const kind = e.target.value;
    document.querySelectorAll(`.lab-maneuver-field[data-kind~="${kind}"]`).forEach(el => el.style.display = 'flex');
  });

  document.getElementById('lab-apply-maneuver').addEventListener('click', () => {
    if (!labReport) return;
    const kind = document.getElementById('lab-maneuver-kind').value;
    const pivot = PM.parseHm(document.getElementById('lab-pivot').value);
    if (pivot == null) { alert('Enter a pivot time (HH:MM).'); return; }
    let opts = { kind };
    if (kind === 'course') opts.newCrs = Number(document.getElementById('lab-new-crs').value);
    if (kind === 'speed') opts.newSpd = Number(document.getElementById('lab-new-spd').value);
    if (kind === 'solveCourse') { opts.desiredCPA = Number(document.getElementById('lab-desired-cpa-c').value); opts.side = document.getElementById('lab-side').value; }
    if (kind === 'solveSpeed') opts.desiredCPA = Number(document.getElementById('lab-desired-cpa-s').value);

    const built = PS.buildManeuverSteps(labReport, pivot, opts);
    labBoard.setSteps((labFullSteps || []).concat(built.steps));
    const r = built.result;
    document.getElementById('lab-maneuver-result').innerHTML = r.course != null
      ? `<div class="answer-box">
          <div class="pill"><span class="muted">New course</span><b>${fmt0(r.course)}°</b></div>
          <div class="pill"><span class="muted">New speed</span><b>${fmt1(r.speed)} kn</b></div>
          <div class="pill"><span class="muted">CPA′</span><b>${fmt1(r.CPA)}′</b></div>
          <div class="pill"><span class="muted">TCPA′</span><b>${PM.minToHm(r.TCPA)}</b></div>
        </div>`
      : `<div class="note">⚠ No solution from this pivot point.</div>`;
  });

  // ====================================================================
  // RANDOM PRACTICE TAB
  // ====================================================================
  const randBoard = wireBoard('rand');
  let randScenario = null, randRevealed = false;

  function newRandom() {
    randScenario = PM.randomExercise();
    randRevealed = false;
    document.getElementById('rand-scenario').innerHTML = `
      <div class="row">
        <div class="field"><label>Own course</label><div><b>${fmt0(randScenario.own.crs)}°</b></div></div>
        <div class="field"><label>Own speed</label><div><b>${randScenario.own.spd} kn</b></div></div>
      </div>
      <table class="plots">
        <tr><th>Time</th><th>Bearing</th><th>Range (′)</th></tr>
        <tr><td>${PM.minToHm(randScenario.plot1.t)}</td><td>${fmt0(randScenario.plot1.brg)}</td><td>${fmt1(randScenario.plot1.rng)}</td></tr>
        <tr><td>${PM.minToHm(randScenario.plot2.t)}</td><td>${fmt0(randScenario.plot2.brg)}</td><td>${fmt1(randScenario.plot2.rng)}</td></tr>
      </table>`;
    document.getElementById('rand-result').innerHTML = '';
    randBoard.setSteps([]);
  }
  document.getElementById('rand-new').addEventListener('click', newRandom);
  document.getElementById('rand-reveal').addEventListener('click', () => {
    if (!randScenario) return;
    randRevealed = true;
    const built = PS.buildFullReportSteps(randScenario.own, randScenario.plot1, randScenario.plot2);
    randBoard.setScenario([built.report.X, built.report.Y, built.report.Z]);
    randBoard.setOwnCourse(randScenario.own.crs);
    randBoard.setSteps(built.steps);
    document.getElementById('rand-result').innerHTML = `
      <div class="answer-box">
        <div class="pill"><span class="muted">CPA</span><b>${fmt1(built.report.CPA)}′</b></div>
        <div class="pill"><span class="muted">TCPA</span><b>${PM.minToHm(built.report.TCPA)}</b></div>
        <div class="pill"><span class="muted">CRS</span><b>${fmt0(built.report.CRS)}°</b></div>
        <div class="pill"><span class="muted">SPD</span><b>${fmt1(built.report.SPD)} kn</b></div>
      </div>`;
  });
  newRandom();

  // ---------- PWA install prompt (optional nicety) ----------
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    const btn = document.getElementById('install-btn');
    if (btn) btn.style.display = 'inline-block';
  });
  const installBtn = document.getElementById('install-btn');
  if (installBtn) installBtn.addEventListener('click', async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    installBtn.style.display = 'none';
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
