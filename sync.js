// =====================================================================
//  sync.js — Sincronización Automática en la Nube (PC ↔ Celular)
//  • Nube Privada Gratis vía GitHub Gist (auto-descubrimiento + tiempo real)
//  • Fusión Inteligente sin Pérdidas (offline en móvil + PC se combinan)
//  • Transferencia Instantánea sin Cuenta (Código / Enlace Snapshot #snapshot=)
//  • Seguridad: el token NUNCA se exporta en copias JSON ni en App Portátil
// =====================================================================

(function () {
  if (typeof window === "undefined") return;

  const SYNC_CFG_KEY = "cyberstudy_cloud_sync_cfg_v1";
  const GIST_FILENAME = "cyberstudy_progress_v1.json";
  const GIST_DESC = "CyberStudy Hub — Progreso Sincronizado (Privado)";
  const PUBLIC_APP_URL = "https://estudios-ruby.vercel.app/";
  const GH_TOKEN_URL =
    "https://github.com/settings/tokens/new?scopes=gist&description=CyberStudy-Sync-PC-Celular";

  function isLocalOrigin() {
    const h = (location.hostname || "").toLowerCase();
    return (
      !location.protocol.startsWith("http") ||
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h.startsWith("192.168.") ||
      h.startsWith("10.")
    );
  }

  function getMobileBaseUrl() {
    if (isLocalOrigin()) return PUBLIC_APP_URL;
    const p = location.pathname.endsWith("/") || location.pathname.endsWith(".html")
      ? location.pathname
      : location.pathname + "/";
    return `${location.origin}${p}`;
  }

  function showSyncToast(msg, tone = "ok") {
    let t = document.getElementById("sync-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "sync-toast";
      t.className = "sync-toast";
      document.body.appendChild(t);
    }
    t.className = `sync-toast show ${tone}`;
    t.textContent = msg;
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 4200);
  }

  let syncCfg = loadSyncCfg();
  let syncStatus = { state: syncCfg.token ? "idle" : "local", msg: "", lastAt: syncCfg.lastSyncAt || null };
  let pushTimer = null;
  let isSyncing = false;
  let pendingResync = false;
  let suppressNextPush = false;

  // ---------- Metadatos de Reinicio (Tombstones) para evitar resurrección desde la nube ----------
  state.topicResetAt = state.topicResetAt || {}; // { [topicKey]: epochMs }
  state.topicAnswerAt = state.topicAnswerAt || {}; // { [topicKey]: epochMs }
  state.globalResetAt = Number(state.globalResetAt || 0);

  const _loadPrevSyncMeta = loadState;
  loadState = function () {
    _loadPrevSyncMeta();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      state.topicResetAt = s.topicResetAt && typeof s.topicResetAt === "object" ? s.topicResetAt : {};
      state.topicAnswerAt = s.topicAnswerAt && typeof s.topicAnswerAt === "object" ? s.topicAnswerAt : {};
      state.globalResetAt = Number(s.globalResetAt || 0);
    } catch (e) {}
  };

  const _payloadPrevSyncMeta = progressPayload;
  progressPayload = function () {
    return Object.assign(_payloadPrevSyncMeta(), {
      topicResetAt: state.topicResetAt || {},
      topicAnswerAt: state.topicAnswerAt || {},
      globalResetAt: Number(state.globalResetAt || 0)
    });
  };

  function loadSyncCfg() {
    try {
      return JSON.parse(localStorage.getItem(SYNC_CFG_KEY) || "{}");
    } catch (e) {
      return {};
    }
  }

  function saveSyncCfg() {
    try {
      localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(syncCfg));
    } catch (e) {}
  }

  function getDeviceLabel() {
    const ua = navigator.userAgent || "";
    if (/Android|iPhone|iPad|Mobile/i.test(ua)) return "Celular";
    return "Computadora";
  }

  function formatTimeHHMM(isoOrMs) {
    const d = isoOrMs ? new Date(isoOrMs) : new Date();
    if (isNaN(d.getTime())) return "";
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  // ---------- Fusión Inteligente sin Pérdidas (PC + Celular) ----------
  function mergeBoolMap(a, b) {
    const out = Object.assign({}, a || {});
    for (const [k, v] of Object.entries(b || {})) {
      if (v) out[k] = true;
    }
    return out;
  }

  function mergeMaxTsMap(a, b) {
    const out = Object.assign({}, a || {});
    for (const [k, v] of Object.entries(b || {})) {
      const nv = Number(v || 0);
      if (nv > Number(out[k] || 0)) out[k] = nv;
    }
    return out;
  }

  function mergeProgress(localData, remoteData, localTs, remoteTs) {
    if (!remoteData || typeof remoteData !== "object") return localData;

    const lGlobalReset = Number(localData.globalResetAt || 0);
    const rGlobalReset = Number(remoteData.globalResetAt || 0);
    const maxGlobalReset = Math.max(lGlobalReset, rGlobalReset);

    // Si un dispositivo hizo Reinicio Total más reciente que la última actividad del otro, NO resucitar datos viejos
    if (lGlobalReset > 0 && lGlobalReset >= rGlobalReset && (remoteTs || 0) <= lGlobalReset) {
      return Object.assign({}, localData, { globalResetAt: maxGlobalReset });
    }
    if (rGlobalReset > 0 && rGlobalReset > lGlobalReset && (localTs || 0) <= rGlobalReset) {
      return Object.assign({}, remoteData, { globalResetAt: maxGlobalReset });
    }

    const remoteNewer = (remoteTs || 0) >= (localTs || 0);
    const newer = remoteNewer ? remoteData : localData;
    const older = remoteNewer ? localData : remoteData;

    const merged = Object.assign({}, older, newer);
    merged.globalResetAt = maxGlobalReset;
    merged.topicResetAt = mergeMaxTsMap(localData.topicResetAt, remoteData.topicResetAt);
    merged.topicAnswerAt = mergeMaxTsMap(localData.topicAnswerAt, remoteData.topicAnswerAt);

    merged.completedTopics = mergeBoolMap(localData.completedTopics, remoteData.completedTopics);
    merged.planDone = mergeBoolMap(localData.planDone, remoteData.planDone);
    merged.openRubrics = mergeBoolMap(localData.openRubrics, remoteData.openRubrics);
    merged.studyDaysActive = mergeBoolMap(localData.studyDaysActive, remoteData.studyDaysActive);
    merged.watchedVideos = mergeBoolMap(localData.watchedVideos, remoteData.watchedVideos);
    merged.pomoSessions = Math.max(Number(localData.pomoSessions || 0), Number(remoteData.pomoSessions || 0));

    // Respuestas de test y estado de entrega: respetar reinicios por tema (topicResetAt) sin resucitar respuestas borradas!
    const ua = {};
    const examSub = {};
    const allTopics = new Set([
      ...Object.keys(localData.userAnswers || {}),
      ...Object.keys(remoteData.userAnswers || {}),
      ...Object.keys(localData.examSubmitted || {}),
      ...Object.keys(remoteData.examSubmitted || {}),
      ...Object.keys(merged.topicResetAt || {})
    ]);
    for (const tk of allTopics) {
      const resetAt = Math.max(Number((merged.topicResetAt || {})[tk] || 0), maxGlobalReset);
      const lHas = !!(localData.userAnswers && localData.userAnswers[tk] && Object.keys(localData.userAnswers[tk]).length);
      const rHas = !!(remoteData.userAnswers && remoteData.userAnswers[tk] && Object.keys(remoteData.userAnswers[tk]).length);
      const lAnsAt = Number((localData.topicAnswerAt || {})[tk] || (lHas ? localTs || 0 : 0));
      const rAnsAt = Number((remoteData.topicAnswerAt || {})[tk] || (rHas ? remoteTs || 0 : 0));

      const localValid = lHas && (!resetAt || lAnsAt > resetAt);
      const remoteValid = rHas && (!resetAt || rAnsAt > resetAt);

      if (localValid && remoteValid) {
        ua[tk] = Object.assign({}, (older.userAnswers || {})[tk], (newer.userAnswers || {})[tk]);
        if ((localData.examSubmitted && localData.examSubmitted[tk]) || (remoteData.examSubmitted && remoteData.examSubmitted[tk])) {
          examSub[tk] = true;
        }
      } else if (localValid) {
        ua[tk] = Object.assign({}, localData.userAnswers[tk]);
        if (localData.examSubmitted && localData.examSubmitted[tk]) examSub[tk] = true;
      } else if (remoteValid) {
        ua[tk] = Object.assign({}, remoteData.userAnswers[tk]);
        if (remoteData.examSubmitted && remoteData.examSubmitted[tk]) examSub[tk] = true;
      } else {
        // Ambos anteriores al reinicio (o vacíos): mantener limpio sin resucitar respuestas viejas ni examSubmitted
        delete merged.topicAnswerAt[tk];
      }
    }
    merged.userAnswers = ua;
    merged.examSubmitted = examSub;

    // Repaso espaciado (SRS): conservar por pregunta el registro más reciente
    const srs = {};
    const allQids = new Set([...Object.keys(localData.srs || {}), ...Object.keys(remoteData.srs || {})]);
    for (const qid of allQids) {
      const sl = (localData.srs || {})[qid];
      const sr = (remoteData.srs || {})[qid];
      if (!sl) srs[qid] = sr;
      else if (!sr) srs[qid] = sl;
      else srs[qid] = (sr.last || 0) >= (sl.last || 0) ? sr : sl;
    }
    merged.srs = srs;

    // Apuntes y borradores de desarrollo: nunca borrar texto no vacío con uno vacío
    const mergeTextMap = (mOld, mNew) => {
      const out = Object.assign({}, mOld || {});
      for (const [k, v] of Object.entries(mNew || {})) {
        if (v && String(v).trim()) out[k] = v;
      }
      return out;
    };
    merged.notes = mergeTextMap(older.notes, newer.notes);
    merged.openDrafts = mergeTextMap(older.openDrafts, newer.openDrafts);

    // Posición de audio y ajustes: prevalece el más reciente
    merged.audioPos = Object.assign({}, older.audioPos || {}, newer.audioPos || {});
    merged.settings = Object.assign({ shuffle: true, ttsRate: 1, theme: "dark" }, older.settings || {}, newer.settings || {});

    return merged;
  }

  function applyMergedProgress(mergedData, remoteUpdatedAt) {
    suppressNextPush = true;
    try {
      const stamped = Object.assign({}, mergedData, { _updatedAt: Math.max(Date.now(), remoteUpdatedAt || 0) });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
      if (typeof idbSave === "function") idbSave(stamped);
      loadState();
      renderAll();
      if (typeof window.renderTestModalHook === "function") {
        const tm = document.getElementById("test-studio-modal");
        if (tm && tm.classList.contains("open")) window.renderTestModalHook();
      }
    } finally {
      suppressNextPush = false;
    }
  }

  function getLocalUpdatedAt() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return Number(raw._updatedAt || 0);
    } catch (e) {
      return 0;
    }
  }

  // ---------- Cliente GitHub Gist API (Privado, Gratis, Sin Servidor) ----------
  async function ghRequest(path, method = "GET", body = null) {
    if (!syncCfg.token) throw new Error("Sin token configurado");
    const opts = {
      method,
      headers: {
        Authorization: `Bearer ${syncCfg.token.trim()}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      }
    };
    if (body) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const resp = await fetch(`https://api.github.com${path}`, opts);
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => "");
      throw new Error(`GitHub API ${resp.status}: ${errTxt.slice(0, 120)}`);
    }
    return resp.json();
  }

  async function findOrCreateGist() {
    if (syncCfg.gistId) {
      try {
        const g = await ghRequest(`/gists/${syncCfg.gistId}`, "GET");
        if (g && g.id) return g;
      } catch (e) {
        syncCfg.gistId = "";
      }
    }
    // Buscar Gist existente de CyberStudy en la cuenta del usuario
    const list = await ghRequest("/gists?per_page=50", "GET");
    const existing = (list || []).find((g) => g.files && g.files[GIST_FILENAME]);
    if (existing) {
      syncCfg.gistId = existing.id;
      saveSyncCfg();
      return ghRequest(`/gists/${existing.id}`, "GET");
    }
    // Crear Gist PRIVADO nuevo
    const payload = {
      app: "CyberStudyHub",
      version: 3,
      updatedAt: Date.now(),
      device: getDeviceLabel(),
      data: progressPayload()
    };
    const created = await ghRequest("/gists", "POST", {
      description: GIST_DESC,
      public: false,
      files: { [GIST_FILENAME]: { content: JSON.stringify(payload) } }
    });
    syncCfg.gistId = created.id;
    syncCfg.lastSyncAt = Date.now();
    saveSyncCfg();
    return created;
  }

  function updateSyncPillUI() {
    const pill = document.getElementById("save-pill");
    if (pill) {
      pill.style.cursor = "pointer";
      pill.onclick = () => openSyncModal();
      if (!syncCfg.token) {
        pill.innerHTML = `💾 <span class="hide-lg">Local · ☁️ Conectar</span>`;
        pill.title = "Guardado local activo. Haz clic para activar sincronización PC ↔ Celular.";
        pill.className = "save-pill";
      } else if (syncStatus.state === "syncing") {
        pill.innerHTML = `🔄 <span class="hide-lg">Sincronizando...</span>`;
        pill.className = "save-pill sync-active";
      } else if (syncStatus.state === "offline" || syncStatus.state === "error") {
        pill.innerHTML = `⚠️ <span class="hide-lg">Local (reintentar)</span>`;
        pill.title = syncStatus.msg || "Sin conexión a la nube; tu progreso está seguro en local.";
        pill.className = "save-pill sync-warn";
      } else {
        const hhmm = formatTimeHHMM(syncStatus.lastAt || Date.now());
        pill.innerHTML = `☁️ <span class="hide-lg">Nube ${hhmm}</span>`;
        pill.title = `Sincronizado automáticamente entre PC y Celular (${hhmm}). Clic para opciones.`;
        pill.className = "save-pill sync-ok";
      }
    }
    const modalSt = document.getElementById("cloud-sync-status-line");
    if (modalSt) {
      if (!syncCfg.token) {
        modalSt.innerHTML = `<span style="color:var(--accent-amber)">● Solo guardado local en este dispositivo</span>`;
      } else if (syncStatus.state === "error") {
        modalSt.innerHTML = `<span style="color:var(--accent-rose)">● Error: ${escapeHtml(syncStatus.msg)}</span>`;
      } else {
        const hhmm = formatTimeHHMM(syncStatus.lastAt);
        modalSt.innerHTML = `<span style="color:var(--accent-emerald)">● Conectado a tu Nube Privada GitHub · Última sync: ${hhmm || "ahora"} (${getDeviceLabel()})</span>`;
      }
    }
  }

  async function syncWithCloud(direction = "both") {
    if (!syncCfg.token) return false;
    if (!navigator.onLine) {
      syncStatus = { state: "offline", msg: "Sin conexión a Internet", lastAt: syncCfg.lastSyncAt };
      updateSyncPillUI();
      return false;
    }
    if (isSyncing) {
      pendingResync = true;
      return false;
    }
    isSyncing = true;
    syncStatus.state = "syncing";
    updateSyncPillUI();

    try {
      const gist = await findOrCreateGist();
      const fileObj = gist && gist.files && gist.files[GIST_FILENAME];
      let remoteEnvelope = null;
      if (fileObj && fileObj.content) {
        try {
          remoteEnvelope = JSON.parse(fileObj.content);
        } catch (e) {}
      }

      const localData = progressPayload();
      const localTs = getLocalUpdatedAt() || Date.now();
      const remoteData = remoteEnvelope && remoteEnvelope.data ? remoteEnvelope.data : null;
      const remoteTs = remoteEnvelope && remoteEnvelope.updatedAt ? Number(remoteEnvelope.updatedAt) : 0;
      if (remoteTs > Number(syncCfg.lastRemoteTs || 0)) {
        syncCfg.lastRemoteTs = remoteTs;
      }

      const merged = remoteData ? mergeProgress(localData, remoteData, localTs, remoteTs) : localData;

      // Si llegaron datos nuevos desde otro dispositivo, aplicar a la vista local
      if (remoteData && (direction === "pull" || direction === "both")) {
        const localStr = JSON.stringify(localData);
        const mergedStr = JSON.stringify(merged);
        if (localStr !== mergedStr) {
          applyMergedProgress(merged, remoteTs);
        }
      }

      // Subir estado fusionado si estamos haciendo push o ambos
      if (direction === "push" || direction === "both") {
        const envelope = {
          app: "CyberStudyHub",
          version: 3,
          updatedAt: Date.now(),
          device: getDeviceLabel(),
          data: merged
        };
        await ghRequest(`/gists/${syncCfg.gistId}`, "PATCH", {
          files: { [GIST_FILENAME]: { content: JSON.stringify(envelope) } }
        });
      }

      syncCfg.lastSyncAt = Date.now();
      saveSyncCfg();
      syncStatus = { state: "ok", msg: "Sincronizado", lastAt: syncCfg.lastSyncAt };
      updateSyncPillUI();
      return true;
    } catch (e) {
      syncStatus = { state: "error", msg: e.message || String(e), lastAt: syncCfg.lastSyncAt };
      updateSyncPillUI();
      return false;
    } finally {
      isSyncing = false;
      if (pendingResync) {
        pendingResync = false;
        setTimeout(() => syncWithCloud("both"), 150);
      }
    }
  }

  function scheduleCloudPush() {
    if (!syncCfg.token || suppressNextPush) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      syncWithCloud("both");
    }, 1200);
  }

  // Encadenar saveState para marcar timestamp y disparar auto-sync en la nube
  const _savePrevSync = saveState;
  saveState = function () {
    _savePrevSync();
    try {
      const cur = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      cur._updatedAt = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cur));
    } catch (e) {}
    scheduleCloudPush();
    updateSyncPillUI();
  };

  // Hooks de marca temporal en respuestas y reinicios (impide resurrección de respuestas viejas desde Gist!)
  function stampTopicAnswer(tk) {
    if (!tk) return;
    state.topicAnswerAt = state.topicAnswerAt || {};
    const minNext = Math.max(Date.now(), Number((state.topicResetAt || {})[tk] || 0) + 1, Number(state.globalResetAt || 0) + 1);
    state.topicAnswerAt[tk] = minNext;
  }

  if (typeof answerQuestion === "function") {
    const _origAnswerQSync = answerQuestion;
    answerQuestion = function (topicKey, qNum, letter) {
      stampTopicAnswer(topicKey);
      return _origAnswerQSync(topicKey, qNum, letter);
    };
  }

  if (typeof submitTopicExam === "function") {
    const _origSubmitExamSync = submitTopicExam;
    submitTopicExam = function (topicKey) {
      stampTopicAnswer(topicKey);
      return _origSubmitExamSync(topicKey);
    };
  }

  if (typeof answerSimulacro === "function") {
    const _origAnswerSimSync = answerSimulacro;
    answerSimulacro = function (i, letter) {
      try {
        const qid = state.simulacro && state.simulacro.qids && state.simulacro.qids[i];
        if (qid && qid.includes(":")) stampTopicAnswer(qid.split(":")[0]);
      } catch (e) {}
      return _origAnswerSimSync(i, letter);
    };
  }

  if (typeof resetTopicTest === "function") {
    const _origResetTopicSync = resetTopicTest;
    resetTopicTest = function (topicKey) {
      state.topicResetAt = state.topicResetAt || {};
      state.topicAnswerAt = state.topicAnswerAt || {};
      // Superar incluso posibles desfases de reloj con el último snapshot remoto
      const resetTs = Math.max(Date.now(), Number(syncCfg.lastRemoteTs || 0) + 1000, Number(state.topicAnswerAt[topicKey] || 0) + 1);
      state.topicResetAt[topicKey] = resetTs;
      delete state.topicAnswerAt[topicKey];
      const res = _origResetTopicSync(topicKey);
      if (syncCfg.token) {
        clearTimeout(pushTimer);
        syncWithCloud("both");
      }
      return res;
    };
  }

  if (typeof resetAllProgress === "function") {
    const _origResetAllSync = resetAllProgress;
    resetAllProgress = function () {
      const res = _origResetAllSync();
      // Confirmar que el usuario aceptó el confirm() y se vaciaron las respuestas
      if (Object.keys(state.userAnswers || {}).length === 0 && Object.keys(state.completedTopics || {}).length === 0) {
        const resetTs = Math.max(Date.now(), Number(syncCfg.lastRemoteTs || 0) + 1000);
        state.globalResetAt = resetTs;
        state.topicResetAt = {};
        state.topicAnswerAt = {};
        saveState();
        if (syncCfg.token) {
          clearTimeout(pushTimer);
          syncWithCloud("both");
        }
      }
      return res;
    };
  }

  // Exponer mergeProgress solo para diagnósticos/pruebas unitarias
  window.__cyberMergeProgress = mergeProgress;

  // ---------- Transferencia Instantánea sin Cuenta (Snapshot Comprimido #snapshot=) ----------
  function toBase64Url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(str) {
    const pad = "=".repeat((4 - (str.length % 4)) % 4);
    const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function encodeSnapshot(dataObj) {
    const jsonBytes = new TextEncoder().encode(JSON.stringify({ t: Date.now(), d: dataObj }));
    if (typeof CompressionStream !== "undefined") {
      const cs = new CompressionStream("gzip");
      const writer = cs.writable.getWriter();
      writer.write(jsonBytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return "CSZ1:" + toBase64Url(new Uint8Array(buf));
    }
    return "CSB1:" + toBase64Url(jsonBytes);
  }

  async function decodeSnapshot(code) {
    const clean = String(code || "").trim();
    if (clean.startsWith("CSZ1:") && typeof DecompressionStream !== "undefined") {
      const bytes = fromBase64Url(clean.slice(5));
      const ds = new DecompressionStream("gzip");
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const txt = await new Response(ds.readable).text();
      return JSON.parse(txt);
    }
    if (clean.startsWith("CSB1:")) {
      const bytes = fromBase64Url(clean.slice(5));
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    throw new Error("Código de progreso no reconocido");
  }

  // Detectar enlace de snapshot (#snapshot=...) o vinculación (#cloudpair=...) al abrir en celular
  async function checkIncomingHashSync() {
    const hash = window.location.hash || "";
    if (!hash) return;
    if (hash.startsWith("#snapshot=")) {
      const code = decodeURIComponent(hash.slice(10));
      try {
        const parsed = await decodeSnapshot(code);
        if (parsed && parsed.d) {
          const merged = mergeProgress(progressPayload(), parsed.d, getLocalUpdatedAt(), parsed.t || Date.now());
          applyMergedProgress(merged, parsed.t || Date.now());
          history.replaceState(null, "", window.location.pathname + window.location.search);
          showSyncToast("✅ ¡Progreso transferido y fusionado en este dispositivo!", "ok");
        }
      } catch (e) {
        console.warn("Snapshot inválido:", e);
        showSyncToast("⚠️ El enlace de progreso estaba incompleto o dañado.", "warn");
      }
    } else if (hash.startsWith("#cloudpair=")) {
      try {
        const raw = new TextDecoder().decode(fromBase64Url(decodeURIComponent(hash.slice(11))));
        const cfg = JSON.parse(raw);
        if (cfg && cfg.token) {
          syncCfg = { token: cfg.token, gistId: cfg.gistId || "", lastSyncAt: 0 };
          saveSyncCfg();
          history.replaceState(null, "", window.location.pathname + window.location.search);
          const ok = await syncWithCloud("both");
          showSyncToast(
            ok
              ? "☁️ ¡Celular y PC vinculados en tiempo real! Todo tu avance se sincroniza automáticamente."
              : "⚠️ Vinculación guardada; pulsa ☁️ cuando tengas conexión para sincronizar.",
            ok ? "ok" : "warn"
          );
        }
      } catch (e) {}
    }
  }

  // ---------- Acciones UI del Modal de Sincronización PC ↔ Celular ----------
  window.openSyncModal = function () {
    ensureSyncModal();
    renderSyncModalBody();
    const m = document.getElementById("sync-modal");
    if (m) m.classList.add("open");
  };

  window.closeSyncModal = function () {
    const m = document.getElementById("sync-modal");
    if (m) m.classList.remove("open");
  };

  window.connectGitHubCloudSync = async function () {
    const inp = document.getElementById("gh-sync-token-input");
    const token = inp ? inp.value.trim() : "";
    if (!token || token.length < 15) {
      alert("Pega tu Personal Access Token de GitHub (empieza por ghp_ o github_pat_) con permiso 'gist'.");
      return;
    }
    syncCfg = { token, gistId: "", lastSyncAt: 0 };
    saveSyncCfg();
    const ok = await syncWithCloud("both");
    renderSyncModalBody();
    if (ok) {
      alert("✅ ¡Nube Privada conectada! Todo lo que hagas en tu PC o celular se sincronizará automáticamente.");
    } else {
      alert("❌ No se pudo conectar con GitHub. Verifica que el token tenga marcado el permiso 'gist'. Detalle: " + syncStatus.msg);
    }
  };

  window.triggerManualCloudSync = async function () {
    const ok = await syncWithCloud("both");
    renderSyncModalBody();
    if (!ok) alert("⚠️ No se pudo sincronizar ahora: " + (syncStatus.msg || "sin conexión"));
  };

  window.disconnectCloudSync = function () {
    if (!confirm("¿Desconectar este dispositivo de la nube? (Tu progreso local NO se borrará)")) return;
    syncCfg = {};
    localStorage.removeItem(SYNC_CFG_KEY);
    syncStatus = { state: "local", msg: "", lastAt: null };
    updateSyncPillUI();
    renderSyncModalBody();
  };

  function buildMobilePairLink() {
    const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify({ token: syncCfg.token, gistId: syncCfg.gistId || "" })));
    return `${getMobileBaseUrl()}#cloudpair=${encoded}`;
  }

  window.copyPublicVercelUrl = function () {
    navigator.clipboard.writeText(PUBLIC_APP_URL).then(() => {
      showSyncToast("✅ URL de Vercel copiada: " + PUBLIC_APP_URL, "ok");
    });
  };

  window.copyMobilePairLink = function () {
    if (!syncCfg.token) return alert("Primero conecta tu Nube Privada en el Paso 1.");
    const link = buildMobilePairLink();
    navigator.clipboard.writeText(link).then(() => {
      showSyncToast("✅ Enlace privado hacia Vercel copiado. Ábrelo en tu celular para vincularlo en 1 toque.", "ok");
    });
  };

  window.whatsappMobilePairLink = function () {
    if (!syncCfg.token) return alert("Primero conecta tu Nube Privada en el Paso 1.");
    const link = buildMobilePairLink();
    const msg = `📱 Abre este enlace privado en tu celular para sincronizar CyberStudy (PC ↔ Celular) automáticamente:\n\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  };

  window.emailMobilePairLink = function () {
    if (!syncCfg.token) return alert("Primero conecta tu Nube Privada en el Paso 1.");
    const link = buildMobilePairLink();
    const to = (state.userEmail || "dismardxy@gmail.com").trim();
    const subject = "📱 Enlace privado para sincronizar CyberStudy en mi celular";
    const body = `Abre este enlace en el navegador de tu celular (Chrome/Safari) para vincular automáticamente tu progreso de CyberStudy (${PUBLIC_APP_URL}) con tu computadora:\n\n${link}\n\n⚠️ Enlace privado personal: no lo compartas con nadie.`;
    window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, "_blank");
  };

  window.copyQuickSnapshotLink = async function () {
    const code = await encodeSnapshot(progressPayload());
    const link = `${getMobileBaseUrl()}#snapshot=${encodeURIComponent(code)}`;
    await navigator.clipboard.writeText(link);
    showSyncToast("✅ Enlace rápido a Vercel copiado. Ábrelo en tu celular para fusionar tu avance al instante.", "ok");
  };

  window.whatsappQuickSnapshotLink = async function () {
    const code = await encodeSnapshot(progressPayload());
    const link = `${getMobileBaseUrl()}#snapshot=${encodeURIComponent(code)}`;
    const msg = `📲 Mi avance actual de CyberStudy UNIR (abre este enlace en el celular para sincronizarlo):\n\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  };

  window.emailQuickSnapshotLink = async function () {
    const code = await encodeSnapshot(progressPayload());
    const link = `${getMobileBaseUrl()}#snapshot=${encodeURIComponent(code)}`;
    const to = (state.userEmail || "dismardxy@gmail.com").trim();
    const subject = "📲 Mi progreso actual de CyberStudy UNIR (Abrir en celular)";
    const body = `Abre este enlace en tu celular para cargar y fusionar todo tu progreso actual en ${PUBLIC_APP_URL}:\n\n${link}`;
    window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, "_blank");
  };

  window.copyQuickSnapshotCode = async function () {
    const code = await encodeSnapshot(progressPayload());
    await navigator.clipboard.writeText(code);
    showSyncToast("✅ Código de progreso copiado. Pégalo en el otro dispositivo y pulsa «Importar y Fusionar».", "ok");
  };

  window.importQuickSnapshotCode = async function () {
    const inp = document.getElementById("quick-snap-input");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return alert("Pega un código CSZ1:... o enlace #snapshot=...");
    const code = raw.includes("#snapshot=") ? decodeURIComponent(raw.split("#snapshot=")[1]) : raw;
    try {
      const parsed = await decodeSnapshot(code);
      if (!parsed || !parsed.d) throw new Error("Formato vacío");
      const merged = mergeProgress(progressPayload(), parsed.d, getLocalUpdatedAt(), parsed.t || Date.now());
      applyMergedProgress(merged, parsed.t || Date.now());
      alert("✅ ¡Progreso fusionado correctamente sin perder avances!");
      closeSyncModal();
    } catch (e) {
      alert("❌ Código inválido: " + e.message);
    }
  };

  function ensureSyncModal() {
    if (document.getElementById("sync-modal")) return;
    const div = document.createElement("div");
    div.id = "sync-modal";
    div.className = "modal-overlay";
    div.onclick = (e) => {
      if (e.target === div) closeSyncModal();
    };
    div.innerHTML = `
      <div class="install-modal-card" style="max-width:720px;">
        <div class="install-modal-header">
          <h3>☁️ Sincronización Automática PC ↔ Celular</h3>
          <button class="btn" onclick="closeSyncModal()">✕</button>
        </div>
        <div id="sync-modal-body"></div>
      </div>`;
    document.body.appendChild(div);
  }

  function renderSyncModalBody() {
    const body = document.getElementById("sync-modal-body");
    if (!body) return;
    const connected = !!syncCfg.token;
    const hhmm = formatTimeHHMM(syncStatus.lastAt);
    const localNote = isLocalOrigin()
      ? `<div class="sync-vercel-banner">
           <div>
             <strong>🌐 App Web Móvil y PC configurada en Vercel:</strong>
             <a href="${PUBLIC_APP_URL}" target="_blank" rel="noopener">${PUBLIC_APP_URL}</a>
             <small>Todos los enlaces de vinculación y progreso que generes aquí apuntan automáticamente a tu web de Vercel para abrirse directo en tu celular.</small>
           </div>
           <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
             <a class="btn btn-soft-cyan" style="text-decoration:none; padding:4px 10px; font-size:0.75rem;" href="${PUBLIC_APP_URL}" target="_blank" rel="noopener">🚀 Abrir Vercel</a>
             <button class="btn" style="padding:4px 10px; font-size:0.75rem;" onclick="copyPublicVercelUrl()">📋 Copiar URL</button>
           </div>
         </div>`
      : `<div class="sync-vercel-banner">
           <div>
             <strong>📱 Web Móvil Activa:</strong> <code>${escapeHtml(getMobileBaseUrl())}</code>
             <small>En celular: toca <em>Menú (⋮) → Instalar aplicación</em> (Android) o <em>Compartir → Añadir a pantalla de inicio</em> (iPhone) para tenerla como app.</small>
           </div>
         </div>`;

    body.innerHTML = `
      ${localNote}
      <p id="cloud-sync-status-line" style="font-size:0.86rem; font-weight:700; margin-bottom:0.9rem;">
        ${
          connected
            ? `<span style="color:var(--accent-emerald)">● Conectado a tu Nube Privada GitHub · Última sync: ${hhmm || "ahora"} (${getDeviceLabel()})</span>`
            : `<span style="color:var(--accent-amber)">● Actualmente en modo solo local — conecta la Nube abajo o envía un enlace rápido a ${PUBLIC_APP_URL}</span>`
        }
      </p>

      <div class="install-options-list">
        <div class="install-option-item" style="flex-direction:column; align-items:stretch; gap:0.75rem;">
          <div>
            <h4>1. ☁️ Sincronización Automática en Tiempo Real PC ↔ Celular (Recomendado · Gratis)</h4>
            <p style="max-width:none;">Guarda tu avance en un <strong>GitHub Gist privado</strong> de tu propia cuenta. Todo lo que hagas en <strong>${PUBLIC_APP_URL}</strong> desde tu celular o desde tu PC (tests, cronograma, apuntes, videos vistos y audio) se sincroniza automáticamente en ambos dispositivos.</p>
          </div>
          ${
            connected
              ? `
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="triggerManualCloudSync()">🔄 Sincronizar ahora</button>
              <button class="btn btn-success" onclick="whatsappMobilePairLink()">💬 Enviar enlace a mi WhatsApp</button>
              <button class="btn btn-soft-cyan" onclick="emailMobilePairLink()">📧 Enviar a mi Gmail (${escapeHtml(state.userEmail || "dismardxy@gmail.com")})</button>
              <button class="btn" onclick="copyMobilePairLink()">📋 Copiar enlace móvil</button>
              <button class="btn" style="color:var(--accent-rose); border-color:rgba(244,63,94,0.4);" onclick="disconnectCloudSync()">🔌 Desconectar</button>
            </div>
            <small style="color:var(--text-muted)">💡 Abre ese enlace en tu celular (${PUBLIC_APP_URL}) una sola vez y quedará sincronizado para siempre. Gist ID: <code>${escapeHtml(syncCfg.gistId || "pendiente")}</code></small>
          `
              : `
            <ol class="story-steps" style="font-size:0.82rem; margin-top:0;">
              <li>Haz clic en <a href="${GH_TOKEN_URL}" target="_blank" rel="noopener" style="color:var(--accent-cyan); font-weight:700;">Crear Token GitHub Gist (1 clic)</a> (ya viene marcado solo el permiso <code>gist</code>), elige vencimiento «90 days» y pulsa <strong>Generate token</strong>.</li>
              <li>Pega el token aquí abajo y pulsa <strong>Conectar Nube</strong>. Al instante aparecerán los botones para enviarte el enlace de 1 toque por <strong>WhatsApp</strong> o <strong>Gmail</strong> directo a <code>${PUBLIC_APP_URL}</code>.</li>
            </ol>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <input id="gh-sync-token-input" type="password" class="gl-search" placeholder="Pega aquí tu token ghp_... o github_pat_..." />
              <button class="btn btn-primary" onclick="connectGitHubCloudSync()">☁️ Conectar Nube</button>
            </div>
          `
          }
        </div>

        <div class="install-option-item" style="flex-direction:column; align-items:stretch; gap:0.65rem;">
          <div>
            <h4>2. ⚡ Pasar Avance al Celular SIN Token ni Cuenta (Enlace Directo a Vercel)</h4>
            <p style="max-width:none;">Envía tu progreso actual en un enlace hacia <strong>${PUBLIC_APP_URL}</strong> por WhatsApp o correo: al abrirlo en el celular se <strong>fusiona automáticamente</strong> sin borrar nada.</p>
          </div>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <button class="btn btn-success" onclick="whatsappQuickSnapshotLink()">💬 Enviar al Celular (WhatsApp)</button>
            <button class="btn btn-soft-cyan" onclick="emailQuickSnapshotLink()">📧 Enviar a mi Gmail</button>
            <button class="btn" onclick="copyQuickSnapshotLink()">🔗 Copiar Enlace Vercel</button>
            <button class="btn" onclick="copyQuickSnapshotCode()">📋 Copiar Código</button>
            <button class="btn" onclick="exportProgress()">💾 .json</button>
            <button class="btn" onclick="importProgress()">📂 Cargar .json</button>
          </div>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <input id="quick-snap-input" type="text" class="gl-search" placeholder="Pega aquí un código CSZ1:... o enlace #snapshot=..." />
            <button class="btn btn-primary" onclick="importQuickSnapshotCode()">📥 Importar y Fusionar</button>
          </div>
        </div>
      </div>
    `;
  }

  // Añadir botón directo "☁️ Sincronizar PC ↔ Celular" en el Sidebar
  const _sidebarPrevSync = renderSidebar;
  renderSidebar = function () {
    _sidebarPrevSync();
    const backupDiv = document.querySelector("#nav-tree .nav-backup");
    if (backupDiv && !document.getElementById("nav-cloud-sync-btn")) {
      const label = syncCfg.token ? "Nube Activa (PC ↔ Móvil)" : "Sincronizar PC ↔ Celular";
      backupDiv.insertAdjacentHTML(
        "beforebegin",
        `<button id="nav-cloud-sync-btn" class="nav-special-btn" style="border:1px solid rgba(16,185,129,0.35); background:rgba(16,185,129,0.08); color:var(--accent-emerald);" onclick="openSyncModal()">
          <span>☁️</span> ${label}
        </button>`
      );
    }
  };

  // Arranque y auto-sincronización al volver a la pestaña, recibir hash o recuperar red
  window.addEventListener("DOMContentLoaded", () => {
    updateSyncPillUI();
    setTimeout(checkIncomingHashSync, 90);
    if (syncCfg.token) {
      setTimeout(() => syncWithCloud("both"), 400);
    }
  });

  window.addEventListener("hashchange", () => {
    checkIncomingHashSync();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && syncCfg.token) syncWithCloud("both");
  });

  window.addEventListener("online", () => {
    if (syncCfg.token) syncWithCloud("both");
  });

  setInterval(() => {
    if (!document.hidden && syncCfg.token) syncWithCloud("both");
  }, 60000);
})();
