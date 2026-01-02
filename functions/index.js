const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const admin = require('firebase-admin');

admin.initializeApp();

/**
 * Helper function to validate users are in the same household
 */
async function validateSameHousehold(senderUserId, recipientUserId) {
  try {
    // Get both users' documents
    const [senderDoc, recipientDoc] = await Promise.all([
      admin.firestore().collection('users').doc(senderUserId).get(),
      admin.firestore().collection('users').doc(recipientUserId).get()
    ]);

    // Check if both users exist
    if (!senderDoc.exists) {
      throw new Error('Sender user not found');
    }
    if (!recipientDoc.exists) {
      throw new Error('Recipient user not found');
    }

    const senderData = senderDoc.data();
    const recipientData = recipientDoc.data();

    // Check if both users have household IDs
    if (!senderData.householdId) {
      throw new Error('Sender not assigned to a household');
    }
    if (!recipientData.householdId) {
      throw new Error('Recipient not assigned to a household');
    }

    // Check if household IDs match
    if (senderData.householdId !== recipientData.householdId) {
      throw new Error('Users are not in the same household');
    }

    return {
      valid: true,
      householdId: senderData.householdId,
      recipientFcmToken: recipientData.fcmToken
    };
  } catch (error) {
    console.error('Household validation error:', error);
    throw error;
  }
}

/**
 * Helper function to get all household member tokens
 */
async function getHouseholdMemberTokens(householdId, excludeUserId = null) {
  try {
    const usersSnapshot = await admin.firestore()
      .collection('users')
      .where('householdId', '==', householdId)
      .get();

    const tokens = [];
    usersSnapshot.forEach(doc => {
      const userData = doc.data();
      // Exclude the sender and only include users with FCM tokens
      if (doc.id !== excludeUserId && userData.fcmToken) {
        tokens.push({
          userId: doc.id,
          fcmToken: userData.fcmToken,
          name: userData.name
        });
      }
    });

    return tokens;
  } catch (error) {
    console.error('Error getting household tokens:', error);
    throw error;
  }
}

/**
 * Cloud Function to send push notifications
 * Triggered by Firestore write to /notifications/{notificationId}
 * INCLUDES HOUSEHOLD VALIDATION
 * V2 Syntax
 */
exports.sendPushNotification = onDocumentCreated(
  'notifications/{notificationId}',
  async (event) => {
    try {
      const snap = event.data;
      if (!snap) {
        console.log('No data associated with the event');
        return null;
      }

      const notificationData = snap.data();
      
      const { 
        householdId, 
        senderUserId, 
        recipientUserId, 
        title, 
        body, 
        data 
      } = notificationData;

      // Validate required fields
      if (!householdId || !senderUserId || !recipientUserId || !title || !body) {
        console.error('Missing required fields:', notificationData);
        await snap.ref.update({
          sent: false,
          error: 'Missing required fields',
          errorAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return null;
      }

      // CRITICAL: Validate sender and recipient are in the same household
      let validation;
      try {
        validation = await validateSameHousehold(senderUserId, recipientUserId);
      } catch (error) {
        console.error('Household validation failed:', error.message);
        await snap.ref.update({
          sent: false,
          error: `Household validation failed: ${error.message}`,
          errorAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return null;
      }

      // Double-check the householdId matches
      if (validation.householdId !== householdId) {
        console.error('Household ID mismatch');
        await snap.ref.update({
          sent: false,
          error: 'Household ID mismatch',
          errorAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return null;
      }

      const fcmToken = validation.recipientFcmToken;

      if (!fcmToken) {
        console.error('No FCM token for recipient:', recipientUserId);
        await snap.ref.update({
          sent: false,
          error: 'No FCM token for recipient',
          errorAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return null;
      }

      // Construct the notification message
      const message = {
        notification: {
          title: title,
          body: body,
        },
        data: {
          ...(data || {}),
          householdId: householdId,
          senderUserId: senderUserId,
        },
        token: fcmToken,
        android: {
          priority: 'high',
          notification: {
            sound: 'default',
            channelId: 'default',
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
              contentAvailable: true,
            },
          },
        },
      };

      // Send the notification
      const response = await admin.messaging().send(message);
      
      console.log('Successfully sent notification:', response);
      console.log(`Sent from household ${householdId}: ${senderUserId} -> ${recipientUserId}`);
      
      // Update the notification document with sent status
      await snap.ref.update({
        sent: true,
        sentAt: admin.firestore.FieldValue.serverTimestamp(),
        messageId: response,
      });

      return response;
    } catch (error) {
      console.error('Error sending notification:', error);
      
      // Try to update the document if possible
      try {
        if (event.data) {
          await event.data.ref.update({
            sent: false,
            error: error.message,
            errorAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        }
      } catch (updateError) {
        console.error('Error updating notification document:', updateError);
      }
      
      return null;
    }
  }
);

/**
 * HTTP Cloud Function to send immediate notification
 * INCLUDES HOUSEHOLD VALIDATION
 * V2 Syntax
 */
exports.sendNotificationHTTP = onCall(async (request) => {
  try {
    // Verify the user is authenticated
    if (!request.auth) {
      throw new HttpsError(
        'unauthenticated',
        'User must be authenticated to send notifications'
      );
    }

    const senderUserId = request.auth.uid;
    const { recipientUserId, title, body, customData } = request.data;

    // Validate input
    if (!recipientUserId || !title || !body) {
      throw new HttpsError(
        'invalid-argument',
        'Missing required fields: recipientUserId, title, body'
      );
    }

    // CRITICAL: Validate sender and recipient are in the same household
    let validation;
    try {
      validation = await validateSameHousehold(senderUserId, recipientUserId);
    } catch (error) {
      throw new HttpsError(
        'permission-denied',
        `Household validation failed: ${error.message}`
      );
    }

    const fcmToken = validation.recipientFcmToken;

    if (!fcmToken) {
      throw new HttpsError(
        'failed-precondition',
        'Recipient has no FCM token registered'
      );
    }

    // Send notification
    const message = {
      notification: {
        title: title,
        body: body,
      },
      data: {
        ...(customData || {}),
        householdId: validation.householdId,
        senderUserId: senderUserId,
      },
      token: fcmToken,
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            contentAvailable: true,
          },
        },
      },
    };

    const response = await admin.messaging().send(message);
    
    console.log(`Notification sent within household ${validation.householdId}`);
    
    return { 
      success: true, 
      messageId: response,
      householdId: validation.householdId 
    };
  } catch (error) {
    console.error('Error in sendNotificationHTTP:', error);
    
    // Preserve the error type if it's already an HttpsError
    if (error instanceof HttpsError) {
      throw error;
    }
    
    throw new HttpsError('internal', error.message);
  }
});

/**
 * HTTP Cloud Function to broadcast notification to entire household
 * Excludes the sender
 * V2 Syntax
 */
exports.broadcastToHousehold = onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new HttpsError(
        'unauthenticated',
        'User must be authenticated'
      );
    }

    const senderUserId = request.auth.uid;
    const { title, body, customData } = request.data;

    if (!title || !body) {
      throw new HttpsError(
        'invalid-argument',
        'Missing required fields: title, body'
      );
    }

    // Get sender's household
    const senderDoc = await admin.firestore()
      .collection('users')
      .doc(senderUserId)
      .get();

    if (!senderDoc.exists) {
      throw new HttpsError('not-found', 'Sender not found');
    }

    const householdId = senderDoc.data().householdId;

    if (!householdId) {
      throw new HttpsError(
        'failed-precondition',
        'Sender not assigned to a household'
      );
    }

    // Get all household member tokens (excluding sender)
    const memberTokens = await getHouseholdMemberTokens(householdId, senderUserId);

    if (memberTokens.length === 0) {
      return { 
        success: true, 
        message: 'No other household members to notify',
        sent: 0 
      };
    }

    // Send to all household members
    const messages = memberTokens.map(member => ({
      notification: {
        title: title,
        body: body,
      },
      data: {
        ...(customData || {}),
        householdId: householdId,
        senderUserId: senderUserId,
      },
      token: member.fcmToken,
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            contentAvailable: true,
          },
        },
      },
    }));

    // Send all messages
    const response = await admin.messaging().sendEach(messages);

    console.log(`Broadcast to household ${householdId}: ${response.successCount} sent, ${response.failureCount} failed`);

    return {
      success: true,
      successCount: response.successCount,
      failureCount: response.failureCount,
      householdId: householdId
    };
  } catch (error) {
    console.error('Error in broadcastToHousehold:', error);
    
    if (error instanceof HttpsError) {
      throw error;
    }
    
    throw new HttpsError('internal', error.message);
  }
});

/**
 * Scheduled function to clean up old notifications
 * V2 Syntax
 */
exports.cleanupOldNotifications = onSchedule(
  {
    schedule: '0 0 * * *',
    timeZone: 'America/New_York'
  },
  async (event) => {
    const thirtyDaysAgo = admin.firestore.Timestamp.fromDate(
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    );

    const oldNotifications = await admin.firestore()
      .collection('notifications')
      .where('sentAt', '<', thirtyDaysAgo)
      .get();

    const batch = admin.firestore().batch();
    oldNotifications.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    await batch.commit();
    
    console.log(`Deleted ${oldNotifications.size} old notifications`);
    return null;
  }
);