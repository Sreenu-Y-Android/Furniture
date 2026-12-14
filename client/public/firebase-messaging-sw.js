// Shows push messages, including when the app is closed.
self.addEventListener('push', (event) => {
  const data = event.data?.json()?.data;
  if (!data?.title) return;
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: '/icon-192.png',
    data: { link: data.link },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || '/', self.location.origin);
  // Only ever open pages of this app.
  if (url.origin === self.location.origin) event.waitUntil(self.clients.openWindow(url.href));
});
