// public/functions/sendReminders.js
const admin = require('firebase-admin');

// Initialize Firebase Admin (only once)
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    })
  });
}

const db = admin.firestore();

exports.handler = async (event, context) => {
  try {
    // Only allow POST or scheduled requests
    if (event.httpMethod !== 'POST' && event.httpMethod !== 'GET') {
      return {
        statusCode: 405,
        body: JSON.stringify({ error: 'Method not allowed' })
      };
    }

    console.log('Starting reminder check...');

    const now = new Date();
    const twentyFourHoursFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // Query events that need reminders
    const eventsSnapshot = await db.collection('events')
      .where('date', '>=', admin.firestore.Timestamp.fromDate(now))
      .where('date', '<=', admin.firestore.Timestamp.fromDate(twentyFourHoursFromNow))
      .get();

    console.log(`Found ${eventsSnapshot.size} events in the next 24 hours`);

    const reminders = [];

    for (const doc of eventsSnapshot.docs) {
      const event = doc.data();
      
      // Check if this is a repeating event
      if (event.repeat && event.repeat !== 'none') {
        reminders.push({
          eventId: doc.id,
          title: event.title,
          date: event.date.toDate(),
          repeat: event.repeat,
          householdId: event.householdId
        });
      }
    }

    console.log(`Processed ${reminders.length} reminders`);

    // Here you would send actual notifications
    // For now, we'll just log them
    // In production, integrate with a service like Twilio, SendGrid, or Firebase Cloud Messaging

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        message: `Processed ${reminders.length} reminders`,
        reminders: reminders
      })
    };

  } catch (error) {
    console.error('Error in sendReminders function:', error);
    
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Internal server error',
        message: error.message
      })
    };
  }
};