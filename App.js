import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal, Platform } from 'react-native';
import { ThemeProvider, useTheme } from './ThemeContext';
import LoginScreen from './LoginScreen';
import Storage from './storage';
import { initializeNotifications } from './notificationHelper';

// Import all your screens
import HomeScreen from './HomeScreen';
import MessagesScreen from './MessagesScreen';
import AIScreen from './AIScreen';
import TasksScreen from './TasksScreen';
import ShoppingListScreen from './ShoppingListScreen';
import PhotosScreen from './PhotosScreen';
import GiftTrackerScreen from './GiftTrackerScreen';
import CalendarScreen from './CalendarScreen';
import PrivateScreen from './PrivateScreen';
import AnniversaryScreen from './AnniversaryScreen';
import SettingsScreen from './SettingsScreen';
import PlacesScreen from './PlacesScreen';

const Stack = createStackNavigator();

// Register service worker for web
if (Platform.OS === 'web' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js')
      .then((reg) => console.log('✅ Service Worker Registered!', reg))
      .catch((err) => console.log('❌ Service Worker Failed:', err));
  });
}

// Custom Header with Menu Button
function CustomHeader({ navigation, title, showBackButton = false }) {
  const { theme } = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);

  const menuItems = [
    { name: 'Home', icon: '🏠', component: 'Home' },
    { name: 'Messages', icon: '💬', component: 'Messages' },
    { name: 'AI Assistant', icon: '🤖', component: 'AI' },
    { name: 'Tasks', icon: '✅', component: 'Tasks' },
    { name: 'Shopping', icon: '🛒', component: 'Shopping' },
    { name: 'Photos', icon: '📸', component: 'Photos' },
    { name: 'Places', icon: '📍', component: 'Places' },
    { name: 'Gift Tracker', icon: '🎁', component: 'GiftTracker' },
    { name: 'Calendar', icon: '📅', component: 'Calendar' },
    { name: 'Private', icon: '🔒', component: 'Private' },
    { name: 'Anniversary', icon: '💕', component: 'Anniversary' },
    { name: 'Settings', icon: '⚙️', component: 'Settings' },
  ];

  return (
    <>
      <View style={[styles.header, { backgroundColor: theme.primary }]}>
        {/* Left side - Menu or Back button */}
        {showBackButton ? (
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setMenuVisible(true)}
          >
            <View style={styles.hamburger}>
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
              <View style={styles.hamburgerLine} />
            </View>
          </TouchableOpacity>
        )}
        
        <Text style={styles.headerTitle}>{title}</Text>
        
        <View style={styles.headerRight} />
      </View>

      {/* Sliding Menu Modal */}
      <Modal
        visible={menuVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setMenuVisible(false)}
        >
          <View style={[styles.menuContainer, { backgroundColor: theme.background }]}>
            {/* Menu Header */}
            <View style={[styles.menuHeader, { backgroundColor: theme.primary }]}>
              <Text style={styles.menuHeaderText}>💕 Couple's App</Text>
              <Text style={styles.menuHeaderSubtext}>Menu</Text>
            </View>

            {/* Menu Items */}
            <ScrollView style={styles.menuItems}>
              {menuItems.map((item, index) => (
                <TouchableOpacity
                  key={index}
                  style={[styles.menuItem, { borderBottomColor: theme.border }]}
                  onPress={() => {
                    setMenuVisible(false);
                    navigation.navigate(item.component);
                  }}
                >
                  <Text style={styles.menuItemIcon}>{item.icon}</Text>
                  <Text style={[styles.menuItemText, { color: theme.textPrimary }]}>
                    {item.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Close Button */}
            <TouchableOpacity
              style={[styles.closeButton, { backgroundColor: theme.primary }]}
              onPress={() => setMenuVisible(false)}
            >
              <Text style={styles.closeButtonText}>Close Menu</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function AppNavigator() {
  const { theme } = useTheme();

  return (
    <Stack.Navigator
      initialRouteName="Home"
      screenOptions={{
        header: ({ navigation, route }) => (
          <CustomHeader 
            navigation={navigation} 
            title={route.params?.title || route.name}
            showBackButton={route.name !== 'Home'}
          />
        ),
        cardStyle: { 
          backgroundColor: theme.background,
          flex: 1,
        },
      }}
    >
      <Stack.Screen 
        name="Home" 
        component={HomeScreen}
        initialParams={{ title: '🏠 Home' }}
      />
      <Stack.Screen 
        name="Messages" 
        component={MessagesScreen}
        initialParams={{ title: '💬 Messages' }}
      />
      <Stack.Screen 
        name="AI" 
        component={AIScreen}
        initialParams={{ title: '🤖 AI Assistant' }}
      />
      <Stack.Screen 
        name="Tasks" 
        component={TasksScreen}
        initialParams={{ title: '✅ Tasks' }}
      />
      <Stack.Screen 
        name="Shopping" 
        component={ShoppingListScreen}
        initialParams={{ title: '🛒 Shopping List' }}
      />
      <Stack.Screen 
        name="Photos" 
        component={PhotosScreen}
        initialParams={{ title: '📸 Photos' }}
      />
      <Stack.Screen 
        name="Places" 
        component={PlacesScreen}
        initialParams={{ title: '📍 Places' }}
      />
      <Stack.Screen 
        name="GiftTracker" 
        component={GiftTrackerScreen}
        initialParams={{ title: '🎁 Gift Tracker' }}
      />
      <Stack.Screen 
        name="Calendar" 
        component={CalendarScreen}
        initialParams={{ title: '📅 Calendar' }}
      />
      <Stack.Screen 
        name="Private" 
        component={PrivateScreen}
        initialParams={{ title: '🔒 Private' }}
      />
      <Stack.Screen 
        name="Anniversary" 
        component={AnniversaryScreen}
        initialParams={{ title: '💕 Anniversary' }}
      />
      <Stack.Screen 
        name="Settings" 
        component={SettingsScreen}
        initialParams={{ title: '⚙️ Settings' }}
      />
    </Stack.Navigator>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notificationsInitialized, setNotificationsInitialized] = useState(false);

  // Initialize notifications when user logs in
  useEffect(() => {
    const setupNotifications = async () => {
      if (user && !notificationsInitialized) {
        console.log('🔔 Setting up notifications for user...');
        
        // Get household ID from storage
        const householdId = await Storage.getItem('householdId');
        
        if (householdId) {
          const success = await initializeNotifications(householdId);
          if (success) {
            console.log('✅ Notifications initialized successfully');
            setNotificationsInitialized(true);
          } else {
            console.log('⚠️ Notifications initialization failed or permission denied');
          }
        } else {
          console.log('⚠️ No household ID found, skipping notification setup');
        }
      }
    };

    setupNotifications();
  }, [user, notificationsInitialized]);

  const handleLogin = (loggedInUser) => {
    console.log('👤 User logged in:', loggedInUser);
    setUser(loggedInUser);
    setIsLoading(false);
  };

  if (isLoading && !user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <ThemeProvider>
      <NavigationContainer>
        <AppNavigator />
      </NavigationContainer>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  // Custom Header Styles
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'web' ? 20 : 50,
    paddingBottom: 15,
    paddingHorizontal: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  menuButton: {
    padding: 8,
    width: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hamburger: {
    gap: 5,
  },
  hamburgerLine: {
    width: 24,
    height: 3,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  backArrow: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    flex: 1,
    textAlign: 'center',
  },
  headerRight: {
    width: 40,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-start',
  },
  menuContainer: {
    width: Platform.OS === 'web' ? 320 : '80%',
    maxWidth: 400,
    height: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  menuHeader: {
    padding: 30,
    paddingTop: Platform.OS === 'web' ? 40 : 60,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  menuHeaderText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  menuHeaderSubtext: {
    color: '#FFFFFF',
    fontSize: 16,
    opacity: 0.9,
  },
  menuItems: {
    flex: 1,
    paddingTop: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  menuItemIcon: {
    fontSize: 24,
    marginRight: 15,
    width: 30,
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '500',
  },
  closeButton: {
    padding: 16,
    margin: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});