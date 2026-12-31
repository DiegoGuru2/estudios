// =====================================================================
//  studio.js — CyberStudy Studio v3.0
//  • Diseño Cyber-Academy Premium con Portadas Ilustradas y Medidor Circular
//  • Narrador Profesor IA (Selector de Voz ES, Modo Express/Completo, Karaoke
//    en vivo sobre 60s + Diagrama SVG + Ejemplo Cotidiano + Claves + Teoría)
//  • 50 Diagramas Visuales SVG + 50 Historias Cotidianas en cada Tema
//  • Modo Estricto (Meta ≥ 8/10, Detección de Atrasos, Veredicto Diario)
//  • Centro de Correo (dismardxy@gmail.com) + Exportador .ICS Google Calendar
//    + Script Automático Diario en Gmail (08:00 AM)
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

  // ---------- Estado v3.0 (100% retrocompatible) ----------
  state.userEmail = "dismardxy@gmail.com";
  state.studyHour = "08:00";
  state.strictMode = true;
  state.strictMinGrade = 8; // Meta exigente: ≥ 8/10 para marcar tema como "Dominado"
  state.ttsMode = "express"; // 'express' (60s + diagrama + historia + claves) | 'full' (+ resumen + casos)
  state.ttsVoiceName = "";
  state.focusMode = false;
  state.fontScale = 100; // 95 | 100 | 110 | 120
  state.studyDaysActive = {}; // { 'YYYY-MM-DD': true } para racha real

  const _loadPrev3 = loadState;
  loadState = function () {
    _loadPrev3();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.userEmail) state.userEmail = s.userEmail;
      if (s.studyHour) state.studyHour = s.studyHour;
      if (typeof s.strictMode === "boolean") state.strictMode = s.strictMode;
      if (s.ttsMode) state.ttsMode = s.ttsMode;
      if (s.ttsVoiceName) state.ttsVoiceName = s.ttsVoiceName;
      if (s.fontScale) state.fontScale = s.fontScale;
      if (s.studyDaysActive) state.studyDaysActive = s.studyDaysActive;
    } catch (e) {}
    applyReadingPrefs();
  };

  const _payloadPrev3 = progressPayload;
  progressPayload = function () {
    return Object.assign(_payloadPrev3(), {
      userEmail: state.userEmail,
      studyHour: state.studyHour,
      strictMode: state.strictMode,
      ttsMode: state.ttsMode,
      ttsVoiceName: state.ttsVoiceName,
      fontScale: state.fontScale,
      studyDaysActive: state.studyDaysActive
    });
  };

  function markTodayActive() {
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!state.studyDaysActive[iso]) {
      state.studyDaysActive[iso] = true;
    }
  }

  const _savePrev3 = saveState;
  saveState = function () {
    markTodayActive();
    _savePrev3();
  };

  function applyReadingPrefs() {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("focus-mode", !!state.focusMode);
    document.documentElement.style.setProperty("--reading-scale", `${(state.fontScale || 100) / 100}`);
  }

  window.toggleFocusMode = function () {
    state.focusMode = !state.focusMode;
    applyReadingPrefs();
    renderMain();
  };

  window.setFontScale = function (scale) {
    state.fontScale = Math.max(90, Math.min(125, Number(scale) || 100));
    applyReadingPrefs();
    saveState();
    renderMain();
  };

  // ---------- Motor Estricto: Dominio ≥ 8/10, Atrasos y Veredicto ----------
  function getTodayIsoLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function parseIsoLocal(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function daysLeft(iso) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((parseIsoLocal(iso) - today) / 86400000);
  }

  function getTopicMasteryStatus(topic) {
    const sc = getTopicScore(topic);
    const hasHighTest = sc && sc.answered >= topic.questions.length && sc.correct >= state.strictMinGrade;
    const hasPassTest = sc && sc.answered >= topic.questions.length && sc.correct >= 5;
    const manualDone = !!state.completedTopics[topic.key];
    if (hasHighTest) return { level: "mastered", label: "🏆 Dominado (≥8/10)", color: "var(--accent-emerald)" };
    if (hasPassTest) return { level: "partial", label: "⚠️ Aprobado justo (<8/10)", color: "var(--accent-amber)" };
    if (sc && sc.answered > 0) return { level: "weak", label: "🔴 Reforzar (<5/10)", color: "var(--accent-rose)" };
    if (manualDone) return { level: "read", label: "📘 Leído (falta test ≥8)", color: "var(--accent-cyan)" };
    return { level: "pending", label: "⏳ Pendiente", color: "var(--text-muted)" };
  }

  function computeStrictAudit() {
    const todayIso = getTodayIsoLocal();
    let mastered = 0, passed = 0, weak = 0, totalTopics = 0;
    let overdueTasks = [];
    let todayTasks = [];

    for (const s of window.STUDY_DATA.subjects) {
      for (const t of s.topics) {
        totalTopics++;
        const st = getTopicMasteryStatus(t);
        if (st.level === "mastered") mastered++;
        else if (st.level === "partial") passed++;
        else if (st.level === "weak") weak++;
      }
    }

    for (const day of PACK.schedule) {
      for (const task of day.tasks) {
        if (day.date < todayIso && !state.planDone[task.id]) {
          overdueTasks.push({ day, task });
        } else if (day.date === todayIso) {
          todayTasks.push({ day, task, done: !!state.planDone[task.id] });
        }
      }
    }

    // Calcular racha de días activos consecutivos
    let streak = 0;
    const cur = new Date();
    for (let i = 0; i < 60; i++) {
      const d = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (state.studyDaysActive[iso]) streak++;
      else if (i > 0) break;
    }

    const nextExam = PACK.exams.find((e) => daysLeft(e.date) >= 0) || PACK.exams[0];
    const nextDays = Math.max(0, daysLeft(nextExam.date));
    const stats = computeGlobalStats();
    const globalReadiness = Math.min(
      100,
      Math.round((mastered / totalTopics) * 55 + (stats.correctQuestions / Math.max(1, stats.totalQuestions)) * 30 + (Object.keys(state.openRubrics || {}).length / 100) * 15)
    );

    let verdict = "";
    let severity = "info";
    if (overdueTasks.length > 0) {
      severity = "danger";
      verdict = `🚨 DISCIPLINA ACTIVA: Tienes ${overdueTasks.length} bloque(s) atrasados del cronograma. Recupera los atrasos hoy mismo antes de avanzar: el examen de ${nextExam.shortName} es en ${nextDays} días.`;
    } else if (mastered === 0) {
      severity = "warn";
      verdict = `🔥 MODO ESTRICTO ACTIVADO (Meta ≥ 8/10): Te quedan ${nextDays} días para ${nextExam.shortName} (${nextExam.dayLabel}). Completa tu Misión de Hoy usando el Narrador + Diagramas + Test oficial hasta lograr ≥ 8/10 en cada tema.`;
    } else if (globalReadiness < 50) {
      severity = "warn";
      verdict = `⚡ Buen ritmo (${mastered}/50 temas dominados con ≥8/10), pero NO bajes la guardia: faltan ${nextDays} días para ${nextExam.shortName}. Ataca hoy tus bloques y practica al menos 1 pregunta de desarrollo (60% nota).`;
    } else {
      severity = "ok";
      verdict = `🏆 Rendimiento sólido (${globalReadiness}% preparación · ${mastered}/50 temas ≥8/10). Mantén la disciplina diaria y refuerza los simulacros cronometrados 40/60 para asegurar sobresaliente.`;
    }

    return {
      mastered,
      passed,
      weak,
      totalTopics,
      overdueTasks,
      todayTasks,
      streak: Math.max(1, streak),
      nextExam,
      nextDays,
      globalReadiness,
      verdict,
      severity
    };
  }

  // ---------- Auto-Resaltado Pedagógico para Lectura Rápida ----------
  function enhanceTheoryParagraph(text) {
    let h = escapeHtml(text);
    // Resaltar artículos legales, estándares ISO/NIST/RFC/ENS/CWE, siglas clave y plazos numéricos
    h = h.replace(
      /\b((?:Art(?:s|\.)?\.?\s*\d+(?:\.\d+)?(?:\s*(?:bis|ter|CE|CP|RGPD|LEC|LSSI|LOPDGDD))?)|(?:ISO(?:\/IEC)?\s*\d{4,5}(?::\d{4})?)|(?:UNE[\s-]*(?:ISO[\s-]*)?\d{4,5}(?::\d{4})?)|(?:RD(?:-ley)?\s*\d+\/\d{4})|(?:Ley\s*(?:Orgánica\s*)?\d+\/\d{4})|(?:NIST\s*(?:SP\s*\d{3}-\d+|CSF|NBDRA))|(?:RFC\s*\d{4})|(?:CWE-\d+)|(?:CCN-STIC[\s-]*\w+)|(?:APP-[1-7])|(?:RGPD|LOPDGDD|NIS\s*2|LSSI-CE|eIDAS|DORA|MAGERIT|PILAR|CIDAT|PDCA|SSDLC|SAST|DAST|IAST|HAST|RASP|WAF|SCA|IPsec|WPA3|WPA2|TKIP|AES-CCMP|SAE|SIEM|DLP|DMZ|Kerberos|OAuth\s*2\.0|OpenID\s*Connect|TOCTOU|RTO|RPO|MTD|NSRL|USBSTOR|UserAssist|Prefetch|ExifTool|SQLite|PLIST)|(?:\d+\s*(?:horas?|días?|mes(?:es)?|años?|bits?|controles?|fases?|dominios?|niveles?)))\b/g,
      `<strong class="key-hl">$1</strong>`
    );
    return h;
  }

  // ---------- Lightbox Ampliado (Soporta Imágenes PNG Y Diagramas SVG) ----------
  window.openSvgModal = function (topicKey) {
    const svgHtml = typeof renderTopicDiagramSvg === "function" ? renderTopicDiagramSvg(topicKey) : "";
    if (!svgHtml) return;
    let modal = document.getElementById("svg-zoom-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "svg-zoom-modal";
      modal.className = "modal-overlay";
      modal.onclick = (e) => {
        if (e.target === modal) modal.classList.remove("open");
      };
      modal.innerHTML = `<div class="svg-modal-inner"><div class="svg-modal-top"><strong>🖼️ Diagrama Visual Ampliado</strong><button class="btn" onclick="document.getElementById('svg-zoom-modal').classList.remove('open')">✕ Cerrar</button></div><div id="svg-modal-stage"></div></div>`;
      document.body.appendChild(modal);
    }
    document.getElementById("svg-modal-stage").innerHTML = svgHtml;
    modal.classList.add("open");
  };

  // ---------- Narrador Profesor IA (Voces ES, Express/Completo, 60s + Diagrama + Historia + Claves) ----------
  function getSpanishVoices() {
    if (!("speechSynthesis" in window)) return [];
    const all = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const es = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith("es"));
    // Priorizar voces naturales / Google / Microsoft Neural
    es.sort((a, b) => {
      const score = (v) =>
        (/natural|neural|online/i.test(v.name) ? 40 : 0) +
        (/google/i.test(v.name) ? 30 : 0) +
        (/elena|alvaro|elvira|helena|sabina|raul|dalia|jorge|pablo/i.test(v.name) ? 20 : 0) +
        (/es-es|es-mx|es-us/i.test(v.lang) ? 5 : 0);
      return score(b) - score(a);
    });
    return es;
  }

  function pickPreferredVoice() {
    const es = getSpanishVoices();
    if (!es.length) return null;
    if (state.ttsVoiceName) {
      const exact = es.find((v) => v.name === state.ttsVoiceName);
      if (exact) return exact;
    }
    return es[0];
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window && speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = () => {
      const sel = document.getElementById("tts-voice-select");
      if (sel) populateVoiceSelect(sel);
    };
  }

  function populateVoiceSelect(sel) {
    const es = getSpanishVoices();
    if (!es.length) {
      sel.innerHTML = `<option value="">Voz Español (auto)</option>`;
      return;
    }
    const chosen = state.ttsVoiceName || es[0].name;
    sel.innerHTML = es
      .map(
        (v) =>
          `<option value="${escapeHtml(v.name)}" ${v.name === chosen ? "selected" : ""}>🗣️ ${escapeHtml(v.name.replace(/Microsoft |Google /g, "").slice(0, 26))} (${v.lang})</option>`
      )
      .join("");
  }

  window.ttsSetVoice = function (topicKey, voiceName) {
    state.ttsVoiceName = voiceName;
    saveState();
    if (ttsState.topicKey === topicKey && ttsState.status === "playing") {
      speakCurrentSegment(topicKey);
    }
  };

  window.ttsSetMode = function (topicKey, mode) {
    state.ttsMode = mode === "full" ? "full" : "express";
    state.audioPos[topicKey] = { seg: 0, charOffset: 0 };
    saveState();
    if (ttsState.status === "playing") {
      speakCurrentSegment(topicKey);
    } else {
      renderMain();
    }
  };

  // Reemplazar buildTtsSegments para incluir 60s + Diagrama SVG + Historia Cotidiana + Puntos Clave (+ Resumen y Casos en modo Completo)
  buildTtsSegments = function (topic) {
    const segs = [];
    const q60 = topic.quick_60s || (PACK.quick60s && PACK.quick60s[topic.key]);
    const vis = window.VISUAL_PACK && window.VISUAL_PACK[topic.key];

    segs.push({
      seg: "title",
      label: "Introducción del tema",
      prefix: "Clase guiada de ",
      body: topic.title
    });

    if (q60) {
      segs.push({
        seg: "q60_simple",
        label: "⚡ 60s · En palabras simples",
        prefix: "En palabras simples: ",
        body: q60.simple
      });
      segs.push({
        seg: "q60_analogy",
        label: "🧠 60s · Analogía mental",
        prefix: "Piensa en esta analogía para no olvidarlo: ",
        body: q60.analogy
      });
      segs.push({
        seg: "q60_trap",
        label: "⚠️ 60s · Trampa de examen",
        prefix: "Atención, trampa típica de examen: ",
        body: q60.trap
      });
      segs.push({
        seg: "q60_mnemonic",
        label: "🔑 60s · Regla rápida",
        prefix: "Fórmula o regla rápida para memorizar: ",
        body: q60.mnemonic
      });
    }

    if (vis && vis.diagram && vis.diagram.narration) {
      segs.push({
        seg: "diagram",
        label: "🖼️ Explicación del Diagrama Visual",
        prefix: `Explicación del esquema visual: ${vis.diagram.title}. `,
        body: vis.diagram.narration
      });
    }

    if (vis && vis.story) {
      segs.push({
        seg: "story",
        label: `🌟 Ejemplo cotidiano: ${vis.story.title}`,
        prefix: `Ejemplo de la vida real: ${vis.story.title}. `,
        body: `${vis.story.situation} ${vis.story.steps.join(" ")} Clave de examen: ${vis.story.examKey}`
      });
    }

    (topic.key_points || []).forEach((kp, idx) => {
      segs.push({
        seg: `kp_${idx}`,
        label: `🎯 Punto clave #${idx + 1}: ${kp.title}`,
        prefix: `Punto clave número ${idx + 1}. ${kp.title}. `,
        body: kp.desc
      });
    });

    if (state.ttsMode === "full") {
      const paras = (topic.summary || "").split("\n\n").filter(Boolean);
      paras.forEach((p, idx) => {
        segs.push({
          seg: `sum_${idx}`,
          label: `📖 Teoría detallada · Párrafo ${idx + 1}`,
          prefix: "",
          body: p
        });
      });
      (topic.examples || []).forEach((ex, idx) => {
        segs.push({
          seg: `ex_${idx}`,
          label: `💻 Caso técnico #${idx + 1}: ${ex.title}`,
          prefix: `Caso práctico técnico ${idx + 1}: ${ex.title}. `,
          body: `${ex.scenario} Conclusión clave para el examen: ${ex.takeaway}`
        });
      });
    }

    return segs;
  };

  // Click-to-narrate INMEDIATO en cualquier tarjeta o botón (aunque estuviera parado)
  window.narrateSegmentId = function (topicKey, segId) {
    const found = findTopic(topicKey);
    if (!found) return;
    let segs = buildTtsSegments(found.topic);
    let idx = segs.findIndex((s) => s.seg === segId);
    // Si pide resumen o caso técnico estando en modo express, cambia automáticamente a modo completo
    if (idx < 0 && state.ttsMode !== "full") {
      state.ttsMode = "full";
      segs = buildTtsSegments(found.topic);
      idx = segs.findIndex((s) => s.seg === segId);
    }
    if (idx < 0) idx = 0;
    state.audioPos[topicKey] = { seg: idx, charOffset: 0 };
    saveState();
    speakCurrentSegment(topicKey);
  };

  // Sobrescribir speakCurrentSegment para usar la voz elegida y data-tts-seg por ID semántico
  speakCurrentSegment = function (topicKey) {
    if (!("speechSynthesis" in window)) {
      alert("Tu navegador no permite la lectura en voz alta.");
      return;
    }
    clearInterval(ttsState.fallbackTimer);
    clearDomHighlights();

    const found = findTopic(topicKey);
    if (!found) return;
    ttsState.topicKey = topicKey;
    ttsState.segs = buildTtsSegments(found.topic);

    const saved = state.audioPos[topicKey] || { seg: 0, charOffset: 0 };
    if (typeof saved.seg !== "number" || saved.seg >= ttsState.segs.length || saved.seg < 0) {
      saved.seg = 0;
      saved.charOffset = 0;
    }
    ttsState.segIdx = saved.seg;
    ttsState.charOffset = saved.charOffset || 0;

    const segObj = ttsState.segs[ttsState.segIdx];
    const fullText = (segObj.prefix || "") + (segObj.body || "");
    const startOffset = Math.min(ttsState.charOffset, Math.max(0, fullText.length - 1));
    const sliceText = fullText.slice(startOffset);

    const blockEl = document.querySelector(`[data-tts-seg="${segObj.seg}"]`);
    if (blockEl) {
      // Si el bloque está dentro de un <details> cerrado, abrirlo automáticamente
      const det = blockEl.closest("details");
      if (det && !det.open) det.open = true;
      blockEl.classList.add("tts-active-seg");
      blockEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    ttsState.status = "playing";
    ttsState.boundaryWorked = false;
    updateTtsPlayerUI(topicKey);
    highlightWordAtOffset(segObj, fullText, startOffset);

    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sliceText);
    u.lang = "es-ES";
    u.rate = Number(state.settings.ttsRate) || 1;
    const prefVoice = pickPreferredVoice();
    if (prefVoice) u.voice = prefVoice;

    u.onboundary = (ev) => {
      if (typeof ev.charIndex === "number") {
        ttsState.boundaryWorked = true;
        const absIdx = startOffset + ev.charIndex;
        ttsState.charOffset = absIdx;
        state.audioPos[topicKey] = { seg: ttsState.segIdx, charOffset: absIdx };
        highlightWordAtOffset(segObj, fullText, absIdx);
      }
    };

    const charsPerSec = 14.5 * u.rate;
    let simOffset = startOffset;
    ttsState.fallbackTimer = setInterval(() => {
      if (ttsState.status !== "playing" || ttsState.boundaryWorked) return;
      simOffset = Math.min(fullText.length - 1, simOffset + Math.max(4, Math.round(charsPerSec * 0.25)));
      while (simOffset > 0 && simOffset < fullText.length && /\S/.test(fullText[simOffset - 1])) simOffset++;
      ttsState.charOffset = simOffset;
      state.audioPos[topicKey] = { seg: ttsState.segIdx, charOffset: simOffset };
      highlightWordAtOffset(segObj, fullText, simOffset);
    }, 250);

    u.onend = () => {
      clearInterval(ttsState.fallbackTimer);
      if (ttsState.status !== "playing") return;
      clearDomHighlights();
      if (ttsState.segIdx + 1 < ttsState.segs.length) {
        state.audioPos[topicKey] = { seg: ttsState.segIdx + 1, charOffset: 0 };
        saveState();
        speakCurrentSegment(topicKey);
      } else {
        ttsState.status = "idle";
        state.audioPos[topicKey] = { seg: 0, charOffset: 0 };
        saveState();
        updateTtsPlayerUI(topicKey);
        const captionEl = document.getElementById("tts-live-caption");
        if (captionEl) {
          captionEl.innerHTML = `🎉 <strong>¡Clase narrada completada!</strong> Ahora pon a prueba lo aprendido en el Test del Tema (Meta estricta: ≥ 8/10).`;
        }
      }
    };

    speechSynthesis.speak(u);
  };

  // Reproductor de Narrador Profesor Premium
  renderTopicTools = function (topic) {
    const segs = buildTtsSegments(topic);
    const saved = state.audioPos[topic.key] || { seg: 0, charOffset: 0 };
    const curSeg = Math.min(Math.max(0, saved.seg || 0), Math.max(0, segs.length - 1));
    const hasSavedPos = curSeg > 0 || (saved.charOffset || 0) > 0;
    const isPlaying = ttsState.topicKey === topic.key && ttsState.status === "playing";
    const pct = segs.length ? Math.round(((curSeg + 1) / segs.length) * 100) : 0;
    const rate = Number(state.settings.ttsRate) || 1;
    const esVoices = getSpanishVoices();

    const mainBtn = isPlaying
      ? "⏸ Pausar Profesor"
      : hasSavedPos
      ? `▶ Continuar (${curSeg + 1}/${segs.length})`
      : "🎙️ Escuchar Clase Guiada";

    setTimeout(() => {
      const sel = document.getElementById("tts-voice-select");
      if (sel) populateVoiceSelect(sel);
    }, 30);

    return `
      <div class="narrator-studio-box" id="tts-player-box">
        <div class="narrator-top-row">
          <div class="narrator-brand">
            <span class="narrator-pulse ${isPlaying ? "on" : ""}"></span>
            <strong>🎙️ Narrador Profesor IA</strong>
            <div class="mode-switch" style="margin-left:0.35rem;">
              <button class="${state.ttsMode === "express" ? "active" : ""}" onclick="ttsSetMode('${topic.key}','express')" title="Lee 60s + Diagrama + Ejemplo Cotidiano + Puntos Clave">⚡ Express</button>
              <button class="${state.ttsMode === "full" ? "active" : ""}" onclick="ttsSetMode('${topic.key}','full')" title="Incluye también toda la teoría detallada y casos técnicos">📖 Completo</button>
            </div>
          </div>
          <div class="narrator-utility">
            <div class="font-size-pills" title="Tamaño de letra de lectura">
              <button onclick="setFontScale(${Math.max(90, (state.fontScale || 100) - 10)})">A-</button>
              <button onclick="setFontScale(100)">A</button>
              <button onclick="setFontScale(${Math.min(125, (state.fontScale || 100) + 10)})">A+</button>
            </div>
            <button class="btn ${state.focusMode ? "btn-primary" : ""}" style="padding:4px 10px; font-size:0.75rem;" onclick="toggleFocusMode()">
              ${state.focusMode ? "✕ Salir Enfoque" : "🧘 Modo Enfoque"}
            </button>
            <button class="btn" style="padding:4px 10px; font-size:0.75rem;" onclick="printTopics(['${topic.key}'])">🖨️ PDF</button>
          </div>
        </div>

        <div class="tts-controls-row">
          <button class="btn btn-primary" id="tts-btn" onclick="ttsPlayPause('${topic.key}')">${mainBtn}</button>
          <button class="btn" onclick="ttsStep('${topic.key}', -1)" title="Bloque anterior">⏮</button>
          <button class="btn" onclick="ttsStep('${topic.key}', 1)" title="Bloque siguiente">⏭</button>
          <button class="btn" onclick="ttsReset('${topic.key}')" title="Reiniciar lectura">⏹</button>
          <select class="btn" onchange="ttsSetRate('${topic.key}', this.value)" title="Velocidad de lectura">
            ${[0.9, 1, 1.2, 1.4, 1.6]
              .map((r) => `<option value="${r}" ${Math.abs(rate - r) < 0.05 ? "selected" : ""}>${r}x</option>`)
              .join("")}
          </select>
          <select class="btn" id="tts-voice-select" onchange="ttsSetVoice('${topic.key}', this.value)" title="Elegir voz en español" style="max-width:210px;">
            ${esVoices.length ? "" : `<option value="">🗣️ Voz Español (auto)</option>`}
          </select>
          <span class="tts-seg-badge" id="tts-seg-badge">
            📍 ${curSeg + 1}/${segs.length}: ${escapeHtml(segs[curSeg] ? segs[curSeg].label : "")}
          </span>
        </div>

        <div class="tts-progress-track" onclick="ttsSeekBar(event, '${topic.key}')">
          <div class="tts-progress-fill" id="tts-progress-fill" style="width:${hasSavedPos || isPlaying ? pct : 0}%"></div>
        </div>

        <div class="tts-live-caption" id="tts-live-caption">
          <span style="color:var(--text-muted)">💡 Pulsa <strong>🎙️ Escuchar Clase Guiada</strong> o haz clic en el botón <strong>🔊</strong> de cualquier bloque, diagrama o ejemplo para que el narrador te lo explique palabra por palabra.</span>
        </div>
      </div>`;
  };

  // ---------- Rediseño Completo de la Página de Cada Tema ----------
  renderTopicFlow = function () {
    const found = findTopic(state.activeTopicKey);
    if (!found) return renderDashboard();
    const { subj, topic } = found;
    const color = SUBJECT_COLORS[subj.id] || "#3b82f6";
    const cover = SUBJECT_COVERS[subj.id] || "";
    const sc = getTopicScore(topic);
    const mastery = getTopicMasteryStatus(topic);
    const answered = sc ? sc.answered : 0;
    const finished =
      answered === topic.questions.length && (state.testMode !== "exam" || !!state.examSubmitted[topic.key]);

    const idx = subj.topics.findIndex((t) => t.key === topic.key);
    const prevT = idx > 0 ? subj.topics[idx - 1] : null;
    const nextT = idx < subj.topics.length - 1 ? subj.topics[idx + 1] : null;
    const shortTitle = (t) => t.title.replace(/^Tema\s+\d+\.\s*/i, "");

    const q60 = topic.quick_60s || (PACK.quick60s && PACK.quick60s[topic.key]);
    const vis = window.VISUAL_PACK && window.VISUAL_PACK[topic.key];
    const svgDiagram = typeof renderTopicDiagramSvg === "function" ? renderTopicDiagramSvg(topic.key) : "";
    const roadmap = topic.roadmap || [];
    const kps = topic.key_points || [];
    const exs = topic.examples || [];
    const fcs = topic.flashcards || [];
    const sumParas = (topic.summary || "").split("\n\n").filter(Boolean);
    const estReadMin = Math.max(3, Math.round((topic.summary || "").split(/\s+/).length / 190) + 2);

    const dots = subj.topics
      .map((t) => {
        const ms = getTopicMasteryStatus(t);
        const cls =
          t.key === topic.key
            ? "current"
            : ms.level === "mastered"
            ? "ok"
            : ms.level === "partial"
            ? "mid"
            : ms.level === "weak"
            ? "ko"
            : "";
        return `<button class="flow-dot ${cls}" title="${escapeHtml(t.title)} — ${ms.label}" onclick="selectTopic('${t.key}')">${t.num}</button>`;
      })
      .join("");

    let html = `
      <div class="topic-hero-banner" style="--subj-color:${color}; background-image: linear-gradient(105deg, rgba(6,9,19,0.94) 36%, rgba(6,9,19,0.68) 100%), url('${cover}');">
        <div class="topic-meta-bar">
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
            <span class="subject-badge" style="background:${color}28; color:${color}; border:1px solid ${color}66;">
              ${SUBJECT_ICONS[subj.id]} ${escapeHtml(subj.name)} · Tema ${topic.num}/10
            </span>
            <span class="mastery-pill" style="border-color:${mastery.color}; color:${mastery.color};">${mastery.label}</span>
            <span class="day-phase-tag">⏱️ ~${estReadMin} min lectura · 🎧 Narrador</span>
          </div>
          <div class="flow-dots">${dots}</div>
        </div>

        <h2 class="topic-title-main" data-tts-seg="title" style="color:#f8fafc;">${escapeHtml(topic.title)}</h2>

        <div class="topic-quick-bar">
          <div class="flow-steps">
            <button onclick="scrollToStep('paso-resumen')"><b>1</b> 60s + Diagrama</button>
            <button onclick="scrollToStep('paso-ejemplos')"><b>2</b> Ejemplos (${exs.length + (vis && vis.story ? 1 : 0)})</button>
            <button onclick="scrollToStep('paso-repaso')"><b>3</b> Esquema + Flashcards</button>
            <button onclick="scrollToStep('paso-test')" class="${mastery.level === "mastered" ? "done" : ""}"><b>4</b> Test ${sc ? `(${sc.correct}/${sc.total})` : "(Meta ≥8)"}</button>
          </div>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            <button class="btn btn-soft-cyan" style="padding:5px 10px; font-size:0.76rem;" onclick="openCheatSheetView('${subj.id}')">⚡ Chuleta</button>
            <button class="btn btn-soft-amber" style="padding:5px 10px; font-size:0.76rem;" onclick="openDevQuestionsView('${subj.id}')">✍️ Desarrollo</button>
            <button class="btn" style="padding:5px 10px; font-size:0.76rem;" onclick="toggleTopicComplete('${topic.key}')">${state.completedTopics[topic.key] ? "✅ Leído" : "☑️ Marcar leído"}</button>
          </div>
        </div>
      </div>

      ${renderTopicTools(topic)}

      <section class="flow-step reading-canvas" id="paso-resumen">
        <h3 class="flow-step-title"><span>1</span> Comprende el tema rápido (60 segundos + Esquema Visual)</h3>

        ${
          q60
            ? `
          <div class="quick60-box">
            <div class="quick60-header">
              <h4>⚡ Entiéndelo en 60 Segundos (Concepto Cristalino)</h4>
              <button class="btn btn-soft-cyan" style="padding:4px 10px; font-size:0.75rem;" onclick="narrateSegmentId('${topic.key}','q60_simple')">🔊 Escuchar 60s</button>
            </div>
            <div class="quick60-grid">
              <div class="q60-tile simple" data-tts-seg="q60_simple" onclick="narrateSegmentId('${topic.key}','q60_simple')" title="Clic para escuchar este bloque">
                <span class="q60-label">💡 En palabras simples <span class="mini-spk">🔊</span></span>
                <p data-tts-body="q60_simple">${escapeHtml(q60.simple)}</p>
              </div>
              <div class="q60-tile analogy" data-tts-seg="q60_analogy" onclick="narrateSegmentId('${topic.key}','q60_analogy')" title="Clic para escuchar este bloque">
                <span class="q60-label">🧠 Analogía para no olvidarlo <span class="mini-spk">🔊</span></span>
                <p data-tts-body="q60_analogy">${escapeHtml(q60.analogy)}</p>
              </div>
              <div class="q60-tile trap" data-tts-seg="q60_trap" onclick="narrateSegmentId('${topic.key}','q60_trap')" title="Clic para escuchar este bloque">
                <span class="q60-label">⚠️ Clave / Trampa típica de examen <span class="mini-spk">🔊</span></span>
                <p data-tts-body="q60_trap">${escapeHtml(q60.trap)}</p>
              </div>
              <div class="q60-tile mnemonic" data-tts-seg="q60_mnemonic" onclick="narrateSegmentId('${topic.key}','q60_mnemonic')" title="Clic para escuchar este bloque">
                <span class="q60-label">🔑 Fórmula / Regla rápida <span class="mini-spk">🔊</span></span>
                <p data-tts-body="q60_mnemonic">${escapeHtml(q60.mnemonic)}</p>
              </div>
            </div>
          </div>`
            : ""
        }

        ${
          svgDiagram
            ? `
          <div class="visual-diagram-card" data-tts-seg="diagram">
            <div class="visual-diagram-head">
              <div>
                <h4>🖼️ Mapa Visual Explicado del Tema</h4>
                <small style="color:var(--text-muted)">Memoriza visualmente relaciones, capas, plazos y fórmulas clave</small>
              </div>
              <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
                <button class="btn btn-primary" style="padding:4px 10px; font-size:0.75rem;" onclick="narrateSegmentId('${topic.key}','diagram')">🔊 Explicar diagrama</button>
                <button class="btn" style="padding:4px 10px; font-size:0.75rem;" onclick="openSvgModal('${topic.key}')">🔍 Ampliar</button>
              </div>
            </div>
            <div class="visual-diagram-stage" onclick="openSvgModal('${topic.key}')" title="Clic para ampliar el diagrama">${svgDiagram}</div>
          </div>`
            : ""
        }

        <h4 class="flow-sub">🎯 Los ${kps.length} Conceptos que TIENES que dominar para sacar ≥ 8/10</h4>
        <div class="key-points-grid">
          ${kps
            .map(
              (kp, i) => `
            <div class="key-point-card clickable-audio" data-tts-seg="kp_${i}" onclick="narrateSegmentId('${topic.key}','kp_${i}')" title="Clic para que el narrador lea este concepto">
              <h4>
                <span class="kp-num">${i + 1}</span>
                <span style="flex:1;">${escapeHtml(kp.title)}</span>
                <span class="mini-spk">🔊</span>
              </h4>
              <p data-tts-body="kp_${i}">${enhanceTheoryParagraph(kp.desc)}</p>
            </div>`
            )
            .join("")}
        </div>

        <details class="roadmap theory-details" open>
          <summary>📖 Explicación Académica Completa (con conceptos clave resaltados · clic en cualquier párrafo para escuchar)</summary>
          <div class="summary-box" style="margin-top:0.85rem; margin-bottom:0.25rem;">
            ${sumParas
              .map(
                (p, pi) =>
                  `<p class="readable-para" data-tts-seg="sum_${pi}" onclick="narrateSegmentId('${topic.key}','sum_${pi}')" title="Clic para escuchar este párrafo">${enhanceTheoryParagraph(p)}</p>`
              )
              .join("")}
          </div>
          ${
            roadmap.length
              ? `<div class="roadmap-chips"><strong>📑 Índice oficial:</strong> ${roadmap
                  .filter((r) => !/referencias bibliogr/i.test(r))
                  .map((r) => `<span class="rm-chip">${escapeHtml(r)}</span>`)
                  .join("")}</div>`
              : ""
          }
        </details>

        ${typeof renderTopicExtras === "function" ? renderTopicExtras(subj, topic) : ""}
      </section>

      <section class="flow-step reading-canvas" id="paso-ejemplos">
        <h3 class="flow-step-title"><span>2</span> Ejemplos para Entenderlo al 100% (Vida Real + Casos Técnicos)</h3>

        ${
          vis && vis.story
            ? `
          <article class="story-card" data-tts-seg="story">
            <div class="story-head">
              <div>
                <span class="story-badge">🌟 Ejemplo Cotidiano Paso a Paso</span>
                <h4>${escapeHtml(vis.story.title)}</h4>
              </div>
              <button class="btn btn-soft-cyan" style="padding:4px 10px; font-size:0.75rem;" onclick="narrateSegmentId('${topic.key}','story')">🔊 Escuchar ejemplo</button>
            </div>
            <p class="story-sit"><strong>Escenario sencillo:</strong> ${escapeHtml(vis.story.situation)}</p>
            <ol class="story-steps">
              ${vis.story.steps.map((st) => `<li>${enhanceTheoryParagraph(st)}</li>`).join("")}
            </ol>
            <div class="example-takeaway" style="margin-top:0.75rem;">
              <strong>🎯 Cómo cae esto en el examen:</strong> ${escapeHtml(vis.story.examKey)}
            </div>
          </article>`
            : ""
        }

        <div class="examples-list">
          ${exs
            .map((ex, i) => {
              const codeId = `code-${topic.key}-${i}`;
              return `
            <div class="example-card" data-tts-seg="ex_${i}">
              <div class="example-header">
                <h3>⚡ Caso Técnico ${i + 1}: ${escapeHtml(ex.title)}</h3>
                <div style="display:flex; gap:0.4rem; align-items:center;">
                  <span class="example-badge">${escapeHtml(ex.badge || "Caso práctico")}</span>
                  <button class="btn" style="padding:3px 8px; font-size:0.72rem;" onclick="narrateSegmentId('${topic.key}','ex_${i}')">🔊</button>
                </div>
              </div>
              <div class="example-body">
                <div class="example-scenario" data-tts-body="ex_${i}"><strong>📌 Escenario:</strong> ${enhanceTheoryParagraph(ex.scenario)}</div>
                <div class="code-block-wrap">
                  <div class="code-block-bar">
                    <span>Resolución técnica paso a paso</span>
                    <button class="btn" style="padding:2px 8px; font-size:0.72rem;" onclick="copyCode('${codeId}')">📋 Copiar</button>
                  </div>
                  <pre id="${codeId}">${escapeHtml(ex.code_or_steps)}</pre>
                </div>
                <div class="example-takeaway"><strong>🎓 Clave para el examen:</strong> ${enhanceTheoryParagraph(ex.takeaway)}</div>
              </div>
            </div>`;
            })
            .join("")}
        </div>
      </section>

      <section class="flow-step" id="paso-repaso">
        <h3 class="flow-step-title"><span>3</span> Mapa Conceptual Oficial y Memoria Activa (Flashcards)</h3>
        <details class="roadmap" open>
          <summary>🗺️ Esquema oficial del PDF UNIR (clic en la imagen para ampliar)</summary>
          <div class="esquema-img-container">
            <img src="${topic.esquema_img}" alt="Esquema ${escapeHtml(topic.title)}" onclick="openModal('${topic.esquema_img}')" />
          </div>
        </details>
        <h4 class="flow-sub">🧠 Flashcards — responde en voz alta antes de voltearlas</h4>
        <div class="flashcards-grid">
          ${fcs
            .map(
              (fc, i) => `
            <div class="flashcard" id="fc-${i}" onclick="flipFlashcard(${i})">
              <div>
                <div class="flashcard-tag" id="fc-tag-${i}">Pregunta #${i + 1}</div>
                <div class="flashcard-text" id="fc-txt-${i}" data-front="${escapeHtml(fc.front)}" data-back="${escapeHtml(fc.back)}">${escapeHtml(fc.front)}</div>
              </div>
              <div class="flashcard-hint">🔄 Clic para ver la respuesta</div>
            </div>`
            )
            .join("")}
        </div>
      </section>

      <section class="flow-step" id="paso-test">
        <h3 class="flow-step-title"><span>4</span> Test Oficial del Tema ${topic.num} — <span style="font-size:0.9rem; color:var(--accent-amber); font-weight:700;">Meta Estricta: ≥ 8/10</span></h3>
        ${renderTestTab(topic)}
      </section>
    `;

    let closing;
    if (finished) {
      const grade = ((sc.correct / sc.total) * 10).toFixed(1);
      const strictPass = sc.correct >= state.strictMinGrade;
      closing = `
        <div class="flow-finish ${strictPass ? "ok" : "ko"}">
          <div>
            <h3>${strictPass ? "🏆 ¡Tema DOMINADO con nota de examen!" : sc.correct >= 5 ? "⚠️ Aprobado justo — En Modo Estricto exigimos ≥ 8/10" : "🚨 Tema suspendido — Repasa los 60s y el Diagrama"}</h3>
            <p>Resultado: <strong>${sc.correct}/${sc.total}</strong> aciertos · Nota <strong>${grade}/10</strong>.
            ${strictPass ? "Excelente dominio. Puedes avanzar con seguridad al siguiente tema." : "Revisa tus fallos, escucha las claves con el narrador y repite el test hasta superar el 8/10."}</p>
          </div>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button class="btn" onclick="resetTopicTest('${topic.key}'); scrollToStep('paso-test');">🔄 Repetir test</button>
            ${
              nextT
                ? `<button class="btn btn-primary" onclick="selectTopic('${nextT.key}')">Siguiente: Tema ${nextT.num}. ${escapeHtml(shortTitle(nextT))} →</button>`
                : `<button class="btn btn-primary" onclick="openExamSimView('${subj.id}')">🎓 Materia terminada — Simulacro Oficial UNIR</button>`
            }
          </div>
        </div>`;
    } else {
      closing = `
        <div class="flow-finish">
          <div>
            <h3>✍️ Completa el test con ≥ 8/10 para dominar este tema</h3>
            <p>Llevas <strong>${answered}/${topic.questions.length}</strong> preguntas oficiales respondidas.</p>
            <div class="progress-bar-bg" style="max-width:320px;"><div class="progress-bar-fill" style="width:${answered * 10}%"></div></div>
          </div>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            ${prevT ? `<button class="btn" onclick="selectTopic('${prevT.key}')">← Tema ${prevT.num}</button>` : ""}
            ${nextT ? `<button class="btn" onclick="selectTopic('${nextT.key}')">Siguiente: Tema ${nextT.num} →</button>` : ""}
          </div>
        </div>`;
    }

    return html + closing + (typeof renderTopicNotes === "function" ? renderTopicNotes(topic) : "");
  };

  // ---------- Centro de Correo (dismardxy@gmail.com) + .ICS Google Calendar + Script Automático ----------
  function buildDailyEmailContent(mode) {
    const audit = computeStrictAudit();
    const todayIso = getTodayIsoLocal();
    const activeDay =
      PACK.schedule.find((d) => d.date === todayIso) ||
      PACK.schedule.find((d) => d.date > todayIso) ||
      PACK.schedule[0];

    if (mode === "full") {
      const lines = [
        "CRONOGRAMA ESTRICTO DE ESTUDIOS — MÁSTER EN CIBERSEGURIDAD UNIR (FEB 2027)",
        `Alumno: ${state.userEmail} | Meta Estricta: ≥ 8.0/10 en todos los temas`,
        "",
        "=== CALENDARIO OFICIAL DE EXÁMENES (5 exámenes en 6 días) ===",
        ...PACK.exams.map((e) => `• ${e.dayLabel} — ${e.name} (${e.format})`),
        "",
        "=== PLAN DÍA A DÍA (30 DIC 2026 → 10 FEB 2027) ===",
        ...PACK.schedule.map(
          (d) =>
            `\n[${d.date}] ${d.title} (~${d.durationMin} min)\n  Objetivo: ${d.goal}\n` +
            d.tasks.map((t) => `   ${state.planDone[t.id] ? "[✓]" : "[ ]"} ${t.text}`).join("\n")
        )
      ];
      return {
        subject: "📅 Cronograma Completo Exámenes UNIR Ciberseguridad (Feb 2027) — Modo Estricto",
        body: lines.join("\n")
      };
    }

    if (mode === "audit") {
      const weakTopics = [];
      for (const s of window.STUDY_DATA.subjects) {
        for (const t of s.topics) {
          const st = getTopicMasteryStatus(t);
          if (st.level !== "mastered") weakTopics.push(`- ${s.name.split(" ")[0]} T${t.num}: ${t.title} [${st.label}]`);
        }
      }
      const lines = [
        `REPORTE ESTRICTO DE SEGUIMIENTO — ${todayIso}`,
        `Preparación Global: ${audit.globalReadiness}% | Temas dominados (≥8/10): ${audit.mastered}/50 | Racha: ${audit.streak} día(s)`,
        `Próximo examen: ${audit.nextExam.name} (${audit.nextExam.dayLabel} — en ${audit.nextDays} días)`,
        "",
        `VEREDICTO DEL TUTOR: ${audit.verdict}`,
        "",
        `TAREAS ATRASADAS POR RECUPERAR (${audit.overdueTasks.length}):`,
        ...(audit.overdueTasks.length
          ? audit.overdueTasks.slice(0, 10).map((x) => `  ⚠️ [${x.day.date}] ${x.task.text}`)
          : ["  ✅ Ninguna tarea atrasada. ¡Mantén la disciplina!"]),
        "",
        `TEMAS PENDIENTES DE SUPERAR CON ≥ 8/10 (primeros 15):`,
        ...weakTopics.slice(0, 15)
      ];
      return {
        subject: `🔥 Reporte Estricto CyberStudy (${todayIso}) — ${audit.globalReadiness}% listo · Faltan ${audit.nextDays} días`,
        body: lines.join("\n")
      };
    }

    // Default: Misión de Hoy
    const lines = [
      `MISIÓN ESTRICTA DE ESTUDIO — ${activeDay.date} (${activeDay.phaseName})`,
      `Próximo examen: ${audit.nextExam.name} — ${audit.nextExam.dayLabel} (en ${audit.nextDays} días)`,
      `Preparación actual: ${audit.globalReadiness}% | Temas ≥ 8/10: ${audit.mastered}/50`,
      "",
      `BLOQUE DE HOY: ${activeDay.title}`,
      `Objetivo: ${activeDay.goal}`,
      `Tiempo estimado: ~${activeDay.durationMin} min (usa bloques Pomodoro 25/5 o 50/10)`,
      "",
      "LISTA DE TAREAS OBLIGATORIAS DE HOY:",
      ...activeDay.tasks.map((t, i) => `  ${i + 1}. ${state.planDone[t.id] ? "[✓]" : "[ ]"} ${t.text}`),
      "",
      audit.overdueTasks.length
        ? `⚠️ ATENCIÓN: Tienes ${audit.overdueTasks.length} tarea(s) atrasadas de días anteriores. Recupéralas hoy.`
        : "✅ Vas al día con el cronograma. No rompas la racha hoy.",
      "",
      "PROTOCOLO ESTRICTO POR TEMA:",
      "1) Escucha la Clase Express con el Narrador Profesor (60s + Diagrama + Ejemplo Cotidiano).",
      "2) Repasa los 5 puntos clave y haz las flashcards en voz alta.",
      "3) Realiza el Test oficial del tema hasta conseguir mínimo 8/10."
    ];
    return {
      subject: `🎯 Qué toca estudiar HOY (${activeDay.date}): ${activeDay.title}`,
      body: lines.join("\n")
    };
  }

  window.sendEmailViaGmail = function (mode) {
    const email = (state.userEmail || "dismardxy@gmail.com").trim();
    const { subject, body } = buildDailyEmailContent(mode);
    // Gmail Web Compose soporta hasta ~1800 chars en URL; para el cronograma completo copiamos también al portapapeles
    const safeBody = body.length > 1700 ? body.slice(0, 1650) + "\n\n... [El cronograma completo ya fue copiado a tu portapapeles: pulsa Ctrl+V para pegarlo entero]" : body;
    if (body.length > 1700 && navigator.clipboard) {
      navigator.clipboard.writeText(body).catch(() => {});
    }
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(safeBody)}`;
    window.open(url, "_blank");
  };

  window.sendEmailViaMailto = function (mode) {
    const email = (state.userEmail || "dismardxy@gmail.com").trim();
    const { subject, body } = buildDailyEmailContent(mode);
    const safeBody = body.length > 1500 ? body.slice(0, 1450) + "\n..." : body;
    window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(safeBody)}`;
  };

  window.copyEmailText = function (mode) {
    const { subject, body } = buildDailyEmailContent(mode);
    const full = `Para: ${state.userEmail}\nAsunto: ${subject}\n\n${body}`;
    navigator.clipboard.writeText(full).then(() => {
      alert("✅ Texto del correo copiado al portapapeles listo para enviar a " + state.userEmail);
    });
  };

  // Generador RFC 5545 .ICS para importar en Google Calendar de dismardxy@gmail.com (43 sesiones + 5 exámenes + recordatorios)
  window.downloadCalendarIcs = function () {
    const email = (state.userEmail || "dismardxy@gmail.com").trim();
    const [hh, mm] = (state.studyHour || "19:00").split(":").map((x) => parseInt(x, 10) || 0);
    const pad = (n) => String(n).padStart(2, "0");
    const escIcs = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
    const dtStamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";

    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CyberStudy Hub UNIR//Plan Examenes Feb 2027//ES",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:Exámenes UNIR Ciberseguridad (${email})`,
      "X-WR-TIMEZONE:America/Guayaquil"
    ];

    // 43 Sesiones de estudio diario
    for (const day of PACK.schedule) {
      const ymd = day.date.replace(/-/g, "");
      const startTotalMin = hh * 60 + mm;
      const endTotalMin = startTotalMin + (day.durationMin || 120);
      const endH = Math.min(23, Math.floor(endTotalMin / 60));
      const endM = endTotalMin >= 24 * 60 ? 55 : endTotalMin % 60;
      const desc = `Objetivo: ${day.goal}\\n\\nTareas obligatorias (Meta >= 8/10):\\n` + day.tasks.map((t, i) => `${i + 1}. ${t.text}`).join("\\n");
      lines.push(
        "BEGIN:VEVENT",
        `UID:study-${day.date}@cyberstudy-unir`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${ymd}T${pad(hh)}${pad(mm)}00`,
        `DTEND:${ymd}T${pad(endH)}${pad(endM)}00`,
        `SUMMARY:${escIcs("📚 " + day.title)}`,
        `DESCRIPTION:${escIcs(desc)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT30M",
        "ACTION:DISPLAY",
        `DESCRIPTION:Empieza tu sesión estricta de estudio en 30 min`,
        "END:VALARM",
        "BEGIN:VALARM",
        "TRIGGER:-PT10M",
        "ACTION:EMAIL",
        `ATTENDEE:mailto:${email}`,
        `SUMMARY:Recordatorio Estudio UNIR: ${escIcs(day.title)}`,
        `DESCRIPTION:${escIcs(desc)}`,
        "END:VALARM",
        "END:VEVENT"
      );
    }

    // 5 Exámenes oficiales UNIR con recordatorio 24h y 2h antes
    for (const ex of PACK.exams) {
      const ymd = ex.date.replace(/-/g, "");
      const [eh, em] = ex.time.split(":").map(Number);
      const endH = Math.min(23, eh + 2);
      lines.push(
        "BEGIN:VEVENT",
        `UID:exam-${ex.subjectId}-${ymd}@cyberstudy-unir`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${ymd}T${pad(eh)}${pad(em)}00`,
        `DTEND:${ymd}T${pad(endH)}${pad(em)}00`,
        `SUMMARY:${escIcs("🎯 EXAMEN OFICIAL UNIR: " + ex.name)}`,
        `DESCRIPTION:${escIcs(ex.format + " | " + ex.focusTip)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT24H",
        "ACTION:DISPLAY",
        `DESCRIPTION:Mañana tienes examen de ${escIcs(ex.shortName)}`,
        "END:VALARM",
        "BEGIN:VALARM",
        "TRIGGER:-PT2H",
        "ACTION:DISPLAY",
        `DESCRIPTION:En 2 horas empieza el examen de ${escIcs(ex.shortName)}`,
        "END:VALARM",
        "END:VEVENT"
      );
    }

    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Cronograma_UNIR_Ciberseguridad_Feb2027.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  function buildAppsScriptCode() {
    const email = (state.userEmail || "dismardxy@gmail.com").trim();
    const compactPlan = PACK.schedule.map((d) => ({
      date: d.date,
      phase: d.phaseName,
      title: d.title,
      goal: d.goal,
      min: d.durationMin,
      tasks: d.tasks.map((t) => t.text)
    }));
    const compactExams = PACK.exams.map((e) => ({ date: e.date, label: e.dayLabel, name: e.shortName }));

    return `// Pegar en https://script.google.com (con tu cuenta ${email}) y ejecutar activarEnvioDiario() UNA VEZ
const DESTINO = "${email}";
const EXAMENES = ${JSON.stringify(compactExams)};
const PLAN = ${JSON.stringify(compactPlan)};

function enviarMisionDiaria() {
  const tz = Session.getScriptTimeZone() || "America/Guayaquil";
  const hoy = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const dia = PLAN.find(d => d.date === hoy);
  if (!dia) return;

  const prox = EXAMENES.find(e => e.date >= hoy) || EXAMENES[0];
  const diasFaltan = Math.ceil((new Date(prox.date + "T00:00:00") - new Date(hoy + "T00:00:00")) / 86400000);

  const html = \`
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:620px;margin:0 auto;background:#0c1222;color:#f8fafc;padding:24px;border-radius:14px;">
      <p style="color:#10b981;font-weight:700;margin:0 0 6px;">🔥 TUTOR ESTRICTO CYBERSTUDY · \${hoy}</p>
      <h2 style="margin:0 0 8px;color:#fff;">\${dia.title}</h2>
      <p style="color:#cbd5e1;margin:0 0 14px;">\${dia.goal} (<strong>~\${dia.min} min</strong>)</p>
      <div style="background:#16223a;padding:14px;border-radius:10px;border-left:4px solid #06b6d4;margin-bottom:14px;">
        <strong style="color:#38bdf8;">📋 Tareas obligatorias de HOY (Meta ≥ 8/10):</strong>
        <ol style="margin:8px 0 0 18px;color:#f8fafc;">
          \${dia.tasks.map(t => "<li style='margin-bottom:6px;'>" + t + "</li>").join("")}
        </ol>
      </div>
      <p style="color:#fbbf24;font-weight:700;margin:0 0 12px;">⏰ Próximo examen: \${prox.name} (\${prox.label}) — Faltan \${diasFaltan} días.</p>
      <p style="margin:0;"><a href="https://estudios-ruby.vercel.app/" style="display:inline-block;background:#0d9488;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;">🚀 Abrir CyberStudy (PC y Celular)</a></p>
    </div>\`;

  MailApp.sendEmail({
    to: DESTINO,
    subject: "🔥 Hoy toca (" + hoy + "): " + dia.title + " · Faltan " + diasFaltan + "d",
    htmlBody: html
  });
}

function activarEnvioDiario() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("enviarMisionDiaria").timeBased().everyDays(1).atHour(8).create();
  enviarMisionDiaria(); // Envía el primer correo de prueba hoy mismo
}`;
  }

  window.copyAppsScript = function () {
    navigator.clipboard.writeText(buildAppsScriptCode()).then(() => {
      alert("✅ Código de Google Apps Script copiado. Pégalo en script.google.com y ejecuta activarEnvioDiario() para recibir tu correo diario automático a las 08:00 AM en " + state.userEmail);
    });
  };

  window.updateEmailConfig = function (field, val) {
    state[field] = val;
    saveState();
    renderMain();
  };

  window.openEmailStrictView = function () {
    state.view = "email_strict";
    toggleMobileSidebar(false);
    saveState();
    renderAll();
    window.scrollTo(0, 0);
  };

  function renderEmailStrictView() {
    const audit = computeStrictAudit();
    const previewToday = buildDailyEmailContent("today");

    return `
      <div class="hero-banner" style="border-color:rgba(244,63,94,0.45); background:linear-gradient(135deg, rgba(244,63,94,0.14), rgba(59,130,246,0.14));">
        <div>
          <span class="today-kicker" style="background:rgba(244,63,94,0.18); color:#fb7185; border-color:rgba(244,63,94,0.4);">🔥 Modo Estricto + Notificaciones a Correo</span>
          <h2>📧 Centro Estricto de Disciplina y Envío a <code>${escapeHtml(state.userEmail)}</code></h2>
          <p>Mantén disciplina militar hasta el <strong>10 de febrero de 2027</strong>: meta mínima <strong>≥ 8,0/10 por tema</strong>, control de atrasos diarios, envío directo a tu Gmail, calendario automático <code>.ics</code> y automatización diaria a las 08:00 AM.</p>
        </div>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="sendEmailViaGmail('today')">📧 Enviar Misión de Hoy a Gmail</button>
          <button class="btn btn-success" onclick="downloadCalendarIcs()">📆 Descargar Google Calendar (.ics)</button>
        </div>
      </div>

      <div class="strict-verdict-banner ${audit.severity}">
        <strong>${escapeHtml(audit.verdict)}</strong>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-val" style="color:var(--accent-emerald)">${audit.mastered} / 50</span>
          <span class="kpi-label">Temas Dominados (≥ 8/10)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-val" style="color:${audit.overdueTasks.length ? "var(--accent-rose)" : "var(--accent-emerald)"}">${audit.overdueTasks.length}</span>
          <span class="kpi-label">Bloques Atrasados</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-val" style="color:var(--accent-amber)">🔥 ${audit.streak}</span>
          <span class="kpi-label">Días de Racha</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-val" style="color:var(--accent-cyan)">${audit.nextDays}d</span>
          <span class="kpi-label">Para ${escapeHtml(audit.nextExam.shortName)}</span>
        </div>
      </div>

      <div class="email-grid">
        <section class="cheat-block">
          <h3>⚙️ 1. Configuración de Correo y Hora de Estudio</h3>
          <div class="email-form-row">
            <label>Tu correo de recordatorios
              <input class="gl-search" type="email" value="${escapeHtml(state.userEmail)}" onchange="updateEmailConfig('userEmail', this.value)" />
            </label>
            <label>Hora diaria en tu calendario
              <input class="gl-search" type="time" value="${escapeHtml(state.studyHour)}" onchange="updateEmailConfig('studyHour', this.value)" />
            </label>
          </div>

          <h4 style="margin:1.1rem 0 0.6rem; font-size:0.95rem;">📤 Enviar ahora mismo a <strong>${escapeHtml(state.userEmail)}</strong>:</h4>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="sendEmailViaGmail('today')">📧 Misión de Hoy (Gmail)</button>
            <button class="btn btn-soft-cyan" onclick="sendEmailViaGmail('full')">📅 Cronograma 43 días (Gmail)</button>
            <button class="btn btn-soft-amber" onclick="sendEmailViaGmail('audit')">🔥 Reporte Estricto (Gmail)</button>
            <button class="btn" onclick="sendEmailViaMailto('today')">✉️ App Correo (mailto)</button>
            <button class="btn" onclick="copyEmailText('full')">📋 Copiar Plan Completo</button>
          </div>

          <div class="email-preview-box">
            <div class="email-preview-head">Vista previa del correo de HOY → <code>${escapeHtml(state.userEmail)}</code></div>
            <pre class="cheat-code" style="margin:0; font-size:0.78rem;">Asunto: ${escapeHtml(previewToday.subject)}\n\n${escapeHtml(previewToday.body)}</pre>
          </div>
        </section>

        <section class="cheat-block">
          <h3>📆 2. Google Calendar con 48 Eventos y Alertas (.ICS)</h3>
          <p class="cheat-note">Descarga un solo archivo <code>.ics</code> que carga en el Google Calendar de <strong>${escapeHtml(state.userEmail)}</strong> las <strong>43 sesiones diarias de estudio</strong> (con alerta 30 min y correo 10 min antes) + los <strong>5 exámenes oficiales</strong> (con alerta 24h y 2h antes).</p>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:1.25rem;">
            <button class="btn btn-success" onclick="downloadCalendarIcs()">📥 Descargar Cronograma_UNIR_Feb2027.ics</button>
            <a class="btn" href="https://calendar.google.com/calendar/u/0/r/settings/export" target="_blank" rel="noopener" style="text-decoration:none;">🔗 Abrir Importar en Google Calendar</a>
          </div>

          <h3>🤖 3. Envío 100% Automático cada Mañana (08:00 AM en tu Gmail)</h3>
          <p class="cheat-note">¿Quieres recibir automáticamente cada mañana a las <strong>08:00 AM</strong> en <code>${escapeHtml(state.userEmail)}</code> el correo con lo que toca estudiar ese día y cuántos días faltan? Copia este script oficial de <strong>Google Apps Script</strong> (gratis, corre en tu propia cuenta Google):</p>
          <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.75rem;">
            <button class="btn btn-primary" onclick="copyAppsScript()">📋 Copiar Script Automático Diario</button>
            <a class="btn" href="https://script.google.com/home/start" target="_blank" rel="noopener" style="text-decoration:none;">🚀 Abrir script.google.com</a>
          </div>
          <ol class="story-steps" style="font-size:0.83rem;">
            <li>Abre <strong>script.google.com</strong> con <code>${escapeHtml(state.userEmail)}</code> y crea un proyecto nuevo.</li>
            <li>Pega el código copiado, guarda y pulsa <strong>Ejecutar → <code>activarEnvioDiario</code></strong>.</li>
            <li>Listo: recibirás hoy el primer correo y cada mañana a las 08:00 AM el plan exacto hasta el 10 de febrero.</li>
          </ol>
        </section>
      </div>
    `;
  }

  EXTRA_VIEWS.email_strict = [renderEmailStrictView, "Correo, Calendario y Modo Estricto"];

  // ---------- Rediseño Completo del Dashboard (Estética Cyber-Academy Studio) ----------
  function renderReadinessRingSvg(pct) {
    const r = 46;
    const c = 2 * Math.PI * r;
    const offset = c - (c * Math.min(100, Math.max(0, pct))) / 100;
    const ringColor = pct >= 75 ? "#10b981" : pct >= 40 ? "#06b6d4" : "#f59e0b";
    return `
      <svg class="readiness-ring" viewBox="0 0 116 116">
        <circle cx="58" cy="58" r="${r}" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="10"/>
        <circle cx="58" cy="58" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10"
          stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
          stroke-linecap="round" transform="rotate(-90 58 58)"/>
        <text x="58" y="55" text-anchor="middle" class="ring-val">${pct}%</text>
        <text x="58" y="73" text-anchor="middle" class="ring-lbl">LISTO</text>
      </svg>`;
  }

  const _dashPrev = renderDashboard;
  renderDashboard = function () {
    const audit = computeStrictAudit();
    const stats = computeGlobalStats();
    const st = srsStats();
    const planDoneCount = Object.keys(state.planDone || {}).length;
    const totalPlanTasks = PACK.schedule.reduce((a, d) => a + d.tasks.length, 0);
    const planPct = totalPlanTasks ? Math.round((planDoneCount / totalPlanTasks) * 100) : 0;

    // Tarjeta Hero Studio Ejecutiva
    const studioHero = `
      <section class="studio-hero">
        <div class="studio-hero-left">
          <div class="studio-hero-pills">
            <span class="today-kicker">🛡️ CyberStudy Studio · Plan Exámenes Feb 2027</span>
            <span class="strict-pill">🔥 Modo Estricto: Meta ≥ 8/10</span>
            <span class="streak-pill">⚡ Racha: ${audit.streak} día(s)</span>
          </div>
          <h1>Tu Academia Personal de Ciberseguridad</h1>
          <p class="studio-hero-sub">${escapeHtml(audit.verdict)}</p>
          <div class="studio-hero-actions">
            <button class="btn btn-primary" onclick="selectTopic('${state.activeTopicKey || "redes_t1"}')">🎙️ Escuchar y Estudiar Ahora</button>
            <button class="btn btn-success" onclick="openSyncModal()">☁️ Sincronizar PC ↔ Celular</button>
            <button class="btn btn-soft-cyan" onclick="openEmailStrictView()">📧 Correo (${escapeHtml(state.userEmail)})</button>
            <button class="btn" onclick="openExamSimView('${audit.nextExam.subjectId}')">🎓 Simulacro 40/60</button>
          </div>
        </div>
        <div class="studio-hero-right">
          ${renderReadinessRingSvg(audit.globalReadiness)}
          <div class="hero-mini-stats">
            <div><span>Próximo examen</span><strong>${escapeHtml(audit.nextExam.shortName)} · ${audit.nextDays}d</strong></div>
            <div><span>Dominados (≥8/10)</span><strong style="color:var(--accent-emerald)">${audit.mastered} / 50 temas</strong></div>
            <div><span>Cronograma</span><strong style="color:var(--accent-cyan)">${planDoneCount}/${totalPlanTasks} (${planPct}%)</strong></div>
          </div>
        </div>
      </section>`;

    // Reemplazar subject cards por versiones ilustradas premium con nuestras 5 portadas 3D
    let baseHtml = _dashPrev();
    // Insertar studioHero al principio
    let html = studioHero + baseHtml;

    // Enriquecer cada subject-card con su portada 3D ilustrada y badge de dominio estricto
    for (const subj of window.STUDY_DATA.subjects) {
      const cover = SUBJECT_COVERS[subj.id];
      const ex = EXAM_BY_SUBJ[subj.id];
      const masteredSubj = subj.topics.filter((t) => getTopicMasteryStatus(t).level === "mastered").length;
      const targetMarker = `<div class="subject-card" style="border-top:3px solid ${SUBJECT_COLORS[subj.id] || "#3b82f6"}">`;
      const bannerHtml = `
        <div class="subject-card illustrated-card" style="--subj-color:${SUBJECT_COLORS[subj.id] || "#3b82f6"}">
          <div class="subject-cover" style="background-image: linear-gradient(180deg, rgba(6,9,19,0.12) 0%, rgba(17,26,46,0.96) 100%), url('${cover}');" onclick="selectTopic('${subj.id}_t1')">
            <div class="subject-cover-top">
              <span class="exam-date-pill" style="background:rgba(6,9,19,0.78); backdrop-filter:blur(6px);">
                ${SUBJECT_ICONS[subj.id]} ${ex ? `${ex.date.slice(8,10)}/${ex.date.slice(5,7)} · ${ex.time}` : ""}
              </span>
              <span class="exam-countdown-badge" style="background:rgba(6,9,19,0.78); backdrop-filter:blur(6px);">
                🏆 ${masteredSubj}/10 ≥8
              </span>
            </div>
          </div>`;
      html = html.replace(targetMarker, bannerHtml);
    }

    return html;
  };

  // Añadir acceso directo en el Sidebar al Centro Estricto + Correo dismardxy@gmail.com
  const _sidebarPrev3 = renderSidebar;
  renderSidebar = function () {
    _sidebarPrev3();
    const cronoBtn = Array.from(document.querySelectorAll("#nav-tree .nav-special-btn")).find((b) =>
      b.textContent.includes("Cronograma")
    );
    if (cronoBtn) {
      const audit = computeStrictAudit();
      const badge = audit.overdueTasks.length ? ` <span class="due-badge" style="background:var(--accent-rose);color:#fff;">${audit.overdueTasks.length}</span>` : "";
      cronoBtn.insertAdjacentHTML(
        "afterend",
        `<button class="nav-special-btn ${state.view === "email_strict" ? "active" : ""}" onclick="openEmailStrictView()">
          <span>📧</span> Correo y Modo Estricto${badge}
        </button>`
      );
    }
  };
})();
