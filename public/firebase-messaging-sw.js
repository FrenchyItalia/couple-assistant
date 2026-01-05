// Service Worker for Firebase Cloud Messaging
// Place this file in: public/firebase-messaging-sw.js

importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Initialize Firebase in Service Worker
firebase.initializeApp({
  apiKey: "AIzaSyDGF7ed0wOAnwNSX9HdHDf66wD2ORr-uJ0",
  authDomain: "couple-assistant-92eaa.firebaseapp.com",
  projectId: "couple-assistant-92eaa",
  storageBucket: "couple-assistant-92eaa.firebasestorage.app",
  messagingSenderId: "332582438994",
  appId: "1:332582438994:web:1e6bea4c3d55f96be12b8d",
  measurementId: "G-TPNPF0Y68T"
});

const messaging = firebase.messaging();

// Handle background messages (when app is closed/minimized)
messaging.onBackgroundMessage((payload) => {
  console.log('📬 Background Message received:', payload);

  const notificationTitle = payload.notification?.title || payload.data?.title || 'New Notification';
  const notificationOptions = {
    body: payload.notification?.body || payload.data?.body || '',
    icon: '/Coupleapp.png',
    badge: '/Coupleapp.png',
     tag: payload.data?.type || 'general',
    data: payload.data || {},
    requireInteraction: false,
    actions: [
      { action: 'open', title: 'Open' },
      { action: 'close', title: 'Dismiss' }
    ]
  };

  // Show the notification
  return self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  console.log('🔔 Notification clicked:', event);
  
  event.notification.close();

  if (event.action === 'close') {
    return;
  }

  // Open the app or focus existing window
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // If app is already open, focus it
        for (const client of clientList) {
          if (client.url.includes(self.registration.scope) && 'focus' in client) {
            return client.focus();
          }
        }
        
        // Otherwise open new window
        if (clients.openWindow) {
          const urlToOpen = event.notification.data?.screen 
            ? `/${event.notification.data.screen}`
            : '/';
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

// Service Worker activation
self.addEventListener('activate', (event) => {
  console.log('✅ Service Worker activated');
});

// Service Worker installation
self.addEventListener('install', (event) => {
  console.log('📥 Service Worker installed');
  self.skipWaiting();
});