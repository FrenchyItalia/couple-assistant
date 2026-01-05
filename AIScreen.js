import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  StyleSheet
} from 'react-native';
import { collection, addDoc, onSnapshot, query, orderBy, where } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { chatWithAI } from './aiConfig';
import { sendAIReplyNotification } from './notificationHelper';
import { useTheme } from './ThemeContext';
import Storage from './storage';

const isWeb = Platform.OS === 'web';

export default function AIScreen() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const { theme } = useTheme();
  const scrollViewRef = useRef(null);

  useEffect(() => {
    loadConversation();
  }, []);

  // Auto-scroll to bottom when messages change or AI starts loading
  useEffect(() => {
    if (messages.length > 0 || loading) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages, loading]);

  const loadConversation = async () => {
    try {
      const householdId = await Storage.getItem('householdId');
      if (!householdId) return;

      const conversationRef = collection(db, 'ai-conversations');
      const q = query(
        conversationRef,
        where('householdId', '==', householdId),
        orderBy('timestamp', 'asc')
      );

      onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setMessages(msgs);
      });
    } catch (error) {
      console.error('Error loading conversation:', error);
    }
  };

  const sendMessage = async () => {
    if (input.trim() === '' || loading) return;

    const userMessage = input;
    setInput('');
    setLoading(true);

    try {
      const householdId = await Storage.getItem('householdId');
      
      await addDoc(collection(db, 'ai-conversations'), {
        role: 'user',
        content: userMessage,
        householdId: householdId,
        timestamp: new Date(),
        userId: auth.currentUser.uid
      });

      const conversationHistory = messages.map(msg => ({
        role: msg.role,
        content: msg.content
      }));

      const aiResponse = await chatWithAI(conversationHistory, userMessage);

      await addDoc(collection(db, 'ai-conversations'), {
        role: 'assistant',
        content: aiResponse,
        householdId: householdId,
        timestamp: new Date()
      });

      await sendAIReplyNotification();
    } catch (error) {
      console.error('Error:', error);
      Alert.alert('Error', 'Failed to send message');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.webWindowFix}>
      <View style={[styles.outerContainer, { backgroundColor: theme.background }]}>
        
        {/* MESSAGES AREA - Wrapped to force internal scroll */}
        <View style={styles.scrollWrapper}>
          <ScrollView
            ref={scrollViewRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 15, paddingBottom: 20 }}
          >
            {messages.length === 0 && !loading && (
              <View style={{ padding: 40, alignItems: 'center' }}>
                <Text style={{ color: theme.textSecondary, fontSize: 16, textAlign: 'center' }}>
                  👋 Hi! I'm your AI assistant.{'\n'}Ask me anything!
                </Text>
              </View>
            )}

            {messages.map((message) => {
              const isUser = message.role === 'user';
              return (
                <View 
                  key={message.id}
                  style={[
                    styles.bubble,
                    {
                      backgroundColor: isUser ? theme.primary : 'white',
                      alignSelf: isUser ? 'flex-end' : 'flex-start',
                      borderBottomRightRadius: isUser ? 2 : 15,
                      borderBottomLeftRadius: isUser ? 15 : 2,
                    }
                  ]}
                >
                  <Text style={{ 
                    color: isUser ? 'white' : 'black',
                    fontSize: 16,
                    lineHeight: 22
                  }}>
                    {message.content}
                  </Text>
                </View>
              );
            })}

            {loading && (
              <View style={styles.loadingBubble}>
                <ActivityIndicator size="small" color={theme.primary} />
                <Text style={{ marginLeft: 10, color: theme.textSecondary }}>
                  AI is thinking...
                </Text>
              </View>
            )}
          </ScrollView>
        </View>

        {/* INPUT AREA */}
        <View style={styles.inputContainer}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask me anything..."
            placeholderTextColor="#999"
            style={styles.input}
            multiline
            editable={!loading}
            onKeyPress={(e) => {
              if (isWeb && e.nativeEvent.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
          />
          <TouchableOpacity 
            onPress={sendMessage}
            disabled={loading || !input.trim()}
            style={[
              styles.sendBtn,
              { backgroundColor: (loading || !input.trim()) ? '#ccc' : theme.primary }
            ]}
          >
            <Text style={{ fontSize: 20, color: 'white' }}>
              {loading ? '⏳' : '➤'}
            </Text>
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
  },
  scrollWrapper: {
    flex: 1,
    height: isWeb ? 0 : undefined, // Force scroll inside parent on web
  },
  bubble: {
    padding: 15,
    borderRadius: 15,
    marginBottom: 10,
    maxWidth: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2
  },
  loadingBubble: { 
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    backgroundColor: 'white',
    borderRadius: 15,
    borderBottomLeftRadius: 2,
    alignSelf: 'flex-start',
    maxWidth: '80%'
  },
  inputContainer: {
    padding: 10,
    paddingBottom: isWeb ? 20 : 10,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#eee',
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    flexShrink: 0,
  },
  input: { 
    flex: 1,
    backgroundColor: '#f0f0f0',
    padding: 12,
    paddingHorizontal: 16,
    borderRadius: 25,
    fontSize: 16,
    maxHeight: 100,
    color: '#000',
    ...Platform.select({
      web: { outlineStyle: 'none' }
    })
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center'
  }
});