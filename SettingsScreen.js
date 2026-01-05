import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Share,
  Platform,
  Switch,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from './ThemeContext';
import { LinearGradient } from 'expo-linear-gradient';
import Storage from './storage';
import * as SecureStore from 'expo-secure-store';
import { signOut } from 'firebase/auth';
import { auth, db } from './firebaseConfig';
import { getAllNotificationSettings, setNotificationEnabled } from './notificationHelper';
import { doc, getDoc } from 'firebase/firestore';

const isWeb = Platform.OS === 'web';

export default function SettingsScreen() {
  const { theme, changeTheme, themes } = useTheme();
  const [notificationSettings, setNotificationSettings] = useState({});
  const [householdCode, setHouseholdCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [householdName, setHouseholdName] = useState('');
  const [memberCount, setMemberCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotificationSettings();
    loadUserInfo();
  }, []);

  const loadNotificationSettings = async () => {
    const settings = await getAllNotificationSettings();
    setNotificationSettings(settings);
  };

  const toggleNotification = async (type) => {
    const newValue = !notificationSettings[type];
    await setNotificationEnabled(type, newValue);
    setNotificationSettings({
      ...notificationSettings,
      [type]: newValue
    });
  };

  const loadUserInfo = async () => {
    try {
      setLoading(true);
      let code = await Storage.getItem('householdCode');
      const name = await Storage.getItem('displayName');
      const householdId = await Storage.getItem('householdId');
      
      if (name) setDisplayName(name);
      
      if (householdId) {
        const householdRef = doc(db, 'households', householdId);
        const householdDoc = await getDoc(householdRef);
        
        if (householdDoc.exists()) {
          const data = householdDoc.data();
          setHouseholdName(data.name || 'My Household');
          setMemberCount(data.members?.length || 1);
          const fetchedCode = data.code || data.inviteCode;
          if (fetchedCode) {
            setHouseholdCode(fetchedCode);
            await Storage.setItem('householdCode', fetchedCode);
          } else if (code) {
            setHouseholdCode(code);
          }
        }
      }
    } catch (error) {
      console.error('❌ Error loading user info:', error);
    } finally {
      setLoading(false);
    }
  };

  const copyHouseholdCode = async () => {
    const message = `Join my household on Couple's Assistant!\n\nHousehold Code: ${householdCode}`;
    await Clipboard.setStringAsync(message);
    Alert.alert('✓ Copied!', 'Code copied to clipboard');
  };

  const shareHouseholdCode = async () => {
    const message = `Hey! Join me on Couple's Assistant 💕\n\n🔑 ${householdCode}`;
    if (isWeb) {
      await Clipboard.setStringAsync(message);
      Alert.alert('✓ Copied!', 'Message copied for sharing');
    } else {
      await Share.share({ message });
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await SecureStore.deleteItemAsync('userEmail');
          await SecureStore.deleteItemAsync('userPassword');
          await Storage.clear();
          await signOut(auth);
        }
      }
    ]);
  };

  return (
    // 1. WEB VIEWPORT FIX: Force the screen to be exactly 100vh
    <View style={styles.webWindowFix}>
      <View style={[styles.outerContainer, { backgroundColor: theme.background }]}>
        
        <ScrollView 
          style={{ flex: 1 }}
          // 2. SCROLLABLE CONTENT: Ensure enough padding at the bottom
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={isWeb}
        >
          <LinearGradient
            colors={[theme.primary, theme.secondary || theme.primary]}
            style={styles.header}
          >
            <Text style={styles.headerTitle}>⚙️ Settings</Text>
            <Text style={styles.headerSubtitle}>Personalize your experience</Text>
          </LinearGradient>

          {/* User Info Section */}
          <View style={[styles.section, { backgroundColor: theme.cardBackground }]}>
            <View style={styles.userInfo}>
              <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
                <Text style={styles.avatarText}>
                  {displayName ? displayName.charAt(0).toUpperCase() : '?'}
                </Text>
              </View>
              <View style={styles.userDetails}>
                <Text style={[styles.userName, { color: theme.textPrimary }]}>
                  {displayName || 'User'}
                </Text>
                <Text style={[styles.userEmail, { color: theme.textSecondary }]}>
                  {auth.currentUser?.email}
                </Text>
              </View>
            </View>
          </View>

          {/* Household Section */}
          <View style={[styles.section, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>🏠 Household</Text>
            {loading ? (
              <Text style={{ color: theme.textSecondary }}>Loading...</Text>
            ) : (
              <>
                <View style={styles.infoRow}>
                  <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>Members:</Text>
                  <Text style={[styles.infoValue, { color: theme.textPrimary }]}>{memberCount}</Text>
                </View>
                <View style={styles.codeBox}>
                  <Text style={[styles.codeText, { color: theme.primary }]}>{householdCode || 'N/A'}</Text>
                  <View style={styles.codeActions}>
                    <TouchableOpacity style={[styles.codeButton, { borderColor: theme.primary, borderWidth: 1 }]} onPress={copyHouseholdCode}>
                      <Text style={{ color: theme.primary }}>📋 Copy</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.codeButton, { backgroundColor: theme.primary }]} onPress={shareHouseholdCode}>
                      <Text style={{ color: '#FFF' }}>📤 Share</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}
          </View>

          {/* Notifications Section */}
          <View style={[styles.section, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>🔔 Notifications</Text>
            {['messages', 'tasks', 'events', 'photos', 'gifts', 'ai'].map((type) => (
              <View key={type} style={styles.settingRow}>
                <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </Text>
                <Switch
                  value={notificationSettings[type] !== false}
                  onValueChange={() => toggleNotification(type)}
                  trackColor={{ false: '#E0E0E0', true: theme.primary }}
                />
              </View>
            ))}
          </View>

          {/* Theme Section */}
          <View style={[styles.section, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>🎨 Theme</Text>
            <View style={styles.themeGrid}>
              {Object.keys(themes).map((themeName) => (
                <TouchableOpacity
                  key={themeName}
                  style={[styles.themeOption, { backgroundColor: themes[themeName].primary, borderWidth: theme === themes[themeName] ? 3 : 0 }]}
                  onPress={() => changeTheme(themeName)}
                >
                  <Text style={styles.themeName}>{themeName}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Logout & Footer */}
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Text style={styles.logoutButtonText}>🚪 Logout</Text>
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={{ color: theme.textLight }}>Made with ❤️ for couples • v1.0.0</Text>
          </View>
        </ScrollView>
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
      default: { flex: 1 }
    })
  },
  outerContainer: { flex: 1 },
  scrollContent: {
    paddingBottom: 50, // Ensures the logout button and footer aren't cut off
  },
  header: {
    padding: 30,
    paddingTop: 60,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerTitle: { fontSize: 32, fontWeight: 'bold', color: '#FFF' },
  headerSubtitle: { fontSize: 16, color: '#FFF', opacity: 0.9 },
  section: {
    margin: 15,
    padding: 20,
    borderRadius: 15,
    elevation: 3,
  },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
  userInfo: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { fontSize: 28, fontWeight: 'bold', color: '#FFF' },
  userDetails: { flex: 1 },
  userName: { fontSize: 20, fontWeight: 'bold' },
  userEmail: { fontSize: 16 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  infoLabel: { fontWeight: '600' },
  codeBox: { marginTop: 10 },
  codeText: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 10 },
  codeActions: { flexDirection: 'row', gap: 10 },
  codeButton: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeOption: { width: '47%', padding: 15, borderRadius: 12, alignItems: 'center' },
  themeName: { color: '#FFF', fontWeight: 'bold' },
  logoutButton: { margin: 15, padding: 16, borderRadius: 12, backgroundColor: '#FF3B30', alignItems: 'center' },
  logoutButtonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  footer: { padding: 20, alignItems: 'center' },
});