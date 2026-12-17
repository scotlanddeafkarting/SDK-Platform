/* SDK Platform service worker: shows push notifications and opens the right page when tapped.
   No caching / offline: pages always come from the server. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Scotland Deaf Karting';
  const url = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/portal';
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: data.tag || undefined,
        data: { url },
      }),
      // Number on the app icon (iPhone home screen / supported Android launchers).
      self.navigator && 'setAppBadge' in self.navigator ? self.navigator.setAppBadge().catch(() => {}) : Promise.resolve(),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/portal', self.location.origin).href;
  event.waitUntil(
    (async () => {
      if (self.navigator && 'clearAppBadge' in self.navigator) await self.navigator.clearAppBadge().catch(() => {});
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) {
        if (new URL(c.url).origin === self.location.origin && 'navigate' in c) {
          await c.focus();
          return c.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
