const CACHE_NAME = "cyberstudy-cache-v8";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=4",
  "./data.js?v=4",
  "./study_pack.js?v=4",
  "./diagrams.js?v=4",
  "./app.js?v=4",
  "./features.js?v=4",
  "./planner.js?v=4",
  "./studio.js?v=4",
  "./sync.js?v=4",
  "./manifest.json",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/subjects/redes.jpg",
  "./assets/subjects/forense.jpg",
  "./assets/subjects/sistemas.jpg",
  "./assets/subjects/gobierno.jpg",
  "./assets/subjects/ciberdelitos.jpg"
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
  if (event.request.url.includes("api.github.com")) return; // Nunca cachear llamadas de sincronización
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
