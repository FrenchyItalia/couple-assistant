import { messaging, db } from './firebaseConfig';
import { getToken, onMessage } from "firebase/messaging";
import { doc, updateDoc, arrayUnion, getDoc } from 'firebase/firestore';
import Storage from './storage';

/**
 * YOUR VAPID KEY:
 * Get this from Firebase Console -> Project Settings -> Cloud Messaging -> Web Push certificates.
 */
const VAPID_KEY = "BE3-_08yOkY0Bo6IaErvvKJa52KXpik1ttAjBW3d6ez6V2Eq6DoEGnMc88y0sfX2uBypZwPCUjP9pgAsIT_5bVg";

/**
 * Initialize notifications when the app starts
 * Call this from your App.js or main component
 */
export async function initializeNotifications(householdId) {
  try {
    console.log('🔔 Initializing notifications...');

    // Check if browser supports notifications
    if (!('Notification' in window)) {
      console.log('❌ This browser does not support notifications');
      return false;
    }

    // Check if service worker is supported
    if (!('serviceWorker' in navigator)) {
      console.log('❌ Service Worker not supported');
      return false;
    }

    // Request permission if not already granted
    let permission = Notification.permission;
    
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      console.log('⚠️ Notification permission denied');
      return false;
    }

    console.log('✅ Notification permission granted');

    // Register for push notifications
    const token = await registerForPushNotifications(householdId);
    
    if (token) {
      // Set up foreground message listener
      setupForegroundMessageListener();
      console.log('✅ Notifications fully initialized');
      return true;
    }

    return false;
  } catch (error) {
    console.error('❌ Error initializing notifications:', error);
    return false;
  }
}

/**
 * Registers the device for push notifications.
 * Saves the browser's FCM token to Firestore.
 */
export async function registerForPushNotifications(householdId) {
  try {
    console.log('📝 Registering for push notifications...');

    // Check if we already have a token
    const existingToken = await Storage.getItem('push_token');
    
    // Get the FCM token
    const token = await getToken(messaging, { 
      vapidKey: VAPID_KEY 
    });

    console.log('🎫 FCM Token obtained:', token ? 'Yes' : 'No');

    if (token && householdId) {
      // Only update if token changed
      if (token !== existingToken) {
        console.log('💾 Saving new token to Firestore...');
        
        const householdRef = doc(db, 'households', householdId);
        await updateDoc(householdRef, {
          fcmTokens: arrayUnion(token)
        });

        // Save locally
        await Storage.setItem('push_token', token);
        console.log('✅ FCM Token saved to household');
      } else {
        console.log('ℹ️ Token unchanged, skipping update');
      }

      return token;
    } else {
      console.log('⚠️ Missing token or householdId');
      return null;
    }
  } catch (error) {
    console.error('❌ Error registering for push notifications:', error);
    
    // Provide more specific error messages
    if (error.code === 'messaging/permission-blocked') {
      console.log('🚫 User has blocked notifications. Please enable in browser settings.');
    } else if (error.code === 'messaging/registration-token-not-registered') {
      console.log('⚠️ Registration token not registered. Clearing cache...');
      await Storage.removeItem('push_token');
    }
    
    return null;
  }
}

/**
 * Setup listener for foreground messages (when app is open)
 * This displays notifications even when the user is actively using the app
 */
export function setupForegroundMessageListener() {
  try {
    onMessage(messaging, (payload) => {
      console.log('📬 Foreground message received:', payload);

      const notificationTitle = payload.notification?.title || 'New Notification';
      const notificationOptions = {
        body: payload.notification?.body || '',
        icon: payload.notification?.icon || '/favicon.ico',
        badge: '/favicon.ico',
        tag: payload.data?.type || 'general',
        requireInteraction: false,
        data: payload.data
      };

      // Show browser notification
      if (Notification.permission === 'granted') {
        const notification = new Notification(notificationTitle, notificationOptions);

        // Handle notification click
        notification.onclick = function(event) {
          event.preventDefault();
          window.focus();
          
          // Navigate to relevant page based on notification type
          if (payload.data?.type) {
            navigateToNotificationType(payload.data.type);
          }
          
          notification.close();
        };
      }
    });

    console.log('✅ Foreground message listener set up');
  } catch (error) {
    console.error('❌ Error setting up foreground listener:', error);
  }
}

/**
 * Navigate to appropriate page based on notification type
 */
function navigateToNotificationType(type) {
  const routes = {
    'message': '/Messages',
    'calendar': '/Calendar',
    'task': '/Tasks',
    'shopping': '/Shopping',
    'gift': '/GiftTracker',
    'photo': '/Photos',
    'place': '/Places'
  };

  const route = routes[type];
  if (route && window.location.pathname !== route) {
    window.location.href = route;
  }
}

/**
 * Check if specific notification types are enabled
 */
export async function isNotificationEnabled(type) {
  try {
    const setting = await Storage.getItem(`notification_${type}`);
    return setting !== 'false'; // Default to true
  } catch (error) {
    console.error('Error checking notification setting:', error);
    return true; // Default to enabled
  }
}

/**
 * Send a test notification (for testing purposes)
 */
export async function sendTestNotification() {
  try {
    if (Notification.permission !== 'granted') {
      console.log('⚠️ Notification permission not granted');
      return false;
    }

    const notification = new Notification('Test Notification', {
      body: 'This is a test notification from Couple\'s App! 💕',
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      tag: 'test',
      requireInteraction: false
    });

    notification.onclick = function() {
      window.focus();
      notification.close();
    };

    console.log('✅ Test notification sent');
    return true;
  } catch (error) {
    console.error('❌ Error sending test notification:', error);
    return false;
  }
}

/**
 * Get current notification permission status
 */
export function getNotificationPermission() {
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Request notification permission explicitly
 */
export async function requestNotificationPermission() {
  try {
    if (!('Notification' in window)) {
      console.log('❌ Notifications not supported');
      return 'unsupported';
    }

    const permission = await Notification.requestPermission();
    console.log('🔔 Notification permission:', permission);
    return permission;
  } catch (error) {
    console.error('❌ Error requesting notification permission:', error);
    return 'denied';
  }
}

/**
 * Clear notification token (for logout or troubleshooting)
 */
export async function clearNotificationToken() {
  try {
    await Storage.removeItem('push_token');
    console.log('✅ Notification token cleared');
    return true;
  } catch (error) {
    console.error('❌ Error clearing token:', error);
    return false;
  }
}

/**
 * EVENT NOTIFICATION HELPERS
 * These log to console for now - the cloud function handles actual sending
 */

export async function sendEventAddedNotification(eventTitle) {
  console.log("📅 Cloud will notify partner of new event:", eventTitle);
  // Cloud function will handle this based on Firestore triggers
}

export async function scheduleEventReminder(eventTitle, eventDate) {
  console.log("⏰ Cloud will schedule reminder for:", eventTitle, "on", eventDate);
  // Cloud function will handle timing
}

export async function sendMessageNotification(message) {
  console.log("💬 Cloud will notify partner of new message:", message);
  // Cloud function will handle this
}

export async function sendTaskNotification(taskTitle) {
  console.log("✅ Cloud will notify partner of new task:", taskTitle);
  // Cloud function will handle this
}

export async function sendShoppingItemNotification(itemName) {
  console.log("🛒 Cloud will notify partner of new shopping item:", itemName);
  // Cloud function will handle this
}

// Export everything as default for compatibility
export default {
  initializeNotifications,
  registerForPushNotifications,
  setupForegroundMessageListener,
  isNotificationEnabled,
  sendTestNotification,
  getNotificationPermission,
  requestNotificationPermission,
  clearNotificationToken,
  sendEventAddedNotification,
  scheduleEventReminder,
  sendMessageNotification,
  sendTaskNotification,
  sendShoppingItemNotification
};