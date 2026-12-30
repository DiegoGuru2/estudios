// =====================================================================
//  redesign.js — CyberStudy Aether v4.0
//  • Modal Interactivo Universal para TODOS los Tests (1-a-1 o Lista,
//    Resueltos, Extra/Examen Modelo y Test Global — sin scroll infinito)
//  • Rediseño Visual Completo Bento Editorial (Matte Obsidian + Aurora)
//  • Temas compactos en 3 Pestañas + Galería Visual con Ilustraciones Gemini
//  • Sidebar limpio y agrupado por categorías
// =====================================================================

(function () {
  if (typeof window === "undefined" || !window.STUDY_DATA || !window.STUDY_PACK) return;

  const PACK = window.STUDY_PACK;
  const EXAM_BY_SUBJ = {};
  for (const ex of PACK.exams) EXAM_BY_SUBJ[ex.subjectId] = ex;

  const SUBJECT_COVERS = {
    redes: "assets/subjects/redes.jpg",
    forense: "assets/subjects/forense.jpg",
    sistemas: "assets/subjects/sistemas.jpg",
    gobierno: "assets/subjects/gobierno.jpg",
    ciberdelitos: "assets/subjects/ciberdelitos.jpg"
  };

  const VISUAL_PLATES = {
    redes: {
      img: "assets/visuals/visual_network_dmz.jpg",
      title: "Arquitectura de Defensa Perimetral, DMZ y Túneles Cifrados",
      caption: "Visualiza la Defensa en Profundidad: firewalls en capas (IPTables/ENS APP-1..7), zona desmilitarizada (DMZ), detección activa (IDS/IPS Snort) y comunicaciones cifradas extremo a extremo (IPsec ESP, TLS, WPA3)."
    },
    forense: {
      img: "assets/visuals/visual_forensics_lab.jpg",
      title: "Laboratorio Forense Digital: Volatilidad, Cadena de Custodia y Evidencia",
      caption: "Representación del método DFIR: captura prioritaria de RAM volátil (RFC 3227), preservación sellada con hashes SHA-256 (ISO 27037), análisis de discos/sistemas de ficheros y extracción controlada en móviles."
    },
    sistemas: {
      img: "assets/visuals/visual_web_ssdlc.jpg",
      title: "Ingeniería Segura SSDLC, Barrera WAF/RASP, Cloud Vault y Big Data",
      caption: "Flujo completo de protección: código revisado desde el desarrollo (SAST/SCA), defensa perimetral proxy inverso (WAF) e interna (RASP), custodia de claves en Azure Key Vault y clúster Hadoop autenticado con Kerberos."
    },
    gobierno: {
      img: "assets/visuals/visual_governance_iso.jpg",
      title: "Gobernanza Estratégica, Ciclo PDCA (ISO 27001:2022) y Radar de Riesgos",
      caption: "Alineación ejecutiva: liderazgo y mejora continua PDCA (cláusulas 4–10 y 93 controles en 4 dominios), evaluación de madurez (CMMI/O-ISM3/NIST CSF) y gestión estructurada de riesgos (ISO 31000 y MAGERIT)."
    },
    ciberdelitos: {
      img: "assets/visuals/visual_cyberlaw_justice.jpg",
      title: "Justicia Digital, Privacidad (RGPD/NIS 2) y Sello de Confianza eIDAS",
      caption: "Marco jurídico integral: protección de datos (72h AEPD), obligaciones directivas (NIS 2 24h/72h), firma electrónica cualificada (eIDAS/Ley 6/2020), tipificación penal (arts. 197 bis/264/248 CP) y validez probatoria."
    }
  };

  // ---------- Estado del Modal Universal de Tests + Pestaña de Tema ----------
  state.topicStudioTab = "esencial"; // 'esencial' | 'ejemplos' | 'repaso'
  const testModal = {
    open: false,
    kind: "topic_practice", // 'topic_practice' | 'topic_solved' | 'topic_extra' | 'subject_solved' | 'global_test'
    topicKey: "redes_t1",
    subjectId: "redes",
    solvedTopicNum: 1,
    solvedSearch: "",
    solvedOnlyCorrected: false,
    viewLayout: "stepper", // 'stepper' (1 a 1 sin scroll) | 'list' (compacto)
    pos: 0
  };

  function daysLeftLocal(iso) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const [y, m, d] = iso.split("-").map(Number);
    return Math.round((new Date(y, m - 1, d) - today) / 86400000);
  }

  function getMasteryBadge(topic) {
    const sc = getTopicScore(topic);
    if (sc && sc.answered >= topic.questions.length && sc.correct >= 8) {
      return { cls: "ok", label: `🏆 ${sc.correct}/${sc.total}`, full: "🏆 Dominado (≥8/10)", color: "var(--accent-emerald)" };
    }
    if (sc && sc.answered >= topic.questions.length && sc.correct >= 5) {
      return { cls: "mid", label: `⚠️ ${sc.correct}/${sc.total}`, full: "⚠️ Aprobado justo (<8/10)", color: "var(--accent-amber)" };
    }
    if (sc && sc.answered > 0) {
      return { cls: "ko", label: `🔴 ${sc.correct}/${sc.answered}`, full: "🔴 En progreso (<5/10)", color: "var(--accent-rose)" };
    }
    if (state.completedTopics[topic.key]) {
      return { cls: "read", label: "📘 Leído", full: "📘 Leído (falta test ≥8)", color: "var(--accent-cyan)" };
    }
    return { cls: "", label: "Pendiente", full: "⏳ Pendiente", color: "var(--text-muted)" };
  }

  // =====================================================================
  //  1. MODAL UNIVERSAL DE TESTS (Adiós scroll infinito en todos los tests)
  // =====================================================================
  function ensureTestModalDom() {
    if (document.getElementById("test-studio-modal")) return;
    const el = document.createElement("div");
    el.id = "test-studio-modal";
    el.className = "test-modal-overlay";
    el.onclick = (e) => {
      if (e.target === el) closeTestModal();
    };
    el.innerHTML = `<div class="test-modal-shell" id="test-modal-shell"></div>`;
    document.body.appendChild(el);
  }

  window.openTopicTestModal = function (topicKey, mode = "instant", extraOnly = false) {
    const found = findTopic(topicKey || state.activeTopicKey);
    if (!found) return;
    state.activeTopicKey = found.topic.key;
    if (mode) state.testMode = mode;
    testModal.open = true;
    testModal.topicKey = found.topic.key;
    testModal.subjectId = found.subj.id;
    testModal.kind = extraOnly ? "topic_extra" : mode === "study" ? "topic_solved" : "topic_practice";
    testModal.pos = 0;
    testModal.viewLayout = mode === "study" ? "list" : "stepper";
    ensureTestModalDom();
    document.getElementById("test-studio-modal").classList.add("open");
    document.body.classList.add("modal-lock");
    renderTestModal();
  };

  window.openSolvedBankModal = function (subjId, topicNum = 1) {
    testModal.open = true;
    testModal.kind = "subject_solved";
    testModal.subjectId = subjId || "redes";
    testModal.solvedTopicNum = topicNum || 1;
    testModal.solvedSearch = "";
    testModal.solvedOnlyCorrected = false;
    ensureTestModalDom();
    document.getElementById("test-studio-modal").classList.add("open");
    document.body.classList.add("modal-lock");
    renderTestModal();
  };

  window.openGlobalTestModal = function (subjId = null) {
    if (subjId) {
      state.simulacro.subjectId = subjId;
      generateSimulacroQuestions();
    } else if (!state.simulacro.qids || !state.simulacro.qids.length) {
      generateSimulacroQuestions();
    }
    testModal.open = true;
    testModal.kind = "global_test";
    testModal.pos = 0;
    testModal.viewLayout = "stepper";
    ensureTestModalDom();
    document.getElementById("test-studio-modal").classList.add("open");
    document.body.classList.add("modal-lock");
    renderTestModal();
  };

  window.closeTestModal = function () {
    testModal.open = false;
    const el = document.getElementById("test-studio-modal");
    if (el) el.classList.remove("open");
    document.body.classList.remove("modal-lock");
    renderSidebar();
    renderMain();
  };

  window.tmSetLayout = function (layout) {
    testModal.viewLayout = layout;
    renderTestModal();
  };

  window.tmSetPos = function (idx) {
    testModal.pos = Math.max(0, idx);
    renderTestModal();
    const b = document.getElementById("tm-body-scroll");
    if (b) b.scrollTop = 0;
  };

  window.tmSetTopicMode = function (mode) {
    state.testMode = mode;
    if (mode === "study") {
      testModal.kind = "topic_solved";
    } else if (testModal.kind === "topic_solved") {
      testModal.kind = "topic_practice";
    }
    saveState();
    renderTestModal();
  };

  window.tmSwitchKind = function (kind) {
    const prevKind = testModal.kind;
    testModal.kind = kind;
    testModal.pos = 0;
    if (kind === "topic_solved") {
      state.testMode = "study";
      testModal.viewLayout = "list";
    } else {
      if (state.testMode === "study") state.testMode = "instant";
      if (prevKind === "topic_solved") testModal.viewLayout = "stepper";
    }
    renderTestModal();
  };

  window.tmAnswerTopic = function (topicKey, qNum, letter) {
    answerQuestion(topicKey, qNum, letter);
    if (testModal.open) renderTestModal();
  };

  window.tmAnswerGlobal = function (i, letter) {
    answerSimulacro(i, letter);
    if (testModal.open) renderTestModal();
  };

  window.tmUpdateGlobalCfg = function (field, val) {
    updateSimulacroConfig(field, val);
    testModal.pos = 0;
    if (testModal.open) renderTestModal();
  };

  window.tmSetSolvedSubj = function (subjId) {
    testModal.subjectId = subjId;
    testModal.solvedTopicNum = 1;
    renderTestModal();
  };

  window.tmSetSolvedTopic = function (num) {
    testModal.solvedTopicNum = num;
    renderTestModal();
    const b = document.getElementById("tm-body-scroll");
    if (b) b.scrollTop = 0;
  };

  window.tmSetSolvedCorrected = function (flag) {
    testModal.solvedOnlyCorrected = !!flag;
    renderTestModal();
  };

  window.tmFilterSolvedSearch = function (val) {
    testModal.solvedSearch = val || "";
    const q = testModal.solvedSearch.toLowerCase().trim();
    document.querySelectorAll("#tm-body-scroll .solved-q-wrap").forEach((el) => {
      el.style.display = !q || el.dataset.search.includes(q) ? "" : "none";
    });
  };

  function renderTestModal() {
    const shell = document.getElementById("test-modal-shell");
    if (!shell) return;

    if (testModal.kind === "subject_solved") {
      shell.innerHTML = renderSolvedModalHtml();
      return;
    }
    if (testModal.kind === "global_test") {
      shell.innerHTML = renderGlobalModalHtml();
      return;
    }

    // Topic tests: official practice, solved study, or extra/professor questions
    const found = findTopic(testModal.topicKey);
    if (!found) return;
    const { subj, topic } = found;
    const color = SUBJECT_COLORS[subj.id] || "#06b6d4";
    const ansMap = state.userAnswers[topic.key] || {};
    const isExtra = testModal.kind === "topic_extra";
    const isStudy = testModal.kind === "topic_solved" || state.testMode === "study";
    const isExam = !isStudy && state.testMode === "exam";
    const submitted = !!state.examSubmitted[topic.key];
    const reveal = isStudy || !isExam || submitted;
    const rawQs = isExtra ? topic.extra_questions || [] : topic.questions || [];
    const qs =
      !isStudy && typeof getShuffledQuestionList === "function"
        ? getShuffledQuestionList(`${testModal.kind}:${topic.key}`, rawQs)
        : rawQs;
    const total = qs.length;
    if (testModal.pos >= total) testModal.pos = Math.max(0, total - 1);

    let answered = 0, correct = 0;
    for (const q of qs) {
      if (ansMap[q.num]) {
        answered++;
        if (ansMap[q.num] === q.correct) correct++;
      }
    }
    const pct = total ? Math.round((answered / total) * 100) : 0;
    const grade = total ? ((correct / total) * 10).toFixed(1) : "0.0";
    const strictOk = answered === total && correct >= Math.ceil(total * 0.8);

    const pills = qs
      .map((q, i) => {
        const ch = ansMap[q.num];
        let cls = "tm-q-pill";
        if (i === testModal.pos && testModal.viewLayout === "stepper") cls += " current";
        if (!isStudy && ch) {
          if (reveal) cls += ch === q.correct ? " ok" : " ko";
          else cls += " picked";
        }
        return `<button class="${cls}" onclick="tmSetPos(${i})">${isExtra ? "E" + (i + 1) : i + 1}</button>`;
      })
      .join("");

    const makeCard = (q, i) =>
      questionCard({
        qid: `${topic.key}:${q.num}`,
        q,
        label: isExtra ? `E${i + 1}` : !isStudy && state.settings.shuffle ? `P${i + 1}` : `P${q.num}`,
        chosen: ansMap[q.num],
        reveal,
        studyMode: isStudy,
        locked: isStudy || (!isExam && !!ansMap[q.num]) || (isExam && submitted),
        onPick: (L) => `tmAnswerTopic('${topic.key}','${q.num}','${L}')`
      });

    let bodyHtml = "";
    if (!total) {
      bodyHtml = `<div class="section-card" style="text-align:center; padding:2rem;"><h3>Sin preguntas en esta sección</h3></div>`;
    } else if (testModal.viewLayout === "stepper") {
      bodyHtml = makeCard(qs[testModal.pos], testModal.pos);
      if (!isStudy && answered === total && reveal) {
        bodyHtml += `
          <div class="flow-finish ${strictOk ? "ok" : "ko"}" style="margin-top:1rem; margin-bottom:0;">
            <div>
              <h3>${strictOk ? "🏆 ¡Test DOMINADO (≥ 8/10)!" : "⚠️ Sigue practicando hasta superar 8/10"}</h3>
              <p>Aciertos: <strong>${correct}/${total}</strong> · Nota: <strong>${grade}/10</strong></p>
            </div>
            <button class="btn btn-primary" onclick="resetTopicTest('${topic.key}'); testModalPosReset();">🔄 Repetir Test</button>
          </div>`;
      }
    } else {
      bodyHtml = qs.map((q, i) => makeCard(q, i)).join("");
    }

    shell.innerHTML = `
      <div class="tm-header" style="--subj-color:${color}">
        <div class="tm-header-top">
          <div>
            <span class="subject-badge" style="background:${color}24; color:${color}; border:1px solid ${color}55;">
              ${SUBJECT_ICONS[subj.id]} ${escapeHtml(subj.name)} · Tema ${topic.num}
            </span>
            <h3 class="tm-title">${escapeHtml(topic.title)}</h3>
          </div>
          <button class="btn" onclick="closeTestModal()">✕ Cerrar</button>
        </div>

        <div class="tm-controls">
          <div class="mode-switch">
            <button class="${!isExtra && !isStudy ? "active" : ""}" onclick="tmSwitchKind('topic_practice')">⚡ Oficial (${topic.questions.length})</button>
            <button class="${!isExtra && isStudy ? "active" : ""}" onclick="tmSwitchKind('topic_solved')">✅ Resuelto</button>
            <button class="${isExtra ? "active" : ""}" onclick="tmSwitchKind('topic_extra')">➕ Extra (${(topic.extra_questions || []).length})</button>
          </div>
          ${
            !isStudy
              ? `<div class="mode-switch">
                  <button class="${!isExam ? "active" : ""}" onclick="tmSetTopicMode('instant')">Instantáneo</button>
                  <button class="${isExam ? "active" : ""}" onclick="tmSetTopicMode('exam')">Examen</button>
                </div>`
              : ""
          }
          <div class="mode-switch">
            <button class="${testModal.viewLayout === "stepper" ? "active" : ""}" onclick="tmSetLayout('stepper')">🎯 1 a 1</button>
            <button class="${testModal.viewLayout === "list" ? "active" : ""}" onclick="tmSetLayout('list')">📋 Lista</button>
          </div>
          ${!isStudy ? `<button class="btn ${state.settings.shuffle ? "btn-soft-cyan" : ""}" style="padding:4px 9px; font-size:0.75rem;" onclick="toggleShuffle(); renderTestModalHook();" title="Baraja el orden de TODAS las preguntas y TODAS las opciones">🔀 ${state.settings.shuffle ? "Barajado (Todo)" : "Orden fijo"}</button>` : ""}
          ${!isStudy && state.settings.shuffle ? `<button class="btn" style="padding:4px 9px; font-size:0.75rem;" onclick="reshuffleAll(); testModalPosReset();" title="Generar un nuevo orden aleatorio de todas las preguntas y opciones">🎲 Re-barajar</button>` : ""}
          ${isExam && !submitted ? `<button class="btn btn-success" style="padding:4px 10px; font-size:0.75rem;" onclick="submitTopicExam('${topic.key}'); renderTestModalHook();">✅ Calificar</button>` : ""}
          ${!isStudy ? `<button class="btn" style="padding:4px 9px; font-size:0.75rem;" onclick="resetTopicTest('${topic.key}'); if(state.settings.shuffle) reshuffleAll(); testModalPosReset();">🔄 Reiniciar</button>` : ""}
        </div>

        <div class="tm-progress-row">
          <div class="tm-pills-strip">${pills}</div>
          <span class="tm-score-chip">
            ${isStudy ? `📖 ${total} resueltas` : `${answered}/${total} · ✅ ${correct} · <strong>${grade}/10</strong>`}
          </span>
        </div>
        <div class="progress-bar-bg" style="height:4px; margin-top:6px;">
          <div class="progress-bar-fill" style="width:${isStudy ? 100 : pct}%; background:${color}"></div>
        </div>
      </div>

      <div class="tm-body" id="tm-body-scroll">${bodyHtml}</div>

      <div class="tm-footer">
        ${
          testModal.viewLayout === "stepper" && total > 0
            ? `<button class="btn" ${testModal.pos <= 0 ? "disabled" : ""} onclick="tmSetPos(${testModal.pos - 1})">← Anterior</button>
               <span style="font-size:0.82rem; color:var(--text-muted); font-weight:700;">Pregunta ${testModal.pos + 1} de ${total} · Meta ≥ 8/10</span>
               <button class="btn btn-primary" ${testModal.pos >= total - 1 ? "disabled" : ""} onclick="tmSetPos(${testModal.pos + 1})">Siguiente →</button>`
            : `<span style="font-size:0.8rem; color:var(--text-muted);">Usa las teclas ← / → en modo 1 a 1 o Esc para cerrar</span>
               <button class="btn btn-primary" onclick="closeTestModal()">Listo, volver al tema</button>`
        }
      </div>
    `;
  }

  window.renderTestModalHook = function () {
    if (testModal.open) renderTestModal();
  };
  window.onShuffleChanged = function () {
    if (testModal.open) {
      testModal.pos = 0;
      if (testModal.kind === "global_test" && state.settings.shuffle && state.simulacro && state.simulacro.qids) {
        state.simulacro.qids = shuffleNonIdentity(state.simulacro.qids);
      }
      renderTestModal();
    }
  };
  window.testModalPosReset = function () {
    testModal.pos = 0;
    if (testModal.open) renderTestModal();
  };

  // Modal de Tests Resueltos por Materia (con pestañas T1..T10 — cero scroll eterno de 100 preguntas)
  function renderSolvedModalHtml() {
    const subj = window.STUDY_DATA.subjects.find((s) => s.id === testModal.subjectId) || window.STUDY_DATA.subjects[0];
    const color = SUBJECT_COLORS[subj.id] || "#10b981";
    const t = subj.topics.find((x) => x.num === testModal.solvedTopicNum) || subj.topics[0];
    const profExtras = (t.extra_questions || []).filter((q) => q.sourceTag);
    const allTopicQs = t.questions.concat(profExtras);
    const qs = testModal.solvedOnlyCorrected ? allTopicQs.filter((q) => q.corrected_from_attempt) : allTopicQs;
    const totalCorrected = subj.topics.reduce((a, x) => a + x.questions.filter((q) => q.corrected_from_attempt).length, 0);

    const subjPills = PACK.exams
      .map(
        (e) =>
          `<button class="phase-pill ${e.subjectId === subj.id ? "active" : ""}" style="padding:4px 10px; font-size:0.74rem;" onclick="tmSetSolvedSubj('${e.subjectId}')">${SUBJECT_ICONS[e.subjectId]} ${escapeHtml(e.shortName)}</button>`
      )
      .join("");

    const topicPills = subj.topics
      .map(
        (x) =>
          `<button class="tm-q-pill ${x.num === t.num ? "current" : ""}" style="min-width:34px;" onclick="tmSetSolvedTopic(${x.num})" title="${escapeHtml(x.title)}">T${x.num}</button>`
      )
      .join("");

    const cards = qs.length
      ? qs
          .map((q) => {
            const blob = (q.question + " " + Object.values(q.options).join(" ") + " " + (q.explanation || "")).toLowerCase();
            return `<div class="solved-q-wrap" data-search="${escapeHtml(blob)}">${questionCard({
              qid: `msolved:${t.key}:${q.num}`,
              q,
              label: `T${t.num}·P${q.num}`,
              studyMode: true,
              locked: true,
              onPick: () => ""
            })}</div>`;
          })
          .join("")
      : `<div class="section-card" style="text-align:center; padding:2rem;"><h4>No hay preguntas corregidas del intento en el Tema ${t.num}</h4><p style="margin-top:4px;">Pulsa «Todas» o cambia a otro tema arriba.</p></div>`;

    return `
      <div class="tm-header" style="--subj-color:${color}">
        <div class="tm-header-top">
          <div>
            <span class="subject-badge" style="background:${color}24; color:${color}; border:1px solid ${color}55;">
              ✅ Banco Oficial Resuelto · ${escapeHtml(subj.name)}
            </span>
            <h3 class="tm-title">${escapeHtml(t.title)} (${qs.length} preguntas)</h3>
          </div>
          <div style="display:flex; gap:0.4rem;">
            <button class="btn" style="padding:4px 9px; font-size:0.76rem;" onclick="printSolvedBank('${subj.id}')">🖨️ PDF</button>
            <button class="btn" onclick="closeTestModal()">✕ Cerrar</button>
          </div>
        </div>
        <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:0.55rem;">${subjPills}</div>
        <div class="tm-controls">
          <div class="tm-pills-strip">${topicPills}</div>
          <input class="gl-search" style="min-width:160px; padding:0.38rem 0.7rem; font-size:0.8rem;" value="${escapeHtml(testModal.solvedSearch)}" placeholder="Filtrar tema..." oninput="tmFilterSolvedSearch(this.value)" />
          <div class="mode-switch">
            <button class="${!testModal.solvedOnlyCorrected ? "active" : ""}" onclick="tmSetSolvedCorrected(false)">Todas</button>
            <button class="${testModal.solvedOnlyCorrected ? "active" : ""}" onclick="tmSetSolvedCorrected(true)">✨ Corregidas (${totalCorrected})</button>
          </div>
        </div>
      </div>
      <div class="tm-body" id="tm-body-scroll">${cards}</div>
      <div class="tm-footer">
        <button class="btn" ${t.num <= 1 ? "disabled" : ""} onclick="tmSetSolvedTopic(${t.num - 1})">← Tema ${Math.max(1, t.num - 1)}</button>
        <button class="btn btn-soft-cyan" onclick="closeTestModal(); selectTopic('${t.key}')">📖 Estudiar Tema ${t.num}</button>
        <button class="btn btn-primary" ${t.num >= 10 ? "disabled" : ""} onclick="tmSetSolvedTopic(${t.num + 1})">Tema ${Math.min(10, t.num + 1)} →</button>
      </div>
    `;
  }

  // Modal de Test Global Dinámico (1-a-1 o Lista + Cronómetro)
  function renderGlobalModalHtml() {
    const sim = state.simulacro;
    const idx = qIndex();
    if (!sim.qids || !sim.qids.length) generateSimulacroQuestions();
    const timed = !!sim.endAt;
    const reveal = !timed || sim.submitted;
    const total = sim.qids.length;
    if (testModal.pos >= total) testModal.pos = Math.max(0, total - 1);

    let answered = 0, correct = 0;
    sim.qids.forEach((qid, i) => {
      if (sim.answers[i]) {
        answered++;
        if (idx[qid] && sim.answers[i] === idx[qid].q.correct) correct++;
      }
    });
    const grade = total ? ((correct / total) * 10).toFixed(1) : "0.0";
    const opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? "selected" : ""}>${label}</option>`;

    const pills = sim.qids
      .map((qid, i) => {
        const ch = sim.answers[i];
        let cls = "tm-q-pill";
        if (i === testModal.pos && testModal.viewLayout === "stepper") cls += " current";
        if (ch) cls += reveal ? (ch === idx[qid].q.correct ? " ok" : " ko") : " picked";
        return `<button class="${cls}" onclick="tmSetPos(${i})">${i + 1}</button>`;
      })
      .join("");

    const makeCard = (qid, i) => {
      const e = idx[qid];
      return questionCard({
        qid,
        q: e.q,
        label: `#${i + 1}`,
        chosen: sim.answers[i],
        reveal,
        locked: sim.submitted || (!timed && !!sim.answers[i]),
        onPick: (L) => `tmAnswerGlobal(${i},'${L}')`,
        header: `<div class="q-origin">${escapeHtml(e.subj.name)} · Tema ${e.topic.num}${e.extra ? " · extra" : ""}
          <button class="btn" style="padding:2px 8px; font-size:0.72rem;" onclick="closeTestModal(); selectTopic('${e.topic.key}')">📖 Ver tema</button></div>`
      });
    };

    let bodyHtml = "";
    if (!total) {
      bodyHtml = `<div class="section-card" style="text-align:center; padding:2rem;"><h3>No hay preguntas con este filtro</h3><p>Cambia el filtro a «Todas».</p></div>`;
    } else {
      if (sim.submitted) {
        const passed = correct / total >= 0.8;
        bodyHtml += `
          <div class="flow-finish ${passed ? "ok" : "ko"}" style="margin-bottom:1rem;">
            <div><h3>${passed ? "🏆 ¡Sobresaliente (≥ 8/10)!" : correct / total >= 0.5 ? "⚠️ Aprobado justo — Meta estricta ≥ 8/10" : "🚨 Toca repasar fallos"}</h3>
            <p><strong>${correct}/${total}</strong> aciertos · Nota <strong>${grade}/10</strong></p></div>
            <button class="btn btn-primary" onclick="generateSimulacroQuestions(); testModalPosReset();">🎲 Nuevo Test</button>
          </div>`;
      }
      if (testModal.viewLayout === "stepper") {
        bodyHtml += makeCard(sim.qids[testModal.pos], testModal.pos);
      } else {
        bodyHtml += sim.qids.map((qid, i) => makeCard(qid, i)).join("");
      }
    }

    if (timed && !sim.submitted) setTimeout(startSimTimer, 0);

    return `
      <div class="tm-header" style="--subj-color:#06b6d4">
        <div class="tm-header-top">
          <div>
            <span class="subject-badge" style="background:rgba(6,182,212,0.18); color:var(--accent-cyan); border:1px solid rgba(6,182,212,0.4);">
              🎯 Test Global Interactivo (1.030 preguntas)
            </span>
            <h3 class="tm-title">Práctica Rápida en Modal</h3>
          </div>
          <div style="display:flex; gap:0.45rem; align-items:center;">
            ${timed && !sim.submitted ? `<span class="sim-timer" id="sim-timer" style="font-size:1rem;">--:--</span>` : ""}
            <button class="btn" onclick="closeTestModal()">✕ Cerrar</button>
          </div>
        </div>

        <div class="tm-controls">
          <select class="btn" style="padding:4px 8px; font-size:0.75rem;" onchange="tmUpdateGlobalCfg('subjectId', this.value)">
            ${opt("all", sim.subjectId, "🌐 Todas las 5 materias")}
            ${window.STUDY_DATA.subjects.map((s) => opt(s.id, sim.subjectId, escapeHtml(s.name.split(" ").slice(0, 4).join(" ")))).join("")}
          </select>
          <select class="btn" style="padding:4px 8px; font-size:0.75rem;" onchange="tmUpdateGlobalCfg('count', this.value)">
            ${[10, 15, 20, 30, 50].map((n) => opt(n, sim.count, n + " preg.")).join("")}
          </select>
          <select class="btn" style="padding:4px 8px; font-size:0.75rem;" onchange="tmUpdateGlobalCfg('minutesPerQ', this.value)">
            ${opt(0, sim.minutesPerQ, "Sin tiempo")}
            ${opt(1, sim.minutesPerQ, "⏱ 1 min/preg")}
            ${opt(0.75, sim.minutesPerQ, "⏱ 45 s/preg")}
          </select>
          <select class="btn" style="padding:4px 8px; font-size:0.75rem;" onchange="tmUpdateGlobalCfg('includeExtra', this.value)">
            ${opt(false, sim.includeExtra, "Solo oficiales")}
            ${opt(true, sim.includeExtra, "Oficiales + Extra/Modelo")}
          </select>
          <select class="btn" style="padding:4px 8px; font-size:0.75rem;" onchange="tmUpdateGlobalCfg('onlyWrong', this.value)">
            ${opt(false, sim.onlyWrong, "Todas")}
            ${opt(true, sim.onlyWrong, "Solo falladas")}
          </select>
          <div class="mode-switch">
            <button class="${testModal.viewLayout === "stepper" ? "active" : ""}" onclick="tmSetLayout('stepper')">🎯 1 a 1</button>
            <button class="${testModal.viewLayout === "list" ? "active" : ""}" onclick="tmSetLayout('list')">📋 Lista</button>
          </div>
          <button class="btn ${state.settings.shuffle ? "btn-soft-cyan" : ""}" style="padding:4px 9px; font-size:0.75rem;" onclick="toggleShuffle(); renderTestModalHook();" title="Baraja opciones y preguntas en todos los tests">🔀 ${state.settings.shuffle ? "Barajado" : "Orden fijo"}</button>
          <button class="btn btn-primary" style="padding:4px 9px; font-size:0.75rem;" onclick="generateSimulacroQuestions(); if(state.settings.shuffle) state.shuffleCache={}; testModalPosReset();">🎲 Nuevo</button>
          ${!sim.submitted ? `<button class="btn btn-success" style="padding:4px 9px; font-size:0.75rem;" onclick="submitSimulacro(false); renderTestModalHook();">📤 Entregar</button>` : ""}
        </div>

        <div class="tm-progress-row">
          <div class="tm-pills-strip">${pills}</div>
          <span class="tm-score-chip">${answered}/${total}${reveal ? ` · ✅ ${correct} · <strong>${grade}/10</strong>` : ""}</span>
        </div>
      </div>

      <div class="tm-body" id="tm-body-scroll">${bodyHtml}</div>

      <div class="tm-footer">
        ${
          testModal.viewLayout === "stepper" && total > 0
            ? `<button class="btn" ${testModal.pos <= 0 ? "disabled" : ""} onclick="tmSetPos(${testModal.pos - 1})">← Anterior</button>
               <span style="font-size:0.82rem; color:var(--text-muted); font-weight:700;">Pregunta ${testModal.pos + 1} de ${total}</span>
               <button class="btn btn-primary" ${testModal.pos >= total - 1 ? "disabled" : ""} onclick="tmSetPos(${testModal.pos + 1})">Siguiente →</button>`
            : `<span style="font-size:0.8rem; color:var(--text-muted);">Pulsa Entregar para calificar y guardar en tu historial SRS</span>
               <button class="btn btn-primary" onclick="closeTestModal()">Cerrar</button>`
        }
      </div>
    `;
  }

  // Redirigir openSolvedBank y navigateSimulacro para abrirse en el Modal sin alargar la página
  openSolvedBank = function (subjId) {
    openSolvedBankModal(subjId || state.solvedSubjectId || "redes", 1);
  };
  navigateSimulacro = function (subjId = null) {
    openGlobalTestModal(subjId);
  };

  // Atajos de teclado en el Modal (Esc cerrar, ← / → avanzar pregunta)
  document.addEventListener("keydown", (e) => {
    if (!testModal.open) return;
    if (e.key === "Escape") {
      closeTestModal();
    } else if (testModal.viewLayout === "stepper" && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) {
      if (e.key === "ArrowRight") tmSetPos(testModal.pos + 1);
      if (e.key === "ArrowLeft" && testModal.pos > 0) tmSetPos(testModal.pos - 1);
    }
  });

  // =====================================================================
  //  2. TEMAS COMPACTOS EN 3 PESTAÑAS + ILUSTRACIONES GEMINI + TEST MODAL
  // =====================================================================
  window.setTopicStudioTab = function (tabName) {
    state.topicStudioTab = tabName;
    renderMain();
    window.scrollTo(0, 0);
  };

  const _selectTopicV4 = selectTopic;
  selectTopic = function (topicKey, tab = null) {
    if (tab === "test") {
      _selectTopicV4(topicKey);
      openTopicTestModal(topicKey, "instant", false);
      return;
    }
    state.topicStudioTab = tab === "ejemplos" ? "ejemplos" : tab === "esquema" ? "repaso" : "esencial";
    _selectTopicV4(topicKey);
  };

  const _renderTopicFlowV3 = renderTopicFlow;
  renderTopicFlow = function () {
    const fullHtml = _renderTopicFlowV3();
    const found = findTopic(state.activeTopicKey);
    if (!found) return fullHtml;
    const { subj, topic } = found;
    const color = SUBJECT_COLORS[subj.id] || "#06b6d4";
    const sc = getTopicScore(topic);
    const mastery = getMasteryBadge(topic);
    const plate = VISUAL_PLATES[subj.id];
    const extrasCount = (topic.extra_questions || []).length;
    const activeTab = state.topicStudioTab || "esencial";

    // Usar un contenedor temporal DOM para extraer las secciones generadas por studio.js de forma limpia y sin duplicar código
    const tmp = document.createElement("div");
    tmp.innerHTML = fullHtml;
    const heroEl = tmp.querySelector(".topic-hero-banner");
    const narratorEl = tmp.querySelector(".narrator-studio-box");
    const sec1 = tmp.querySelector("#paso-resumen");
    const sec2 = tmp.querySelector("#paso-ejemplos");
    const sec3 = tmp.querySelector("#paso-repaso");
    const notesEl = tmp.querySelector("#paso-apuntes");

    // Limpiar la antigua barra de 4 pasos dentro del hero y reemplazar por nuestra barra de 3 pestañas + botón Test Modal
    if (heroEl) {
      const oldQuickBar = heroEl.querySelector(".topic-quick-bar");
      if (oldQuickBar) {
        oldQuickBar.innerHTML = `
          <div class="studio-seg-tabs">
            <button class="studio-seg-btn ${activeTab === "esencial" ? "active" : ""}" onclick="setTopicStudioTab('esencial')">
              ⚡ 1. Esencial y Diagrama
            </button>
            <button class="studio-seg-btn ${activeTab === "ejemplos" ? "active" : ""}" onclick="setTopicStudioTab('ejemplos')">
              💡 2. Ejemplos e Ilustración
            </button>
            <button class="studio-seg-btn ${activeTab === "repaso" ? "active" : ""}" onclick="setTopicStudioTab('repaso')">
              🗺️ 3. Mapa y Flashcards
            </button>
            <button class="studio-seg-btn test-launch" onclick="openTopicTestModal('${topic.key}','instant',false)">
              📝 Test del Tema (Modal) ${sc ? `· ${sc.correct}/${sc.total}` : ""}
            </button>
          </div>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            <button class="btn btn-soft-cyan" style="padding:5px 10px; font-size:0.76rem;" onclick="openCheatSheetView('${subj.id}')">⚡ Chuleta</button>
            <button class="btn btn-soft-amber" style="padding:5px 10px; font-size:0.76rem;" onclick="openDevQuestionsView('${subj.id}')">✍️ Desarrollo</button>
          </div>`;
      }
    }

    // Colapsar por defecto el texto académico largo dentro de Esencial para una vista limpia y ágil
    if (sec1) {
      const det = sec1.querySelector("details.theory-details");
      if (det) det.removeAttribute("open");
    }

    // Inyectar la ilustración educativa Gemini al principio de la pestaña 2 (Ejemplos e Ilustración)
    const visualPlateHtml = plate
      ? `
        <figure class="gemini-plate-card">
          <div class="gemini-plate-img-wrap" onclick="openModal('${plate.img}')" title="Clic para ampliar ilustración">
            <img src="${plate.img}" alt="${escapeHtml(plate.title)}" loading="lazy" />
            <span class="gemini-plate-zoom">🔍 Ampliar ilustración</span>
          </div>
          <figcaption class="gemini-plate-caption">
            <span class="gemini-plate-kicker">✨ Ilustración Conceptual · ${escapeHtml(subj.name)}</span>
            <h4>${escapeHtml(plate.title)}</h4>
            <p>${escapeHtml(plate.caption)}</p>
          </figcaption>
        </figure>`
      : "";

    // Tarjeta compacta de Evaluación (abre el Modal — CERO scroll vertical de 20 preguntas)
    const idx = subj.topics.findIndex((t) => t.key === topic.key);
    const prevT = idx > 0 ? subj.topics[idx - 1] : null;
    const nextT = idx < subj.topics.length - 1 ? subj.topics[idx + 1] : null;
    const shortTitle = (t) => t.title.replace(/^Tema\s+\d+\.\s*/i, "");

    const testLauncherCard = `
      <section class="test-modal-launcher" style="--subj-color:${color}">
        <div class="tml-left">
          <span class="tml-kicker">📝 Evaluación en Modal (Sin scroll largo)</span>
          <h3>Pon a prueba el Tema ${topic.num} · Meta Estricta ≥ 8/10</h3>
          <p>Abre el test en una ventana interactiva pregunta a pregunta o repasa las respuestas verificadas con explicación oficial. Estado actual: <strong style="color:${mastery.color}">${mastery.full}</strong>.</p>
          <div class="tml-actions">
            <button class="btn btn-primary" onclick="openTopicTestModal('${topic.key}','instant',false)">⚡ Practicar Test Oficial (${topic.questions.length} preg.)</button>
            <button class="btn btn-success" onclick="openTopicTestModal('${topic.key}','study',false)">✅ Ver Test Resuelto</button>
            ${extrasCount ? `<button class="btn btn-soft-amber" onclick="openTopicTestModal('${topic.key}','instant',true)">➕ Extra y Modelo (${extrasCount})</button>` : ""}
          </div>
        </div>
        <div class="tml-nav">
          ${prevT ? `<button class="btn" onclick="selectTopic('${prevT.key}')">← Tema ${prevT.num}</button>` : ""}
          ${
            nextT
              ? `<button class="btn btn-soft-cyan" onclick="selectTopic('${nextT.key}')">Siguiente: T${nextT.num} ${escapeHtml(shortTitle(nextT).slice(0, 22))} →</button>`
              : `<button class="btn btn-soft-cyan" onclick="openExamSimView('${subj.id}')">🎓 Simulacro Oficial 40/60 →</button>`
          }
        </div>
      </section>`;

    let tabBody = "";
    if (activeTab === "esencial") {
      tabBody = (sec1 ? sec1.outerHTML : "") + testLauncherCard;
    } else if (activeTab === "ejemplos") {
      tabBody = visualPlateHtml + (sec2 ? sec2.outerHTML : "") + testLauncherCard;
    } else {
      tabBody = (sec3 ? sec3.outerHTML : "") + (notesEl ? notesEl.outerHTML : "") + testLauncherCard;
    }

    return (heroEl ? heroEl.outerHTML : "") + (narratorEl ? narratorEl.outerHTML : "") + tabBody;
  };

  // Enriquecer también Chuletas Express con su ilustración Gemini conceptual arriba
  const _origCheatRenderer = EXTRA_VIEWS.cheatsheet && EXTRA_VIEWS.cheatsheet[0];
  if (_origCheatRenderer) {
    EXTRA_VIEWS.cheatsheet[0] = function () {
      const html = _origCheatRenderer();
      const sid = state.cheatSubjectId || "redes";
      const plate = VISUAL_PLATES[sid];
      if (!plate) return html;
      const plateHtml = `
        <figure class="gemini-plate-card compact" style="margin-bottom:1.15rem;">
          <div class="gemini-plate-img-wrap" onclick="openModal('${plate.img}')">
            <img src="${plate.img}" alt="${escapeHtml(plate.title)}" loading="lazy" />
            <span class="gemini-plate-zoom">🔍 Ampliar</span>
          </div>
          <figcaption class="gemini-plate-caption">
            <span class="gemini-plate-kicker">✨ Esquema Visual de la Materia</span>
            <h4>${escapeHtml(plate.title)}</h4>
            <p>${escapeHtml(plate.caption)}</p>
          </figcaption>
        </figure>`;
      return html.replace('<div class="cheat-blocks-grid">', plateHtml + '<div class="cheat-blocks-grid">');
    };
  }

  // =====================================================================
  //  3. REDISEÑO COMPLETO DEL DASHBOARD (Aether Bento Editorial v4.0)
  // =====================================================================
  function buildBentoDashboard() {
    const stats = computeGlobalStats();
    const st = srsStats();
    const todayD = new Date();
    const todayIso = `${todayD.getFullYear()}-${String(todayD.getMonth() + 1).padStart(2, "0")}-${String(todayD.getDate()).padStart(2, "0")}`;
    const activeDay =
      PACK.schedule.find((d) => d.date === todayIso) ||
      PACK.schedule.find((d) => d.date > todayIso) ||
      PACK.schedule[PACK.schedule.length - 1];

    let mastered = 0, overdue = 0;
    for (const s of window.STUDY_DATA.subjects) {
      for (const t of s.topics) {
        if (getMasteryBadge(t).cls === "ok") mastered++;
      }
    }
    let totalPlan = 0, donePlan = 0;
    for (const d of PACK.schedule) {
      for (const t of d.tasks) {
        totalPlan++;
        if (state.planDone && state.planDone[t.id]) donePlan++;
        else if (d.date < todayIso) overdue++;
      }
    }
    const planPct = totalPlan ? Math.round((donePlan / totalPlan) * 100) : 0;
    const nextExam = PACK.exams.find((e) => daysLeftLocal(e.date) >= 0) || PACK.exams[0];
    const nextDays = Math.max(0, daysLeftLocal(nextExam.date));
    const globalPct = Math.min(
      100,
      Math.round((mastered / 50) * 55 + (stats.correctQuestions / Math.max(1, stats.totalQuestions)) * 30 + (Object.keys(state.openRubrics || {}).length / 100) * 15)
    );

    const r = 44;
    const circ = 2 * Math.PI * r;
    const offset = circ - (circ * globalPct) / 100;
    const ringCol = globalPct >= 75 ? "#10b981" : globalPct >= 40 ? "#06b6d4" : "#f59e0b";

    // Fila 1: Hero Cinematográfico con Ilustración Gemini
    const heroHtml = `
      <section class="aether-hero" style="background-image: linear-gradient(95deg, rgba(5,7,14,0.96) 0%, rgba(5,7,14,0.88) 48%, rgba(5,7,14,0.35) 100%), url('assets/visuals/hero_academy.jpg');">
        <div class="aether-hero-copy">
          <div class="studio-hero-pills">
            <span class="aether-tag">🛡️ CyberStudy Aether · UNIR Feb 2027</span>
            <span class="strict-pill">${overdue ? `🚨 ${overdue} atraso(s)` : "🔥 Modo Estricto ≥ 8/10"}</span>
          </div>
          <h1>Domina el Máster en Ciberseguridad sin sobrecarga</h1>
          <p class="aether-hero-lead">
            <strong>Próximo examen:</strong> ${escapeHtml(nextExam.shortName)} el <strong>${escapeHtml(nextExam.dayLabel)}</strong> (en <strong>${nextDays} días</strong>). Escucha cada clase con el Narrador, aprende con diagramas e ilustraciones y evalúate en <strong>tests modales rápidos</strong>.
          </p>
          <div class="studio-hero-actions">
            <button class="btn btn-primary" onclick="selectTopic('${state.activeTopicKey || "redes_t1"}')">🎙️ Continuar Estudiando</button>
            <button class="btn btn-soft-cyan" onclick="openGlobalTestModal()">📝 Test Rápido (Modal)</button>
            <button class="btn btn-success" onclick="openSyncModal()">☁️ Sincronizar PC ↔ Celular</button>
            <button class="btn" onclick="openEmailStrictView()">📧 Correo & Calendar</button>
          </div>
        </div>
        <div class="aether-hero-gauge">
          <svg class="readiness-ring" viewBox="0 0 112 112">
            <circle cx="56" cy="56" r="${r}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="9"/>
            <circle cx="56" cy="56" r="${r}" fill="none" stroke="${ringCol}" stroke-width="9"
              stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
              stroke-linecap="round" transform="rotate(-90 56 56)"/>
            <text x="56" y="53" text-anchor="middle" class="ring-val" style="fill:#fff">${globalPct}%</text>
            <text x="56" y="70" text-anchor="middle" class="ring-lbl" style="fill:#94a3b8">LISTO</text>
          </svg>
          <div class="aether-gauge-stats">
            <div><span>Dominados ≥8</span><strong>${mastered}/50</strong></div>
            <div><span>Nota Media</span><strong>${stats.avgGrade}/10</strong></div>
            <div><span>Plan 43d</span><strong>${planPct}%</strong></div>
          </div>
        </div>
      </section>`;

    // Fila 2: Bento Asimétrico (Izquierda: Misión de Hoy | Derecha: Lista Compacta de 5 Exámenes)
    const dayDone = activeDay.tasks.filter((t) => state.planDone && state.planDone[t.id]).length;
    const missionCard = `
      <section class="bento-card mission-bento">
        <div class="bento-head">
          <div>
            <span class="bento-kicker">🎯 Misión de Hoy · ${escapeHtml(activeDay.date)} · ${escapeHtml(activeDay.phaseName)}</span>
            <h3>${escapeHtml(activeDay.title)}</h3>
          </div>
          <div style="display:flex; gap:0.4rem; align-items:center;">
            <span class="badge-score high" style="padding:4px 9px;">${dayDone}/${activeDay.tasks.length}</span>
            <button class="btn" style="padding:4px 9px; font-size:0.74rem;" onclick="togglePomodoroWidget(true)">🍅 Pomodoro</button>
          </div>
        </div>
        <p class="bento-sub">${escapeHtml(activeDay.goal)} <strong>(~${activeDay.durationMin} min)</strong></p>
        <div class="mission-tasks-list">
          ${activeDay.tasks
            .map((t) => {
              const chk = !!(state.planDone && state.planDone[t.id]);
              return `
                <div class="mission-task-row ${chk ? "done" : ""}">
                  <label class="mission-task-left">
                    <input type="checkbox" ${chk ? "checked" : ""} onchange="togglePlanTask('${t.id}')" />
                    <span class="mission-task-label">${escapeHtml(t.text)}</span>
                  </label>
                  <button class="btn" style="padding:4px 10px; font-size:0.74rem;" onclick="launchPlanAction('${t.action}', '${t.target}')">Abrir →</button>
                </div>`;
            })
            .join("")}
        </div>
        <div style="margin-top:0.85rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
          <span style="font-size:0.77rem; color:var(--text-muted);">Avance total cronograma: <strong>${donePlan}/${totalPlan} bloques (${planPct}%)</strong></span>
          <button class="btn btn-soft-cyan" style="padding:4px 10px; font-size:0.75rem;" onclick="openScheduleView()">📅 Ver los 43 días →</button>
        </div>
      </section>`;

    const examRows = PACK.exams
      .map((ex) => {
        const col = SUBJECT_COLORS[ex.subjectId] || "#06b6d4";
        const dLeft = daysLeftLocal(ex.date);
        const badge = dLeft < 0 ? "✓ Hecho" : dLeft === 0 ? "¡HOY!" : `${dLeft}d`;
        const subj = window.STUDY_DATA.subjects.find((s) => s.id === ex.subjectId);
        const dom = subj ? subj.topics.filter((t) => getMasteryBadge(t).cls === "ok").length : 0;
        return `
          <div class="exam-list-row" style="--subj-color:${col}">
            <span class="exam-dot" style="background:${col}"></span>
            <div class="exam-list-info" onclick="selectTopic('${ex.subjectId}_t1')">
              <strong>${escapeHtml(ex.shortName)}</strong>
              <small>${ex.date.slice(8, 10)}/${ex.date.slice(5, 7)} · ${ex.time} · Dominados ${dom}/10</small>
            </div>
            <span class="exam-days-chip ${dLeft <= 7 ? "urgent" : ""}">${badge}</span>
            <div class="exam-list-btns">
              <button title="Chuleta Express" onclick="openCheatSheetView('${ex.subjectId}')">⚡</button>
              <button title="Test Modal" onclick="openGlobalTestModal('${ex.subjectId}')">📝</button>
            </div>
          </div>`;
      })
      .join("");

    const examsCard = `
      <section class="bento-card exams-bento">
        <div class="bento-head" style="margin-bottom:0.65rem;">
          <div>
            <span class="bento-kicker">🗓️ Cuenta Atrás Oficial</span>
            <h3>5 Exámenes en 6 Días</h3>
          </div>
          <button class="btn" style="padding:4px 9px; font-size:0.74rem;" onclick="openExamSimView()">🎓 40/60</button>
        </div>
        <div class="exam-list-stack">${examRows}</div>
      </section>`;

    // Fila 3: Barra de Herramientas Bento Limpia
    const toolsBar = `
      <section class="bento-tools-strip">
        <button class="btool" onclick="openScheduleView()"><span>📅</span><div><b>Cronograma</b><small>43 días · ${planPct}%</small></div></button>
        <button class="btool" onclick="openExamSimView('redes')"><span>🎓</span><div><b>Examen UNIR</b><small>Real 40% + 60%</small></div></button>
        <button class="btool" onclick="openDevQuestionsView('sistemas')"><span>✍️</span><div><b>Desarrollo 60%</b><small>25 casos modelo</small></div></button>
        <button class="btool" onclick="openCheatSheetView('redes')"><span>⚡</span><div><b>Chuletas 1 Pág.</b><small>5 guías + clases</small></div></button>
        <button class="btool" onclick="openSolvedBankModal('redes',1)"><span>✅</span><div><b>Tests Resueltos</b><small>Modal rápido</small></div></button>
        <button class="btool" onclick="startReview()"><span>🔁</span><div><b>Repaso SRS</b><small>${st.due} pendientes</small></div></button>
        <button class="btool" onclick="goView('weak')"><span>📊</span><div><b>Puntos Débiles</b><small>Qué reforzar</small></div></button>
        <button class="btool" onclick="goView('compare')"><span>⚖️</span><div><b>Comparativas</b><small>35 tablas + Glosario</small></div></button>
      </section>`;

    // Fila 4: Galería Visual Editorial de las 5 Materias (con mini-matriz T1..T10 sin scrollbars internos!)
    const subjectCards = window.STUDY_DATA.subjects
      .map((subj) => {
        const col = SUBJECT_COLORS[subj.id] || "#06b6d4";
        const cover = SUBJECT_COVERS[subj.id];
        const ex = EXAM_BY_SUBJ[subj.id];
        const dom = subj.topics.filter((t) => getMasteryBadge(t).cls === "ok").length;
        const pct = Math.round((dom / 10) * 100);
        const topicGrid = subj.topics
          .map((t) => {
            const m = getMasteryBadge(t);
            const cleanTitle = t.title.replace(/^Tema\s+\d+\.\s*/i, "");
            return `<button class="topic-chip-btn ${m.cls}" onclick="selectTopic('${t.key}')" title="Tema ${t.num}: ${escapeHtml(cleanTitle)} (${m.full})">T${t.num}</button>`;
          })
          .join("");

        return `
          <article class="mag-subject-card" style="--subj-color:${col}">
            <div class="mag-cover" style="background-image: linear-gradient(180deg, rgba(5,7,14,0.12) 0%, rgba(13,18,32,0.96) 100%), url('${cover}');" onclick="selectTopic('${subj.id}_t1')">
              <div class="mag-cover-top">
                <span class="exam-date-pill" style="background:rgba(5,7,14,0.78); backdrop-filter:blur(8px);">
                  ${SUBJECT_ICONS[subj.id]} ${ex ? `${ex.date.slice(8, 10)}/${ex.date.slice(5, 7)} · ${ex.time}` : ""}
                </span>
                <span class="exam-countdown-badge" style="background:rgba(5,7,14,0.78); backdrop-filter:blur(8px);">
                  🏆 ${dom}/10 ≥8
                </span>
              </div>
              <h3 class="mag-title">${escapeHtml(subj.name)}</h3>
            </div>
            <div class="mag-body">
              <div class="stat-row" style="margin-bottom:4px;">
                <span>Dominio estricto (≥ 8/10)</span>
                <strong style="color:${col}">${pct}%</strong>
              </div>
              <div class="progress-bar-bg" style="margin-bottom:0.85rem;">
                <div class="progress-bar-fill" style="width:${pct}%; background:${col}"></div>
              </div>
              <div class="topic-mini-matrix">${topicGrid}</div>
              <div class="mag-actions">
                <button class="btn btn-primary" onclick="selectTopic('${subj.id}_t1')">📖 Estudiar</button>
                <button class="btn btn-soft-cyan" onclick="openSolvedBankModal('${subj.id}',1)">📝 Tests (Modal)</button>
                <button class="btn" onclick="openCheatSheetView('${subj.id}')" title="Chuleta Express">⚡</button>
                <button class="btn" onclick="openDevQuestionsView('${subj.id}')" title="Desarrollo 60%">✍️</button>
              </div>
            </div>
          </article>`;
      })
      .join("");

    return `
      ${heroHtml}
      <div class="bento-main-grid">${missionCard}${examsCard}</div>
      ${toolsBar}
      <div class="section-head-row" style="margin-top:0.4rem;">
        <h3>📚 Tus 5 Materias · Galería de Estudio (haz clic en cualquier T1–T10)</h3>
        <div style="display:flex; gap:0.45rem;">
          <button class="btn" style="padding:4px 10px; font-size:0.76rem;" onclick="goView('glossary')">📖 Glosario (250)</button>
          <button class="btn" style="padding:4px 10px; font-size:0.76rem;" onclick="resetAllProgress()">🔄 Reiniciar</button>
        </div>
      </div>
      <div class="mag-subjects-grid">${subjectCards}</div>
    `;
  }

  renderDashboard = buildBentoDashboard;

  // =====================================================================
  //  4. SIDEBAR LIMPIO Y AGRUPADO POR CATEGORÍAS
  // =====================================================================
  renderSidebar = function () {
    const stats = computeGlobalStats();
    const due = srsDue().length;
    const pctTopics = Math.round((stats.completedCount / stats.totalTopics) * 100);
    const pctTests = Math.round((stats.answeredQuestions / stats.totalQuestions) * 100);

    document.getElementById("sidebar-stats").innerHTML = `
      <div class="stat-row"><span>Temas estudiados</span><span>${stats.completedCount}/${stats.totalTopics} (${pctTopics}%)</span></div>
      <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${pctTopics}%"></div></div>
      <div class="stat-row" style="margin-top:4px;"><span>Tests oficiales</span><span>${stats.answeredQuestions}/${stats.totalQuestions} (${pctTests}%)</span></div>
      <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${pctTests}%"></div></div>`;

    const navBtn = (active, icon, label, fn, extra = "") =>
      `<button class="nav-special-btn ${active ? "active" : ""}" onclick="${fn}"><span>${icon}</span> ${label}${extra}</button>`;

    let html = `
      <div class="nav-section-lbl">Plan y Estudio</div>
      ${navBtn(state.view === "dashboard", "🏠", "Inicio Studio", "navigateDashboard()")}
      ${navBtn(state.view === "schedule", "📅", "Cronograma (43 días)", "openScheduleView()")}
      ${navBtn(state.view === "email_strict", "📧", "Correo y Modo Estricto", "openEmailStrictView()")}

      <div class="nav-section-lbl">Evaluación y Exámenes</div>
      ${navBtn(false, "🎯", "Test Global (Modal)", "openGlobalTestModal()")}
      ${navBtn(state.view === "examsim", "🎓", "Simulacro UNIR (40/60)", "openExamSimView()")}
      ${navBtn(state.view === "open", "✍️", "Desarrollo (25 casos)", "openDevQuestionsView()")}
      ${navBtn(state.view === "review", "🔁", "Repaso de hoy", "startReview()", due ? ` <span class="due-badge">${due}</span>` : "")}

      <div class="nav-section-lbl">Recursos Rápidos</div>
      ${navBtn(state.view === "cheatsheet", "⚡", "Chuletas Express (5)", "openCheatSheetView()")}
      ${navBtn(state.view === "weak", "📊", "Puntos débiles", "goView('weak')")}
      ${navBtn(state.view === "compare", "⚖️", "Comparativas", "goView('compare')")}
      ${navBtn(state.view === "glossary", "📖", "Glosario (250)", "goView('glossary')")}
      <button id="nav-cloud-sync-btn" class="nav-special-btn nav-cloud-btn" onclick="openSyncModal()">
        <span>☁️</span> Sincronizar PC ↔ Celular
      </button>

      <div class="nav-section-lbl">Tus 5 Materias (por fecha)</div>
    `;

    for (const subj of window.STUDY_DATA.subjects) {
      const isOpen = !!state.openSubjects[subj.id];
      const color = SUBJECT_COLORS[subj.id] || "#06b6d4";
      const icon = SUBJECT_ICONS[subj.id] || "📘";
      const ex = EXAM_BY_SUBJ[subj.id];
      const dom = subj.topics.filter((t) => getMasteryBadge(t).cls === "ok").length;

      html += `
        <div class="subj-group ${isOpen ? "open" : ""}">
          <button class="subj-header" onclick="toggleSubject('${subj.id}')">
            <div class="subj-header-left">
              <span class="subj-dot" style="background:${color}"></span>
              <span>${icon} ${escapeHtml(ex ? ex.shortName : subj.name)}</span>
            </div>
            <span style="font-size:0.7rem; color:var(--text-muted); white-space:nowrap;">
              <strong style="color:${color}">${ex ? ex.date.slice(8, 10) + "/" + ex.date.slice(5, 7) : ""}</strong> · ${dom}/10
            </span>
            <span class="subj-chevron">▶</span>
          </button>
          <div class="subj-topics">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px; margin-bottom:4px;">
              <button class="topic-btn mini-pill-cyan" onclick="openCheatSheetView('${subj.id}')">⚡ Chuleta</button>
              <button class="topic-btn mini-pill-emerald" onclick="openSolvedBankModal('${subj.id}',1)">📝 Tests Modal</button>
            </div>
            ${subj.topics
              .map((t) => {
                const isActive = state.view === "topic" && state.activeTopicKey === t.key;
                const sc = getTopicScore(t);
                const m = getMasteryBadge(t);
                const shortT = t.title.replace(/^Tema\s+\d+\.\s*/i, "");
                const badge = sc
                  ? `<span class="badge-score ${sc.correct >= 8 ? "high" : sc.correct >= 5 ? "mid" : "low"}">${sc.correct}/${sc.total}</span>`
                  : m.cls === "read"
                  ? "<span>📘</span>"
                  : "";
                return `<button class="topic-btn ${isActive ? "active" : ""}" onclick="selectTopic('${t.key}')">
                  <span><strong>T${t.num}.</strong> ${escapeHtml(shortT)}</span>
                  <span class="topic-status">${badge}</span>
                </button>`;
              })
              .join("")}
          </div>
        </div>`;
    }

    document.getElementById("nav-tree").innerHTML = html;
  };
})();
