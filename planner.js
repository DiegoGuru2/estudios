// =====================================================================
//  planner.js — CyberStudy Hub v2.0
//  Calendario Real UNIR Feb 2027 · Cronograma Interactivo de 43 Días
//  Guías Express 60s · Chuletas de 1 Página · Entrenador Desarrollo (60%)
//  Simulacro Oficial UNIR (40% Test + 60% Desarrollo) · Temporizador Pomodoro
// =====================================================================

(function () {
  if (typeof window === "undefined" || !window.STUDY_PACK) return;

  const PACK = window.STUDY_PACK;
  const EXAM_BY_SUBJ = {};
  for (const ex of PACK.exams) EXAM_BY_SUBJ[ex.subjectId] = ex;

  // Ordenar materias en STUDY_DATA según prioridad del calendario de exámenes
  if (window.STUDY_DATA && Array.isArray(window.STUDY_DATA.subjects) && Array.isArray(PACK.examOrder)) {
    window.STUDY_DATA.subjects.sort(
      (a, b) => PACK.examOrder.indexOf(a.id) - PACK.examOrder.indexOf(b.id)
    );
  }

  // ---------- Estado extendido v2.0 ----------
  state.planDone = {};          // { taskId: true }
  state.planFilterPhase = "all";// 'all' | 'upcoming' | '1' | '2' | '3' | '4'
  state.planFilterSubj = "all";
  state.cheatSubjectId = "redes";
  state.openSubjectId = "sistemas";
  state.openDrafts = {};        // { openId: "texto del alumno" }
  state.openRubrics = {};       // { "openId:r1": true }
  state.openRevealed = {};      // { openId: true }
  state.examSim = null;         // estado del simulacro oficial UNIR 40/60
  state.pomoSessions = 0;

  // Encadenar loadState y progressPayload manteniendo 100% compatibilidad
  const _loadStatePrev = loadState;
  loadState = function () {
    _loadStatePrev();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      state.planDone = s.planDone || {};
      state.openDrafts = s.openDrafts || {};
      state.openRubrics = s.openRubrics || {};
      state.cheatSubjectId = s.cheatSubjectId || "redes";
      state.openSubjectId = s.openSubjectId || "sistemas";
      state.pomoSessions = s.pomoSessions || 0;
    } catch (e) {}
    if (typeof updatePomoUI === "function") updatePomoUI();
  };

  const _progressPayloadPrev = progressPayload;
  progressPayload = function () {
    return Object.assign(_progressPayloadPrev(), {
      planDone: state.planDone,
      openDrafts: state.openDrafts,
      openRubrics: state.openRubrics,
      cheatSubjectId: state.cheatSubjectId,
      openSubjectId: state.openSubjectId,
      pomoSessions: state.pomoSessions
    });
  };

  // ---------- Utilidades de Fechas y Preparación ----------
  const DAYS_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const MONTHS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseLocalDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatShortDate(iso) {
    const d = parseLocalDate(iso);
    return `${DAYS_ES[d.getDay()]} ${String(d.getDate()).padStart(2, "0")} ${MONTHS_ES[d.getMonth()]}`;
  }

  function daysUntil(isoDate) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = parseLocalDate(isoDate);
    return Math.round((target - today) / (24 * 60 * 60 * 1000));
  }

  function countdownBadgeHtml(isoDate) {
    const diff = daysUntil(isoDate);
    if (diff < 0) return `<span class="exam-countdown-badge done">✓ Realizado</span>`;
    if (diff === 0) return `<span class="exam-countdown-badge urgent">🔥 ¡HOY!</span>`;
    if (diff === 1) return `<span class="exam-countdown-badge urgent">⚡ Mañana</span>`;
    if (diff <= 7) return `<span class="exam-countdown-badge urgent">⏰ En ${diff} días</span>`;
    return `<span class="exam-countdown-badge">En ${diff} días</span>`;
  }

  function getActiveScheduleDay() {
    const todayIso = getTodayIso();
    const exact = PACK.schedule.find((d) => d.date === todayIso);
    if (exact) return exact;
    const next = PACK.schedule.find((d) => d.date > todayIso);
    return next || PACK.schedule[PACK.schedule.length - 1];
  }

  function computePlanProgress() {
    let total = 0, done = 0;
    for (const day of PACK.schedule) {
      for (const t of day.tasks) {
        total++;
        if (state.planDone[t.id]) done++;
      }
    }
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function computeSubjectReadiness(subjId) {
    const subj = window.STUDY_DATA.subjects.find((s) => s.id === subjId);
    if (!subj) return { pct: 0, topicsDone: 0, testPct: 0, openPct: 0 };
    let topicsDone = 0, answered = 0, correct = 0;
    for (const t of subj.topics) {
      const sc = getTopicScore(t);
      if (state.completedTopics[t.key] || (sc && sc.answered >= t.questions.length)) topicsDone++;
      if (sc) {
        answered += sc.answered;
        correct += sc.correct;
      }
    }
    const openQs = PACK.openQuestions.filter((q) => q.subjectId === subjId);
    let rTotal = 0, rDone = 0;
    for (const oq of openQs) {
      for (const r of oq.rubric) {
        rTotal++;
        if (state.openRubrics[`${oq.id}:${r.id}`]) rDone++;
      }
    }
    const topicScore = (topicsDone / subj.topics.length) * 45;
    const testScore = answered > 0 ? (correct / Math.max(answered, 100)) * 35 : 0;
    const openScore = rTotal > 0 ? (rDone / rTotal) * 20 : 0;
    return {
      pct: Math.min(100, Math.round(topicScore + testScore + openScore)),
      topicsDone,
      answered,
      correct,
      openPct: rTotal ? Math.round((rDone / rTotal) * 100) : 0
    };
  }

  function scrollTopNow() {
    window.scrollTo(0, 0);
    if (document.documentElement) document.documentElement.scrollTop = 0;
  }

  // Formateo limpio y seguro de respuestas modelo (bloques ```code```, `inline`, **negrita**)
  function formatRichAnswer(rawText) {
    if (!rawText) return "";
    const blocks = [];
    let s = String(rawText).replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      blocks.push(`<pre class="cheat-code">${escapeHtml(code.trimEnd())}</pre>`);
      return `@@CODEBLOCK_${idx}@@`;
    });
    s = escapeHtml(s);
    s = s.replace(/`([^`\n]+)`/g, `<code class="inline-code">$1</code>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, `<strong>$1</strong>`);
    s = s.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => blocks[Number(idx)] || "");
    return s;
  }

  // ---------- Acciones Globales de Navegación ----------
  window.openScheduleView = function () {
    state.view = "schedule";
    toggleMobileSidebar(false);
    saveState();
    renderAll();
    scrollTopNow();
  };

  window.openCheatSheetView = function (subjId) {
    if (subjId) state.cheatSubjectId = subjId;
    state.view = "cheatsheet";
    toggleMobileSidebar(false);
    saveState();
    renderAll();
    scrollTopNow();
  };

  window.openDevQuestionsView = function (subjId) {
    if (subjId) state.openSubjectId = subjId;
    state.view = "open";
    toggleMobileSidebar(false);
    saveState();
    renderAll();
    scrollTopNow();
  };

  window.openExamSimView = function (subjId) {
    state.view = "examsim";
    if (subjId && (!state.examSim || state.examSim.subjectId !== subjId)) {
      initOfficialExamSim(subjId);
    } else if (!state.examSim) {
      initOfficialExamSim("redes");
    }
    toggleMobileSidebar(false);
    saveState();
    renderAll();
    scrollTopNow();
  };

  window.togglePlanTask = function (taskId) {
    state.planDone[taskId] = !state.planDone[taskId];
    if (!state.planDone[taskId]) delete state.planDone[taskId];
    saveState();
    renderMain();
  };

  window.launchPlanAction = function (action, target) {
    if (action === "topic") return selectTopic(target);
    if (action === "cheat") return openCheatSheetView(target);
    if (action === "open") return openDevQuestionsView(target);
    if (action === "exam_sim") return openExamSimView(target);
    if (action === "simulacro") return navigateSimulacro(target);
    if (action === "solved") return openSolvedBank(target);
    if (action === "view") {
      if (target === "review") return startReview();
      return goView(target);
    }
  };

  function actionButtonLabel(action) {
    const map = {
      topic: "📖 Abrir Tema",
      cheat: "⚡ Abrir Chuleta",
      open: "✍️ Ir a Desarrollo",
      exam_sim: "🎓 Simulacro UNIR",
      simulacro: "🎯 Ir al Test",
      solved: "✅ Tests Resueltos",
      view: "🚀 Abrir Herramienta"
    };
    return map[action] || "Ir →";
  }

  // ---------- 1. Vista: Cronograma Interactivo de 43 Días ----------
  window.setPlanPhaseFilter = function (phase) {
    state.planFilterPhase = phase;
    renderMain();
  };
  window.setPlanSubjFilter = function (subj) {
    state.planFilterSubj = subj;
    renderMain();
  };

  function renderExamStripHtml() {
    let cards = "";
    for (const ex of PACK.exams) {
      const color = SUBJECT_COLORS[ex.subjectId] || "#3b82f6";
      const icon = SUBJECT_ICONS[ex.subjectId] || "📘";
      const rd = computeSubjectReadiness(ex.subjectId);
      const shortDate = ex.date.slice(8, 10) + "/" + ex.date.slice(5, 7);
      cards += `
        <div class="exam-chip" style="--subj-color:${color}">
          <div>
            <div class="exam-chip-top">
              <span class="exam-date-pill">${shortDate} · ${ex.time}</span>
              ${countdownBadgeHtml(ex.date)}
            </div>
            <div class="exam-chip-name" style="margin-top:0.45rem;">${icon} ${escapeHtml(ex.shortName)}</div>
          </div>
          <div>
            <div class="exam-chip-meta">
              <span>Preparación</span>
              <strong style="color:${color}">${rd.pct}% (${rd.topicsDone}/10)</strong>
            </div>
            <div class="progress-bar-bg" style="margin:4px 0 8px;">
              <div class="progress-bar-fill" style="width:${rd.pct}%; background:${color}"></div>
            </div>
            <div class="exam-chip-actions">
              <button onclick="openCheatSheetView('${ex.subjectId}')" title="Chuleta Express de 1 página">⚡ Chuleta</button>
              <button onclick="openExamSimView('${ex.subjectId}')" title="Simulacro Oficial UNIR 40/60">🎓 Examen</button>
            </div>
          </div>
        </div>`;
    }
    return `
      <section class="exam-strip-section">
        <div class="section-head-row">
          <h3>🗓️ Calendario Oficial de Exámenes (Febrero 2027 · 5 exámenes en 6 días)</h3>
          <button class="btn btn-soft-cyan" onclick="openScheduleView()">📅 Ver Cronograma Completo (43 días) →</button>
        </div>
        <div class="exam-strip-grid">${cards}</div>
      </section>`;
  }

  function renderTodayMissionHtml() {
    const day = getActiveScheduleDay();
    if (!day) return "";
    const color = SUBJECT_COLORS[day.subjectId] || "#10b981";
    const planProg = computePlanProgress();
    const dayDone = day.tasks.filter((t) => state.planDone[t.id]).length;

    return `
      <section class="today-mission-card" style="border-color:${color}66">
        <div class="today-mission-head">
          <div>
            <span class="today-kicker">🎯 Tu Misión de Hoy · ${formatShortDate(day.date)} · ${escapeHtml(day.phaseName)}</span>
            <h2>${escapeHtml(day.title)}</h2>
            <p class="today-mission-goal">${escapeHtml(day.goal)} <strong>(~${day.durationMin} min recomendados)</strong></p>
          </div>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
            <span class="badge-score high" style="padding:5px 11px; font-size:0.78rem;">Hoy: ${dayDone}/${day.tasks.length} · Plan: ${planProg.pct}%</span>
            <button class="btn btn-primary" onclick="togglePomodoroWidget(true)">🍅 Activar Pomodoro</button>
            <button class="btn" onclick="openScheduleView()">📅 Plan completo</button>
          </div>
        </div>
        <div class="mission-tasks-list">
          ${day.tasks
            .map((t) => {
              const checked = !!state.planDone[t.id];
              return `
                <div class="mission-task-row ${checked ? "done" : ""}">
                  <label class="mission-task-left">
                    <input type="checkbox" ${checked ? "checked" : ""} onchange="togglePlanTask('${t.id}')" />
                    <span class="mission-task-label">${escapeHtml(t.text)}</span>
                  </label>
                  <button class="btn" style="padding:0.35rem 0.75rem; font-size:0.76rem;" onclick="launchPlanAction('${t.action}', '${t.target}')">
                    ${actionButtonLabel(t.action)}
                  </button>
                </div>`;
            })
            .join("")}
        </div>
      </section>`;
  }

  function renderScheduleView() {
    const prog = computePlanProgress();
    const todayIso = getTodayIso();
    const activeDay = getActiveScheduleDay();

    const filtered = PACK.schedule.filter((d) => {
      if (state.planFilterPhase === "upcoming") {
        const diff = daysUntil(d.date);
        if (diff < 0 || diff > 7) return false;
      } else if (state.planFilterPhase !== "all" && String(d.phase) !== String(state.planFilterPhase)) {
        return false;
      }
      if (state.planFilterSubj !== "all" && d.subjectId !== state.planFilterSubj && d.subjectId !== "all") {
        return false;
      }
      return true;
    });

    const phasePill = (val, label) =>
      `<button class="phase-pill ${state.planFilterPhase === val ? "active" : ""}" onclick="setPlanPhaseFilter('${val}')">${label}</button>`;

    let html = `
      <div class="hero-banner" style="margin-bottom:1.25rem;">
        <div>
          <h2>📅 Cronograma Inteligente de Estudios (30 Dic 2026 → 10 Feb 2027)</h2>
          <p>Diseñado a medida para tu calendario real: <strong>5 exámenes en 6 días</strong> (05, 06, 08, 09 y 10 de febrero). Acabas los <strong>50 temas el 24 de enero</strong>, dedicas 7 días a <strong>preguntas de desarrollo (60% de la nota) y clases extra</strong>, y llegas con 4 días de sprint y repaso táctico sin trasnochar.</p>
        </div>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
          <button class="btn btn-primary" onclick="printSchedulePdf()">🖨️ Imprimir Cronograma PDF</button>
          <button class="btn" onclick="openExamSimView()">🎓 Simulacro UNIR 40/60</button>
        </div>
      </div>

      ${renderExamStripHtml()}

      <div class="test-toolbar" style="margin-bottom:1rem;">
        <div style="flex:1; min-width:240px;">
          <div style="display:flex; justify-content:space-between; font-size:0.84rem; font-weight:700; margin-bottom:5px;">
            <span>Progreso del Cronograma (${prog.done}/${prog.total} bloques completados)</span>
            <span style="color:var(--accent-emerald)">${prog.pct}%</span>
          </div>
          <div class="progress-bar-bg" style="height:9px;">
            <div class="progress-bar-fill" style="width:${prog.pct}%"></div>
          </div>
        </div>
        <select class="btn" onchange="setPlanSubjFilter(this.value)">
          <option value="all" ${state.planFilterSubj === "all" ? "selected" : ""}>🌐 Todas las materias</option>
          ${PACK.exams.map((ex) => `<option value="${ex.subjectId}" ${state.planFilterSubj === ex.subjectId ? "selected" : ""}>${SUBJECT_ICONS[ex.subjectId]} ${escapeHtml(ex.shortName)} (${ex.date.slice(8,10)}/${ex.date.slice(5,7)})</option>`).join("")}
        </select>
      </div>

      <div class="phase-pills">
        ${phasePill("all", "📋 Todos los 43 días")}
        ${phasePill("upcoming", "⚡ Hoy y próximos 7 días")}
        ${phasePill("1", "1️⃣ Fase 1: 50 Temas (30 Dic–24 Ene)")}
        ${phasePill("2", "2️⃣ Fase 2: Desarrollo 60% y Clases (25–31 Ene)")}
        ${phasePill("3", "3️⃣ Fase 3: Sprint Pre-Examen (01–04 Feb)")}
        ${phasePill("4", "🎯 Fase 4: Semana Exámenes (05–10 Feb)")}
      </div>

      <div class="schedule-days-list">
    `;

    for (const day of filtered) {
      const color = SUBJECT_COLORS[day.subjectId] || "#3b82f6";
      const isToday = day.date === todayIso || (activeDay && day.date === activeDay.date && todayIso < "2026-12-30");
      const allDone = day.tasks.every((t) => state.planDone[t.id]);
      const cls = `day-card ${isToday ? "is-today" : ""} ${day.intensity === "exam" ? "is-exam" : ""} ${allDone ? "is-completed" : ""}`;

      html += `
        <article class="${cls}" style="--subj-color:${color}">
          <div class="day-card-head">
            <div>
              <span class="day-date-tag">${formatShortDate(day.date)}</span>
              <span class="day-phase-tag">${escapeHtml(day.phaseName)}</span>
              ${isToday ? `<span class="day-today-pill">HOY</span>` : ""}
              ${allDone ? `<span class="day-today-pill" style="background:var(--accent-primary);">✅ Completado</span>` : ""}
              <h4>${escapeHtml(day.title)}</h4>
            </div>
            <span style="font-size:0.75rem; color:var(--text-muted); font-weight:700; white-space:nowrap;">⏱️ ~${day.durationMin} min</span>
          </div>
          <p class="day-goal">${escapeHtml(day.goal)}</p>
          <div class="mission-tasks-list">
            ${day.tasks
              .map((t) => {
                const checked = !!state.planDone[t.id];
                return `
                  <div class="mission-task-row ${checked ? "done" : ""}">
                    <label class="mission-task-left">
                      <input type="checkbox" ${checked ? "checked" : ""} onchange="togglePlanTask('${t.id}')" />
                      <span class="mission-task-label">${escapeHtml(t.text)}</span>
                    </label>
                    <button class="btn" style="padding:0.32rem 0.7rem; font-size:0.75rem;" onclick="launchPlanAction('${t.action}', '${t.target}')">
                      ${actionButtonLabel(t.action)}
                    </button>
                  </div>`;
              })
              .join("")}
          </div>
        </article>`;
    }

    if (!filtered.length) {
      html += `<div class="section-card" style="text-align:center; padding:2.5rem;"><h3>No hay días con este filtro</h3><p>Prueba seleccionando «Todos los 43 días».</p></div>`;
    }

    html += `</div>`;
    return html;
  }

  window.printSchedulePdf = function () {
    const rows = PACK.schedule
      .map(
        (d) => `<tr>
          <td style="white-space:nowrap;font-weight:700;">${formatShortDate(d.date)}</td>
          <td><b>${escapeHtml(d.title)}</b><br/><span style="color:#475569;font-size:11px;">${escapeHtml(d.goal)}</span></td>
          <td>${d.tasks.map((t) => `• ${escapeHtml(t.text)}`).join("<br/>")}</td>
          <td style="text-align:center;">${d.durationMin}m</td>
        </tr>`
      )
      .join("");
    const w = window.open("", "_blank");
    if (!w) return alert("Permite las ventanas emergentes para imprimir.");
    w.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Cronograma Exámenes UNIR Feb 2027</title><style>
      body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;max-width:960px;margin:0 auto;padding:20px;font-size:12px;line-height:1.4}
      h1{font-size:20px;color:#1e3a8a;margin-bottom:4px} .sub{color:#475569;margin-bottom:14px}
      .exams{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
      .ex{border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;background:#f8fafc;font-size:11px}
      table{width:100%;border-collapse:collapse} th,td{border:1px solid #cbd5e1;padding:6px 8px;vertical-align:top;text-align:left}
      th{background:#e2e8f0;font-size:11px}
    </style></head><body>
      <h1>📅 Cronograma de Estudios — Máster en Ciberseguridad UNIR (Febrero 2027)</h1>
      <p class="sub">Plan de 43 días (30 Dic 2026 – 10 Feb 2027) optimizado para los 5 exámenes en 6 días.</p>
      <div class="exams">${PACK.exams.map((e) => `<div class="ex"><b>${e.dayLabel}</b><br/>${escapeHtml(e.shortName)}</div>`).join("")}</div>
      <table><thead><tr><th>Fecha</th><th>Bloque y Objetivo</th><th>Tareas Diarias</th><th>Tiempo</th></tr></thead><tbody>${rows}</tbody></table>
      <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script>
    </body></html>`);
    w.document.close();
  };

  // ---------- 2. Vista: Chuletas Express de 1 Página ----------
  function renderCheatSheetView() {
    const sid = state.cheatSubjectId || "redes";
    const sheet = PACK.cheatSheets[sid] || PACK.cheatSheets.redes;
    const ex = EXAM_BY_SUBJ[sid];
    const color = SUBJECT_COLORS[sid] || "#06b6d4";

    const tabs = PACK.exams
      .map(
        (e) => `
        <button class="phase-pill ${e.subjectId === sid ? "active" : ""}" onclick="openCheatSheetView('${e.subjectId}')">
          ${SUBJECT_ICONS[e.subjectId]} ${escapeHtml(e.shortName)} (${e.date.slice(8,10)}/${e.date.slice(5,7)})
        </button>`
      )
      .join("");

    let blocksHtml = "";
    for (const blk of sheet.blocks) {
      let body = "";
      if (blk.type === "code") {
        body = `${blk.note ? `<p class="cheat-note">${escapeHtml(blk.note)}</p>` : ""}
                <pre class="cheat-code">${escapeHtml(blk.code)}</pre>`;
      } else if (blk.type === "table") {
        body = `<div class="cmp-scroll"><table class="cmp-table">
                  <thead><tr>${blk.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
                  <tbody>${blk.rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody>
                </table></div>`;
      } else if (blk.type === "bullets") {
        body = `<ul class="cheat-bullets">${blk.items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}</ul>`;
      }
      blocksHtml += `<section class="cheat-block"><h3>${blk.icon} ${escapeHtml(blk.title)}</h3>${body}</section>`;
    }

    return `
      <div class="topic-header-card">
        <div class="topic-meta-bar">
          <span class="subject-badge" style="background:${color}22; color:${color}; border:1px solid ${color}55;">
            ${SUBJECT_ICONS[sid]} ${escapeHtml(ex ? ex.dayLabel : "")} · ${countdownBadgeHtml(ex ? ex.date : "2027-02-05")}
          </span>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button class="btn" onclick="printCheatSheet('${sid}')">🖨️ Imprimir Chuleta PDF</button>
            <button class="btn btn-soft-amber" onclick="openDevQuestionsView('${sid}')">✍️ Ver Desarrollo (60%)</button>
            <button class="btn btn-primary" onclick="openExamSimView('${sid}')">🎓 Simulacro UNIR</button>
          </div>
        </div>
        <h2 class="topic-title-main" style="margin-bottom:0.35rem;">⚡ ${escapeHtml(sheet.title)}</h2>
        <p style="color:var(--text-secondary); font-size:0.9rem; margin-bottom:0.6rem;">${escapeHtml(sheet.subtitle)}</p>
        <p style="color:var(--accent-emerald); font-size:0.84rem; font-weight:700; margin-bottom:1rem;">📌 Formato de examen: ${escapeHtml(sheet.examFormat)}</p>
        <div class="phase-pills" style="margin-bottom:0;">${tabs}</div>
      </div>
      <div class="cheat-blocks-grid">${blocksHtml}</div>
    `;
  }

  window.printCheatSheet = function (sid) {
    const sheet = PACK.cheatSheets[sid];
    if (!sheet) return;
    const blocks = sheet.blocks
      .map((blk) => {
        if (blk.type === "code") return `<h2>${blk.icon} ${escapeHtml(blk.title)}</h2><pre>${escapeHtml(blk.code)}</pre>`;
        if (blk.type === "table") {
          return `<h2>${blk.icon} ${escapeHtml(blk.title)}</h2><table><tr>${blk.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>${blk.rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</table>`;
        }
        return `<h2>${blk.icon} ${escapeHtml(blk.title)}</h2><ul>${blk.items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}</ul>`;
      })
      .join("");
    const w = window.open("", "_blank");
    if (!w) return alert("Permite ventanas emergentes para imprimir.");
    w.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>${escapeHtml(sheet.title)}</title><style>
      body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;max-width:860px;margin:0 auto;padding:20px;font-size:11.5px;line-height:1.4}
      h1{font-size:18px;color:#1e3a8a;margin:0 0 4px} .sub{color:#475569;margin:0 0 12px}
      h2{font-size:13.5px;border-bottom:2px solid #06b6d4;padding-bottom:2px;margin:14px 0 6px;color:#0f172a}
      pre{background:#f1f5f9;border:1px solid #cbd5e1;padding:8px;border-radius:6px;white-space:pre-wrap;font-size:10.5px}
      table{width:100%;border-collapse:collapse;margin:6px 0} th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:left;vertical-align:top} th{background:#e2e8f0}
      ul{margin:4px 0 0 18px} li{margin-bottom:3px}
    </style></head><body><h1>⚡ ${escapeHtml(sheet.title)}</h1><p class="sub">${escapeHtml(sheet.subtitle)} · ${escapeHtml(sheet.examFormat)}</p>${blocks}<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
  };

  // ---------- 3. Vista: Entrenador de Preguntas de Desarrollo (60% del Examen) ----------
  let openDraftTimer = null;
  window.saveOpenDraft = function (openId, text) {
    state.openDrafts[openId] = text;
    clearTimeout(openDraftTimer);
    openDraftTimer = setTimeout(() => saveState(), 400);
  };

  window.toggleOpenReveal = function (openId) {
    state.openRevealed[openId] = !state.openRevealed[openId];
    renderMain();
  };

  window.toggleOpenRubric = function (openId, rubricId) {
    const k = `${openId}:${rubricId}`;
    state.openRubrics[k] = !state.openRubrics[k];
    if (!state.openRubrics[k]) delete state.openRubrics[k];
    saveState();
    renderMain();
  };

  function renderOpenQuestionCard(oq, indexLabel, forceReveal = false, displayPoints = null) {
    const revealed = forceReveal || !!state.openRevealed[oq.id];
    const draft = state.openDrafts[oq.id] || "";
    const rawMax = oq.rubric.reduce((acc, r) => acc + r.pts, 0);
    const scale = displayPoints && rawMax > 0 ? displayPoints / rawMax : 1;
    const maxPts = displayPoints || rawMax;
    const earned = oq.rubric.reduce((acc, r) => acc + (state.openRubrics[`${oq.id}:${r.id}`] ? r.pts * scale : 0), 0);

    return `
      <article class="open-q-card">
        <div class="open-q-meta">
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
            <span class="q-num-badge">${escapeHtml(indexLabel)}</span>
            <span class="q-type exam-model">${escapeHtml(oq.badge)}</span>
            <span class="day-phase-tag">Temas: ${oq.topicNums.map((n) => "T" + n).join(", ")}</span>
          </div>
          <span style="font-size:0.78rem; color:var(--text-muted); font-weight:700;">
            ⚖️ Valor: ${maxPts.toFixed(1)} pts · ⏱️ ${oq.minutes} min · Autoevaluación: <strong style="color:var(--accent-emerald)">${earned.toFixed(2)}/${maxPts.toFixed(1)}</strong>
          </span>
        </div>
        <h3 class="open-q-title">${escapeHtml(oq.title)}</h3>
        <div class="open-prompt-box">${escapeHtml(oq.prompt)}</div>
        ${oq.codeSnippet ? `<pre class="cheat-code" style="margin-bottom:0.9rem;">${escapeHtml(oq.codeSnippet)}</pre>` : ""}

        <label style="font-size:0.76rem; color:var(--text-muted); font-weight:700; display:block; margin-bottom:4px;">
          ✍️ Tu esquema o borrador de respuesta (se guarda automáticamente):
        </label>
        <textarea class="open-scratchpad" placeholder="Escribe aquí los puntos clave, fórmulas, artículos o código antes de ver la respuesta modelo..." oninput="saveOpenDraft('${oq.id}', this.value)">${escapeHtml(draft)}</textarea>

        <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
          ${!forceReveal ? `<button class="btn ${revealed ? "" : "btn-primary"}" onclick="toggleOpenReveal('${oq.id}')">${revealed ? "🙈 Ocultar Respuesta Modelo" : "✅ Ver Respuesta Modelo de 10 y Rúbrica"}</button>` : ""}
          <button class="btn" onclick="selectTopic('${oq.subjectId}_t${oq.topicNums[0]}')">📖 Repasar Tema ${oq.topicNums[0]}</button>
        </div>

        ${
          revealed
            ? `
          <div class="open-model-box">
            <h4>✅ Respuesta Modelo Oficial de 10/10</h4>
            <div class="open-model-text">${formatRichAnswer(oq.modelAnswer)}</div>
            ${oq.diagramAscii ? `<div style="margin-top:0.85rem;"><strong style="font-size:0.78rem; color:var(--accent-cyan);">📐 Esquema rápido para dibujar en el examen:</strong><pre class="open-diagram-box">${escapeHtml(oq.diagramAscii)}</pre></div>` : ""}
            <div class="rubric-box">
              <div class="rubric-head">
                <span>📋 Rúbrica de Autoevaluación (marca lo que incluiste o dominas)</span>
                <span style="color:var(--accent-emerald)">${earned.toFixed(2)} / ${maxPts.toFixed(1)} pts</span>
              </div>
              <div class="rubric-list">
                ${oq.rubric
                  .map((r) => {
                    const chk = !!state.openRubrics[`${oq.id}:${r.id}`];
                    const itemPts = r.pts * scale;
                    return `
                      <label class="rubric-item">
                        <input type="checkbox" ${chk ? "checked" : ""} onchange="toggleOpenRubric('${oq.id}', '${r.id}')" />
                        <span>${escapeHtml(r.text)}</span>
                        <span class="rubric-pts">+${itemPts.toFixed(2)} pts</span>
                      </label>`;
                  })
                  .join("")}
              </div>
            </div>
          </div>`
            : ""
        }
      </article>`;
  }

  function renderDevQuestionsView() {
    const sid = state.openSubjectId || "sistemas";
    const ex = EXAM_BY_SUBJ[sid];
    const color = SUBJECT_COLORS[sid] || "#f59e0b";
    const list = PACK.openQuestions.filter((q) => q.subjectId === sid);

    const tabs = PACK.exams
      .map(
        (e) => `
        <button class="phase-pill ${e.subjectId === sid ? "active" : ""}" onclick="openDevQuestionsView('${e.subjectId}')">
          ${SUBJECT_ICONS[e.subjectId]} ${escapeHtml(e.shortName)} (5)
        </button>`
      )
      .join("");

    return `
      <div class="topic-header-card">
        <div class="topic-meta-bar">
          <span class="subject-badge" style="background:${color}22; color:${color}; border:1px solid ${color}55;">
            ✍️ 60% de la Nota del Examen · ${escapeHtml(ex ? ex.name : "")}
          </span>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button class="btn btn-soft-cyan" onclick="openCheatSheetView('${sid}')">⚡ Chuleta Express</button>
            <button class="btn btn-primary" onclick="openExamSimView('${sid}')">🎓 Hacer Simulacro 40/60</button>
          </div>
        </div>
        <h2 class="topic-title-main" style="margin-bottom:0.4rem;">✍️ Entrenador de Preguntas de Desarrollo (60% del Examen UNIR)</h2>
        <p style="color:var(--text-secondary); font-size:0.9rem; margin-bottom:1rem;">
          En los exámenes de UNIR el test vale 4 puntos, pero las <strong>preguntas abiertas valen 6 puntos (60%)</strong>. Aquí tienes <strong>25 casos de examen de altísima probabilidad</strong> (incluidos los casos reales de <code>EXAMEN-EJEMPLO.pdf</code>, <code>Tema 08P</code> y <code>Repaso.pdf</code>), con borrador, esquema dibujable y rúbrica autoevaluable.
        </p>
        <div class="phase-pills" style="margin-bottom:0;">${tabs}</div>
      </div>
      ${list.map((oq, i) => renderOpenQuestionCard(oq, `Desarrollo #${i + 1}`)).join("")}
    `;
  }

  // ---------- 4. Vista: Simulacro Oficial UNIR (40% Test + 60% Desarrollo) ----------
  let officialTimer = null;

  function initOfficialExamSim(subjId) {
    clearInterval(officialTimer);
    const idx = qIndex();
    const pool = Object.keys(idx).filter((qid) => idx[qid].subj.id === subjId);
    // Priorizar incluir preguntas de Examen Modelo / Encuesta si es Sistemas
    const profPool = pool.filter((qid) => idx[qid].q.sourceTag);
    const regularPool = pool.filter((qid) => !idx[qid].q.sourceTag && !idx[qid].extra);
    const chosenTest = shuffleArr(profPool).slice(0, 4).concat(shuffleArr(regularPool)).slice(0, 10);

    const openPool = shuffleArr(PACK.openQuestions.filter((q) => q.subjectId === subjId)).slice(0, 2);
    state.examSim = {
      subjectId: subjId,
      testQids: chosenTest,
      testAnswers: {},
      openIds: openPool.map((q) => q.id),
      submitted: false,
      endAt: Date.now() + 120 * 60000
    };
    startOfficialExamTimer();
  }

  function startOfficialExamTimer() {
    clearInterval(officialTimer);
    if (!state.examSim || state.examSim.submitted) return;
    officialTimer = setInterval(() => {
      if (!state.examSim || state.examSim.submitted) return clearInterval(officialTimer);
      const left = state.examSim.endAt - Date.now();
      const el = document.getElementById("official-exam-timer");
      if (el) {
        const mins = Math.max(0, Math.floor(left / 60000));
        const secs = Math.max(0, Math.floor((left % 60000) / 1000));
        el.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
        el.classList.toggle("urgent", left < 10 * 60000);
      }
      if (left <= 0) submitOfficialExam(true);
    }, 1000);
  }

  window.startNewOfficialExam = function (subjId) {
    initOfficialExamSim(subjId || (state.examSim && state.examSim.subjectId) || "redes");
    renderMain();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.answerOfficialTest = function (i, letter) {
    if (!state.examSim || state.examSim.submitted) return;
    state.examSim.testAnswers[i] = letter;
    renderMain();
  };

  window.submitOfficialExam = function (auto) {
    if (!state.examSim || state.examSim.submitted) return;
    state.examSim.submitted = true;
    clearInterval(officialTimer);
    const idx = qIndex();
    state.examSim.testQids.forEach((qid, i) => {
      const ch = state.examSim.testAnswers[i];
      if (ch && idx[qid]) srsUpdate(qid, ch === idx[qid].q.correct);
    });
    saveState();
    if (auto) alert("⏰ ¡Tiempo agotado! Se ha entregado tu examen oficial simulado.");
    renderMain();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function renderExamSimView() {
    if (!state.examSim) initOfficialExamSim("redes");
    const sim = state.examSim;
    const ex = EXAM_BY_SUBJ[sim.subjectId];
    const idx = qIndex();

    // Calcular puntuación Parte 1 (4.0 pts, 0.4 por acierto, sin resta)
    let testAnswered = 0, testCorrect = 0;
    sim.testQids.forEach((qid, i) => {
      if (sim.testAnswers[i]) {
        testAnswered++;
        if (idx[qid] && sim.testAnswers[i] === idx[qid].q.correct) testCorrect++;
      }
    });
    const testScore = testCorrect * 0.4;

    // Calcular puntuación Parte 2 (normalizada a 6.0 pts desde las 2 preguntas abiertas)
    const openObjs = sim.openIds
      .map((id) => PACK.openQuestions.find((q) => q.id === id))
      .filter(Boolean);
    let openEarned = 0, openMax = 0;
    for (const oq of openObjs) {
      const maxQ = oq.rubric.reduce((a, r) => a + r.pts, 0);
      const earnQ = oq.rubric.reduce((a, r) => a + (state.openRubrics[`${oq.id}:${r.id}`] ? r.pts : 0), 0);
      openEarned += earnQ;
      openMax += maxQ;
    }
    const devScore = openMax > 0 ? (openEarned / openMax) * 6.0 : 0;
    const totalScore = testScore + devScore;
    const passed = totalScore >= 5.0;

    const tabs = PACK.exams
      .map(
        (e) => `
        <button class="phase-pill ${e.subjectId === sim.subjectId ? "active" : ""}" onclick="startNewOfficialExam('${e.subjectId}')">
          ${SUBJECT_ICONS[e.subjectId]} ${escapeHtml(e.shortName)} (${e.date.slice(8,10)}/${e.date.slice(5,7)})
        </button>`
      )
      .join("");

    let html = `
      <div class="topic-header-card">
        <div class="topic-meta-bar">
          <span class="subject-badge" style="background:rgba(59,130,246,0.18); color:var(--accent-cyan); border:1px solid rgba(59,130,246,0.4);">
            🎓 Simulación Oficial UNIR · ${escapeHtml(ex ? ex.dayLabel : "")}
          </span>
          <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
            ${!sim.submitted ? `<span class="sim-timer" id="official-exam-timer">120:00</span>` : ""}
            <button class="btn" onclick="startNewOfficialExam('${sim.subjectId}')">🎲 Nuevo Modelo</button>
            ${!sim.submitted ? `<button class="btn btn-primary" onclick="if(confirm('¿Entregar examen para corregir test y abrir rúbricas de desarrollo?')) submitOfficialExam(false)">📤 Entregar Examen</button>` : ""}
          </div>
        </div>
        <h2 class="topic-title-main" style="margin-bottom:0.4rem;">🎓 Simulacro Oficial UNIR — ${escapeHtml(ex ? ex.name : "")}</h2>
        <p style="color:var(--text-secondary); font-size:0.88rem; margin-bottom:0.9rem;">
          Reglas reales: <strong>Parte 1 Test</strong> (10 preguntas × 0,4 pts = <strong>4,0 pts</strong>, los fallos NO restan) + <strong>Parte 2 Desarrollo</strong> (2 casos × 3,0 pts = <strong>6,0 pts</strong>). Necesitas <strong>≥ 5,0/10</strong> para aprobar y sumar tu evaluación continua.
        </p>
        <div class="phase-pills" style="margin-bottom:0;">${tabs}</div>
      </div>
    `;

    if (sim.submitted) {
      html += `
        <div class="exam-sim-scoreboard">
          <div class="score-tile">
            <span>Parte 1 · Test (40%)</span>
            <strong style="color:var(--accent-cyan)">${testScore.toFixed(1)} / 4.0</strong>
            <small style="color:var(--text-muted)">${testCorrect}/10 aciertos</small>
          </div>
          <div class="score-tile">
            <span>Parte 2 · Desarrollo (60%)</span>
            <strong style="color:var(--accent-amber)">${devScore.toFixed(1)} / 6.0</strong>
            <small style="color:var(--text-muted)">Marca tus rúbricas abajo</small>
          </div>
          <div class="score-tile ${passed ? "total-pass" : "total-fail"}">
            <span>Nota Total Simulada</span>
            <strong style="color:${passed ? "var(--accent-emerald)" : "var(--accent-rose)"}">${totalScore.toFixed(1)} / 10</strong>
            <small style="color:${passed ? "var(--accent-emerald)" : "var(--accent-rose)"}; font-weight:700;">${passed ? "🎉 ¡APROBADO!" : "📚 Repasar y repetir"}</small>
          </div>
          <div class="score-tile" style="justify-content:center; gap:0.45rem;">
            <button class="btn btn-primary" onclick="startNewOfficialExam('${sim.subjectId}')">🎲 Otro Modelo</button>
            <button class="btn btn-soft-cyan" onclick="openCheatSheetView('${sim.subjectId}')">⚡ Ver Chuleta</button>
          </div>
        </div>`;
    } else {
      html += `
        <div class="test-toolbar sim-sticky">
          <span><strong>Parte 1 (Test):</strong> ${testAnswered}/10 respondidas · <strong>Parte 2 (Desarrollo):</strong> 2 casos abiertos</span>
          <button class="btn btn-primary" onclick="if(confirm('¿Entregar examen oficial?')) submitOfficialExam(false)">📤 Entregar y Corregir</button>
        </div>`;
    }

    html += `<h3 class="flow-step-title" style="margin-top:0.5rem;"><span>1</span> Parte 1 — Preguntas Tipo Test (4,0 puntos · 0,4 pts c/u · No restan fallos)</h3>`;
    sim.testQids.forEach((qid, i) => {
      const e = idx[qid];
      if (!e) return;
      html += questionCard({
        qid: `offsim:${qid}`,
        q: e.q,
        label: `T${i + 1}`,
        chosen: sim.testAnswers[i],
        reveal: sim.submitted,
        locked: sim.submitted,
        onPick: (L) => `answerOfficialTest(${i},'${L}')`,
        header: `<div class="q-origin">Tema ${e.topic.num} · ${escapeHtml(e.topic.title.replace(/^Tema\s+\d+\.\s*/i, ""))}</div>`
      });
    });

    html += `<h3 class="flow-step-title" style="margin-top:2rem;"><span>2</span> Parte 2 — Preguntas Abiertas de Desarrollo (6,0 puntos · 3,0 pts c/u)</h3>`;
    html += `<p style="color:var(--text-secondary); font-size:0.88rem; margin-bottom:1rem;">${sim.submitted ? "✅ Examen entregado: revisa las respuestas modelo y marca en las rúbricas los puntos que incluiste para calcular tu nota final sobre 10." : "Redacta tu esquema en los recuadros. Al entregar el examen se desbloquearán las respuestas modelo y las rúbricas de corrección."}</p>`;
    openObjs.forEach((oq, i) => {
      html += renderOpenQuestionCard(oq, `Pregunta Abierta ${i + 1} (3,0 pts)`, sim.submitted, 3.0);
    });

    if (!sim.submitted) setTimeout(startOfficialExamTimer, 0);
    return html;
  }

  // ---------- 5. Mejora de Cada Tema: Tarjeta "⚡ Entiéndelo en 60 Segundos" ----------
  function renderQuick60Html(subj, topic) {
    const q60 = topic.quick_60s || (PACK.quick60s && PACK.quick60s[topic.key]);
    if (!q60) return "";
    return `
      <div class="quick60-box">
        <div class="quick60-header">
          <h4>⚡ Entiéndelo en 60 Segundos (Concepto Fácil y Rápido)</h4>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center;">
            <span class="quick60-badge">Método Rápido de Examen</span>
            <button class="btn" style="padding:3px 9px; font-size:0.74rem;" onclick="openCheatSheetView('${subj.id}')">⚡ Chuleta</button>
            <button class="btn" style="padding:3px 9px; font-size:0.74rem;" onclick="openDevQuestionsView('${subj.id}')">✍️ Desarrollo</button>
          </div>
        </div>
        <div class="quick60-grid">
          <div class="q60-tile simple">
            <span class="q60-label">💡 En palabras simples</span>
            <p>${escapeHtml(q60.simple)}</p>
          </div>
          <div class="q60-tile analogy">
            <span class="q60-label">🧠 Analogía para no olvidarlo</span>
            <p>${escapeHtml(q60.analogy)}</p>
          </div>
          <div class="q60-tile trap">
            <span class="q60-label">⚠️ Clave / Trampa típica de examen</span>
            <p>${escapeHtml(q60.trap)}</p>
          </div>
          <div class="q60-tile mnemonic">
            <span class="q60-label">🔑 Regla rápida / Fórmula</span>
            <p>${escapeHtml(q60.mnemonic)}</p>
          </div>
        </div>
      </div>`;
  }

  const _renderTopicFlowPrev = renderTopicFlow;
  renderTopicFlow = function () {
    let html = _renderTopicFlowPrev();
    const found = findTopic(state.activeTopicKey);
    if (!found) return html;
    const q60Html = renderQuick60Html(found.subj, found.topic);
    if (q60Html) {
      html = html.replace('<div class="summary-box">', q60Html + '<div class="summary-box">');
    }
    return html;
  };

  // ---------- 6. Mejora del Dashboard Principal (Vista Ejecutiva Studio) ----------
  renderDashboard = function () {
    const stats = computeGlobalStats();
    const st = srsStats();
    const planProg = computePlanProgress();

    let html = `
      ${renderExamStripHtml()}
      ${renderTodayMissionHtml()}

      <div class="tools-grid">
        <button class="tool-card" onclick="openScheduleView()"><span>📅</span><b>Cronograma</b><small>${planProg.pct}% · 43 días hasta 10 Feb</small></button>
        <button class="tool-card" onclick="openExamSimView('redes')"><span>🎓</span><b>Examen UNIR</b><small>Simulacro real 40% + 60%</small></button>
        <button class="tool-card" onclick="openDevQuestionsView('sistemas')"><span>✍️</span><b>Desarrollo (60%)</b><small>25 casos + Examen Modelo</small></button>
        <button class="tool-card" onclick="openCheatSheetView('redes')"><span>⚡</span><b>Chuletas 1 Pág.</b><small>5 guías + apuntes de clase</small></button>
        <button class="tool-card" onclick="openSolvedBank('redes')"><span>✅</span><b>Tests Resueltos</b><small>500 oficiales verificados</small></button>
        <button class="tool-card" onclick="navigateSimulacro()"><span>🎯</span><b>Test Global</b><small>1.030 preg. + Encuesta</small></button>
        <button class="tool-card" onclick="startReview()"><span>🔁</span><b>Repaso Hoy</b><small>${st.due} pendientes · ${st.mastered} dominadas</small></button>
        <button class="tool-card" onclick="goView('weak')"><span>📊</span><b>Puntos Débiles</b><small>Qué repasar primero</small></button>
        <button class="tool-card" onclick="goView('glossary')"><span>📖</span><b>Glosario</b><small>250 siglas y términos</small></button>
        <button class="tool-card" onclick="goView('compare')"><span>⚖️</span><b>Comparativas</b><small>35 tablas cara a cara</small></button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-val">${stats.completedCount} / ${stats.totalTopics}</span>
          <span class="kpi-label">Temas Estudiados</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-val">${stats.answeredQuestions} / ${stats.totalQuestions}</span>
          <span class="kpi-label">Tests Oficiales Hechos</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-val" style="color:var(--accent-emerald)">${stats.avgGrade}</span>
          <span class="kpi-label">Nota Media Tests (/10)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-val" style="color:var(--accent-amber)">${planProg.done} / ${planProg.total}</span>
          <span class="kpi-label">Bloques del Plan Hechos</span>
        </div>
      </div>

      <div class="section-head-row" style="margin-top:0.5rem;">
        <h3>📚 Tus 5 Materias (Ordenadas por fecha de examen)</h3>
        <button class="btn" onclick="resetAllProgress()">🔄 Reiniciar Estadísticas</button>
      </div>
      <div class="subjects-grid">
    `;

    for (const subj of window.STUDY_DATA.subjects) {
      const color = SUBJECT_COLORS[subj.id] || "#3b82f6";
      const icon = SUBJECT_ICONS[subj.id] || "📘";
      const ex = EXAM_BY_SUBJ[subj.id];
      const rd = computeSubjectReadiness(subj.id);

      html += `
        <div class="subject-card" style="border-top:3px solid ${color}">
          <div>
            <div class="subject-card-header">
              <span class="subject-badge" style="background:${color}22; color:${color}; border:1px solid ${color}55;">
                ${icon} ${ex ? `Examen ${ex.date.slice(8,10)}/${ex.date.slice(5,7)} · ${ex.time}` : "10 Temas"}
              </span>
              ${ex ? countdownBadgeHtml(ex.date) : ""}
            </div>
            <h3 style="margin: 0.65rem 0 0.35rem;">${escapeHtml(subj.name)}</h3>
            <div class="stat-row" style="margin-bottom:4px;">
              <span>Preparación global</span>
              <strong style="color:${color}">${rd.pct}% · Aciertos ${rd.correct}/${rd.answered || 100}</strong>
            </div>
            <div class="progress-bar-bg" style="margin-bottom:0.85rem;">
              <div class="progress-bar-fill" style="width:${rd.pct}%; background:${color}"></div>
            </div>
            <div class="subject-topic-pills">
      `;

      for (const t of subj.topics) {
        const sc = getTopicScore(t);
        const isDone = state.completedTopics[t.key];
        let statusRight = "";
        if (sc) {
          statusRight = `<span style="color:${sc.correct >= 7 ? "var(--accent-emerald)" : "var(--accent-amber)"}; font-weight:700;">${sc.correct}/10</span>`;
        } else if (isDone) {
          statusRight = `<span>✅</span>`;
        } else {
          statusRight = `<span style="color:var(--text-muted)">60s →</span>`;
        }
        html += `
          <div class="topic-pill" onclick="selectTopic('${t.key}')">
            <span><strong>T${t.num}.</strong> ${escapeHtml(t.title.replace(/^Tema\s+\d+\.\s*/i, ""))}</span>
            ${statusRight}
          </div>`;
      }

      html += `
            </div>
          </div>
          <div style="display:flex; gap:0.4rem; margin-top:0.5rem; flex-wrap:wrap;">
            <button class="btn btn-primary" style="flex:1; justify-content:center;" onclick="selectTopic('${subj.id}_t1')">📖 Estudiar</button>
            <button class="btn btn-soft-cyan" style="flex:1; justify-content:center;" onclick="openCheatSheetView('${subj.id}')">⚡ Chuleta</button>
            <button class="btn btn-success" style="flex:1; justify-content:center;" onclick="openSolvedBank('${subj.id}')">✅ Tests</button>
            <button class="btn" title="Preguntas de Desarrollo (60%)" onclick="openDevQuestionsView('${subj.id}')">✍️</button>
            <button class="btn" title="Imprimir resúmenes de la materia" onclick="printSubject('${subj.id}')">🖨️</button>
          </div>
        </div>`;
    }

    html += `</div>`;
    return html;
  };

  // ---------- 7. Mejora del Sidebar y Vistas Extra ----------
  Object.assign(EXTRA_VIEWS, {
    schedule: [renderScheduleView, "Cronograma de Estudios (Feb 2027)"],
    cheatsheet: [renderCheatSheetView, "Chuletas Express de 1 Página"],
    open: [renderDevQuestionsView, "Preguntas de Desarrollo (60% Examen)"],
    examsim: [renderExamSimView, "Simulacro Oficial UNIR (40/60)"]
  });

  const _renderSidebarPrev = renderSidebar;
  renderSidebar = function () {
    _renderSidebarPrev();
    const firstBtn = document.querySelector("#nav-tree .nav-special-btn");
    if (firstBtn) {
      const mk = (view, icon, label, fn) =>
        `<button class="nav-special-btn ${state.view === view ? "active" : ""}" onclick="${fn}"><span>${icon}</span> ${label}</button>`;
      firstBtn.insertAdjacentHTML(
        "afterend",
        mk("schedule", "📅", "Cronograma (43 días)", "openScheduleView()") +
          mk("examsim", "🎓", "Examen Oficial UNIR (40/60)", "openExamSimView()") +
          mk("open", "✍️", "Desarrollo (25 casos · 60%)", "openDevQuestionsView()") +
          mk("cheatsheet", "⚡", "Chuletas Express (5 guías)", "openCheatSheetView()")
      );
    }

    // Añadir fecha de examen y acceso rápido a Chuleta en cada grupo de materia
    const groups = document.querySelectorAll("#nav-tree .subj-group");
    groups.forEach((grp, idx) => {
      const subj = window.STUDY_DATA.subjects[idx];
      if (!subj) return;
      const ex = EXAM_BY_SUBJ[subj.id];
      const header = grp.querySelector(".subj-header");
      if (header && ex) {
        const countSpan = header.querySelector("span[style*='font-size:0.72rem']");
        if (countSpan) {
          countSpan.innerHTML = `<strong style="color:var(--accent-cyan)">${ex.date.slice(8,10)}/${ex.date.slice(5,7)}</strong> · ${countSpan.textContent}`;
        }
      }
      const topicsDiv = grp.querySelector(".subj-topics");
      if (topicsDiv) {
        const activeCheat = state.view === "cheatsheet" && state.cheatSubjectId === subj.id;
        topicsDiv.insertAdjacentHTML(
          "afterbegin",
          `<button class="topic-btn ${activeCheat ? "active" : ""}" style="border:1px solid rgba(6,182,212,0.35); background:${activeCheat ? "var(--accent-cyan)" : "rgba(6,182,212,0.1)"}; color:${activeCheat ? "#fff" : "#22d3ee"}; font-weight:700; margin-bottom:4px;" onclick="openCheatSheetView('${subj.id}')">
            <span>⚡ Chuleta Express (1 pág.)</span>
            <span class="topic-status">PDF</span>
          </button>`
        );
      }
    });
  };

  // ---------- 8. Temporizador Pomodoro Integrado ----------
  const pomo = {
    workMin: 25,
    breakMin: 5,
    isBreak: false,
    remainingSec: 25 * 60,
    running: false,
    timer: null
  };

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.55);
    } catch (e) {}
  }

  function updatePomoUI() {
    const mm = String(Math.floor(pomo.remainingSec / 60)).padStart(2, "0");
    const ss = String(pomo.remainingSec % 60).padStart(2, "0");
    const txt = `${mm}:${ss}`;
    const pillTime = document.getElementById("pomo-pill-time");
    const disp = document.getElementById("pomo-display");
    const status = document.getElementById("pomo-status");
    const pill = document.getElementById("pomodoro-pill");
    const startBtn = document.getElementById("pomo-start-btn");
    const footer = document.getElementById("pomo-footer");
    if (pillTime) pillTime.textContent = txt;
    if (disp) disp.textContent = txt;
    if (pill) pill.classList.toggle("running", pomo.running);
    if (startBtn) startBtn.textContent = pomo.running ? "⏸ Pausar" : "▶ Iniciar";
    if (status) {
      status.textContent = pomo.isBreak
        ? "☕ Descanso corto — estira y descansa la vista"
        : pomo.running
        ? "🔥 En foco total — sin distracciones"
        : "Bloque de estudio enfocado";
    }
    if (footer) footer.innerHTML = `Sesiones completadas: <strong>${state.pomoSessions || 0}</strong>`;
  }

  window.togglePomodoroWidget = function (force) {
    const pop = document.getElementById("pomodoro-popover");
    if (!pop) return;
    const open = typeof force === "boolean" ? force : !pop.classList.contains("open");
    pop.classList.toggle("open", open);
    updatePomoUI();
  };

  window.setPomodoroPreset = function (workMin, breakMin, btnEl) {
    clearInterval(pomo.timer);
    pomo.running = false;
    pomo.isBreak = false;
    pomo.workMin = workMin;
    pomo.breakMin = breakMin;
    pomo.remainingSec = workMin * 60;
    document.querySelectorAll(".pomo-tab").forEach((b) => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");
    updatePomoUI();
  };

  window.togglePomodoroRun = function () {
    if (pomo.running) {
      clearInterval(pomo.timer);
      pomo.running = false;
      updatePomoUI();
      return;
    }
    pomo.running = true;
    updatePomoUI();
    pomo.timer = setInterval(() => {
      pomo.remainingSec--;
      if (pomo.remainingSec <= 0) {
        clearInterval(pomo.timer);
        pomo.running = false;
        playChime();
        if (!pomo.isBreak) {
          state.pomoSessions = (state.pomoSessions || 0) + 1;
          saveState();
          pomo.isBreak = true;
          pomo.remainingSec = pomo.breakMin * 60;
        } else {
          pomo.isBreak = false;
          pomo.remainingSec = pomo.workMin * 60;
        }
      }
      updatePomoUI();
    }, 1000);
  };

  window.resetPomodoro = function () {
    clearInterval(pomo.timer);
    pomo.running = false;
    pomo.remainingSec = (pomo.isBreak ? pomo.breakMin : pomo.workMin) * 60;
    updatePomoUI();
  };

  window.switchPomodoroPhase = function () {
    clearInterval(pomo.timer);
    pomo.running = false;
    pomo.isBreak = !pomo.isBreak;
    pomo.remainingSec = (pomo.isBreak ? pomo.breakMin : pomo.workMin) * 60;
    updatePomoUI();
  };

  // Por defecto abrir Redes (Examen #1) si no hay estado guardado todavía
  if (!localStorage.getItem(STORAGE_KEY)) {
    state.openSubjects = { redes: true, forense: false, sistemas: false, gobierno: false, ciberdelitos: false };
    state.activeTopicKey = "redes_t1";
  }

  // Buscador global ampliado: también busca en Guías 60s, Desarrollo (25 casos) y Preguntas de Examen Modelo/Encuesta
  const _renderSearchPrev = renderSearchView;
  renderSearchView = function () {
    const q = (state.searchQuery || "").toLowerCase();
    let extraHtml = "";
    if (q) {
      const openHits = PACK.openQuestions.filter(
        (oq) =>
          oq.title.toLowerCase().includes(q) ||
          oq.prompt.toLowerCase().includes(q) ||
          oq.modelAnswer.toLowerCase().includes(q)
      );
      if (openHits.length) {
        extraHtml += `<h3 style="margin:1.25rem 0 0.75rem; color:var(--accent-amber);">✍️ Preguntas de Desarrollo Relacionadas (${openHits.length})</h3><div class="key-points-grid">`;
        for (const oq of openHits.slice(0, 6)) {
          extraHtml += `
            <div class="key-point-card" style="border-top-color:var(--accent-amber); cursor:pointer;" onclick="openDevQuestionsView('${oq.subjectId}')">
              <span style="font-size:0.72rem; color:var(--accent-amber); font-weight:700;">${escapeHtml(oq.badge)}</span>
              <h4 style="margin-top:4px;">${escapeHtml(oq.title)}</h4>
              <p>${escapeHtml(oq.prompt.slice(0, 140))}...</p>
            </div>`;
        }
        extraHtml += `</div>`;
      }

      const profHits = PACK.professorQuestions.filter(
        (pq) =>
          pq.question.toLowerCase().includes(q) ||
          pq.explanation.toLowerCase().includes(q) ||
          Object.values(pq.options).some((v) => v.toLowerCase().includes(q))
      );
      if (profHits.length) {
        extraHtml += `<h3 style="margin:1.25rem 0 0.75rem; color:var(--accent-rose);">🎯 Preguntas de Examen Modelo / Encuesta Docente (${profHits.length})</h3>`;
        for (const pq of profHits.slice(0, 8)) {
          extraHtml += `
            <div class="section-card" style="padding:1rem 1.25rem;">
              <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
                <span class="q-type ${pq.source === "EXAMEN-EJEMPLO" ? "exam-model" : "prof-quiz"}">${pq.source === "EXAMEN-EJEMPLO" ? "🎯 Examen Modelo UNIR" : "📋 Encuesta Docente"}</span>
                <button class="btn" style="padding:2px 8px; font-size:0.72rem;" onclick="selectTopic('${pq.topicKey}', 'test')">Ir al Tema →</button>
              </div>
              <p style="color:var(--text-primary); font-weight:700; margin-bottom:0.35rem;">${escapeHtml(pq.question)}</p>
              <p style="font-size:0.85rem; color:var(--accent-emerald); margin-bottom:0.2rem;">✅ ${pq.correct}) ${escapeHtml(pq.options[pq.correct])}</p>
              <p style="font-size:0.81rem; color:var(--text-muted); margin:0;">${escapeHtml(pq.explanation)}</p>
            </div>`;
        }
      }
    }
    return extraHtml + _renderSearchPrev();
  };

  // Actualizar Breadcrumb del Panel General + reset completo de progreso
  const _resetAllPrev = resetAllProgress;
  resetAllProgress = function () {
    if (!confirm("¿Seguro que deseas reiniciar estadísticas de tests, cronograma y rúbricas de desarrollo?")) return;
    state.completedTopics = {};
    state.userAnswers = {};
    state.examSubmitted = {};
    state.srs = {};
    state.planDone = {};
    state.openRubrics = {};
    saveState();
    renderAll();
  };

  // Asegurar scroll arriba en cambios de vista de app.js/features.js también
  const _selectTopicScroll = selectTopic;
  selectTopic = function (topicKey, tab = null) {
    _selectTopicScroll(topicKey, tab);
    if (tab !== "test") scrollTopNow();
  };

  const _renderTopbarPrev = renderTopbar;
  renderTopbar = function () {
    if (state.view === "dashboard") {
      document.getElementById("breadcrumb").innerHTML =
        `<span>Inicio</span> <span>›</span> <strong>Panel de Estudio (Feb 2027)</strong>`;
    } else {
      _renderTopbarPrev();
    }
  };
})();
