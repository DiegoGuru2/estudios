// =====================================================================
//  audio_studio.js — CyberStudy Audio Studio HD v4.1
//  • Reproductor Podcast HD con 50 Clases Neuronales (es-CO-GonzaloNeural)
//  • Sincronización milimétrica con bloques (60s, Diagrama, Ejemplo, Claves)
//  • Media Session API (control desde pantalla bloqueada en móvil y PC)
//  • Motor Navegador Mejorado (normalizador español + pausa por frases)
//    para párrafos de teoría completa o modo sin conexión
// =====================================================================

(function () {
  if (typeof window === "undefined" || !window.STUDY_DATA) return;

  // ---------- Estado de motor de audio (100% retrocompatible) ----------
  state.audioEngine = "studio"; // 'studio' (MP3 neuronal HD) | 'browser' (Web Speech mejorado)
  state.audioAutoFollow = true; // Cambiar de pestaña automáticamente al seguir al profesor

  const _loadPrevAudio = loadState;
  loadState = function () {
    _loadPrevAudio();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.audioEngine === "studio" || s.audioEngine === "browser") {
        state.audioEngine = s.audioEngine;
      }
      if (typeof s.audioAutoFollow === "boolean") {
        state.audioAutoFollow = s.audioAutoFollow;
      }
    } catch (e) {}
  };

  const _payloadPrevAudio = progressPayload;
  progressPayload = function () {
    return Object.assign(_payloadPrevAudio(), {
      audioEngine: state.audioEngine,
      audioAutoFollow: state.audioAutoFollow
    });
  };

  // ---------- Normalizador de pronunciación española para voz del navegador ----------
  const JS_ACRONYMS = [
    [/\bTCP\/IP\b/g, "TCP IP"],
    [/\bIDS\/IPS\b/g, "IDS e IPS"],
    [/\bWAF\/RASP\b/g, "WAF y RASP"],
    [/\bSAST\/DAST\/IAST\/HAST\b/g, "SAST, DAST, IAST y HAST"],
    [/\bISO\/IEC\b/g, "ISO"],
    [/\bUNE-ISO(?:\/IEC)?\b/g, "UNE ISO"],
    [/\bRGPD\/LOPDGDD\b/g, "RGPD y LOPDGDD"],
    [/\bLSSI-CE\b/g, "LSSI CE"],
    [/\bCCN-STIC\b/g, "CCN STIC"],
    [/\bX\.800\b/g, "equis punto ochocientos"],
    [/\bX\.509\b/g, "equis punto quinientos nueve"],
    [/\b24h\/72h\b/g, "24 horas y 72 horas"],
    [/\b72h\b/g, "72 horas"],
    [/\b24h\b/g, "24 horas"],
    [/\b40\/60\b/g, "40 y 60 por ciento"],
    [/\b8\/10\b/g, "8 sobre 10"],
    [/\b5\/10\b/g, "5 sobre 10"],
    [/\bArts?\.\s*/g, "artículo "],
    [/\bRD-ley\b/g, "Real Decreto Ley"],
    [/\bCP\b/g, "Código Penal"],
    [/\bCE\b/g, "Constitución Española"],
    [/\bLECrim\b/g, "Ley de Enjuiciamiento Criminal"],
    [/\bCWE-(\d+)\b/g, "C W E $1"],
    [/\bRFC\s*(\d+)\b/g, "R F C $1"],
    [/\bMITM\b/g, "ataque de intermediario"],
    [/\bDDoS\b/g, "denegación de servicio distribuida"],
    [/\bDoS\b/g, "denegación de servicio"],
    [/\bIPsec\b/g, "I P sec"],
    [/\bSSDLC\b/g, "ciclo de desarrollo seguro"],
    [/\bDFIR\b/g, "forense digital y respuesta ante incidentes"],
    [/\bSGSI\b/g, "sistema de gestión de seguridad de la información"],
    [/\bvs\.?\b/gi, "frente a"]
  ];

  function normalizeSpeechTextJS(text) {
    if (!text) return "";
    let s = String(text)
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]+/gu, "")
      .replace(/↔/g, " y ")
      .replace(/→|->/g, ", hacia ")
      .replace(/←/g, ", desde ")
      .replace(/≥/g, " mayor o igual a ")
      .replace(/≤/g, " menor o igual a ")
      .replace(/≠/g, " diferente de ")
      .replace(/×/g, " por ")
      .replace(/=/g, " igual a ")
      .replace(/[·•|—]/g, ", ")
      .replace(/–/g, " a ")
      .replace(/[«»`*]/g, "")
      .replace(/(\d{4,5}):(20\d{2})/g, "$1 de $2")
      .replace(/\b(\d{1,3})\/(19\d{2}|20\d{2})\b/g, "$1 de $2");
    for (const [re, rep] of JS_ACRONYMS) s = s.replace(re, rep);
    s = s.replace(/[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+(?:\/[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+)+/g, (m) => {
      const parts = m.split("/").filter(Boolean);
      return parts.length === 2 ? `${parts[0]} o ${parts[1]}` : parts.slice(0, -1).join(", ") + " y " + parts[parts.length - 1];
    });
    s = s.replace(/\//g, " o ").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
    return s;
  }

  // ---------- Motor Compartido de Sincronía Ponderada por Sílabas y Pausas ----------
  function spokenWeight(text) {
    const norm = normalizeSpeechTextJS(text);
    if (!norm) return 1;
    // Peso base = caracteres hablados normalizados + pausas naturales de puntuación
    const punctStops = (norm.match(/[.!?]/g) || []).length * 14;
    const punctMed = (norm.match(/[:;]/g) || []).length * 10;
    const punctSoft = (norm.match(/,/g) || []).length * 6;
    return Math.max(4, norm.length + punctStops + punctMed + punctSoft);
  }

  function splitSmartPhrases(text, maxLen = 88) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const sents = clean.split(/(?<=[.!?;:])\s+/).filter(Boolean);
    const out = [];
    for (const s of sents) {
      if (s.length <= maxLen) {
        out.push(s);
      } else {
        // Preferir corte en comas si divide bien; si no, por palabras
        const clauses = s.split(/(?<=,)\s+/).filter(Boolean);
        let cur = "";
        for (const cl of clauses) {
          if ((cur + " " + cl).trim().length <= maxLen) {
            cur = (cur + " " + cl).trim();
          } else {
            if (cur) out.push(cur);
            if (cl.length <= maxLen) {
              cur = cl;
            } else {
              const words = cl.split(" ");
              let sub = "";
              for (const w of words) {
                if ((sub + " " + w).trim().length > maxLen && sub) {
                  out.push(sub.trim());
                  sub = w;
                } else {
                  sub = (sub + " " + w).trim();
                }
              }
              cur = sub;
            }
          }
        }
        if (cur) out.push(cur);
      }
    }
    return out;
  }

  function buildWeightedWindows(items, segStart, segEnd) {
    if (!items || !items.length) return [];
    const dur = Math.max(0.25, (Number(segEnd) || 0) - (Number(segStart) || 0));
    const weights = items.map((it) => spokenWeight(typeof it === "string" ? it : it.text));
    const sumW = weights.reduce((a, b) => a + b, 0) || 1;
    let acc = Number(segStart) || 0;
    return items.map((it, idx) => {
      const share = (weights[idx] / sumW) * dur;
      const t0 = acc;
      const t1 = idx === items.length - 1 ? Number(segEnd) : acc + share;
      acc = t1;
      return typeof it === "string" ? { text: it, t0, t1, idx } : Object.assign({}, it, { t0, t1, idx });
    });
  }

  function buildExactSpokenText(topic, segId) {
    if (!topic) return "";
    const pack = window.STUDY_PACK || {};
    const q60 = topic.quick_60s || (pack.quick60s && pack.quick60s[topic.key]) || {};
    const vis = (window.VISUAL_PACK && window.VISUAL_PACK[topic.key]) || {};
    const kps = topic.key_points || [];
    if (segId === "title") return `Clase guiada de ${topic.title}.`;
    if (segId === "q60_simple") return `En palabras simples: ${q60.simple || ""}`;
    if (segId === "q60_analogy") return `Piensa en esta analogía para no olvidarlo: ${q60.analogy || ""}`;
    if (segId === "q60_trap") return `Atención, trampa típica de examen: ${q60.trap || ""}`;
    if (segId === "q60_mnemonic") return `Regla rápida para memorizar: ${q60.mnemonic || ""}`;
    if (segId === "diagram") {
      return `Explicación del esquema visual, ${(vis.diagram && vis.diagram.title) || ""}. ${(vis.diagram && vis.diagram.narration) || ""}`;
    }
    if (segId === "story" && vis.story) {
      return `Ejemplo de la vida real: ${vis.story.title}. ${vis.story.situation} ${(vis.story.steps || []).join(" ")} Clave de examen: ${vis.story.examKey}`;
    }
    if (segId && segId.startsWith("kp_")) {
      const i = parseInt(segId.slice(3), 10) || 0;
      const kp = kps[i];
      if (kp) return `Punto clave número ${i + 1}: ${kp.title}. ${kp.desc}`;
    }
    return "";
  }

  function getStoryParts(topic) {
    const vis = (window.VISUAL_PACK && window.VISUAL_PACK[topic.key]) || {};
    const st = vis.story;
    if (!st) return [];
    const parts = [{ kind: "sit", stepIdx: -1, text: `Ejemplo de la vida real: ${st.title}. ${st.situation}` }];
    (st.steps || []).forEach((step, idx) => {
      parts.push({ kind: "step", stepIdx: idx, text: step });
    });
    if (st.examKey) {
      parts.push({ kind: "exam", stepIdx: (st.steps || []).length, text: `Clave de examen: ${st.examKey}` });
    }
    return parts;
  }

  const _syncWindowCache = {};
  function getSegPhraseWindows(topic, seg) {
    const ck = `${topic.key}:${seg.seg}:${seg.start}:${seg.end}`;
    if (!_syncWindowCache[ck]) {
      const exact = buildExactSpokenText(topic, seg.seg);
      const phrases = splitSmartPhrases(exact, 92);
      _syncWindowCache[ck] = buildWeightedWindows(phrases, seg.start, seg.end);
    }
    return _syncWindowCache[ck];
  }

  function getStoryPartWindows(topic, seg) {
    const ck = `story:${topic.key}:${seg.start}:${seg.end}`;
    if (!_syncWindowCache[ck]) {
      _syncWindowCache[ck] = buildWeightedWindows(getStoryParts(topic), seg.start, seg.end);
    }
    return _syncWindowCache[ck];
  }

  function pickAtTime(windows, curTime) {
    if (!windows || !windows.length) return null;
    for (let i = windows.length - 1; i >= 0; i--) {
      if (curTime >= windows[i].t0 - 0.05) return windows[i];
    }
    return windows[0];
  }

  window.CYBER_SYNC_UTILS = {
    spokenWeight,
    splitSmartPhrases,
    buildWeightedWindows,
    buildExactSpokenText,
    getStoryParts,
    getSegPhraseWindows,
    getStoryPartWindows,
    pickAtTime
  };

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function getStudioEntry(topicKey) {
    return window.AUDIO_STUDIO_MANIFEST && window.AUDIO_STUDIO_MANIFEST[topicKey]
      ? window.AUDIO_STUDIO_MANIFEST[topicKey]
      : null;
  }

  function canUseStudio(topicKey) {
    return state.audioEngine !== "browser" && !!getStudioEntry(topicKey);
  }

  // ---------- Instancia Persistente de Audio HD (con caché Blob para salto instantáneo) ----------
  const studioAudio = new Audio();
  studioAudio.preload = "auto";
  studioAudio.preservesPitch = true;
  if ("webkitPreservesPitch" in studioAudio) studioAudio.webkitPreservesPitch = true;

  const blobUrlCache = {};
  const blobPending = {};

  function preloadTopicBlob(topicKey) {
    const entry = getStudioEntry(topicKey);
    if (!entry || blobUrlCache[topicKey] || blobPending[topicKey]) return Promise.resolve(blobUrlCache[topicKey] || null);
    blobPending[topicKey] = fetch(entry.file)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        blobUrlCache[topicKey] = url;
        delete blobPending[topicKey];
        return url;
      })
      .catch(() => {
        delete blobPending[topicKey];
        return null;
      });
    return blobPending[topicKey];
  }

  const studioState = {
    topicKey: null,
    activeSegId: null,
    activeSegIdx: 0,
    lastSaveTick: 0,
    pendingSeek: null,
    loadSeq: 0,
    errorFallback: false
  };

  const SUBJECT_COVERS_AUDIO = {
    redes: "assets/subjects/redes.jpg",
    forense: "assets/subjects/forense.jpg",
    sistemas: "assets/subjects/sistemas.jpg",
    gobierno: "assets/subjects/gobierno.jpg",
    ciberdelitos: "assets/subjects/ciberdelitos.jpg"
  };

  function updateMediaSession(topicKey) {
    if (!("mediaSession" in navigator)) return;
    const found = findTopic(topicKey);
    if (!found) return;
    const cover = SUBJECT_COVERS_AUDIO[found.subj.id] || "assets/icon-512.png";
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: found.topic.title,
        artist: "Profesor CyberStudy · Audio HD",
        album: found.subj.name,
        artwork: [{ src: cover, sizes: "512x512", type: "image/jpeg" }]
      });
      navigator.mediaSession.setActionHandler("play", () => ttsPlayPause(topicKey));
      navigator.mediaSession.setActionHandler("pause", () => ttsPlayPause(topicKey));
      navigator.mediaSession.setActionHandler("seekbackward", () => studioSkipSeconds(topicKey, -10));
      navigator.mediaSession.setActionHandler("seekforward", () => studioSkipSeconds(topicKey, 10));
      navigator.mediaSession.setActionHandler("previoustrack", () => ttsStep(topicKey, -1));
      navigator.mediaSession.setActionHandler("nexttrack", () => ttsStep(topicKey, 1));
    } catch (e) {}
  }

  function findSegAtTime(entry, timeSec) {
    if (!entry || !entry.segs || !entry.segs.length) return { idx: 0, seg: null };
    const t = Math.max(0, Number(timeSec) || 0);
    for (let i = entry.segs.length - 1; i >= 0; i--) {
      if (t >= entry.segs[i].start - 0.08) {
        return { idx: i, seg: entry.segs[i] };
      }
    }
    return { idx: 0, seg: entry.segs[0] };
  }

  function getSegmentMeta(topicKey, segId) {
    const found = findTopic(topicKey);
    if (!found) return null;
    const segs = buildTtsSegments(found.topic);
    return segs.find((s) => s.seg === segId) || null;
  }

  function highlightActiveStudioBlock(topicKey, segId, scrollIntoView = false, segPct = 0) {
    document.querySelectorAll(".tts-active-seg").forEach((el) => {
      if (el.getAttribute("data-tts-seg") !== segId) {
        el.classList.remove("tts-active-seg");
        const bar = el.querySelector(":scope > .tts-card-progress");
        if (bar) bar.remove();
      }
    });
    if (!segId) return;
    const blockEl = document.querySelector(`[data-tts-seg="${segId}"]`);
    if (blockEl) {
      const det = blockEl.closest("details");
      if (det && !det.open) det.open = true;
      blockEl.classList.add("tts-active-seg");
      if (segId !== "title") {
        let bar = blockEl.querySelector(":scope > .tts-card-progress");
        if (!bar) {
          bar = document.createElement("div");
          bar.className = "tts-card-progress";
          bar.innerHTML = `<div class="tts-card-progress-fill"></div>`;
          blockEl.appendChild(bar);
        }
        const fill = bar.firstElementChild;
        if (fill) fill.style.width = `${Math.max(0, Math.min(100, segPct)).toFixed(1)}%`;
      }
      if (scrollIntoView) {
        blockEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  function highlightStoryStepOnPage(topic, seg, curTime) {
    const storyCard = document.querySelector('.story-card[data-tts-seg="story"]');
    if (!storyCard) return;
    const partWin = pickAtTime(getStoryPartWindows(topic, seg), curTime);
    const sitEl = storyCard.querySelector(".story-sit");
    const stepEls = storyCard.querySelectorAll(".story-steps li");
    const keyEl = storyCard.querySelector(".example-takeaway");
    if (sitEl) sitEl.classList.toggle("tts-sub-active", !!(partWin && partWin.kind === "sit"));
    stepEls.forEach((li, i) => {
      li.classList.toggle("tts-sub-active", !!(partWin && partWin.kind === "step" && partWin.stepIdx === i));
    });
    if (keyEl) keyEl.classList.toggle("tts-sub-active", !!(partWin && partWin.kind === "exam"));
  }

  window.toggleAudioAutoFollow = function () {
    state.audioAutoFollow = !state.audioAutoFollow;
    saveState();
    const btn = document.getElementById("studio-autofollow-btn");
    if (btn) {
      btn.classList.toggle("active", !!state.audioAutoFollow);
      btn.textContent = state.audioAutoFollow ? "🔄 Auto-seguir: ON" : "🔄 Auto-seguir: OFF";
    }
  };

  function syncStudioUI(topicKey) {
    if (state.view !== "topic" || state.activeTopicKey !== topicKey) return;
    const entry = getStudioEntry(topicKey);
    const found = findTopic(topicKey);
    if (!entry || !found) return;

    const isLoaded = studioState.topicKey === topicKey;
    const isPlaying = isLoaded && !studioAudio.paused && !studioAudio.ended;
    const saved = state.audioPos[topicKey] || {};
    const curTime = isLoaded && !isNaN(studioAudio.currentTime) ? studioAudio.currentTime : Number(saved.time) || 0;
    const dur = isLoaded && isFinite(studioAudio.duration) && studioAudio.duration > 0 ? studioAudio.duration : entry.duration || 1;
    const pct = Math.max(0, Math.min(100, (curTime / Math.max(1, dur)) * 100));

    const { idx, seg } = findSegAtTime(entry, curTime);
    const segMeta = seg ? getSegmentMeta(topicKey, seg.seg) : null;

    const btn = document.getElementById("tts-btn");
    if (btn) {
      btn.textContent = isPlaying
        ? "⏸ Pausar Profesor HD"
        : curTime > 1.5
        ? `▶ Continuar (${formatSec(curTime)})`
        : "🎙️ Escuchar Clase HD";
    }

    const pulse = document.querySelector(".narrator-pulse");
    if (pulse) pulse.classList.toggle("on", isPlaying);

    const eq = document.getElementById("studio-eq-wave");
    if (eq) eq.classList.toggle("playing", isPlaying);

    const timeEl = document.getElementById("studio-time-readout");
    if (timeEl) timeEl.textContent = `${formatSec(curTime)} / ${formatSec(dur)}`;

    const fill = document.getElementById("tts-progress-fill");
    if (fill) fill.style.width = `${pct.toFixed(2)}%`;

    const badge = document.getElementById("tts-seg-badge");
    if (badge && seg) {
      badge.textContent = `📍 ${idx + 1}/${entry.segs.length}: ${segMeta ? segMeta.label : seg.seg}`;
    }

    if (seg && (studioState.activeSegId !== seg.seg || isPlaying)) {
      const segChanged = studioState.activeSegId !== seg.seg;
      studioState.activeSegId = seg.seg;
      studioState.activeSegIdx = idx;

      // Auto-cambiar de pestaña (Esencial <-> Ejemplos) al seguir al profesor en vivo!
      if (isPlaying && segChanged && state.audioAutoFollow) {
        if (seg.seg === "story" && state.topicStudioTab !== "ejemplos") {
          state.topicStudioTab = "ejemplos";
          renderMain();
          setTimeout(() => {
            highlightActiveStudioBlock(topicKey, seg.seg, true, 0);
            highlightStoryStepOnPage(found.topic, seg, curTime);
          }, 25);
        } else if (seg.seg !== "story" && seg.seg !== "title" && state.topicStudioTab !== "esencial") {
          state.topicStudioTab = "esencial";
          renderMain();
          setTimeout(() => highlightActiveStudioBlock(topicKey, seg.seg, true, 0), 25);
        }
      }

      const segPct = Math.max(0, Math.min(100, ((curTime - seg.start) / Math.max(0.25, seg.end - seg.start)) * 100));
      if (isPlaying) {
        highlightActiveStudioBlock(topicKey, seg.seg, segChanged, segPct);
        if (seg.seg === "story") {
          highlightStoryStepOnPage(found.topic, seg, curTime);
        }
      }

      const cap = document.getElementById("tts-live-caption");
      if (cap && segMeta && (isPlaying || curTime > 0.5)) {
        const windows = getSegPhraseWindows(found.topic, seg);
        const curWin = pickAtTime(windows, curTime);
        const spokenPhrase = curWin ? curWin.text : segMeta.body || "";
        const isStoryTabNeeded = seg.seg === "story" && state.topicStudioTab !== "ejemplos";
        const isEsencialTabNeeded = seg.seg !== "story" && seg.seg !== "title" && state.topicStudioTab !== "esencial";
        const jumpHint = isStoryTabNeeded
          ? ` <button class="studio-inline-jump" onclick="setTopicStudioTab('ejemplos')">Ver ejemplo →</button>`
          : isEsencialTabNeeded
          ? ` <button class="studio-inline-jump" onclick="setTopicStudioTab('esencial')">Ver bloque →</button>`
          : "";
        const phraseCounter = curWin && windows.length > 1 ? ` <span class="studio-cap-counter">(${curWin.idx + 1}/${windows.length})</span>` : "";
        cap.innerHTML = `<span class="studio-cap-tag">${escapeHtml(segMeta.label)}</span> <span class="studio-cap-live">${escapeHtml(spokenPhrase)}</span>${phraseCounter}${jumpHint}`;
      }
    }
  }

  function applyStudioSrcAndPlay(topicKey, entry, srcUrl, targetSec, rate) {
    const needLoad = studioState.topicKey !== topicKey || studioAudio.src !== srcUrl;
    if (needLoad) {
      studioState.topicKey = topicKey;
      studioState.activeSegId = null;
      studioState.pendingSeek = targetSec;
      studioAudio.src = srcUrl;
      studioAudio.load();
    } else if (targetSec !== null) {
      if (studioAudio.readyState >= 1) {
        try {
          studioAudio.currentTime = Math.min(targetSec, Math.max(0, (studioAudio.duration || entry.duration || 999) - 0.2));
        } catch (e) {}
        studioState.pendingSeek = null;
      } else {
        studioState.pendingSeek = targetSec;
      }
    }

    studioAudio.playbackRate = rate;
    studioAudio.preservesPitch = true;

    const playPromise = studioAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((err) => {
        if (err && (err.name === "NotAllowedError" || err.name === "AbortError")) return;
        studioState.errorFallback = true;
        fallbackToBrowserTts(topicKey);
      });
    }

    updateMediaSession(topicKey);
    syncStudioUI(topicKey);
  }

  function loadAndPlayStudio(topicKey, seekSec = null) {
    const entry = getStudioEntry(topicKey);
    if (!entry) return false;

    // Detener voz del navegador si estaba activa
    clearInterval(ttsState.fallbackTimer);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    ttsState.status = "idle";
    studioState.errorFallback = false;

    const rate = Math.max(0.75, Math.min(2.0, Number(state.settings.ttsRate) || 1));
    const saved = state.audioPos[topicKey] || {};
    const targetSec = seekSec !== null ? Math.max(0, seekSec) : Number(saved.time) || 0;
    const seq = ++studioState.loadSeq;

    // Camino rápido síncrono: Blob ya precargado en RAM -> 0 ms de latencia y salto exacto en cualquier servidor!
    if (blobUrlCache[topicKey]) {
      applyStudioSrcAndPlay(topicKey, entry, blobUrlCache[topicKey], targetSec, rate);
      return true;
    }

    // Primera carga del tema: descargar Blob (~1.5 MB) para garantizar salto exacto sin depender de HTTP 206
    const btn = document.getElementById("tts-btn");
    if (btn) btn.textContent = "⏳ Cargando Audio HD...";
    preloadTopicBlob(topicKey).then((blobUrl) => {
      if (seq !== studioState.loadSeq) return;
      applyStudioSrcAndPlay(topicKey, entry, blobUrl || entry.file, targetSec, rate);
    });
    return true;
  }

  studioAudio.addEventListener("loadedmetadata", () => {
    if (studioState.pendingSeek !== null) {
      const target = Math.min(studioState.pendingSeek, Math.max(0, (studioAudio.duration || 999) - 0.2));
      try {
        studioAudio.currentTime = target;
      } catch (e) {}
      studioState.pendingSeek = null;
    }
    studioAudio.playbackRate = Math.max(0.75, Math.min(2.0, Number(state.settings.ttsRate) || 1));
    if (studioState.topicKey) syncStudioUI(studioState.topicKey);
  });

  studioAudio.addEventListener("timeupdate", () => {
    const tk = studioState.topicKey;
    if (!tk) return;
    const now = Date.now();
    const entry = getStudioEntry(tk);
    const { idx } = findSegAtTime(entry, studioAudio.currentTime);
    state.audioPos[tk] = {
      seg: idx,
      charOffset: 0,
      time: Math.round(studioAudio.currentTime * 10) / 10
    };
    if (now - studioState.lastSaveTick > 4000) {
      studioState.lastSaveTick = now;
      saveState();
    }
    syncStudioUI(tk);
  });

  let _studioRafId = null;
  function studioTickLoop() {
    if (studioState.topicKey && !studioAudio.paused && !studioAudio.ended) {
      syncStudioUI(studioState.topicKey);
      _studioRafId = requestAnimationFrame(studioTickLoop);
    } else {
      _studioRafId = null;
    }
  }

  studioAudio.addEventListener("play", () => {
    if (studioState.topicKey) {
      syncStudioUI(studioState.topicKey);
      cancelAnimationFrame(_studioRafId);
      _studioRafId = requestAnimationFrame(studioTickLoop);
    }
  });

  studioAudio.addEventListener("seeked", () => {
    if (studioState.topicKey) syncStudioUI(studioState.topicKey);
  });

  studioAudio.addEventListener("pause", () => {
    cancelAnimationFrame(_studioRafId);
    _studioRafId = null;
    const tk = studioState.topicKey;
    if (tk) {
      const entry = getStudioEntry(tk);
      const { idx } = findSegAtTime(entry, studioAudio.currentTime);
      state.audioPos[tk] = {
        seg: idx,
        charOffset: 0,
        time: Math.round(studioAudio.currentTime * 10) / 10
      };
      saveState();
      syncStudioUI(tk);
    }
  });

  studioAudio.addEventListener("ended", () => {
    const tk = studioState.topicKey;
    if (!tk) return;
    state.audioPos[tk] = { seg: 0, charOffset: 0, time: 0 };
    saveState();
    document.querySelectorAll(".tts-active-seg").forEach((el) => el.classList.remove("tts-active-seg"));
    syncStudioUI(tk);
    const cap = document.getElementById("tts-live-caption");
    if (cap) {
      cap.innerHTML = `🎉 <strong>¡Clase narrada HD completada!</strong> Haz clic en <strong>📝 Test del Tema (Modal)</strong> para validar que dominas ≥ 8/10.`;
    }
  });

  studioAudio.addEventListener("error", () => {
    if (studioState.topicKey && !studioState.errorFallback) {
      studioState.errorFallback = true;
      fallbackToBrowserTts(studioState.topicKey);
    }
  });

  function stopStudioAudio() {
    if (!studioAudio.paused) {
      studioAudio.pause();
    }
  }
  window.pauseStudioAudioIfPlaying = stopStudioAudio;

  // ---------- Motor Navegador Mejorado (Frase por Frase + Normalizador Español) ----------
  const browserQueue = {
    active: false,
    sentences: [],
    sIdx: 0,
    topicKey: null,
    segObj: null,
    pauseTimer: null
  };

  function cancelBrowserQueue() {
    browserQueue.active = false;
    clearTimeout(browserQueue.pauseTimer);
    clearInterval(ttsState.fallbackTimer);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  function pickBestSpanishVoice() {
    if (!("speechSynthesis" in window)) return null;
    const all = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const es = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith("es"));
    if (!es.length) return null;
    if (state.ttsVoiceName) {
      const exact = es.find((v) => v.name === state.ttsVoiceName);
      if (exact) return exact;
    }
    es.sort((a, b) => {
      const sc = (v) =>
        (/natural|neural|online/i.test(v.name) ? 60 : 0) +
        (/google/i.test(v.name) ? 45 : 0) +
        (/alvaro|gonzalo|dalia|jorge|elvira|andrea|luis|ximena/i.test(v.name) ? 25 : 0) +
        (!v.localService ? 20 : 0);
      return sc(b) - sc(a);
    });
    return es[0];
  }

  function speakBrowserSegmentEnhanced(topicKey) {
    if (!("speechSynthesis" in window)) {
      alert("Tu navegador no permite lectura en voz alta.");
      return;
    }
    stopStudioAudio();
    cancelBrowserQueue();
    clearDomHighlights();

    const found = findTopic(topicKey);
    if (!found) return;
    ttsState.topicKey = topicKey;
    ttsState.segs = buildTtsSegments(found.topic);

    const saved = state.audioPos[topicKey] || { seg: 0, charOffset: 0 };
    if (typeof saved.seg !== "number" || saved.seg >= ttsState.segs.length || saved.seg < 0) {
      saved.seg = 0;
    }
    ttsState.segIdx = saved.seg;
    ttsState.charOffset = 0;

    const segObj = ttsState.segs[ttsState.segIdx];
    const cleanText = normalizeSpeechTextJS((segObj.prefix || "") + (segObj.body || ""));
    const sentences = cleanText
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const blockEl = document.querySelector(`[data-tts-seg="${segObj.seg}"]`);
    if (blockEl) {
      const det = blockEl.closest("details");
      if (det && !det.open) det.open = true;
      blockEl.classList.add("tts-active-seg");
      blockEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    ttsState.status = "playing";
    browserQueue.active = true;
    browserQueue.sentences = sentences.length ? sentences : [cleanText];
    browserQueue.sIdx = 0;
    browserQueue.topicKey = topicKey;
    browserQueue.segObj = segObj;

    updateTtsPlayerUI(topicKey);
    const pulse = document.querySelector(".narrator-pulse");
    if (pulse) pulse.classList.add("on");
    const eq = document.getElementById("studio-eq-wave");
    if (eq) eq.classList.add("playing");

    function speakNextSentence() {
      if (!browserQueue.active || ttsState.status !== "playing") return;
      if (browserQueue.sIdx >= browserQueue.sentences.length) {
        clearDomHighlights();
        if (ttsState.segIdx + 1 < ttsState.segs.length) {
          state.audioPos[topicKey] = { seg: ttsState.segIdx + 1, charOffset: 0 };
          saveState();
          speakBrowserSegmentEnhanced(topicKey);
        } else {
          ttsState.status = "idle";
          browserQueue.active = false;
          state.audioPos[topicKey] = { seg: 0, charOffset: 0 };
          saveState();
          updateTtsPlayerUI(topicKey);
          const cap = document.getElementById("tts-live-caption");
          if (cap) cap.innerHTML = `🎉 <strong>¡Lectura completada!</strong>`;
        }
        return;
      }

      const sentence = browserQueue.sentences[browserQueue.sIdx];
      const cap = document.getElementById("tts-live-caption");
      if (cap) {
        cap.innerHTML = `<span class="studio-cap-tag">${escapeHtml(segObj.label)}</span> ${escapeHtml(sentence)}`;
      }

      const u = new SpeechSynthesisUtterance(sentence);
      u.lang = "es-ES";
      u.rate = Math.max(0.85, Math.min(1.6, Number(state.settings.ttsRate) || 1));
      u.pitch = 1.0;
      const v = pickBestSpanishVoice();
      if (v) u.voice = v;

      u.onend = () => {
        if (!browserQueue.active || ttsState.status !== "playing") return;
        browserQueue.sIdx++;
        browserQueue.pauseTimer = setTimeout(speakNextSentence, 140);
      };
      u.onerror = () => {
        if (!browserQueue.active) return;
        browserQueue.sIdx++;
        browserQueue.pauseTimer = setTimeout(speakNextSentence, 120);
      };

      speechSynthesis.speak(u);
    }

    speakNextSentence();
  }

  function fallbackToBrowserTts(topicKey) {
    const cap = document.getElementById("tts-live-caption");
    if (cap) {
      cap.innerHTML = `<span style="color:var(--accent-amber)">📡 Audio HD no disponible sin conexión en este tema — usando voz del navegador mejorada.</span>`;
    }
    speakBrowserSegmentEnhanced(topicKey);
  }

  // ---------- Controles Unificados (HD Estudio + Navegador Mejorado) ----------
  window.setAudioEngine = function (topicKey, engine) {
    stopStudioAudio();
    cancelBrowserQueue();
    ttsState.status = "idle";
    state.audioEngine = engine === "browser" ? "browser" : "studio";
    if (state.audioEngine === "studio") {
      state.ttsMode = "express";
    }
    saveState();
    renderMain();
  };

  window.studioSkipSeconds = function (topicKey, deltaSec) {
    if (!canUseStudio(topicKey)) {
      ttsStep(topicKey, deltaSec > 0 ? 1 : -1);
      return;
    }
    const entry = getStudioEntry(topicKey);
    const saved = state.audioPos[topicKey] || {};
    const cur = studioState.topicKey === topicKey && !isNaN(studioAudio.currentTime) ? studioAudio.currentTime : Number(saved.time) || 0;
    const dur = studioState.topicKey === topicKey && isFinite(studioAudio.duration) ? studioAudio.duration : entry.duration || 1;
    const next = Math.max(0, Math.min(dur - 0.2, cur + deltaSec));
    if (studioState.topicKey === topicKey && !studioAudio.paused) {
      studioAudio.currentTime = next;
    } else {
      state.audioPos[topicKey] = { seg: findSegAtTime(entry, next).idx, charOffset: 0, time: Math.round(next * 10) / 10 };
      if (studioState.topicKey === topicKey) studioAudio.currentTime = next;
      saveState();
    }
    syncStudioUI(topicKey);
  };

  ttsPlayPause = function (topicKey) {
    if (canUseStudio(topicKey) && state.ttsMode !== "full") {
      if (studioState.topicKey === topicKey && !studioAudio.paused && !studioAudio.ended) {
        studioAudio.pause();
        return;
      }
      loadAndPlayStudio(topicKey, null);
      return;
    }

    // Modo Completo o Voz Navegador
    stopStudioAudio();
    if (ttsState.topicKey === topicKey && ttsState.status === "playing") {
      ttsState.status = "paused";
      cancelBrowserQueue();
      updateTtsPlayerUI(topicKey);
      const pulse = document.querySelector(".narrator-pulse");
      if (pulse) pulse.classList.remove("on");
      const eq = document.getElementById("studio-eq-wave");
      if (eq) eq.classList.remove("playing");
      return;
    }
    speakBrowserSegmentEnhanced(topicKey);
  };

  ttsStep = function (topicKey, delta) {
    if (canUseStudio(topicKey) && state.ttsMode !== "full") {
      const entry = getStudioEntry(topicKey);
      const saved = state.audioPos[topicKey] || {};
      const cur = studioState.topicKey === topicKey && !isNaN(studioAudio.currentTime) ? studioAudio.currentTime : Number(saved.time) || 0;
      const { idx } = findSegAtTime(entry, cur);
      const nextIdx = Math.max(0, Math.min(entry.segs.length - 1, idx + delta));
      const targetSeg = entry.segs[nextIdx];
      // Cambiar a la pestaña adecuada si el bloque pertenece a otra pestaña
      if (targetSeg.seg === "story" && state.topicStudioTab !== "ejemplos") {
        state.topicStudioTab = "ejemplos";
        renderMain();
      } else if (targetSeg.seg !== "story" && targetSeg.seg !== "title" && state.topicStudioTab !== "esencial") {
        state.topicStudioTab = "esencial";
        renderMain();
      }
      loadAndPlayStudio(topicKey, targetSeg.start);
      highlightActiveStudioBlock(topicKey, targetSeg.seg, true);
      return;
    }

    const found = findTopic(topicKey);
    if (!found) return;
    const segs = buildTtsSegments(found.topic);
    const saved = state.audioPos[topicKey] || { seg: 0, charOffset: 0 };
    const nextSeg = Math.max(0, Math.min(segs.length - 1, (saved.seg || 0) + delta));
    state.audioPos[topicKey] = { seg: nextSeg, charOffset: 0 };
    saveState();
    speakBrowserSegmentEnhanced(topicKey);
  };

  ttsReset = function (topicKey) {
    stopStudioAudio();
    cancelBrowserQueue();
    ttsState.status = "idle";
    if (studioState.topicKey === topicKey) {
      try {
        studioAudio.currentTime = 0;
      } catch (e) {}
    }
    studioState.activeSegId = null;
    state.audioPos[topicKey] = { seg: 0, charOffset: 0, time: 0 };
    saveState();
    clearDomHighlights();
    document.querySelectorAll(".tts-active-seg").forEach((el) => el.classList.remove("tts-active-seg"));
    if (canUseStudio(topicKey) && state.ttsMode !== "full") {
      syncStudioUI(topicKey);
    } else {
      updateTtsPlayerUI(topicKey);
    }
    const cap = document.getElementById("tts-live-caption");
    if (cap) {
      cap.innerHTML = `<span style="color:var(--text-muted)">🔄 Audio reiniciado al 0:00. Pulsa <strong>🎙️ Escuchar Clase HD</strong> para comenzar.</span>`;
    }
  };

  ttsSetRate = function (topicKey, rateVal) {
    const r = Math.max(0.75, Math.min(2.0, parseFloat(rateVal) || 1));
    state.settings.ttsRate = r;
    saveState();
    if (studioState.topicKey === topicKey) {
      studioAudio.playbackRate = r;
      studioAudio.preservesPitch = true;
    }
    if (ttsState.topicKey === topicKey && ttsState.status === "playing") {
      speakBrowserSegmentEnhanced(topicKey);
    }
  };

  ttsSeekBar = function (ev, topicKey) {
    const rect = ev.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    if (canUseStudio(topicKey) && state.ttsMode !== "full") {
      const entry = getStudioEntry(topicKey);
      const dur = studioState.topicKey === topicKey && isFinite(studioAudio.duration) ? studioAudio.duration : entry.duration || 1;
      loadAndPlayStudio(topicKey, ratio * dur);
      return;
    }
    const found = findTopic(topicKey);
    if (!found) return;
    const segs = buildTtsSegments(found.topic);
    state.audioPos[topicKey] = { seg: Math.min(segs.length - 1, Math.floor(ratio * segs.length)), charOffset: 0 };
    saveState();
    speakBrowserSegmentEnhanced(topicKey);
  };

  window.narrateSegmentId = function (topicKey, segId) {
    const entry = getStudioEntry(topicKey);
    // Si existe marca de tiempo HD para este bloque y el usuario usa Audio HD, saltar con precisión milimétrica!
    if (state.audioEngine !== "browser" && entry) {
      const foundSeg = entry.segs.find((s) => s.seg === segId);
      if (foundSeg) {
        loadAndPlayStudio(topicKey, foundSeg.start);
        highlightActiveStudioBlock(topicKey, segId, true);
        return;
      }
    }

    // Bloques extra (párrafos académicos completos sum_* o casos técnicos ex_*) -> voz navegador mejorada
    const found = findTopic(topicKey);
    if (!found) return;
    let segs = buildTtsSegments(found.topic);
    let idx = segs.findIndex((s) => s.seg === segId);
    if (idx < 0 && state.ttsMode !== "full") {
      state.ttsMode = "full";
      segs = buildTtsSegments(found.topic);
      idx = segs.findIndex((s) => s.seg === segId);
    }
    if (idx < 0) idx = 0;
    state.audioPos[topicKey] = { seg: idx, charOffset: 0 };
    saveState();
    speakBrowserSegmentEnhanced(topicKey);
  };

  window.ttsSetMode = function (topicKey, mode) {
    stopStudioAudio();
    cancelBrowserQueue();
    ttsState.status = "idle";
    state.ttsMode = mode === "full" ? "full" : "express";
    state.audioPos[topicKey] = { seg: 0, charOffset: 0, time: 0 };
    saveState();
    renderMain();
  };

  speakCurrentSegment = speakBrowserSegmentEnhanced;

  // Pausar limpio si el usuario cambia a otro tema diferente (pero NO si cambia de pestaña dentro del mismo tema!)
  const _selectTopicAudioWrap = selectTopic;
  selectTopic = function (topicKey, tab = null) {
    if (studioState.topicKey && studioState.topicKey !== topicKey) {
      stopStudioAudio();
    }
    if (ttsState.topicKey && ttsState.topicKey !== topicKey) {
      cancelBrowserQueue();
      ttsState.status = "idle";
    }
    _selectTopicAudioWrap(topicKey, tab);
    if (studioState.topicKey === topicKey) {
      setTimeout(() => syncStudioUI(topicKey), 30);
    }
  };

  const _setTabAudioWrap = window.setTopicStudioTab;
  if (typeof _setTabAudioWrap === "function") {
    window.setTopicStudioTab = function (tabName) {
      _setTabAudioWrap(tabName);
      if (state.activeTopicKey && studioState.topicKey === state.activeTopicKey) {
        setTimeout(() => {
          syncStudioUI(state.activeTopicKey);
          if (!studioAudio.paused && studioState.activeSegId) {
            highlightActiveStudioBlock(state.activeTopicKey, studioState.activeSegId, false);
          }
        }, 25);
      }
    };
  }

  // ---------- UI Mejorada del Reproductor Podcast Estudio HD ----------
  renderTopicTools = function (topic) {
    const entry = getStudioEntry(topic.key);
    const usingStudio = canUseStudio(topic.key) && state.ttsMode !== "full";
    const segs = buildTtsSegments(topic);
    const saved = state.audioPos[topic.key] || { seg: 0, charOffset: 0, time: 0 };
    const rate = Number(state.settings.ttsRate) || 1;

    const isStudioPlaying = usingStudio && studioState.topicKey === topic.key && !studioAudio.paused && !studioAudio.ended;
    const isBrowserPlaying = !usingStudio && ttsState.topicKey === topic.key && ttsState.status === "playing";
    const isPlaying = isStudioPlaying || isBrowserPlaying;

    const curTime = usingStudio
      ? studioState.topicKey === topic.key && !isNaN(studioAudio.currentTime)
        ? studioAudio.currentTime
        : Number(saved.time) || 0
      : 0;

    // Precargar silenciosamente el MP3 HD del tema abierto para respuesta instantánea al pulsar Play o 🔊
    if (usingStudio && !blobUrlCache[topic.key]) {
      setTimeout(() => preloadTopicBlob(topic.key), 250);
    }
    const dur = usingStudio
      ? studioState.topicKey === topic.key && isFinite(studioAudio.duration) && studioAudio.duration > 0
        ? studioAudio.duration
        : entry.duration || 1
      : 1;
    const studioPct = usingStudio ? Math.max(0, Math.min(100, (curTime / Math.max(1, dur)) * 100)) : 0;
    const curSegIdx = usingStudio
      ? findSegAtTime(entry, curTime).idx
      : Math.min(Math.max(0, saved.seg || 0), Math.max(0, segs.length - 1));
    const totalSegs = usingStudio ? entry.segs.length : segs.length;
    const curSegMeta = usingStudio
      ? getSegmentMeta(topic.key, entry.segs[curSegIdx] && entry.segs[curSegIdx].seg)
      : segs[curSegIdx];

    const mainBtn = isPlaying
      ? usingStudio
        ? "⏸ Pausar Profesor HD"
        : "⏸ Pausar lectura"
      : usingStudio && curTime > 1.5
      ? `▶ Continuar (${formatSec(curTime)})`
      : usingStudio
      ? "🎙️ Escuchar Clase HD"
      : "▶ Escuchar con Navegador";

    if (!usingStudio) {
      setTimeout(() => {
        const sel = document.getElementById("tts-voice-select");
        if (!sel || !("speechSynthesis" in window)) return;
        const all = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
        const es = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith("es"));
        if (!es.length) {
          sel.innerHTML = `<option value="">🗣️ Voz Español (auto)</option>`;
          return;
        }
        const best = pickBestSpanishVoice();
        const chosen = state.ttsVoiceName || (best && best.name) || es[0].name;
        sel.innerHTML = es
          .map((v) => {
            const tag = /natural|neural|online|google/i.test(v.name) ? "✨ " : "";
            return `<option value="${escapeHtml(v.name)}" ${v.name === chosen ? "selected" : ""}>${tag}${escapeHtml(v.name.replace(/Microsoft |Google /g, "").slice(0, 26))} (${v.lang})</option>`;
          })
          .join("");
      }, 30);
    }

    return `
      <div class="narrator-studio-box ${usingStudio ? "hd-active" : ""}" id="tts-player-box">
        <div class="narrator-top-row">
          <div class="narrator-brand">
            <span class="narrator-pulse ${isPlaying ? "on" : ""}"></span>
            <strong>🎙️ Profesor CyberStudy</strong>
            <span class="hd-audio-badge ${usingStudio ? "on" : ""}">
              ${usingStudio ? "✨ Voz Neuronal HD" : "🗣️ Voz Navegador"}
            </span>
            <div class="studio-eq ${isPlaying ? "playing" : ""}" id="studio-eq-wave" aria-hidden="true">
              <i></i><i></i><i></i><i></i>
            </div>
            <div class="mode-switch" style="margin-left:0.2rem;">
              <button class="${usingStudio ? "active" : ""}" onclick="setAudioEngine('${topic.key}','studio')" title="Voz neuronal humana de estudio (60s + Diagrama + Ejemplo + Puntos Clave)">✨ Estudio HD</button>
              <button class="${!usingStudio && state.ttsMode === "full" ? "active" : ""}" onclick="state.audioEngine='browser'; ttsSetMode('${topic.key}','full')" title="Lee también teoría académica extensa y casos con voz del navegador mejorada">📖 Teoría Completa</button>
            </div>
          </div>

          <div class="narrator-utility">
            ${usingStudio ? `<button class="btn ${state.audioAutoFollow ? "btn-soft-cyan" : ""}" id="studio-autofollow-btn" style="padding:4px 9px; font-size:0.73rem;" onclick="toggleAudioAutoFollow()" title="Cambia automáticamente entre Esencial y Ejemplos siguiendo al profesor">${state.audioAutoFollow ? "🔄 Auto-seguir: ON" : "🔄 Auto-seguir: OFF"}</button>` : ""}
            <div class="font-size-pills" title="Tamaño de letra de lectura">
              <button onclick="setFontScale(${Math.max(90, (state.fontScale || 100) - 10)})">A-</button>
              <button onclick="setFontScale(100)">A</button>
              <button onclick="setFontScale(${Math.min(125, (state.fontScale || 100) + 10)})">A+</button>
            </div>
            <button class="btn ${state.focusMode ? "btn-primary" : ""}" style="padding:4px 10px; font-size:0.75rem;" onclick="toggleFocusMode()">
              ${state.focusMode ? "✕ Salir Enfoque" : "🧘 Enfoque"}
            </button>
            <button class="btn" style="padding:4px 10px; font-size:0.75rem;" onclick="printTopics(['${topic.key}'])">🖨️ PDF</button>
          </div>
        </div>

        <div class="tts-controls-row">
          <button class="btn btn-primary" id="tts-btn" onclick="ttsPlayPause('${topic.key}')">${mainBtn}</button>
          <button class="btn" onclick="ttsStep('${topic.key}', -1)" title="Bloque anterior">⏮</button>
          ${usingStudio ? `<button class="btn" onclick="studioSkipSeconds('${topic.key}', -10)" title="Retroceder 10 segundos">-10s</button>` : ""}
          ${usingStudio ? `<button class="btn" onclick="studioSkipSeconds('${topic.key}', 10)" title="Avanzar 10 segundos">+10s</button>` : ""}
          <button class="btn" onclick="ttsStep('${topic.key}', 1)" title="Bloque siguiente">⏭</button>
          <button class="btn" onclick="ttsReset('${topic.key}')" title="Reiniciar desde el principio">⏹</button>
          <select class="btn" onchange="ttsSetRate('${topic.key}', this.value)" title="Velocidad de reproducción">
            ${[0.85, 1, 1.15, 1.25, 1.5]
              .map((r) => `<option value="${r}" ${Math.abs(rate - r) < 0.04 ? "selected" : ""}>${r}x</option>`)
              .join("")}
          </select>
          ${
            usingStudio
              ? `<span class="studio-time-pill" id="studio-time-readout">${formatSec(curTime)} / ${formatSec(dur)}</span>`
              : `<select class="btn" id="tts-voice-select" onchange="ttsSetVoice('${topic.key}', this.value)" title="Elegir voz del navegador" style="max-width:200px;"><option value="">🗣️ Voz Español (auto)</option></select>`
          }
          <span class="tts-seg-badge" id="tts-seg-badge">
            📍 ${curSegIdx + 1}/${totalSegs}: ${escapeHtml(curSegMeta ? curSegMeta.label : "")}
          </span>
        </div>

        <div class="tts-progress-track studio-scrub" onclick="ttsSeekBar(event, '${topic.key}')" title="Haz clic en cualquier punto para saltar">
          <div class="tts-progress-fill" id="tts-progress-fill" style="width:${usingStudio ? studioPct.toFixed(2) : 0}%"></div>
        </div>

        <div class="tts-live-caption" id="tts-live-caption">
          <span style="color:var(--text-muted)">🎧 <strong>Audio Neuronal HD listo (${usingStudio ? formatSec(dur) : "modo navegador"}):</strong> Pulsa <strong>${usingStudio ? "🎙️ Escuchar Clase HD" : "▶ Escuchar"}</strong> o haz clic en el botón <strong>🔊</strong> de cualquier bloque, diagrama o ejemplo para saltar directo a esa explicación.</span>
        </div>
      </div>`;
  };
})();
