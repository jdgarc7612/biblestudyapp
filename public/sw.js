// Omeora's service worker: shows reminder notifications (supabase/functions/push) and opens the
// right screen when one is tapped. It caches nothing but the last tapped reminder; the app loads as it always has.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Omeora";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag ? `omeora-${data.tag}` : data.kind ? `omeora-${data.kind}` : "omeora",
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
    })
  );
});

// iPhone's Home Screen app can ignore the address it's asked to open, or reload on a navigate.
// So the tap is also left in a small cache, and the app opens it itself (lib/push.ts).
const OPEN_CACHE = "omeora-open";
const OPEN_KEY = "/__omeora-open";

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url || "/";
  const url = new URL(path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(OPEN_CACHE);
        await cache.put(OPEN_KEY, new Response(JSON.stringify({ url: path, at: Date.now() })));
      } catch {
        // The app still gets the message or the address below.
      }
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        await open.focus().catch(() => {});
        open.postMessage({ type: "omeora-open", url: path });
        return;
      }
      await self.clients.openWindow(url);
    })()
  );
});
