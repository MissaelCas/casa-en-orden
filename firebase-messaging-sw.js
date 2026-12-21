importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyC-1z67tnLnCW7BacvQlvNAT4TzqbmTWiY",
  authDomain: "familia-f5809.firebaseapp.com",
  projectId: "familia-f5809",
  storageBucket: "familia-f5809.firebasestorage.app",
  messagingSenderId: "313427745083",
  appId: "1:313427745083:web:0f626f4ea9aeb9fb48bf1e",
  measurementId: "G-GEBWP2M2DP"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || 'Casa en Orden';
  const body = payload.notification?.body || payload.data?.body || 'Tienes una tarea pendiente.';

  self.registration.showNotification(title, {
    body,
    icon: './icon-192.png',
    badge: './icon-192.png',
    vibrate: [300, 120, 300, 120, 500],
    requireInteraction: true,
    renotify: true,
    tag: 'casa-en-orden-push',
    data: { url: './' },
    actions: [
      { action: 'open', title: '👀 Ver tarea' }
    ]
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow('./');
    })
  );
});