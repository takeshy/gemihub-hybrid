import { activePack, savedPath } from "../site/town-storage.js";
import emptyPage from "../site/saved/nakazaki/index.html";

const htmlResponse = html => new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });

async function homepage(request) {
  const saved = await activePack().catch(() => null);
  if (self.navigator.onLine !== false) {
    const controller = new AbortController();
    // With a saved guide available, bound the wait on a connected but unresponsive network.
    const timer = saved && setTimeout(() => controller.abort(), 5000);
    try {
      return await fetch(request, { cache: "no-store", signal: controller.signal });
    } catch {
      // A device may report connectivity even though it cannot reach the town server.
    } finally { clearTimeout(timer); }
  }
  const local = saved && await saved.cache.match(savedPath + "index.html");
  if (!local) return htmlResponse(emptyPage);
  if (saved.pack.homePage) return local;
  // The first pack format used document-relative URLs for its local assets.
  return htmlResponse((await local.text()).replace(/<head>/i, '<head><base href="' + savedPath + '">'));
}

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;
  if (event.request.mode === "navigate" && (url.pathname === "/" || url.pathname === "/index.html") &&
      ["", "?online=1", "?guide=1"].includes(url.search)) {
    event.respondWith(homepage(event.request));
    return;
  }
  if (!url.pathname.startsWith(savedPath)) return;
  event.respondWith((async () => {
    const saved = await activePack().catch(() => null);
    const document = url.pathname === savedPath || url.pathname === savedPath + "index.html";
    const path = document ? savedPath + "index.html" : url.pathname;
    const local = saved && await saved.cache.match(path);
    if (local) return local;
    if (document) return htmlResponse(emptyPage);
    return new Response(null, { status: 404 });
  })());
});
