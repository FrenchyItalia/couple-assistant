import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Dimensions,
  Animated,
  Platform,
} from 'react-native';
import { useTheme } from './ThemeContext';
import { auth } from './firebaseConfig';
import Storage from './storage';

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation }) {
  const { theme } = useTheme();
  const [greeting, setGreeting] = useState('');
  const [userName, setUserName] = useState('');
  const [currentDate, setCurrentDate] = useState('');
  const [fadeAnim] = useState(new Animated.Value(0));
  const [scaleAnims] = useState(
    Array(11).fill(0).map(() => new Animated.Value(1))
  );

  // Navigation cards configuration
  const navigationCards = [
    {
      name: 'Messages',
      icon: '💬',
      component: 'Messages',
      gradient: ['#667eea', '#764ba2'],
      description: 'Chat with your partner',
    },
    {
      name: 'Calendar',
      icon: '📅',
      component: 'Calendar',
      gradient: ['#f093fb', '#f5576c'],
      description: 'Plan your events',
    },
    {
      name: 'AI Assistant',
      icon: '🤖',
      component: 'AI',
      gradient: ['#4facfe', '#00f2fe'],
      description: 'Get smart help',
    },
    {
      name: 'Shopping List',
      icon: '🛒',
      component: 'Shopping',
      gradient: ['#43e97b', '#38f9d7'],
      description: 'Manage your shopping',
    },
    {
      name: 'Gift Tracker',
      icon: '🎁',
      component: 'GiftTracker',
      gradient: ['#fa709a', '#fee140'],
      description: 'Track special gifts',
    },
    {
      name: 'Tasks',
      icon: '✅',
      component: 'Tasks',
      gradient: ['#30cfd0', '#330867'],
      description: 'Organize your to-dos',
    },
    {
      name: 'Photos',
      icon: '📸',
      component: 'Photos',
      gradient: ['#a8edea', '#fed6e3'],
      description: 'Cherish your memories',
    },
    {
      name: 'Places',
      icon: '📍',
      component: 'Places',
      gradient: ['#791414ff', '#b14802ff'],
      description: 'Where to go together',
    },
    {
      name: 'Anniversary',
      icon: '💕',
      component: 'Anniversary',
      gradient: ['#ff6b9d', '#c471ed'],
      description: 'Track your special day',
    },
    {
      name: 'Private',
      icon: '🔒',
      component: 'Private',
      gradient: ['#434343', '#000000'],
      description: 'Your private space',
    },
    {
      name: 'Settings',
      icon: '⚙️',
      component: 'Settings',
      gradient: ['#8e9eab', '#eef2f3'],
      description: 'Customize your app',
    },
  ];

  useEffect(() => {
    console.log('🏠 HomeScreen mounted');
    
    // Set greeting based on time of day
    updateGreeting();
    
    // Set current date
    updateDate();
    
    // Get user name - Try Storage first (where LoginScreen saves it), then Firebase Auth
    const loadUserName = async () => {
      console.log('🔍 Loading user name...');
      
      // First try to get from Storage (where it was saved during login)
      try {
        const savedDisplayName = await Storage.getItem('displayName');
        console.log('📦 Display name from Storage:', savedDisplayName);
        
        if (savedDisplayName) {
          console.log('✅ Using displayName from Storage:', savedDisplayName);
          setUserName(savedDisplayName);
          return; // We found it, exit early
        }
      } catch (error) {
        console.log('⚠️ Could not get displayName from Storage:', error);
      }
      
      // Fallback to Firebase Auth if Storage doesn't have it
      if (auth.currentUser) {
        console.log('✅ User found in Auth');
        console.log('📝 displayName:', auth.currentUser.displayName);
        console.log('📧 email:', auth.currentUser.email);
        
        let displayName;
        if (auth.currentUser.displayName) {
          displayName = auth.currentUser.displayName;
          console.log('✅ Using displayName from Auth:', displayName);
        } else if (auth.currentUser.email) {
          displayName = auth.currentUser.email.split('@')[0];
          console.log('⚠️ No displayName in Auth, using email username:', displayName);
        } else {
          displayName = 'Friend';
          console.log('⚠️ No displayName or email, using default');
        }
        
        console.log('🎯 Final userName being set:', displayName);
        setUserName(displayName);
      } else {
        console.log('❌ No current user found');
      }
    };

    // Load user name
    loadUserName();

    // Also listen for auth state changes
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      console.log('🔄 Auth state changed!');
      
      if (user) {
        // Try Storage first on auth state change too
        try {
          const savedDisplayName = await Storage.getItem('displayName');
          if (savedDisplayName) {
            console.log('✅ Got displayName from Storage on auth change:', savedDisplayName);
            setUserName(savedDisplayName);
            return;
          }
        } catch (error) {
          console.log('⚠️ Could not get displayName from Storage on auth change');
        }
        
        // Fallback to auth
        console.log('👤 User from auth state:', user.displayName);
        
        let displayName;
        if (user.displayName) {
          displayName = user.displayName;
          console.log('✅ Got displayName from auth state:', displayName);
        } else if (user.email) {
          displayName = user.email.split('@')[0];
          console.log('⚠️ Using email from auth state:', displayName);
        } else {
          displayName = 'Friend';
        }
        
        console.log('🎯 Setting userName from auth state to:', displayName);
        setUserName(displayName);
      } else {
        console.log('❌ No user in auth state change');
      }
    });

    // Fade in animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();

    // Stagger card animations
    scaleAnims.forEach((anim, index) => {
      Animated.sequence([
        Animated.delay(index * 100),
        Animated.spring(anim, {
          toValue: 1,
          friction: 8,
          tension: 40,
          useNativeDriver: true,
        }),
      ]).start();
    });

    // Cleanup listener
    return () => unsubscribe();
  }, []);

  const updateGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) {
      setGreeting('Good morning');
    } else if (hour < 17) {
      setGreeting('Good afternoon');
    } else {
      setGreeting('Good evening');
    }
  };

  const updateDate = () => {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const date = new Date().toLocaleDateString('en-US', options);
    setCurrentDate(date);
  };

  const handleCardPress = (component, index) => {
    // Scale animation on press
    Animated.sequence([
      Animated.timing(scaleAnims[index], {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnims[index], {
        toValue: 1,
        friction: 5,
        tension: 100,
        useNativeDriver: true,
      }),
    ]).start();

    // Navigate after brief delay
    setTimeout(() => {
      navigation.navigate(component);
    }, 150);
  };

  const getInitials = (name) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
        bounces={true}
        overScrollMode="always"
      >
        {/* Header Section */}
        <Animated.View style={[styles.headerSection, { opacity: fadeAnim }]}>
          {/* User Avatar */}
          <View style={[styles.avatarContainer, { backgroundColor: theme.primary }]}>
            <Text style={styles.avatarText}>{getInitials(userName)}</Text>
          </View>

          {/* Greeting */}
          <Text style={[styles.greeting, { color: theme.textPrimary }]}>
            {greeting}, {userName}! 💕
          </Text>
          
          {/* Current Date */}
          <Text style={[styles.date, { color: theme.textSecondary }]}>
            {currentDate}
          </Text>

          {/* Welcome Message */}
          <View style={[styles.welcomeCard, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.welcomeTitle, { color: theme.primary }]}>
              Welcome to Your Couple's App
            </Text>
            <Text style={[styles.welcomeText, { color: theme.textSecondary }]}>
              Stay connected, organized, and make every moment count together
            </Text>
          </View>
        </Animated.View>

        {/* Navigation Cards Grid */}
        <View style={styles.cardsContainer}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            Quick Access
          </Text>
          
          <View style={styles.cardsGrid}>
            {navigationCards.map((card, index) => (
              <Animated.View
                key={index}
                style={[
                  styles.cardWrapper,
                  {
                    transform: [{ scale: scaleAnims[index] }],
                    opacity: fadeAnim,
                  },
                ]}
              >
                <TouchableOpacity
                  style={[styles.card, { backgroundColor: theme.cardBackground }]}
                  onPress={() => handleCardPress(card.component, index)}
                  activeOpacity={0.7}
                >
                  {/* Gradient overlay effect */}
                  <View
                    style={[
                      styles.cardGradient,
                      {
                        backgroundColor: card.gradient[0],
                        opacity: 0.1,
                      },
                    ]}
                  />
                  
                  {/* Card Icon */}
                  <View style={[styles.iconContainer, { backgroundColor: card.gradient[0] + '20' }]}>
                    <Text style={styles.cardIcon}>{card.icon}</Text>
                  </View>

                  {/* Card Content */}
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    {card.name}
                  </Text>
                  <Text style={[styles.cardDescription, { color: theme.textSecondary }]}>
                    {card.description}
                  </Text>

                  {/* Arrow indicator */}
                  <View style={[styles.arrowContainer, { backgroundColor: card.gradient[0] + '15' }]}>
                    <Text style={styles.arrow}>→</Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    // 1. Critical Fix: Ensure the root container is 100vh on web
    flex: 1,
    height: Platform.OS === 'web' ? '100vh' : '100%',
    overflow: 'hidden',
  },
  scrollView: {
    // 2. Critical Fix: Ensure ScrollView takes up all available space
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    // 3. Ensure content has padding at bottom so nothing is cut off
    flexGrow: 1,
    paddingBottom: 100, 
  },
  headerSection: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'web' ? 40 : 20,
    paddingBottom: 20,
    alignItems: 'center',
  },
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  avatarText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  greeting: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  date: {
    fontSize: 14,
    marginBottom: 20,
    textAlign: 'center',
  },
  welcomeCard: {
    width: '100%',
    padding: 20,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  welcomeTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  welcomeText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  cardsContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  cardWrapper: {
    width: width < 768 ? '48%' : width < 1024 ? '31%' : '23%',
    marginBottom: 16,
  },
  card: {
    borderRadius: 20,
    padding: 20,
    minHeight: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    position: 'relative',
    overflow: 'hidden',
  },
  cardGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardIcon: {
    fontSize: 28,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  cardDescription: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 12,
  },
  arrowContainer: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrow: {
    fontSize: 18,
    fontWeight: 'bold',
  },
});