// =====================================================================
//  video_classroom.js — CyberStudy Video-Clases Interactivas HD (v4.2)
//  • Cine 16:9 animado sincronizado con los 50 audios neuronales HD
//  • 12 Escenas cinematográficas por tema (Intro, 60s, Analogía + Arte
//    Gemini, Trampa de Examen, Fórmula, Diagrama SVG, Caso Paso a Paso
//    progresivo y Puntos Clave)
//  • Barra de capítulos estilo YouTube, Subtítulos CC cinéticos,
//    Pantalla Completa, velocidad 0.85x–1.5x y Catálogo de 50 Videos
// =====================================================================

(function () {
  if (typeof window === "undefined" || !window.STUDY_DATA || !window.STUDY_PACK) return;

  const PACK = window.STUDY_PACK;
  const SUBJECT_COVERS_V = {
    redes: "assets/subjects/redes.jpg",
    forense: "assets/subjects/forense.jpg",
    sistemas: "assets/subjects/sistemas.jpg",
    gobierno: "assets/subjects/gobierno.jpg",
    ciberdelitos: "assets/subjects/ciberdelitos.jpg"
  };
  const VISUAL_PLATES_V = {
    redes: "assets/visuals/visual_network_dmz.jpg",
    forense: "assets/visuals/visual_forensics_lab.jpg",
    sistemas: "assets/visuals/visual_web_ssdlc.jpg",
    gobierno: "assets/visuals/visual_governance_iso.jpg",
    ciberdelitos: "assets/visuals/visual_cyberlaw_justice.jpg"
  };

  // ---------- Estado persistente de Videos Vistos ----------
  state.watchedVideos = {};
  state.videoHubSubject = "all";

  const _loadPrevVid = loadState;
  loadState = function () {
    _loadPrevVid();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.watchedVideos && typeof s.watchedVideos === "object") {
        state.watchedVideos = s.watchedVideos;
      }
    } catch (e) {}
  };

  const _payloadPrevVid = progressPayload;
  progressPayload = function () {
    return Object.assign(_payloadPrevVid(), {
      watchedVideos: state.watchedVideos
    });
  };

  // ---------- Motor de Reproducción Video-Clase (Audio HD + Blob) ----------
  const vidAudio = new Audio();
  vidAudio.preload = "auto";
  vidAudio.preservesPitch = true;
  if ("webkitPreservesPitch" in vidAudio) vidAudio.webkitPreservesPitch = true;

  const vidBlobCache = {};
  const vidBlobPending = {};

  function preloadVidBlob(topicKey, fileUrl) {
    if (vidBlobCache[topicKey]) return Promise.resolve(vidBlobCache[topicKey]);
    if (vidBlobPending[topicKey]) return vidBlobPending[topicKey];
    vidBlobPending[topicKey] = fetch(fileUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.blob();
      })
      .then((b) => {
        const u = URL.createObjectURL(b);
        vidBlobCache[topicKey] = u;
        delete vidBlobPending[topicKey];
        return u;
      })
      .catch(() => {
        delete vidBlobPending[topicKey];
        return null;
      });
    return vidBlobPending[topicKey];
  }

  const vc = {
    open: false,
    topicKey: null,
    sceneIdx: -1,
    showCC: true,
    showChapters: false,
    ended: false,
    seq: 0,
    rafId: null,
    lastStepHighlight: -1,
    phrasesCache: {}
  };

  function fmtT(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function hlKeywords(txt) {
    let h = escapeHtml(txt || "");
    h = h.replace(
      /\b((?:Art(?:s|\.)?\.?\s*\d+(?:\.\d+)?(?:\s*(?:bis|ter|CE|CP|RGPD|LEC|LSSI|LOPDGDD))?)|(?:ISO(?:\/IEC)?\s*\d{4,5}(?::\d{4})?)|(?:RFC\s*\d{4})|(?:CWE-\d+)|(?:APP-[1-7])|(?:RGPD|LOPDGDD|NIS\s*2|LSSI-CE|eIDAS|MAGERIT|PDCA|SSDLC|SAST|DAST|IAST|HAST|RASP|WAF|SCA|IPsec|WPA3|WPA2|SIEM|DLP|DMZ|Kerberos|OAuth\s*2\.0|TCP\/IP|OSI|X\.800|IPTables|RAM|SHA-256)|(?:\d+\s*(?:horas?|días?|mes(?:es)?|años?|bits?|controles?|fases?|capas?)))\b/g,
      `<strong class="vc-hl">$1</strong>`
    );
    return h;
  }

  function splitIntoPhrases(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const rawSents = clean.split(/(?<=[.!?;:])\s+/).filter(Boolean);
    const out = [];
    for (const s of rawSents) {
      if (s.length <= 105) {
        out.push(s);
      } else {
        // Cortar frases largas por comas o espacios cerca de la mitad
        const words = s.split(" ");
        let cur = "";
        for (const w of words) {
          if ((cur + " " + w).trim().length > 92 && cur) {
            out.push(cur.trim());
            cur = w;
          } else {
            cur = (cur + " " + w).trim();
          }
        }
        if (cur) out.push(cur);
      }
    }
    return out;
  }

  function getSceneData(topicKey) {
    const found = findTopic(topicKey);
    const entry = window.AUDIO_STUDIO_MANIFEST && window.AUDIO_STUDIO_MANIFEST[topicKey];
    if (!found || !entry) return null;
    const { subj, topic } = found;
    const q60 = topic.quick_60s || (PACK.quick60s && PACK.quick60s[topic.key]) || {};
    const vis = (window.VISUAL_PACK && window.VISUAL_PACK[topic.key]) || {};
    const kps = topic.key_points || [];
    const color = SUBJECT_COLORS[subj.id] || "#14b8a6";

    const scenes = entry.segs.map((sg, i) => {
      let shortName = sg.seg;
      let kind = sg.seg;
      if (sg.seg === "title") shortName = "Intro del Tema";
      else if (sg.seg === "q60_simple") shortName = "Idea Central (60s)";
      else if (sg.seg === "q60_analogy") shortName = "Analogía Mental";
      else if (sg.seg === "q60_trap") shortName = "⚠️ Trampa de Examen";
      else if (sg.seg === "q60_mnemonic") shortName = "🔑 Regla Rápida";
      else if (sg.seg === "diagram") shortName = "🖼️ Diagrama Visual";
      else if (sg.seg === "story") shortName = "🌟 Ejemplo Real";
      else if (sg.seg.startsWith("kp_")) {
        const kIdx = parseInt(sg.seg.slice(3), 10) || 0;
        const kp = kps[kIdx] || {};
        shortName = `Clave #${kIdx + 1}: ${(kp.title || "").slice(0, 26)}`;
        kind = "kp";
      }
      const syncU = window.CYBER_SYNC_UTILS;
      const phraseWindows = syncU ? syncU.getSegPhraseWindows(topic, sg) : [];
      const storyWindows = sg.seg === "story" && syncU ? syncU.getStoryPartWindows(topic, sg) : [];
      return {
        idx: i,
        seg: sg.seg,
        kind,
        start: sg.start,
        end: sg.end,
        shortName,
        phraseWindows,
        storyWindows
      };
    });

    return { subj, topic, entry, q60, vis, kps, color, scenes };
  }

  function renderSceneVisualHtml(data, scene) {
    const { subj, topic, q60, vis, kps, color } = data;
    const cover = SUBJECT_COVERS_V[subj.id];
    const plate = VISUAL_PLATES_V[subj.id];

    if (scene.seg === "title") {
      return `
        <div class="vc-scene vc-scene-intro" style="--vc-col:${color}; background-image: linear-gradient(120deg, rgba(4,7,17,0.92) 0%, rgba(4,7,17,0.72) 55%, rgba(4,7,17,0.88) 100%), url('${cover}');">
          <div class="vc-intro-badge">${SUBJECT_ICONS[subj.id]} ${escapeHtml(subj.name)} · Tema ${topic.num}/10</div>
          <h1 class="vc-intro-title">${escapeHtml(topic.title)}</h1>
          <div class="vc-intro-meta">
            <span>🎬 Video-Clase HD</span>
            <span>📑 ${data.scenes.length} Capítulos</span>
            <span>⏱️ ${fmtT(data.entry.duration)}</span>
            <span>🎙️ Voz Neuronal</span>
          </div>
        </div>`;
    }

    if (scene.seg === "q60_simple") {
      return `
        <div class="vc-scene vc-scene-split" style="--vc-col:${color}">
          <div class="vc-split-text">
            <span class="vc-kicker">⚡ ESCENA 1 · EN PALABRAS SIMPLES</span>
            <h2>La idea clave que debes dominar</h2>
            <p class="vc-lead-card">${hlKeywords(q60.simple || "")}</p>
          </div>
          <div class="vc-split-art">
            <img src="${plate}" alt="Ilustración conceptual" class="vc-kenburns" />
          </div>
        </div>`;
    }

    if (scene.seg === "q60_analogy") {
      return `
        <div class="vc-scene vc-scene-analogy" style="--vc-col:${color}">
          <img src="${plate}" alt="Analogía visual" class="vc-bg-art vc-kenburns" />
          <div class="vc-bg-scrim"></div>
          <div class="vc-glass-focus">
            <span class="vc-kicker">🧠 ESCENA 2 · ANALOGÍA PARA NO OLVIDARLO</span>
            <h2>Imagínalo así en la vida real</h2>
            <p>${hlKeywords(q60.analogy || "")}</p>
          </div>
        </div>`;
    }

    if (scene.seg === "q60_trap") {
      return `
        <div class="vc-scene vc-scene-trap">
          <div class="vc-trap-card">
            <div class="vc-trap-icon">⚠️</div>
            <span class="vc-kicker trap">ESCENA 3 · TRAMPA TÍPICA DE EXAMEN UNIR</span>
            <h2>¡No caigas en este error clásico!</h2>
            <p>${hlKeywords(q60.trap || "")}</p>
          </div>
        </div>`;
    }

    if (scene.seg === "q60_mnemonic") {
      return `
        <div class="vc-scene vc-scene-mnemonic" style="--vc-col:${color}">
          <span class="vc-kicker">🔑 ESCENA 4 · FÓRMULA / REGLA DE MEMORIA</span>
          <div class="vc-mnemonic-box">${hlKeywords(q60.mnemonic || "")}</div>
          <p class="vc-mnemonic-hint">Repítela mentalmente antes de pasar al diagrama visual</p>
        </div>`;
    }

    if (scene.seg === "diagram") {
      const svgHtml = typeof renderTopicDiagramSvg === "function" ? renderTopicDiagramSvg(topic.key) : "";
      return `
        <div class="vc-scene vc-scene-diagram" style="--vc-col:${color}">
          <div class="vc-diag-top">
            <span class="vc-kicker">🖼️ ESCENA 5 · MAPA VISUAL EXPLICADO</span>
            <h3>${escapeHtml((vis.diagram && vis.diagram.title) || topic.title)}</h3>
          </div>
          <div class="vc-diag-stage">${svgHtml}</div>
        </div>`;
    }

    if (scene.seg === "story") {
      const st = vis.story || { title: "Caso aplicado", situation: "", steps: [], examKey: "" };
      return `
        <div class="vc-scene vc-scene-story" style="--vc-col:${color}">
          <div class="vc-story-head">
            <span class="vc-kicker">🌟 ESCENA 6 · EJEMPLO COTIDIANO PASO A PASO</span>
            <h2>${escapeHtml(st.title)}</h2>
            <p class="vc-story-sit">${hlKeywords(st.situation)}</p>
          </div>
          <div class="vc-story-steps-grid" id="vc-story-steps">
            ${(st.steps || [])
              .map(
                (step, si) => `
              <div class="vc-step-pill" data-vc-step="${si}">
                <span class="vc-step-num">${si + 1}</span>
                <p>${hlKeywords(step)}</p>
              </div>`
              )
              .join("")}
            <div class="vc-step-pill exam-key" data-vc-step="${(st.steps || []).length}">
              <span class="vc-step-num">🎯</span>
              <p><strong>Clave de examen:</strong> ${hlKeywords(st.examKey)}</p>
            </div>
          </div>
        </div>`;
    }

    // Puntos clave kp_0..kp_N
    const kIdx = parseInt(scene.seg.slice(3), 10) || 0;
    const kp = kps[kIdx] || { title: "Concepto Clave", desc: "" };
    return `
      <div class="vc-scene vc-scene-kp" style="--vc-col:${color}; background-image: radial-gradient(circle at 88% 20%, ${color}24, transparent 52%), linear-gradient(135deg, rgba(6,10,22,0.98), rgba(11,17,34,0.96));">
        <div class="vc-kp-watermark">0${kIdx + 1}</div>
        <div class="vc-kp-content">
          <span class="vc-kicker">🎯 PUNTO CLAVE ${kIdx + 1} DE ${kps.length} · META ≥ 8/10</span>
          <h2>${escapeHtml(kp.title)}</h2>
          <p class="vc-kp-desc">${hlKeywords(kp.desc)}</p>
          <div class="vc-kp-dots">
            ${kps.map((_, j) => `<span class="${j === kIdx ? "on" : j < kIdx ? "done" : ""}"></span>`).join("")}
          </div>
        </div>
      </div>`;
  }

  function ensureVideoModalDom() {
    if (document.getElementById("video-class-modal")) return;
    const el = document.createElement("div");
    el.id = "video-class-modal";
    el.className = "vc-overlay";
    el.onclick = (e) => {
      if (e.target === el) closeVideoClass();
    };
    el.innerHTML = `<div class="vc-shell" id="vc-shell"></div>`;
    document.body.appendChild(el);
  }

  function buildVideoShellHtml(data) {
    const { subj, topic, entry, color, scenes } = data;
    const dur = entry.duration || 1;
    const rate = Number(state.settings.ttsRate) || 1;
    const idx = subj.topics.findIndex((t) => t.key === topic.key);
    const nextT = idx >= 0 && idx < subj.topics.length - 1 ? subj.topics[idx + 1] : null;

    const chapterBars = scenes
      .map((sc) => {
        const w = Math.max(2, ((sc.end - sc.start) / dur) * 100);
        return `
          <div class="vc-chap-seg" style="width:${w.toFixed(2)}%" data-vc-chap="${sc.idx}"
            onclick="vcJumpScene(${sc.idx}, event)" title="${fmtT(sc.start)} · ${escapeHtml(sc.shortName)}">
            <div class="vc-chap-fill" id="vc-chap-fill-${sc.idx}"></div>
          </div>`;
      })
      .join("");

    const chapterList = scenes
      .map(
        (sc) => `
        <button class="vc-chap-item" data-vc-item="${sc.idx}" onclick="vcJumpScene(${sc.idx})">
          <span class="vc-chap-time">${fmtT(sc.start)}</span>
          <span class="vc-chap-name">${escapeHtml(sc.shortName)}</span>
        </button>`
      )
      .join("");

    return `
      <div class="vc-topbar" style="--vc-col:${color}">
        <div class="vc-top-left">
          <span class="vc-live-badge">🎬 VIDEO-CLASE HD</span>
          <strong>${SUBJECT_ICONS[subj.id]} ${escapeHtml(subj.name)} · ${escapeHtml(topic.title)}</strong>
        </div>
        <div class="vc-top-right">
          <button class="btn btn-soft-cyan" style="padding:4px 10px; font-size:0.76rem;" onclick="vcOpenTopicTest()">📝 Hacer Test (Modal)</button>
          ${nextT ? `<button class="btn" style="padding:4px 10px; font-size:0.76rem;" onclick="openVideoClass('${nextT.key}')">Siguiente Tema →</button>` : ""}
          <button class="btn" style="padding:4px 10px; font-size:0.78rem;" onclick="closeVideoClass()">✕ Cerrar</button>
        </div>
      </div>

      <div class="vc-main-area ${vc.showChapters ? "with-drawer" : ""}" id="vc-main-area">
        <div class="vc-stage-wrap" id="vc-stage-wrap">
          <div class="vc-stage" id="vc-stage" onclick="vcTogglePlay()">
            <div class="vc-scene-host" id="vc-scene-host"></div>
            <div class="vc-cc-bar ${vc.showCC ? "" : "hidden"}" id="vc-cc-bar"></div>
            <div class="vc-ripple-icon" id="vc-ripple-icon">▶</div>
            <div class="vc-outro-overlay" id="vc-outro-overlay" style="display:none;" onclick="event.stopPropagation()">
              <div class="vc-outro-card">
                <span class="vc-live-badge">🎉 ¡VIDEO-CLASE COMPLETADA!</span>
                <h3>Dominaste el recorrido visual del Tema ${topic.num}</h3>
                <p>Valida ahora lo aprendido en el Test con Audio-Profesor (Meta ≥ 8/10) o avanza al siguiente video.</p>
                <div class="vc-outro-btns">
                  <button class="btn btn-primary" onclick="vcOpenTopicTest()">📝 Hacer Test con Audio-Profesor</button>
                  ${nextT ? `<button class="btn btn-success" onclick="openVideoClass('${nextT.key}')">🎬 Siguiente: Tema ${nextT.num} →</button>` : ""}
                  <button class="btn" onclick="vcReplay()">🔄 Ver de nuevo</button>
                </div>
              </div>
            </div>
          </div>

          <div class="vc-controls-bar">
            <div class="vc-timeline" id="vc-timeline">${chapterBars}</div>
            <div class="vc-ctrl-row">
              <div class="vc-ctrl-left">
                <button class="vc-cbtn primary" id="vc-play-btn" onclick="vcTogglePlay()">⏸</button>
                <button class="vc-cbtn" onclick="vcStepScene(-1)" title="Capítulo anterior (P)">⏮</button>
                <button class="vc-cbtn" onclick="vcSkip(-10)" title="Retroceder 10s (←)">-10s</button>
                <button class="vc-cbtn" onclick="vcSkip(10)" title="Adelantar 10s (→)">+10s</button>
                <button class="vc-cbtn" onclick="vcStepScene(1)" title="Capítulo siguiente (N)">⏭</button>
                <span class="vc-clock" id="vc-clock">0:00 / ${fmtT(dur)}</span>
                <span class="vc-chap-now" id="vc-chap-now"></span>
              </div>
              <div class="vc-ctrl-right">
                <select class="vc-rate-sel" onchange="vcSetRate(this.value)" title="Velocidad del video">
                  ${[0.85, 1, 1.15, 1.25, 1.5]
                    .map((r) => `<option value="${r}" ${Math.abs(rate - r) < 0.04 ? "selected" : ""}>${r}x</option>`)
                    .join("")}
                </select>
                <button class="vc-cbtn ${vc.showCC ? "on" : ""}" id="vc-cc-btn" onclick="vcToggleCC()" title="Subtítulos (C)">CC</button>
                <button class="vc-cbtn ${vc.showChapters ? "on" : ""}" id="vc-drawer-btn" onclick="vcToggleChapters()" title="Lista de capítulos">📑 Capítulos</button>
                <button class="vc-cbtn" onclick="vcToggleFullscreen()" title="Pantalla completa (F)">⛶</button>
              </div>
            </div>
          </div>
        </div>

        <aside class="vc-chapters-drawer" id="vc-chapters-drawer">
          <div class="vc-drawer-head">
            <strong>📑 Capítulos (${scenes.length})</strong>
            <button class="vc-cbtn" style="padding:2px 7px;" onclick="vcToggleChapters()">✕</button>
          </div>
          <div class="vc-chap-list">${chapterList}</div>
        </aside>
      </div>
    `;
  }

  function updateVideoFrame() {
    if (!vc.open || !vc.topicKey) return;
    const data = getSceneData(vc.topicKey);
    if (!data) return;

    const cur = isNaN(vidAudio.currentTime) ? 0 : vidAudio.currentTime;
    const dur = isFinite(vidAudio.duration) && vidAudio.duration > 0 ? vidAudio.duration : data.entry.duration || 1;

    // 1. Actualizar reloj y play/pause
    const clock = document.getElementById("vc-clock");
    if (clock) clock.textContent = `${fmtT(cur)} / ${fmtT(dur)}`;
    const playBtn = document.getElementById("vc-play-btn");
    if (playBtn) playBtn.textContent = !vidAudio.paused && !vidAudio.ended ? "⏸" : "▶";

    // 2. Determinar escena activa
    let activeIdx = 0;
    for (let i = data.scenes.length - 1; i >= 0; i--) {
      if (cur >= data.scenes[i].start - 0.06) {
        activeIdx = i;
        break;
      }
    }
    const scene = data.scenes[activeIdx];

    // 3. Actualizar barras de capítulos estilo YouTube
    for (const sc of data.scenes) {
      const fill = document.getElementById(`vc-chap-fill-${sc.idx}`);
      if (!fill) continue;
      if (cur >= sc.end) fill.style.width = "100%";
      else if (cur <= sc.start) fill.style.width = "0%";
      else {
        const ratio = (cur - sc.start) / Math.max(0.2, sc.end - sc.start);
        fill.style.width = `${Math.max(0, Math.min(100, ratio * 100)).toFixed(1)}%`;
      }
    }

    // 4. Cambiar de escena animada solo cuando cambia sceneIdx
    if (vc.sceneIdx !== activeIdx) {
      vc.sceneIdx = activeIdx;
      vc.lastStepHighlight = -1;
      const host = document.getElementById("vc-scene-host");
      if (host) host.innerHTML = renderSceneVisualHtml(data, scene);

      const nowLbl = document.getElementById("vc-chap-now");
      if (nowLbl) nowLbl.textContent = `${activeIdx + 1}/${data.scenes.length} · ${scene.shortName}`;

      document.querySelectorAll(".vc-chap-item").forEach((el) => {
        const i = parseInt(el.getAttribute("data-vc-item"), 10);
        el.classList.toggle("active", i === activeIdx);
      });
    }

    // 5. Iluminación progresiva PONDERADA en Escena 6 (Escenario -> Paso 1 -> Paso 2 -> Paso 3 -> Clave de examen)
    if (scene.seg === "story" && scene.storyWindows && scene.storyWindows.length) {
      const syncU = window.CYBER_SYNC_UTILS;
      const activePart = syncU ? syncU.pickAtTime(scene.storyWindows, cur) : null;
      const keyTag = activePart ? `${activePart.kind}:${activePart.stepIdx}` : "";
      if (keyTag !== vc.lastStepHighlight) {
        vc.lastStepHighlight = keyTag;
        const sitEl = document.querySelector(".vc-story-sit");
        if (sitEl) sitEl.classList.toggle("speaking", !!(activePart && activePart.kind === "sit"));
        const stepEls = document.querySelectorAll("#vc-story-steps .vc-step-pill");
        stepEls.forEach((el, si) => {
          const curStepIdx = activePart && activePart.kind !== "sit" ? activePart.stepIdx : -1;
          el.classList.toggle("lit", curStepIdx >= 0 && si <= curStepIdx);
          el.classList.toggle("current", curStepIdx >= 0 && si === curStepIdx);
        });
      }
    }

    // 6. Subtítulos CC cinéticos con sincronía ponderada por sílabas/pausas y prefijo hablado exacto
    const ccEl = document.getElementById("vc-cc-bar");
    if (ccEl && vc.showCC && scene.phraseWindows && scene.phraseWindows.length) {
      const syncU = window.CYBER_SYNC_UTILS;
      const curWin = syncU ? syncU.pickAtTime(scene.phraseWindows, cur) : scene.phraseWindows[0];
      const phrase = curWin ? curWin.text : "";
      if (phrase && ccEl.dataset.last !== phrase) {
        ccEl.dataset.last = phrase;
        ccEl.innerHTML = `<span>${escapeHtml(phrase)}</span>`;
      }
    }

    if (vc.open && !vidAudio.paused && !vidAudio.ended) {
      vc.rafId = requestAnimationFrame(updateVideoFrame);
    }
  }

  function flashRipple(sym) {
    const r = document.getElementById("vc-ripple-icon");
    if (!r) return;
    r.textContent = sym;
    r.classList.remove("show");
    void r.offsetWidth;
    r.classList.add("show");
  }

  window.openVideoClass = function (topicKey) {
    const tk = topicKey || state.activeTopicKey || "redes_t1";
    const data = getSceneData(tk);
    if (!data) return;

    // Detener cualquier otro audio del sitio antes de abrir la Video-Clase
    if (typeof pauseStudioAudioIfPlaying === "function") pauseStudioAudioIfPlaying();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    if (typeof stopQaFeedbackAudio === "function") stopQaFeedbackAudio();

    ensureVideoModalDom();
    vc.open = true;
    vc.topicKey = tk;
    vc.sceneIdx = -1;
    vc.ended = false;
    const seq = ++vc.seq;

    document.getElementById("vc-shell").innerHTML = buildVideoShellHtml(data);
    document.getElementById("video-class-modal").classList.add("open");
    document.body.classList.add("modal-lock");

    // Pintar escena inicial inmediatamente mientras carga Blob
    updateVideoFrame();

    const rate = Math.max(0.85, Math.min(1.5, Number(state.settings.ttsRate) || 1));
    const startSrc = (srcUrl) => {
      if (seq !== vc.seq || !vc.open) return;
      vidAudio.src = srcUrl;
      vidAudio.currentTime = 0;
      vidAudio.playbackRate = rate;
      vidAudio.preservesPitch = true;
      vidAudio.play().then(() => {
        cancelAnimationFrame(vc.rafId);
        vc.rafId = requestAnimationFrame(updateVideoFrame);
      }).catch(() => {
        updateVideoFrame();
      });
    };

    if (vidBlobCache[tk]) {
      startSrc(vidBlobCache[tk]);
    } else {
      preloadVidBlob(tk, data.entry.file).then((u) => {
        startSrc(u || data.entry.file);
      });
    }
  };

  window.closeVideoClass = function () {
    vc.open = false;
    vc.seq++;
    cancelAnimationFrame(vc.rafId);
    if (!vidAudio.paused) vidAudio.pause();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    const el = document.getElementById("video-class-modal");
    if (el) el.classList.remove("open");
    document.body.classList.remove("modal-lock");
  };

  window.vcTogglePlay = function () {
    if (!vc.open) return;
    const outro = document.getElementById("vc-outro-overlay");
    if (outro) outro.style.display = "none";
    if (vidAudio.paused || vidAudio.ended) {
      if (vidAudio.ended) vidAudio.currentTime = 0;
      vidAudio.play().then(() => {
        flashRipple("▶");
        cancelAnimationFrame(vc.rafId);
        vc.rafId = requestAnimationFrame(updateVideoFrame);
      }).catch(() => {});
    } else {
      vidAudio.pause();
      flashRipple("⏸");
      updateVideoFrame();
    }
  };

  window.vcReplay = function () {
    const outro = document.getElementById("vc-outro-overlay");
    if (outro) outro.style.display = "none";
    vidAudio.currentTime = 0;
    vidAudio.play().then(() => {
      cancelAnimationFrame(vc.rafId);
      vc.rafId = requestAnimationFrame(updateVideoFrame);
    }).catch(() => {});
  };

  window.vcSkip = function (deltaSec) {
    if (!vc.open) return;
    const outro = document.getElementById("vc-outro-overlay");
    if (outro) outro.style.display = "none";
    const dur = isFinite(vidAudio.duration) ? vidAudio.duration : 999;
    vidAudio.currentTime = Math.max(0, Math.min(dur - 0.2, (vidAudio.currentTime || 0) + deltaSec));
    updateVideoFrame();
  };

  window.vcJumpScene = function (idx, ev) {
    if (ev) ev.stopPropagation();
    const data = getSceneData(vc.topicKey);
    if (!data || !data.scenes[idx]) return;
    const outro = document.getElementById("vc-outro-overlay");
    if (outro) outro.style.display = "none";
    vidAudio.currentTime = data.scenes[idx].start;
    if (vidAudio.paused) {
      vidAudio.play().catch(() => {});
    }
    cancelAnimationFrame(vc.rafId);
    vc.rafId = requestAnimationFrame(updateVideoFrame);
  };

  window.vcStepScene = function (delta) {
    const data = getSceneData(vc.topicKey);
    if (!data) return;
    const next = Math.max(0, Math.min(data.scenes.length - 1, Math.max(0, vc.sceneIdx) + delta));
    vcJumpScene(next);
  };

  window.vcSetRate = function (val) {
    const r = Math.max(0.85, Math.min(1.5, parseFloat(val) || 1));
    state.settings.ttsRate = r;
    saveState();
    vidAudio.playbackRate = r;
    vidAudio.preservesPitch = true;
  };

  window.vcToggleCC = function () {
    vc.showCC = !vc.showCC;
    const bar = document.getElementById("vc-cc-bar");
    const btn = document.getElementById("vc-cc-btn");
    if (bar) bar.classList.toggle("hidden", !vc.showCC);
    if (btn) btn.classList.toggle("on", vc.showCC);
  };

  window.vcToggleChapters = function () {
    vc.showChapters = !vc.showChapters;
    const main = document.getElementById("vc-main-area");
    const btn = document.getElementById("vc-drawer-btn");
    if (main) main.classList.toggle("with-drawer", vc.showChapters);
    if (btn) btn.classList.toggle("on", vc.showChapters);
  };

  window.vcToggleFullscreen = function () {
    const shell = document.getElementById("vc-shell");
    if (!shell) return;
    if (!document.fullscreenElement) {
      shell.requestFullscreen && shell.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen && document.exitFullscreen().catch(() => {});
    }
  };

  window.vcOpenTopicTest = function () {
    const tk = vc.topicKey;
    closeVideoClass();
    if (tk && typeof openTopicTestModal === "function") {
      openTopicTestModal(tk, "instant", false);
    }
  };

  vidAudio.addEventListener("seeked", () => {
    if (vc.open) updateVideoFrame();
  });

  vidAudio.addEventListener("ended", () => {
    cancelAnimationFrame(vc.rafId);
    if (vc.topicKey) {
      state.watchedVideos[vc.topicKey] = true;
      saveState();
    }
    updateVideoFrame();
    const outro = document.getElementById("vc-outro-overlay");
    if (outro) outro.style.display = "flex";
  });

  // Atajos de teclado dentro del Cine Video-Clase
  document.addEventListener("keydown", (e) => {
    if (!vc.open) return;
    if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return;
    if (e.key === "Escape") {
      closeVideoClass();
    } else if (e.key === " ") {
      e.preventDefault();
      vcTogglePlay();
    } else if (e.key === "ArrowRight") {
      vcSkip(5);
    } else if (e.key === "ArrowLeft") {
      vcSkip(-5);
    } else if (e.key.toLowerCase() === "n") {
      vcStepScene(1);
    } else if (e.key.toLowerCase() === "p") {
      vcStepScene(-1);
    } else if (e.key.toLowerCase() === "c") {
      vcToggleCC();
    } else if (e.key.toLowerCase() === "f") {
      vcToggleFullscreen();
    }
  });

  // ---------- Catálogo Completo de las 50 Video-Clases HD ----------
  window.openVideoHub = function (subjId = null) {
    if (subjId) state.videoHubSubject = subjId;
    state.view = "videohub";
    renderSidebar();
    renderMain();
    window.scrollTo(0, 0);
  };

  window.setVideoHubSubject = function (subjId) {
    state.videoHubSubject = subjId || "all";
    renderMain();
  };

  function renderVideoHubView() {
    const filter = state.videoHubSubject || "all";
    const manifest = window.AUDIO_STUDIO_MANIFEST || {};
    const watchedCount = Object.keys(state.watchedVideos || {}).length;

    const filterBtns = [
      `<button class="phase-pill ${filter === "all" ? "active" : ""}" onclick="setVideoHubSubject('all')">🎬 Todas (50 videos)</button>`
    ]
      .concat(
        PACK.exams.map(
          (ex) =>
            `<button class="phase-pill ${filter === ex.subjectId ? "active" : ""}" onclick="setVideoHubSubject('${ex.subjectId}')">${SUBJECT_ICONS[ex.subjectId]} ${escapeHtml(ex.shortName)}</button>`
        )
      )
      .join("");

    const cards = [];
    for (const subj of window.STUDY_DATA.subjects) {
      if (filter !== "all" && subj.id !== filter) continue;
      const col = SUBJECT_COLORS[subj.id] || "#14b8a6";
      const cover = SUBJECT_COVERS_V[subj.id];
      for (const topic of subj.topics) {
        const entry = manifest[topic.key];
        const dur = entry ? fmtT(entry.duration) : "4:30";
        const watched = !!(state.watchedVideos && state.watchedVideos[topic.key]);
        const shortT = topic.title.replace(/^Tema\s+\d+\.\s*/i, "");
        cards.push(`
          <article class="vh-card" style="--subj-color:${col}">
            <div class="vh-thumb" style="background-image: linear-gradient(180deg, rgba(4,7,17,0.18) 0%, rgba(4,7,17,0.88) 100%), url('${cover}');" onclick="openVideoClass('${topic.key}')">
              <div class="vh-thumb-top">
                <span class="vh-subj-chip">${SUBJECT_ICONS[subj.id]} T${topic.num}</span>
                ${watched ? `<span class="vh-watched-chip">✅ Visto</span>` : `<span class="vh-dur-chip">⏱ ${dur}</span>`}
              </div>
              <div class="vh-play-circle">▶</div>
              <div class="vh-thumb-bottom">
                <span>12 escenas animadas · HD</span>
                <span>${dur}</span>
              </div>
            </div>
            <div class="vh-body">
              <h4>Tema ${topic.num}. ${escapeHtml(shortT)}</h4>
              <p>${escapeHtml(subj.name)}</p>
              <div class="vh-actions">
                <button class="btn btn-primary" onclick="openVideoClass('${topic.key}')">🎬 Ver Video-Clase</button>
                <button class="btn btn-soft-cyan" onclick="openTopicTestModal('${topic.key}','instant',false)" title="Test del tema con Audio-Profesor">📝 Test</button>
              </div>
            </div>
          </article>`);
      }
    }

    return `
      <section class="hero-banner" style="background: linear-gradient(120deg, rgba(20,184,166,0.16), rgba(99,102,241,0.14)); border-color: rgba(45,212,191,0.38);">
        <div>
          <h2>🎬 Catálogo de Video-Clases Interactivas HD (50 Temas)</h2>
          <p>Cada tema explicado en formato cine 16:9 con voz neuronal HD, 12 escenas animadas, ilustraciones Gemini, diagramas SVG y subtítulos sincronizados. Progreso: <strong>${watchedCount}/50 vistas</strong>.</p>
        </div>
        <button class="btn btn-primary" onclick="openVideoClass('${state.activeTopicKey || "redes_t1"}')">▶ Reanudar Video-Clase</button>
      </section>
      <div style="display:flex; gap:0.45rem; flex-wrap:wrap; margin-bottom:1.15rem;">${filterBtns}</div>
      <div class="vh-grid">${cards.join("")}</div>
    `;
  }

  if (typeof EXTRA_VIEWS !== "undefined") {
    EXTRA_VIEWS.videohub = [renderVideoHubView, "🎬 Video-Clases HD (50)"];
  }

  // ---------- Inyectar Accesos Rápidos de Video-Clase en Tema, Dashboard y Sidebar ----------
  const _origRenderTopicFlowV42 = renderTopicFlow;
  renderTopicFlow = function () {
    let html = _origRenderTopicFlowV42();
    const tk = state.activeTopicKey || "redes_t1";
    // Añadir botón destacado "🎬 Ver Video-Clase" junto a las pestañas del tema
    html = html.replace(
      `<button class="studio-seg-btn test-launch"`,
      `<button class="studio-seg-btn video-launch" onclick="openVideoClass('${tk}')">🎬 Ver Video-Clase</button>\n            <button class="studio-seg-btn test-launch"`
    );
    return html;
  };

  const _origRenderDashboardV42 = renderDashboard;
  renderDashboard = function () {
    let html = _origRenderDashboardV42();
    const watched = Object.keys(state.watchedVideos || {}).length;
    // Añadir acceso rápido a Video-Clases en el Hero y en la barra Bento
    html = html.replace(
      `<button class="btn btn-soft-cyan" onclick="openGlobalTestModal()">📝 Test Rápido (Modal)</button>`,
      `<button class="btn btn-soft-cyan" onclick="openVideoClass('${state.activeTopicKey || "redes_t1"}')">🎬 Video-Clase HD</button>\n            <button class="btn btn-soft-cyan" onclick="openGlobalTestModal()">📝 Test Rápido (Modal)</button>`
    );
    html = html.replace(
      `<section class="bento-tools-strip">`,
      `<section class="bento-tools-strip">\n        <button class="btool" onclick="openVideoHub('all')"><span>🎬</span><div><b>Video-Clases HD</b><small>50 temas · ${watched}/50</small></div></button>`
    );
    // Añadir botón 🎬 en cada tarjeta Magazine
    html = html.replace(
      /<button class="btn" onclick="openCheatSheetView\('([^']+)'\)" title="Chuleta Express">⚡<\/button>/g,
      `<button class="btn" onclick="openVideoClass('$1_t1')" title="Ver Video-Clase HD del Tema 1">🎬</button>\n                <button class="btn" onclick="openCheatSheetView('$1')" title="Chuleta Express">⚡</button>`
    );
    return html;
  };

  const _origRenderSidebarV42 = renderSidebar;
  renderSidebar = function () {
    _origRenderSidebarV42();
    const nav = document.getElementById("nav-tree");
    if (!nav || document.getElementById("nav-video-hub-btn")) return;
    const firstSection = nav.querySelector(".nav-section-lbl");
    if (firstSection && firstSection.nextElementSibling) {
      const btn = document.createElement("button");
      btn.id = "nav-video-hub-btn";
      btn.className = `nav-special-btn ${state.view === "videohub" ? "active" : ""}`;
      btn.onclick = () => openVideoHub("all");
      btn.innerHTML = `<span>🎬</span> Video-Clases HD (50)`;
      firstSection.nextElementSibling.insertAdjacentElement("afterend", btn);
    }
  };
})();
