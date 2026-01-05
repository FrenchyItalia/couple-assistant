import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { doc, updateDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, functions } from '../config/firebase';
import { httpsCallable } from 'firebase/functions';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Request notification permissions and save FCM token to user document
 * Call this after user logs in and has been assigned to a household
 */
export async function registerForPushNotifications(userId, householdId) {
  try {
    if (!Device.isDevice) {
      console.warn('Push notifications only work on physical devices');
      return null;
    }

    // Validate that user has a household
    if (!householdId) {
      console.error('Cannot register push notifications: user not assigned to household');
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.error('Failed to get push notification permissions');
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: 'couple-assistant', // From app.json
    });

    const fcmToken = tokenData.data;

    console.log('FCM Token:', fcmToken);

    // Save token to user document with household validation
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      fcmToken: fcmToken,
      fcmTokenUpdatedAt: serverTimestamp(),
      platform: Platform.OS,
      householdId: householdId, // Ensure household is set
    });

    console.log(`FCM token saved for user ${userId} in household ${householdId}`);

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
        sound: 'default',
      });
    }

    return fcmToken;
  } catch (error) {
    console.error('Error registering for push notifications:', error);
    return null;
  }
}

/**
 * Send a notification to a specific user in your household
 * Validates on both client and server that users are in same household
 */
export async function sendNotificationToHouseholdMember(
  currentUserId,
  currentUserHouseholdId,
  recipientUserId,
  title,
  body,
  customData = {}
) {
  try {
    // Client-side validation: ensure we have household ID
    if (!currentUserHouseholdId) {
      throw new Error('Cannot send notification: sender not assigned to household');
    }

    // Call the Cloud Function (which performs server-side household validation)
    const sendNotificationHTTP = httpsCallable(functions, 'sendNotificationHTTP');
    
    const result = await sendNotificationHTTP({
      recipientUserId,
      title,
      body,
      customData: {
        ...customData,
        type: customData.type || 'household_notification'
      },
    });

    console.log('Notification sent successfully:', result.data);
    
    // Also create a notification document in Firestore for record-keeping
    // This will trigger the sendPushNotification Cloud Function as backup
    await addDoc(collection(db, 'notifications'), {
      householdId: currentUserHouseholdId,
      senderUserId: currentUserId,
      recipientUserId: recipientUserId,
      title: title,
      body: body,
      data: customData,
      sent: false,
      createdAt: serverTimestamp(),
    });

    return result.data;
  } catch (error) {
    console.error('Error sending notification:', error);
    
    // Parse the error message for user-friendly feedback
    if (error.message.includes('same household')) {
      throw new Error('Cannot send notification to users outside your household');
    }
    
    throw error;
  }
}

/**
 * Broadcast notification to all members of your household
 * Excludes yourself
 */
export async function broadcastToHousehold(
  currentUserId,
  currentUserHouseholdId,
  title,
  body,
  customData = {}
) {
  try {
    if (!currentUserHouseholdId) {
      throw new Error('Cannot broadcast: sender not assigned to household');
    }

    const broadcastFunction = httpsCallable(functions, 'broadcastToHousehold');
    
    const result = await broadcastFunction({
      title,
      body,
      customData: {
        ...customData,
        type: customData.type || 'household_broadcast'
      },
    });

    console.log('Broadcast sent:', result.data);
    return result.data;
  } catch (error) {
    console.error('Error broadcasting to household:', error);
    throw error;
  }
}

/**
 * Set up notification listeners with household validation
 */
export function setupNotificationListeners(
  currentUserHouseholdId,
  onNotificationReceived,
  onNotificationTapped
) {
  const receivedListener = Notifications.addNotificationReceivedListener(notification => {
    console.log('Notification received:', notification);
    
    // Client-side validation: check if notification is for our household
    const notificationHouseholdId = notification.request.content.data?.householdId;
    
    if (notificationHouseholdId && notificationHouseholdId !== currentUserHouseholdId) {
      console.warn('Received notification from different household - ignoring');
      return;
    }
    
    if (onNotificationReceived) {
      onNotificationReceived(notification);
    }
  });

  const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
    console.log('Notification tapped:', response);
    
    // Client-side validation
    const notificationHouseholdId = response.notification.request.content.data?.householdId;
    
    if (notificationHouseholdId && notificationHouseholdId !== currentUserHouseholdId) {
      console.warn('Tapped notification from different household - ignoring');
      return;
    }
    
    if (onNotificationTapped) {
      onNotificationTapped(response);
    }
  });

  return () => {
    Notifications.removeNotificationSubscription(receivedListener);
    Notifications.removeNotificationSubscription(responseListener);
  };
}

/**
 * Schedule a local notification (household-aware)
 */
export async function scheduleLocalNotification(
  householdId,
  title,
  body,
  customData = {},
  seconds = 0
) {
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: {
          ...customData,
          householdId: householdId,
          type: 'local_notification'
        }
      },
      trigger: seconds === 0 ? null : { seconds },
    });
    
    console.log('Local notification scheduled with ID:', id);
    return id;
  } catch (error) {
    console.error('Error scheduling local notification:', error);
    throw error;
  }
}