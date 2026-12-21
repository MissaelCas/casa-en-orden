importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyC-1z67tnLnCW7BacvQlvNAT4TzqbmTWiY",
  authDomain: "familia-f5809.firebaseapp.com",
  projectId: "familia-f5809",
  storageBucket: "familia-f5809.firebasestorage.app",
  messagingSenderId: "313427745083",
  appId: "1:313427745083:web:0f626f4ea9aeb9fb48bf1e"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.data?.title || payload.notification?.title || 'Casa en Orden';
  const body = payload.data?.body || payload.notification?.body || 'Tienes un aviso nuevo';
  const options = {
    body,
    vibrate: [300, 120, 300, 120, 500],
    requireInteraction: true,
    data: { url: payload.data?.url || './' }
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      return clients.openWindow(targetUrl);
    })
  );
});
