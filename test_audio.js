// =====================================================================
//  test_audio.js — CyberStudy Audio-Profesor en Tests (v4.2)
//  • Explica en voz neuronal HD al instante POR QUÉ una respuesta
//    estaba mal (o por qué la correcta es la verdadera)
//  • Contraste visual claro "Tu elección vs. Respuesta correcta"
//  • Funciona en Modal Oficial, Extra, Resueltos, Test Global y SRS
//  • Pre-carga Blob en RAM para latencia 0 ms y corte limpio al avanzar
// =====================================================================

(function () {
  if (typeof window === "undefined" || !window.STUDY_DATA) return;

  // ---------- Preferencia persistente: 'always' | 'wrong' | 'off' ----------
  state.testAudioMode = "always";

  const _loadPrevQA = loadState;
  loadState = function () {
    _loadPrevQA();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.testAudioMode === "always" || s.testAudioMode === "wrong" || s.testAudioMode === "off") {
        state.testAudioMode = s.testAudioMode;
      }
    } catch (e) {}
  };

  const _payloadPrevQA = progressPayload;
  progressPayload = function () {
    return Object.assign(_payloadPrevQA(), {
      testAudioMode: state.testAudioMode
    });
  };

  // ---------- Pequeño timbre táctil Web Audio (agradable y sutil) ----------
  let _audioCtx = null;
  function playFeedbackChime(isCorrect) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!_audioCtx) _audioCtx = new Ctx();
      if (_audioCtx.state === "suspended") _audioCtx.resume();
      const now = _audioCtx.currentTime;
      const notes = isCorrect ? [523.25, 659.25] : [330, 261.63];
      notes.forEach((freq, i) => {
        const osc = _audioCtx.createOscillator();
        const gain = _audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.0001, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.16);
        osc.connect(gain);
        gain.connect(_audioCtx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.18);
      });
    } catch (e) {}
  }

  // ---------- Motor de Audio HD para Explicaciones (Sprite MP3 + Blob Cache) ----------
  const qaAudio = new Audio();
  qaAudio.preload = "auto";
  qaAudio.preservesPitch = true;

  const qaBlobCache = {};
  const qaBlobPending = {};

  function preloadQaFile(fileUrl) {
    if (!fileUrl) return Promise.resolve(null);
    if (qaBlobCache[fileUrl]) return Promise.resolve(qaBlobCache[fileUrl]);
    if (qaBlobPending[fileUrl]) return qaBlobPending[fileUrl];
    qaBlobPending[fileUrl] = fetch(fileUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.blob();
      })
      .then((blob) => {
        const u = URL.createObjectURL(blob);
        qaBlobCache[fileUrl] = u;
        delete qaBlobPending[fileUrl];
        return u;
      })
      .catch(() => {
        delete qaBlobPending[fileUrl];
        return null;
      });
    return qaBlobPending[fileUrl];
  }

  function preloadTopicQaAudio(topicKey) {
    preloadQaFile("assets/audio/qa_intro_ok.mp3");
    preloadQaFile("assets/audio/qa_intro_ko.mp3");
    const entry = window.QA_AUDIO_MANIFEST && window.QA_AUDIO_MANIFEST[topicKey];
    if (entry && entry.file) preloadQaFile(entry.file);
  }

  const qaPlayState = {
    playingKey: null, // `${topicKey}:${qNum}`
    stopAt: null,
    seq: 0,
    onDoneChain: null,
    rafWatch: null
  };

  function updateQaButtonsUI() {
    const active = qaPlayState.playingKey;
    document.querySelectorAll("[data-qa-btn]").forEach((btn) => {
      const k = btn.getAttribute("data-qa-btn");
      const isOn = !!active && k === active;
      btn.classList.toggle("qa-playing", isOn);
      btn.innerHTML = isOn ? "⏹ Detener explicación" : "🔊 Escuchar explicación";
    });
    const pill = document.getElementById("tm-qa-speaking-pill");
    if (pill) {
      pill.style.display = active ? "inline-flex" : "none";
    }
  }

  function finishCurrentQaClip() {
    cancelAnimationFrame(qaPlayState.rafWatch);
    qaPlayState.rafWatch = null;
    qaPlayState.stopAt = null;
    if (typeof qaPlayState.onDoneChain === "function") {
      const fn = qaPlayState.onDoneChain;
      qaPlayState.onDoneChain = null;
      fn();
    } else {
      qaPlayState.playingKey = null;
      updateQaButtonsUI();
    }
  }

  // Vigilante a 60fps (~16ms de precisión) para cortar exactamente antes de la siguiente pregunta sin fuga de sílabas
  function watchQaStop() {
    if (qaPlayState.stopAt === null || qaAudio.paused) {
      qaPlayState.rafWatch = null;
      return;
    }
    if (qaAudio.currentTime >= qaPlayState.stopAt - 0.04) {
      qaAudio.pause();
      finishCurrentQaClip();
      return;
    }
    qaPlayState.rafWatch = requestAnimationFrame(watchQaStop);
  }

  window.stopQaFeedbackAudio = function () {
    qaPlayState.seq++;
    qaPlayState.playingKey = null;
    qaPlayState.stopAt = null;
    qaPlayState.onDoneChain = null;
    cancelAnimationFrame(qaPlayState.rafWatch);
    qaPlayState.rafWatch = null;
    if (!qaAudio.paused) qaAudio.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    updateQaButtonsUI();
  };

  qaAudio.addEventListener("play", () => {
    if (qaPlayState.stopAt !== null) {
      cancelAnimationFrame(qaPlayState.rafWatch);
      qaPlayState.rafWatch = requestAnimationFrame(watchQaStop);
    }
  });

  qaAudio.addEventListener("timeupdate", () => {
    if (qaPlayState.stopAt !== null && qaAudio.currentTime >= qaPlayState.stopAt - 0.04) {
      qaAudio.pause();
      finishCurrentQaClip();
    }
  });

  qaAudio.addEventListener("ended", () => {
    finishCurrentQaClip();
  });

  function playBlobClip(fileUrl, startSec, endSec, seq, onDone) {
    const go = (srcUrl) => {
      if (seq !== qaPlayState.seq) return;
      qaPlayState.stopAt = endSec !== null ? endSec : null;
      qaPlayState.onDoneChain = onDone || null;
      const rate = Math.max(0.85, Math.min(1.5, Number(state.settings.ttsRate) || 1));

      if (qaAudio.src !== srcUrl) {
        qaAudio.src = srcUrl;
        const onMeta = () => {
          qaAudio.removeEventListener("loadedmetadata", onMeta);
          if (seq !== qaPlayState.seq) return;
          if (startSec > 0) {
            try {
              qaAudio.currentTime = startSec;
            } catch (e) {}
          }
          qaAudio.playbackRate = rate;
          qaAudio.play().catch(() => {
            if (seq === qaPlayState.seq) {
              qaPlayState.playingKey = null;
              updateQaButtonsUI();
            }
          });
        };
        qaAudio.addEventListener("loadedmetadata", onMeta);
        qaAudio.load();
      } else {
        try {
          qaAudio.currentTime = startSec || 0;
        } catch (e) {}
        qaAudio.playbackRate = rate;
        qaAudio.play().catch(() => {
          if (seq === qaPlayState.seq) {
            qaPlayState.playingKey = null;
            updateQaButtonsUI();
          }
        });
      }
    };

    if (qaBlobCache[fileUrl]) {
      go(qaBlobCache[fileUrl]);
    } else {
      preloadQaFile(fileUrl).then((u) => {
        if (seq !== qaPlayState.seq) return;
        go(u || fileUrl);
      });
    }
  }

  function cleanBrowserText(t) {
    return String(t || "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, "")
      .replace(/→|->/g, ", hacia ")
      .replace(/≥/g, " mayor o igual a ")
      .replace(/≤/g, " menor o igual a ")
      .replace(/\bArts?\.\s*/g, "artículo ")
      .replace(/\bCP\b/g, "Código Penal")
      .replace(/\//g, " o ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function speakQaBrowserFallback(topicKey, qNum, chosenLetter, isManual, seq) {
    const found = findTopic(topicKey);
    if (!found || !("speechSynthesis" in window)) return;
    const allQs = (found.topic.questions || []).concat(found.topic.extra_questions || []);
    const q = allQs.find((x) => String(x.num) === String(qNum));
    if (!q) return;

    const corrTxt = (q.options && q.options[q.correct]) || "";
    const chosenTxt = chosenLetter && q.options && q.options[chosenLetter] ? q.options[chosenLetter] : "";
    const expTxt = q.explanation || "";
    const ok = chosenLetter === q.correct;

    let script = "";
    if (!isManual && chosenLetter && !ok) {
      script = `Atención, la opción que elegiste no es correcta. Elegiste: ${chosenTxt}. La respuesta correcta es: ${corrTxt}. Explicación: ${expTxt}`;
    } else if (!isManual && chosenLetter && ok) {
      script = `¡Correcto! La respuesta es ${corrTxt}. ${expTxt}`;
    } else {
      script = `La respuesta correcta es: ${corrTxt}. Explicación: ${expTxt}`;
    }

    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(cleanBrowserText(script));
    u.lang = "es-ES";
    u.rate = Math.max(0.9, Math.min(1.4, Number(state.settings.ttsRate) || 1));
    const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const es = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("es"));
    if (es.length) {
      es.sort((a, b) => (/natural|neural|google/i.test(b.name) ? 1 : 0) - (/natural|neural|google/i.test(a.name) ? 1 : 0));
      u.voice = es[0];
    }
    u.onend = () => {
      if (seq === qaPlayState.seq) {
        qaPlayState.playingKey = null;
        updateQaButtonsUI();
      }
    };
    speechSynthesis.speak(u);
  }

  window.playQuestionExplanation = function (topicKey, qNum, chosenLetter = null, isManual = false) {
    const key = `${topicKey}:${qNum}`;
    // Si pulsa el botón mientras ya se reproduce esa misma explicación, detener
    if (isManual && qaPlayState.playingKey === key) {
      stopQaFeedbackAudio();
      return;
    }

    stopQaFeedbackAudio();
    if (typeof pauseStudioAudioIfPlaying === "function") pauseStudioAudioIfPlaying();
    const seq = ++qaPlayState.seq;
    qaPlayState.playingKey = key;
    updateQaButtonsUI();

    const found = findTopic(topicKey);
    const allQs = found ? (found.topic.questions || []).concat(found.topic.extra_questions || []) : [];
    const q = allQs.find((x) => String(x.num) === String(qNum));
    const isCorrect = !!(q && chosenLetter && chosenLetter === q.correct);
    const isWrong = !!(q && chosenLetter && chosenLetter !== q.correct);

    const entry = window.QA_AUDIO_MANIFEST && window.QA_AUDIO_MANIFEST[topicKey];
    const clip = entry && entry.clips && entry.clips[String(qNum)];

    if (entry && clip) {
      const [startSec, endSec] = clip;
      if (!isManual && isWrong) {
        playBlobClip("assets/audio/qa_intro_ko.mp3", 0, null, seq, () => {
          playBlobClip(entry.file, startSec, endSec, seq, null);
        });
      } else if (!isManual && isCorrect) {
        playBlobClip("assets/audio/qa_intro_ok.mp3", 0, null, seq, () => {
          playBlobClip(entry.file, startSec, endSec, seq, null);
        });
      } else {
        playBlobClip(entry.file, startSec, endSec, seq, null);
      }
    } else {
      // Preguntas extra sin clip pregrabado -> motor navegador limpio
      speakQaBrowserFallback(topicKey, qNum, chosenLetter, isManual, seq);
    }
  };

  function triggerAutoFeedback(topicKey, qNum, chosenLetter) {
    const found = findTopic(topicKey);
    if (!found) return;
    const allQs = (found.topic.questions || []).concat(found.topic.extra_questions || []);
    const q = allQs.find((x) => String(x.num) === String(qNum));
    if (!q) return;

    const isCorrect = chosenLetter === q.correct;
    const mode = state.testAudioMode || "always";
    if (mode === "off") return;

    playFeedbackChime(isCorrect);
    if (mode === "wrong" && isCorrect) return;

    // Retardo mínimo (180ms) para que el timbre suene limpio antes de la voz del profesor
    setTimeout(() => {
      playQuestionExplanation(topicKey, qNum, chosenLetter, false);
    }, 180);
  }

  window.setTestAudioMode = function (mode) {
    state.testAudioMode = mode === "off" ? "off" : mode === "wrong" ? "wrong" : "always";
    if (state.testAudioMode === "off") stopQaFeedbackAudio();
    saveState();
    injectTestAudioToolbar();
  };

  // ---------- Enriquecer Tarjetas de Pregunta con Contraste Visual + Botón Audio ----------
  function parseQid(qid) {
    if (!qid) return null;
    const clean = String(qid).replace(/^msolved:/, "");
    const idx = clean.indexOf(":");
    if (idx < 0) return null;
    return { topicKey: clean.slice(0, idx), qNum: clean.slice(idx + 1) };
  }

  const _origQuestionCard = questionCard;
  questionCard = function (o) {
    const html = _origQuestionCard(o);
    const parsed = parseQid(o.qid);
    if (!parsed) return html;

    const { topicKey, qNum } = parsed;
    const q = o.q;
    const order = getOrder(o.qid, q);
    const isStudy = !!o.studyMode;
    const reveal = !!(o.reveal && o.chosen);
    if (!isStudy && !reveal) return html;

    const ok = o.chosen === q.correct;
    const corrLabel = LETTERS[order.indexOf(q.correct)] || q.correct;
    const chosenLabel = o.chosen ? LETTERS[order.indexOf(o.chosen)] || o.chosen : "";
    const chosenText = o.chosen && q.options[o.chosen] ? q.options[o.chosen] : "";
    const corrText = q.options[q.correct] || "";
    const hasHd = !!(window.QA_AUDIO_MANIFEST && window.QA_AUDIO_MANIFEST[topicKey] && window.QA_AUDIO_MANIFEST[topicKey].clips[String(qNum)]);
    const btnKey = `${topicKey}:${qNum}`;
    const isSpeaking = qaPlayState.playingKey === btnKey;

    const audioBtn = `
      <button class="qa-audio-btn ${isSpeaking ? "qa-playing" : ""}" data-qa-btn="${escapeHtml(btnKey)}"
        onclick="playQuestionExplanation('${topicKey}','${qNum}','${o.chosen || ""}', true)">
        ${isSpeaking ? "⏹ Detener explicación" : hasHd ? "🔊 Escuchar explicación HD" : "🔊 Escuchar explicación"}
      </button>`;

    let richFeedback = "";
    if (isStudy) {
      richFeedback = `
        <div class="q-feedback ok qa-rich">
          <div class="qa-fb-top">
            <strong>✅ Respuesta correcta: ${corrLabel}) ${escapeHtml(corrText)}</strong>
            ${audioBtn}
          </div>
          <p class="qa-fb-exp"><strong>💡 Explicación oficial:</strong> ${escapeHtml(q.explanation || "")}</p>
        </div>`;
    } else if (ok) {
      richFeedback = `
        <div class="q-feedback ok qa-rich">
          <div class="qa-fb-top">
            <strong>✅ ¡Correcto! (${corrLabel})</strong>
            ${audioBtn}
          </div>
          <p class="qa-fb-exp"><strong>💡 Por qué es correcta:</strong> ${escapeHtml(q.explanation || "")}</p>
        </div>`;
    } else {
      richFeedback = `
        <div class="q-feedback ko qa-rich">
          <div class="qa-fb-top">
            <strong>❌ Incorrecto · Elegiste ${chosenLabel}, la correcta es ${corrLabel}</strong>
            ${audioBtn}
          </div>
          <div class="qa-why-wrong">
            <span><strong>Por qué fallaste:</strong> Marcaste <em>«${escapeHtml(chosenText)}»</em>, pero esa opción no responde correctamente a lo que exige el criterio oficial.</span>
          </div>
          <div class="qa-why-right">
            <span><strong>✅ Respuesta verdadera (${corrLabel}):</strong> ${escapeHtml(corrText)}</span>
          </div>
          <p class="qa-fb-exp"><strong>🎓 Explicación del profesor:</strong> ${escapeHtml(q.explanation || "")}</p>
        </div>`;
    }

    // Reemplazar el bloque .q-feedback original generado por features.js
    return html.replace(/<div class="q-feedback[\s\S]*?<\/div>\s*(?=<\/div>\s*$)/, richFeedback + "\n");
  };

  // ---------- Inyectar barra de Audio-Profesor en el Modal de Tests ----------
  function injectTestAudioToolbar() {
    const controls = document.querySelector("#test-modal-shell .tm-controls");
    if (!controls) return;
    let wrap = document.getElementById("tm-qa-audio-bar");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "tm-qa-audio-bar";
      wrap.className = "tm-qa-audio-bar";
      controls.appendChild(wrap);
    }
    const m = state.testAudioMode || "always";
    wrap.innerHTML = `
      <div class="mode-switch" title="Audio-Profesor automático al responder cada pregunta">
        <button class="${m === "always" ? "active" : ""}" onclick="setTestAudioMode('always')">🔊 Audio: Siempre</button>
        <button class="${m === "wrong" ? "active" : ""}" onclick="setTestAudioMode('wrong')">❌ Solo fallos</button>
        <button class="${m === "off" ? "active" : ""}" onclick="setTestAudioMode('off')">🔇 Silencio</button>
      </div>
      <button id="tm-qa-speaking-pill" class="qa-speaking-pill" style="display:${qaPlayState.playingKey ? "inline-flex" : "none"}" onclick="stopQaFeedbackAudio()">
        🎙️ Explicando... ⏹
      </button>`;
  }

  // ---------- Hooks sobre el Modal de Tests y Repaso SRS ----------
  const _origOpenTopicTestModal = window.openTopicTestModal;
  if (typeof _origOpenTopicTestModal === "function") {
    window.openTopicTestModal = function (topicKey, mode, extraOnly) {
      preloadTopicQaAudio(topicKey || state.activeTopicKey);
      _origOpenTopicTestModal(topicKey, mode, extraOnly);
      injectTestAudioToolbar();
    };
  }

  const _origOpenSolvedBankModal = window.openSolvedBankModal;
  if (typeof _origOpenSolvedBankModal === "function") {
    window.openSolvedBankModal = function (subjId, topicNum) {
      const tk = `${subjId || "redes"}_t${topicNum || 1}`;
      preloadTopicQaAudio(tk);
      _origOpenSolvedBankModal(subjId, topicNum);
      injectTestAudioToolbar();
    };
  }

  const _origOpenGlobalTestModal = window.openGlobalTestModal;
  if (typeof _origOpenGlobalTestModal === "function") {
    window.openGlobalTestModal = function (subjId) {
      preloadQaFile("assets/audio/qa_intro_ok.mp3");
      preloadQaFile("assets/audio/qa_intro_ko.mp3");
      _origOpenGlobalTestModal(subjId);
      injectTestAudioToolbar();
    };
  }

  const _origTmAnswerTopic = window.tmAnswerTopic;
  if (typeof _origTmAnswerTopic === "function") {
    window.tmAnswerTopic = function (topicKey, qNum, letter) {
      _origTmAnswerTopic(topicKey, qNum, letter);
      injectTestAudioToolbar();
      if (state.testMode !== "exam" || state.examSubmitted[topicKey]) {
        triggerAutoFeedback(topicKey, qNum, letter);
      }
    };
  }

  const _origTmAnswerGlobal = window.tmAnswerGlobal;
  if (typeof _origTmAnswerGlobal === "function") {
    window.tmAnswerGlobal = function (i, letter) {
      const qid = state.simulacro && state.simulacro.qids && state.simulacro.qids[i];
      const timed = !!(state.simulacro && state.simulacro.endAt);
      _origTmAnswerGlobal(i, letter);
      injectTestAudioToolbar();
      if (qid && (!timed || state.simulacro.submitted)) {
        const parsed = parseQid(qid);
        if (parsed) triggerAutoFeedback(parsed.topicKey, parsed.qNum, letter);
      }
    };
  }

  if (typeof answerReview === "function") {
    const _origAnswerReview = answerReview;
    answerReview = function (letter) {
      const r = state.review;
      const qid = r && r.queue && r.queue[r.pos];
      _origAnswerReview(letter);
      if (qid) {
        const parsed = parseQid(qid);
        if (parsed) triggerAutoFeedback(parsed.topicKey, parsed.qNum, letter);
      }
    };
  }

  const _origTmSetPos = window.tmSetPos;
  if (typeof _origTmSetPos === "function") {
    window.tmSetPos = function (idx) {
      stopQaFeedbackAudio();
      _origTmSetPos(idx);
      injectTestAudioToolbar();
    };
  }

  const _origTmSwitchKind = window.tmSwitchKind;
  if (typeof _origTmSwitchKind === "function") {
    window.tmSwitchKind = function (kind) {
      stopQaFeedbackAudio();
      _origTmSwitchKind(kind);
      injectTestAudioToolbar();
    };
  }

  const _origTmSetLayout = window.tmSetLayout;
  if (typeof _origTmSetLayout === "function") {
    window.tmSetLayout = function (layout) {
      _origTmSetLayout(layout);
      injectTestAudioToolbar();
    };
  }

  const _origTmSetTopicMode = window.tmSetTopicMode;
  if (typeof _origTmSetTopicMode === "function") {
    window.tmSetTopicMode = function (mode) {
      stopQaFeedbackAudio();
      _origTmSetTopicMode(mode);
      injectTestAudioToolbar();
    };
  }

  const _origCloseTestModal = window.closeTestModal;
  if (typeof _origCloseTestModal === "function") {
    window.closeTestModal = function () {
      stopQaFeedbackAudio();
      _origCloseTestModal();
    };
  }

  const _origRenderHookQA = window.renderTestModalHook;
  if (typeof _origRenderHookQA === "function") {
    window.renderTestModalHook = function () {
      _origRenderHookQA();
      injectTestAudioToolbar();
    };
  }

  const _origShuffleChangedQA = window.onShuffleChanged;
  if (typeof _origShuffleChangedQA === "function") {
    window.onShuffleChanged = function () {
      stopQaFeedbackAudio();
      _origShuffleChangedQA();
      injectTestAudioToolbar();
    };
  }

  const _origPosResetQA = window.testModalPosReset;
  if (typeof _origPosResetQA === "function") {
    window.testModalPosReset = function () {
      stopQaFeedbackAudio();
      _origPosResetQA();
      injectTestAudioToolbar();
    };
  }
})();
