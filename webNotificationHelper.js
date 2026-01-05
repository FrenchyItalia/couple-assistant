import { Platform } from 'react-native';

const VAPID_KEY = 'BE3-_08yOkY0Bo6IaErvvKJa52KXpik1ttAjBW3d6ez6V2Eq6DoEGnMc88y0sfX2uBypZwPCUjP9pgAsIT_5bVg';

// Request notification permission and get token (WEB ONLY)
export async function requestWebNotificationPermission() {
  // Only run on web platform
  if (Platform.OS !== 'web') {
    console.log('Web notifications only available on web platform');
    return null;
  }

  try {
    // Check if notifications are supported
    if (!('Notification' in window)) {
      console.log('This browser does not support notifications');
      return null;
    }

    // Check if service workers are supported
    if (!('serviceWorker' in navigator)) {
      console.log('Service workers not supported');
      return null;
    }

    // Request permission
    const permission = await Notification.requestPermission();
    
    if (permission === 'granted') {
      console.log('Notification permission granted');
      
      // Dynamically import Firebase messaging modules (only on web)
      const { getToken } = await import('firebase/messaging');
      const { messaging } = await import('./firebaseConfig');

      if (!messaging) {
        console.log('Firebase messaging not initialized yet');
        return null;
      }

      // Register service worker
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      
      // Get FCM token
      const token = await getToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration
      });

      if (token) {
        console.log('FCM Token:', token);
        return token;
      } else {
        console.log('No registration token available');
        return null;
      }
    } else {
      console.log('Notification permission denied');
      return null;
    }
  } catch (error) {
    console.error('Error getting notification permission:', error);
    return null;
  }
}

// Listen for foreground messages (WEB ONLY)
export function listenForMessages(callback) {
  // Only run on web platform
  if (Platform.OS !== 'web') {
    console.log('Message listening only available on web platform');
    return () => {};
  }

  try {
    // Dynamically import Firebase messaging
    import('firebase/messaging').then(({ onMessage }) => {
      import('./firebaseConfig').then(({ messaging }) => {
        if (!messaging) {
          console.log('Firebase messaging not initialized yet');
          return;
        }

        onMessage(messaging, (payload) => {
          console.log('Foreground message received:', payload);
          
          // Show notification even when app is open
          if (Notification.permission === 'granted') {
            new Notification(payload.notification.title, {
              body: payload.notification.body,
              icon: '/icon.png',
              badge: '/badge.png',
            });
          }
          
          // Call callback if provided
          if (callback) {
            callback(payload);
          }
        });
      });
    });

    return () => {
      console.log('Unsubscribed from messages');
    };
  } catch (error) {
    console.error('Error listening for messages:', error);
    return () => {};
  }
}

// Send notification (call this when message is sent)
export async function sendWebNotification(title, body, fcmToken) {
  // This would typically be done from a backend
  // For now, we'll trigger it client-side
  // Note: In production, you'd call your backend API which then
  // uses Firebase Admin SDK to send to specific token
  console.log('Would send notification:', { title, body, to: fcmToken });
}