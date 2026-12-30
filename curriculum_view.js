// =====================================================================
//  curriculum_view.js — CyberStudy v5.0
//  • Temario Completo extraído de los 50 PDFs oficiales 'Material de
//    estudio' UNIR (228 secciones, 1.969 páginas)
//  • Cobertura 100% del Test (323 fichas exactas 'Sale en el Test'
//    para que NINGUNA pregunta te sorprenda)
//  • Galería Visual de 125 Figuras Oficiales del PDF + Nuevas Láminas
//    Gemini por bloque temático (Criptografía/IPsec y Gobierno CIA)
//  • Lectura en audio (🔊) de cualquier sección oficial o ficha de test
// =====================================================================

(function () {
  if (typeof window === "undefined" || !window.STUDY_DATA || !window.PDF_CURRICULUM) return;

  // Láminas conceptuales Gemini asignadas por tema exacto (máxima relevancia visual)
  const TOPIC_VISUAL_OVERRIDES = {
    redes_t6: {
      img: "assets/visuals/visual_network_crypto_ipsec.jpg",
      title: "Criptografía Aplicada, Certificados PKI (X.509) y Claves Asimétricas",
      caption: "Visualiza cómo las claves asimétricas (pública/privada) sellan certificados digitales X.509 y protegen los datos en tránsito frente a atacantes pasivos en la red."
    },
    redes_t8: {
      img: "assets/visuals/visual_network_crypto_ipsec.jpg",
      title: "Protocolos de Seguridad en Red: IPsec (AH/ESP), TLS/SSL y SSH",
      caption: "Arquitectura de túnel cifrado punto a punto: autenticación e integridad (AH) más cifrado de carga útil (ESP) en modo transporte y modo túnel."
    },
    redes_t9: {
      img: "assets/visuals/visual_network_crypto_ipsec.jpg",
      title: "Redes VPN Cifradas y Comunicaciones Seguras de Extremo a Extremo",
      caption: "Protección mediante túneles VPN blindados (IPsec/TLS) que encapsulan y cifran el tráfico corporativo frente a intercepción y análisis de tráfico."
    },
    gobierno_t1: {
      img: "assets/visuals/visual_gov_cia_policies.jpg",
      title: "Tríada CIA, Pirámide de Políticas y Clasificación de la Información",
      caption: "Pilares de la seguridad organizativa: Confidencialidad, Integridad y Disponibilidad articulados mediante políticas, estándares, procedimientos, líneas base y niveles de clasificación."
    },
    gobierno_t2: {
      img: "assets/visuals/visual_gov_cia_policies.jpg",
      title: "Gobierno Corporativo, Acuerdos SLA, Roles (CISO) y Clasificación",
      caption: "Cómo la dirección alinea la ciberseguridad con el negocio, clasifica activos por criticidad y exige niveles de servicio (SLA) medibles."
    },
    gobierno_t4: {
      img: "assets/visuals/visual_gov_cia_policies.jpg",
      title: "Programas, Procesos y Políticas de Seguridad de la Información",
      caption: "Jerarquía documental (Política general, Políticas funcionales, Estándares, Líneas Base, Directrices y Procedimientos) que convierte la estrategia en controles auditables."
    }
  };

  function highlightTerms(text) {
    let h = escapeHtml(text || "");
    h = h.replace(
      /\b((?:Art(?:s|\.)?\.?\s*\d+(?:\.\d+)?(?:\s*(?:bis|ter|CE|CP|RGPD|LEC|LSSI|LOPDGDD))?)|(?:ISO(?:\/IEC)?\s*\d{4,5}(?::\d{4})?)|(?:UNE[\s-]*(?:ISO[\s-]*)?\d{4,5}(?::\d{4})?)|(?:RD(?:-ley)?\s*\d+\/\d{4})|(?:Ley\s*(?:Orgánica\s*)?\d+\/\d{4})|(?:NIST\s*(?:SP\s*\d{3}-\d+|CSF))|(?:RFC\s*\d{4})|(?:CWE-\d+)|(?:CCN-STIC[\s-]*\w+)|(?:APP-[1-7])|(?:RGPD|LOPDGDD|NIS\s*2|LSSI-CE|eIDAS|MAGERIT|PILAR|PDCA|SGSI|SLA|CISO|SSDLC|SAST|DAST|IAST|HAST|RASP|WAF|SCA|IPsec|WPA3|WPA2|SIEM|DLP|DMZ|Kerberos|OAuth\s*2\.0|TCP\/IP|OSI|X\.800|IPTables|Keyloggers?|Phishing|SHA-256|RTO|RPO|MTD)|(?:\d+\s*(?:horas?|días?|mes(?:es)?|años?|bits?|controles?|fases?|dominios?|niveles?)))\b/g,
      `<strong class="key-hl">$1</strong>`
    );
    return h;
  }

  // Lectura rápida en voz clara de cualquier sección PDF o ficha de refuerzo de test
  let _curSecSpeaking = null;
  window.speakPdfChunk = function (btnId, encodedText) {
    if (!("speechSynthesis" in window)) return;
    if (typeof pauseStudioAudioIfPlaying === "function") pauseStudioAudioIfPlaying();
    if (typeof stopQaFeedbackAudio === "function") stopQaFeedbackAudio();

    if (_curSecSpeaking === btnId) {
      speechSynthesis.cancel();
      _curSecSpeaking = null;
      document.querySelectorAll(".pdf-spk-btn.on").forEach((b) => {
        b.classList.remove("on");
        b.textContent = "🔊 Escuchar";
      });
      return;
    }

    speechSynthesis.cancel();
    document.querySelectorAll(".pdf-spk-btn.on").forEach((b) => {
      b.classList.remove("on");
      b.textContent = "🔊 Escuchar";
    });

    const raw = decodeURIComponent(encodedText || "");
    const clean = raw
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, "")
      .replace(/→|->/g, ", hacia ")
      .replace(/≥/g, " mayor o igual a ")
      .replace(/≤/g, " menor o igual a ")
      .replace(/\bArts?\.\s*/g, "artículo ")
      .replace(/\bCP\b/g, "Código Penal")
      .replace(/\//g, " o ")
      .replace(/\s+/g, " ")
      .trim();

    _curSecSpeaking = btnId;
    const btn = document.getElementById(btnId);
    if (btn) {
      btn.classList.add("on");
      btn.textContent = "⏹ Detener";
    }

    const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
    let idx = 0;
    const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const es = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("es"));
    es.sort((a, b) => (/natural|neural|google/i.test(b.name) ? 1 : 0) - (/natural|neural|google/i.test(a.name) ? 1 : 0));

    function nextSent() {
      if (_curSecSpeaking !== btnId) return;
      if (idx >= sentences.length) {
        _curSecSpeaking = null;
        if (btn) {
          btn.classList.remove("on");
          btn.textContent = "🔊 Escuchar";
        }
        return;
      }
      const u = new SpeechSynthesisUtterance(sentences[idx++]);
      u.lang = "es-ES";
      u.rate = Math.max(0.85, Math.min(1.5, Number(state.settings.ttsRate) || 1));
      if (es[0]) u.voice = es[0];
      u.onend = () => setTimeout(nextSent, 120);
      u.onerror = () => setTimeout(nextSent, 80);
      speechSynthesis.speak(u);
    }
    nextSent();
  };

  window.toggleAllPdfSections = function (openAll) {
    document.querySelectorAll(".pdf-sec-item").forEach((det) => {
      det.open = !!openAll;
    });
  };

  function renderExamBoostBlock(topicKey, cur) {
    const boosts = (cur && cur.examConcepts) || [];
    if (!boosts.length) return "";
    return `
      <section class="pdf-boost-box">
        <div class="pdf-box-head">
          <div>
            <span class="pdf-kicker">🎯 COBERTURA 100% DEL TEST · CERO SORPRESAS</span>
            <h4>${boosts.length} Conceptos Exactos del PDF que Preguntan en el Test</h4>
            <p>Estudia estas fichas antes de abrir el test: cubren definiciones, excepciones y matices del PDF oficial que suelen caer en las preguntas.</p>
          </div>
        </div>
        <div class="pdf-boost-grid">
          ${boosts
            .map((b, i) => {
              const bid = `boost-spk-${topicKey}-${i}`;
              const payload = encodeURIComponent(`${b.title}. ${b.desc}`);
              const tag =
                b.sourceTag === "EXAMEN-EJEMPLO"
                  ? `<span class="pdf-src-pill model">🎯 Examen Modelo</span>`
                  : b.sourceTag === "ENCUESTA-DOCENTE"
                  ? `<span class="pdf-src-pill prof">📋 Encuesta Prof.</span>`
                  : `<span class="pdf-src-pill">✅ Sale en el Test</span>`;
              return `
                <article class="pdf-boost-card">
                  <div class="pdf-boost-top">
                    ${tag}
                    <button class="pdf-spk-btn" id="${bid}" onclick="speakPdfChunk('${bid}','${payload}')">🔊 Escuchar</button>
                  </div>
                  <h5>${escapeHtml(b.title)}</h5>
                  <p>${highlightTerms(b.desc)}</p>
                </article>`;
            })
            .join("")}
        </div>
      </section>`;
  }

  function renderOfficialFiguresGallery(cur) {
    const figs = (cur && cur.figures) || [];
    if (!figs.length) return "";
    return `
      <section class="pdf-figs-box">
        <div class="pdf-box-head">
          <div>
            <span class="pdf-kicker">🖼️ DIAGRAMAS ORIGINALES DEL PDF OFICIAL UNIR</span>
            <h4>Esquemas y Figuras Visuales del Temario (${figs.length} láminas · clic para ampliar)</h4>
          </div>
        </div>
        <div class="pdf-figs-grid">
          ${figs
            .map(
              (f) => `
            <figure class="pdf-fig-card" onclick="openModal('${f.img}')" title="Clic para ampliar a pantalla completa">
              <div class="pdf-fig-frame">
                <img src="${f.img}" alt="${escapeHtml(f.caption)}" />
                <span class="pdf-fig-zoom">🔍 Ampliar · p.${f.page}</span>
              </div>
              <figcaption>${escapeHtml(f.caption)}</figcaption>
            </figure>`
            )
            .join("")}
        </div>
      </section>`;
  }

  function renderFullPdfSections(topicKey, cur) {
    const secs = (cur && cur.sections) || [];
    if (!secs.length) return "";
    return `
      <section class="pdf-curriculum-box">
        <div class="pdf-box-head">
          <div>
            <span class="pdf-kicker">📚 MATERIAL DE ESTUDIO OFICIAL COMPLETO (${cur.pages} PÁGINAS PDF)</span>
            <h4>Temario Estructurado Sección por Sección (${secs.length} apartados del PDF)</h4>
            <p>Todo el contenido oficial de la carpeta <em>Material de estudio</em> limpiado y organizado por epígrafes con términos clave resaltados.</p>
          </div>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            <button class="btn btn-soft-cyan" style="padding:4px 10px; font-size:0.75rem;" onclick="toggleAllPdfSections(true)">📖 Expandir todo</button>
            <button class="btn" style="padding:4px 10px; font-size:0.75rem;" onclick="toggleAllPdfSections(false)">📁 Contraer</button>
          </div>
        </div>
        <div class="pdf-sec-list">
          ${secs
            .map((sec, i) => {
              const sid = `pdfsec-spk-${topicKey}-${i}`;
              const spoken = encodeURIComponent(`${sec.title}. ${sec.paras.join(" ")}`);
              return `
                <details class="pdf-sec-item" ${i === 0 ? "open" : ""}>
                  <summary>
                    <span class="pdf-sec-title">${escapeHtml(sec.title)}</span>
                    <span class="pdf-sec-meta">p.${sec.page}</span>
                  </summary>
                  <div class="pdf-sec-body">
                    <div style="display:flex; justify-content:flex-end; margin-bottom:0.55rem;">
                      <button class="pdf-spk-btn" id="${sid}" onclick="speakPdfChunk('${sid}','${spoken}')">🔊 Escuchar</button>
                    </div>
                    ${sec.paras.map((p) => `<p>${highlightTerms(p)}</p>`).join("")}
                  </div>
                </details>`;
            })
            .join("")}
        </div>
      </section>`;
  }

  // Envolver renderTopicFlow para inyectar el Temario PDF Completo + Cobertura 100% Test + Figuras Oficiales + Láminas Gemini específicas
  const _origRenderTopicFlowV5 = renderTopicFlow;
  renderTopicFlow = function () {
    let html = _origRenderTopicFlowV5();
    const tk = state.activeTopicKey;
    const cur = tk && window.PDF_CURRICULUM[tk];
    if (!cur) return html;

    const activeTab = state.topicStudioTab || "esencial";

    // Actualizar etiqueta de Pestaña 1 para indicar que incluye Temario PDF completo
    html = html.replace("⚡ 1. Esencial y Diagrama", "⚡ 1. Esencial + Temario PDF");

    // Inyectar en Pestaña 1: Cobertura 100% del Test + Figuras Oficiales del PDF + Temario Completo por Secciones
    if (activeTab === "esencial") {
      const injected =
        renderExamBoostBlock(tk, cur) +
        renderOfficialFiguresGallery(cur) +
        renderFullPdfSections(tk, cur);
      if (html.includes('<section class="test-modal-launcher"')) {
        html = html.replace('<section class="test-modal-launcher"', injected + '\n<section class="test-modal-launcher"');
      } else {
        html += injected;
      }
    }

    // En Pestaña 2 (Ejemplos e Ilustración): usar la nueva lámina Gemini específica si el tema tiene override + añadir figuras oficiales
    if (activeTab === "ejemplos") {
      const ov = TOPIC_VISUAL_OVERRIDES[tk];
      if (ov) {
        html = html.replace(
          /<figure class="gemini-plate-card">[\s\S]*?<\/figure>/,
          `<figure class="gemini-plate-card">
            <div class="gemini-plate-img-wrap" onclick="openModal('${ov.img}')" title="Clic para ampliar ilustración">
              <img src="${ov.img}" alt="${escapeHtml(ov.title)}" loading="lazy" />
              <span class="gemini-plate-zoom">🔍 Ampliar ilustración</span>
            </div>
            <figcaption class="gemini-plate-caption">
              <span class="gemini-plate-kicker">✨ Ilustración Conceptual Gemini · Tema Específico</span>
              <h4>${escapeHtml(ov.title)}</h4>
              <p>${escapeHtml(ov.caption)}</p>
            </figcaption>
          </figure>`
        );
      }
    }

    return html;
  };
})();
