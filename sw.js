const CACHE_NAME = "cyberstudy-cache-v18";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=14",
  "./data.js?v=5",
  "./study_pack.js?v=5",
  "./diagrams.js?v=5",
  "./app.js?v=5",
  "./features.js?v=13",
  "./planner.js?v=5",
  "./studio.js?v=14",
  "./sync.js?v=14",
  "./redesign.js?v=13",
  "./audio_manifest.js?v=7",
  "./audio_studio.js?v=11",
  "./qa_audio_manifest.js?v=9",
  "./test_audio.js?v=12",
  "./video_classroom.js?v=11",
  "./pdf_curriculum.js?v=12",
  "./curriculum_view.js?v=13",
  "./manifest.json",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/subjects/redes.jpg",
  "./assets/subjects/forense.jpg",
  "./assets/subjects/sistemas.jpg",
  "./assets/subjects/gobierno.jpg",
  "./assets/subjects/ciberdelitos.jpg",
  "./assets/visuals/hero_academy.jpg",
  "./assets/visuals/visual_network_dmz.jpg",
  "./assets/visuals/visual_forensics_lab.jpg",
  "./assets/visuals/visual_web_ssdlc.jpg",
  "./assets/visuals/visual_governance_iso.jpg",
  "./assets/visuals/visual_gov_cia_policies.jpg",
  "./assets/visuals/visual_network_crypto_ipsec.jpg",
  "./assets/visuals/visual_cyberlaw_justice.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (event.request.url.includes("api.github.com")) return;
  // Peticiones Range de streaming van directo a red
  if (event.request.headers.has("range")) {
    event.respondWith(fetch(event.request));
    return;
  }
  // Navegación HTML siempre network-first para recibir nuevas versiones al instante sin caché obsoleta
  if (event.request.mode === "navigate" || event.request.url.endsWith("/") || event.request.url.endsWith("index.html")) {
    event.respondWith(
      fetch(event.request)
        .then((networkResp) => {
          if (networkResp && networkResp.status === 200) {
            const copy = networkResp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((networkResp) => {
          if (networkResp && networkResp.status === 200) {
            const copy = networkResp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResp;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
