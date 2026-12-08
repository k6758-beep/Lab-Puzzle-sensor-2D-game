/* 正修五專招生小遊戲：離線用的 Service Worker（6 個 repo 共用同一份，不用修改）
   第一次有網路時打開遊戲，就會把遊戲存進手機；之後沒有網路也能玩。
   遊戲：先用手機裡存的版本（打開很快），同時在背景檢查有沒有新版本，下次打開就是新版本。
   字型、手勢 AI 模型：第一次下載後存起來，之後直接用存好的。 */
const VER = "2026-12-08";
const SCOPE = self.registration.scope;                       // 例如 https://k6758-beep.github.io/Lab-Puzzle-3D-6/
const PATH = new URL(SCOPE).pathname;
const APP = "csu5-app:" + PATH + ":" + VER;                  // 每個遊戲自己的空間（6 個遊戲在同一個網域，不能共用）
const EXT = "csu5-ext-v1";                                    // 字型、AI 模型（6 個遊戲共用）
const AI = new URL(location.href).searchParams.get("ai") === "1";
const CORE = ["./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0";
const AI_FILES = [MP + "/vision_bundle.mjs", MP + "/wasm/vision_wasm_internal.js", MP + "/wasm/vision_wasm_internal.wasm",
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task"];
const isExt = u => u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com" ||
  u.href.startsWith(MP) || u.href.startsWith("https://storage.googleapis.com/mediapipe-models/");

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(APP);
    await c.addAll(CORE.map(u => new Request(u, { cache: "reload" })));
    if (AI) { /* 手勢版：先把 AI 程式和模型存起來（約 20 MB）；失敗也沒關係，第一次用到時會再存 */
      const x = await caches.open(EXT);
      await Promise.all(AI_FILES.map(async u => { try { if (!(await x.match(u))) { const r = await fetch(u, { mode: "cors" }); if (r.ok) await x.put(u, r); } } catch (err) {} }));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("csu5-app:" + PATH + ":") && k !== APP) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.href.startsWith(SCOPE)) {
    const key = req.mode === "navigate" ? new Request(SCOPE) : req;
    e.respondWith((async () => {
      const c = await caches.open(APP), hit = await c.match(key, { ignoreSearch: true });
      const net = fetch(req).then(r => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => null);
      e.waitUntil(net);
      return hit || (await net) || new Response("<h2 style='font-family:sans-serif;padding:24px'>目前沒有網路，而且這支手機還沒存過這個遊戲。請連上網路後再打開一次。</h2>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    })());
  } else if (isExt(u)) {
    e.respondWith((async () => {
      const c = await caches.open(EXT), hit = await c.match(req, { ignoreVary: true }) || await c.match(u.href, { ignoreVary: true });
      if (hit) return hit;
      try { const r = await fetch(req); if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }
      catch (err) { return Response.error(); }
    })());
  }
});
