/* Service worker of the SchildiApp web app: shows push notifications for new chat messages
 * (sent by the server, see server/pb_hooks/push.pb.js) and opens the chat when one is tapped.
 * It caches nothing, so the app always loads fresh. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/**
 * Safari (macOS, and iPhone/iPad home-screen apps) ends the subscription after a few pushes that
 * show no notification, also while the app is in front. So there every push shows one.
 */
const appleWebKit = /AppleWebKit/.test(self.navigator.userAgent) && !/Chrome|Chromium|Edg|Android/.test(self.navigator.userAgent);

/** The web app's address for a path like "/chat/abc", below this worker's scope (e.g. /SchildiApp/). */
const appUrl = (path) => new URL(String(path || '/').replace(/^\//, ''), self.registration.scope).href;

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { title: 'SchildiApp', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      // The app is open and in front: the message shows up there anyway
      if (!appleWebKit && windows.some((w) => w.focused && w.visibilityState === 'visible')) return undefined;
      return self.registration.showNotification(data.title || 'SchildiApp', {
        body: data.body || '',
        tag: data.tag,
        renotify: !!data.tag,
        icon: appUrl('/icon-192.png'),
        badge: appUrl('/icon-192.png'),
        data: { url: appUrl(data.path) },
      });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || appUrl('/');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      if (open) return open.focus().then((w) => (w && 'navigate' in w ? w.navigate(url) : undefined));
      return self.clients.openWindow(url);
    }),
  );
});
