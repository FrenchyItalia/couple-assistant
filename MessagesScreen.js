import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  SectionList,
  StyleSheet,
  Platform,
} from 'react-native';
import { collection, addDoc, onSnapshot, query, orderBy, where } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import Storage from './storage';
import moment from 'moment';

const isWeb = Platform.OS === 'web';

export default function MessagesScreen() {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const sectionListRef = useRef(null);

  useEffect(() => {
    const loadMessages = async () => {
      const householdId = await Storage.getItem('householdId');
      if (!householdId) return;

      const q = query(
        collection(db, 'messages'),
        where('householdId', '==', householdId),
        orderBy('timestamp', 'asc')
      );

      const unsubscribe = onSnapshot(q, snapshot => {
        const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setMessages(msgs);
      });

      return unsubscribe;
    };
    loadMessages();
  }, []);

  const sendMessage = async () => {
    if (!newMessage.trim()) return;
    
    try {
      const householdId = await Storage.getItem('householdId');
      const displayName = await Storage.getItem('displayName');
      const currentUserId = auth.currentUser?.uid;

      // Save the message text before clearing
      const messageText = newMessage.trim();

      // Add message to Firestore
      const messageDoc = await addDoc(collection(db, 'messages'), {
        text: messageText,
        timestamp: new Date(),
        userId: currentUserId,
        userName: displayName || 'Anonymous',
        householdId,
        // Notification metadata
        notificationSent: false,
        type: 'message',
      });

      console.log('💬 Message sent:', messageDoc.id);

      // Clear input immediately for better UX
      setNewMessage('');

      // Trigger notification for partner
      // The cloud function will detect this new message and send notification
      // But we can also create a notification document for immediate processing
      try {
        await addDoc(collection(db, 'notifications'), {
          type: 'message',
          householdId: householdId,
          senderId: currentUserId,
          senderName: displayName || 'Your partner',
          title: '💬 New Message',
          body: messageText.length > 100 
            ? messageText.substring(0, 100) + '...' 
            : messageText,
          data: {
            messageId: messageDoc.id,
            screen: 'Messages',
          },
          timestamp: new Date(),
          read: false,
        });

        console.log('🔔 Notification queued for partner');
      } catch (notifError) {
        console.error('⚠️ Failed to queue notification:', notifError);
        // Don't fail the message send if notification fails
      }

    } catch (error) {
      console.error('❌ Error sending message:', error);
      alert('Failed to send message. Please try again.');
    }
  };

  const groupedMessages = () => {
    const sections = [];
    const today = moment().startOf('day');
    const yesterday = moment().subtract(1, 'days').startOf('day');
    const map = {};

    messages.forEach(msg => {
      const msgDate = moment(msg.timestamp?.toDate ? msg.timestamp.toDate() : msg.timestamp);
      let title = '';
      if (msgDate.isSame(today, 'day')) title = 'Today';
      else if (msgDate.isSame(yesterday, 'day')) title = 'Yesterday';
      else title = msgDate.format('MMMM D, YYYY');
      if (!map[title]) map[title] = [];
      map[title].push(msg);
    });

    for (const date in map) {
      sections.push({ title: date, data: map[date] });
    }
    return sections;
  };

  const sections = groupedMessages();

  const scrollToBottom = () => {
    if (sectionListRef.current && sections.length > 0) {
      setTimeout(() => {
        sectionListRef.current.scrollToLocation({
          sectionIndex: sections.length - 1,
          itemIndex: sections[sections.length - 1].data.length - 1,
          animated: true,
          viewPosition: 0,
        });
      }, 50);
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  return (
    <View style={styles.webWindowFix}> 
      <View style={styles.outerContainer}>
        {/* MESSAGES AREA */}
        <View style={styles.listWrapper}>
          <SectionList
            ref={sectionListRef}
            sections={sections}
            keyExtractor={(item) => item.id}
            renderSectionHeader={({ section: { title } }) => (
              <View style={styles.dateSeparator}>
                <Text style={styles.dateSeparatorText}>{title}</Text>
              </View>
            )}
            renderItem={({ item }) => {
              const isMine = item.userId === auth.currentUser?.uid;
              
              return (
                <View style={[
                  styles.messageContainer, 
                  isMine ? styles.myMessage : styles.theirMessage
                ]}>
                  {/* Cleanliness: Only show name if it's someone else */}
                  {!isMine && <Text style={styles.messageUserName}>{item.userName}</Text>}
                  
                  <Text style={[
                    styles.messageText, 
                    isMine ? styles.myMessageText : styles.theirMessageText
                  ]}>
                    {item.text}
                  </Text>
                  
                  <Text style={[
                    styles.timestamp, 
                    isMine ? styles.myTimestamp : styles.theirTimestamp
                  ]}>
                    {moment(item.timestamp?.toDate ? item.timestamp.toDate() : item.timestamp).format('h:mm A')}
                  </Text>
                </View>
              );
            }}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={scrollToBottom}
          />
        </View>

        {/* INPUT AREA */}
        <View style={styles.inputContainer}>
          <TextInput
            value={newMessage}
            onChangeText={setNewMessage}
            placeholder="Type a message…"
            style={styles.input}
            multiline
            onKeyPress={(e) => {
              if (isWeb && e.nativeEvent.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
          />
          <TouchableOpacity onPress={sendMessage} style={styles.sendBtn}>
            <Text style={styles.sendBtnText}>Send</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  webWindowFix: {
    ...Platform.select({
      web: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        overflow: 'hidden',
      },
      default: {
        flex: 1,
      }
    })
  },
  outerContainer: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#fff',
  },
  listWrapper: {
    flex: 1,
    height: isWeb ? 0 : undefined, 
    overflow: 'hidden',
  },
  listContent: {
    padding: 15,
    paddingBottom: 30,
  },
  
  // --- BUBBLE STYLING ---
  messageContainer: {
    padding: 12,
    marginVertical: 4,
    maxWidth: '75%',
    borderRadius: 18,
    // Soft shadow for visual depth on web
    ...Platform.select({
        web: { boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }
    })
  },
  myMessage: {
    backgroundColor: '#007AFF', // Blue
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4, // "Tail" effect
  },
  theirMessage: {
    backgroundColor: '#F2F2F7', // iOS Light Gray
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4, // "Tail" effect
  },
  messageUserName: { 
    fontSize: 11, 
    fontWeight: '700', 
    color: '#8E8E93', 
    marginBottom: 2 
  },
  messageText: { 
    fontSize: 16, 
    lineHeight: 20 
  },
  myMessageText: { color: '#fff' },
  theirMessageText: { color: '#000' },
  
  timestamp: { 
    fontSize: 10, 
    marginTop: 4 
  },
  myTimestamp: { 
    color: 'rgba(255, 255, 255, 0.7)', 
    alignSelf: 'flex-end' 
  },
  theirTimestamp: { 
    color: '#8E8E93', 
    alignSelf: 'flex-start' 
  },

  // --- INPUT STYLING ---
  inputContainer: {
    flexDirection: 'row',
    padding: 10,
    borderTopWidth: 1,
    borderColor: '#eee',
    backgroundColor: '#fff',
    alignItems: 'center',
    flexShrink: 0,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    maxHeight: 100,
    backgroundColor: '#fafafa',
    ...Platform.select({
      web: { outlineStyle: 'none' }
    })
  },
  sendBtn: {
    marginLeft: 10,
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  sendBtnText: { color: 'white', fontWeight: '600' },
  dateSeparator: { alignItems: 'center', marginVertical: 20 },
  dateSeparatorText: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: '#8E8E93',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
});