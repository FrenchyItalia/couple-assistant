import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  TextInputBase,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  onAuthStateChanged 
} from 'firebase/auth';
import { auth, db } from './firebaseConfig';
import { doc, setDoc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import * as SecureStore from 'expo-secure-store';
import Storage from './storage';  // ✅ Already imported here

export default function LoginScreen({ onLogin }) {
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [mode, setMode] = useState('login');
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [partnerCode, setPartnerCode] = useState('');
  const [createNewHousehold, setCreateNewHousehold] = useState(true);

  useEffect(() => {
    checkExistingAuth();
  }, []);

 const checkExistingAuth = async () => {
  try {
    console.log('🔍 Checking for existing authentication...');
    
    // Set up auth state listener
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        console.log('✅ Found existing auth session:', user.email);
        await loadUserProfile(user);
        onLogin(user);
      } else {
        console.log('ℹ️ No existing auth session');
        setCheckingAuth(false);
      }
    });

    // Cleanup listener
    return () => {
      console.log('🧹 Cleaning up auth listener');
      unsubscribe();
    };
  } catch (error) {
    console.error('❌ Error checking auth:', error);
    setCheckingAuth(false);
  }
};

  const loadUserProfile = async (user) => {
    try {
      console.log('📥 Loading profile for user:', user.uid);
      const userRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        console.log('✅ User data:', userData);
        
        // ✅ FIX 2: Use Storage (already imported), no dynamic import needed
        if (userData.householdId) {
          await Storage.setItem('householdId', userData.householdId);
          console.log('✅ Saved householdId:', userData.householdId);
        }
        
        if (userData.displayName) {
          await Storage.setItem('displayName', userData.displayName);
          console.log('✅ Saved displayName:', userData.displayName);
        }
        
        if (userData.householdCode) {
          await Storage.setItem('householdCode', userData.householdCode);
          console.log('✅ Saved householdCode:', userData.householdCode);
        }
      } else {
        console.log('⚠️ User document not found');
      }
    } catch (error) {
      console.error('❌ Error loading user profile:', error);
    }
  };

  const generateHouseholdCode = () => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

const handleSignUp = async () => {
  // Validation
  if (!email || !password || !displayName) {
    Alert.alert('Error', 'Please fill in all fields');
    return;
  }

  if (password.length < 6) {
    Alert.alert('Error', 'Password must be at least 6 characters');
    return;
  }

  if (password !== confirmPassword) {
    Alert.alert('Error', 'Passwords do not match');
    return;
  }

  setLoading(true);

  try {
    // Create Firebase Auth account
    console.log('🔐 Creating auth account for:', email);
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    console.log('✅ Auth account created:', user.uid);

    let householdId;
    let householdCode;

    if (createNewHousehold) {
      // ============================================
      // CREATE NEW HOUSEHOLD
      // ============================================
      householdId = `household_${user.uid}`;
      householdCode = generateHouseholdCode();

      console.log('🏠 Creating new household:', householdId);
      console.log('🔑 Generated code:', householdCode);

      await setDoc(doc(db, 'households', householdId), {
        id: householdId,
        code: householdCode,
        createdBy: user.uid,
        createdAt: new Date(),
        members: [user.uid],
      });

      console.log('✅ Created new household');

    } else {
      // ============================================
      // JOIN EXISTING HOUSEHOLD
      // ============================================
      if (!partnerCode) {
        Alert.alert('Error', 'Please enter a household code');
        setLoading(false);
        return;
      }

      console.log('🔍 STEP 1: Looking for household with code:', partnerCode.toUpperCase());

      // Find household by code
      const householdsRef = collection(db, 'households');
      const q = query(householdsRef, where('code', '==', partnerCode.toUpperCase()));
      const querySnapshot = await getDocs(q);

      console.log('🔍 STEP 2: Query results:', querySnapshot.empty ? 'NO RESULTS' : `Found ${querySnapshot.size} households`);

      if (querySnapshot.empty) {
        Alert.alert('Error', `Invalid household code "${partnerCode.toUpperCase()}". Please check the code and try again.`);
        setLoading(false);
        return;
      }

      const householdDoc = querySnapshot.docs[0];
      householdId = householdDoc.id;
      householdCode = householdDoc.data().code;

      console.log('🔍 STEP 3: Found household ID:', householdId);
      console.log('🔍 STEP 4: Household code:', householdCode);
      console.log('🔍 STEP 5: Full household data:', householdDoc.data());

      // Add user to household members
      const currentMembers = householdDoc.data().members || [];
      console.log('🔍 STEP 6: Current members:', currentMembers);
      console.log('🔍 STEP 7: Adding new user:', user.uid);

      if (currentMembers.includes(user.uid)) {
        console.log('⚠️ User already in household members');
      } else {
        await setDoc(doc(db, 'households', householdId), {
          members: [...currentMembers, user.uid],
        }, { merge: true });
        
        console.log('✅ STEP 8: Added user to household members array');
      }
    }

    // ============================================
    // CREATE USER PROFILE (FOR BOTH NEW & JOINING)
    // ============================================
    console.log('👤 STEP 9: Creating user profile document...');
    console.log('   User ID:', user.uid);
    console.log('   Email:', user.email);
    console.log('   Display Name:', displayName);
    console.log('   Household ID:', householdId);
    console.log('   Household Code:', householdCode);
    
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      email: user.email,
      displayName: displayName,
      householdId: householdId,
      householdCode: householdCode,
      createdAt: new Date(),
      lastLogin: new Date(),
    });

    console.log('✅ STEP 10: User profile document created successfully');

    // ============================================
    // SAVE TO LOCAL STORAGE
    // ============================================
    console.log('💾 STEP 11: Saving to local storage...');
    
    // Save credentials
    if (Platform.OS === 'web') {
      localStorage.setItem('userEmail', email);
      localStorage.setItem('userPassword', password);
      console.log('✅ Saved credentials to localStorage');
    } else {
      await SecureStore.setItemAsync('userEmail', email);
      await SecureStore.setItemAsync('userPassword', password);
      console.log('✅ Saved credentials to SecureStore');
    }
    
    // Save household info
    await Storage.setItem('householdId', householdId);
    await Storage.setItem('displayName', displayName);
    await Storage.setItem('householdCode', householdCode);

    console.log('✅ STEP 12: All data saved to local storage');
    console.log('🎉 SIGN UP COMPLETE!');

    // ============================================
    // SHOW SUCCESS MESSAGE
    // ============================================
    if (createNewHousehold) {
      Alert.alert(
        '🎉 Account Created!',
        `Your household code is: ${householdCode}\n\nShare this code with your partner so they can join your household!`,
        [{ text: 'Got it!' }]
      );
    } else {
      Alert.alert(
        '🎉 Success!',
        `You've joined the household!\n\nYou can now see shared tasks, messages, and more.`,
        [{ text: 'Got it!' }]
      );
    }

    // Call onLogin to complete the process
    onLogin(user);

  } catch (error) {
    console.error('❌ SIGN UP ERROR:', error);
    console.error('   Error code:', error.code);
    console.error('   Error message:', error.message);
    
    let errorMessage = 'Could not create account. Please try again.';
    
    if (error.code === 'auth/email-already-in-use') {
      errorMessage = 'This email is already registered. Please sign in instead.';
    } else if (error.code === 'auth/invalid-email') {
      errorMessage = 'Invalid email address.';
    } else if (error.code === 'auth/weak-password') {
      errorMessage = 'Password is too weak. Please use at least 6 characters.';
    } else {
      errorMessage = `Error: ${error.message}`;
    }
    
    Alert.alert('Sign Up Failed', errorMessage);
  } finally {
    setLoading(false);
  }
};

const handleSignIn = async () => {
  if (!email || !password) {
    Alert.alert('Error', 'Please enter email and password');
    return;
  }

  setLoading(true);

  try {
    console.log('🔐 Signing in:', email);
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    console.log('✅ Signed in successfully:', user.uid);

    // Save credentials for auto-login
    try {
      if (Platform.OS === 'web') {
        localStorage.setItem('userEmail', email);
        localStorage.setItem('userPassword', password);
        console.log('✅ Saved credentials to localStorage');
      } else {
        await SecureStore.setItemAsync('userEmail', email);
        await SecureStore.setItemAsync('userPassword', password);
        console.log('✅ Saved credentials to SecureStore');
      }
    } catch (storageError) {
      console.error('⚠️ Could not save credentials:', storageError);
    }

    // Load user profile
    await loadUserProfile(user);

    console.log('🎉 Login complete, calling onLogin');
    onLogin(user);
  } catch (error) {
    console.error('❌ Sign in error:', error);
    let errorMessage = 'Could not sign in. Please check your credentials.';
    
    if (error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password') {
      errorMessage = 'Incorrect email or password.';
    } else if (error.code === 'auth/user-not-found') {
      errorMessage = 'No account found with this email.';
    } else if (error.code === 'auth/invalid-email') {
      errorMessage = 'Invalid email address.';
    }
    
    Alert.alert('Sign In Failed', errorMessage);
  } finally {
    setLoading(false);
  }
};

  if (checkingAuth) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#FF6B9D" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <View style={styles.logoContainer}>
            <Text style={styles.logoEmoji}>💕</Text>
            <Text style={styles.appName}>Couple's Assistant</Text>
            <Text style={styles.appTagline}>Stay connected, stay organized</Text>
          </View>

          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tab, mode === 'login' && styles.tabActive]}
              onPress={() => setMode('login')}
            >
              <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, mode === 'signup' && styles.tabActive]}
              onPress={() => setMode('signup')}
            >
              <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>

          {mode === 'login' && (
            <View style={styles.formContainer}>
              <TextInput
                style={styles.input}
                placeholder="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />

              <TextInput
                style={styles.input}
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="password"
              />

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={handleSignIn}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Sign In</Text>
                )}
              </TouchableOpacity>

              <Text style={styles.infoText}>
                Stay logged in automatically
              </Text>
            </View>
          )}

          {mode === 'signup' && (
            <View style={styles.formContainer}>
              <TextInput
                style={styles.input}
                placeholder="Your Name"
                value={displayName}
                onChangeText={setDisplayName}
                autoComplete="name"
              />

              <TextInput
                style={styles.input}
                placeholder="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />

              <TextInput
                style={styles.input}
                placeholder="Password (min 6 characters)"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="password"
              />

              <TextInput
                style={styles.input}
                placeholder="Confirm Password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
              />

              <View style={styles.householdSection}>
                <Text style={styles.sectionTitle}>Household Setup</Text>

                <TouchableOpacity
                  style={styles.radioOption}
                  onPress={() => setCreateNewHousehold(true)}
                >
                  <View style={styles.radio}>
                    {createNewHousehold && <View style={styles.radioSelected} />}
                  </View>
                  <View style={styles.radioLabel}>
                    <Text style={styles.radioText}>Create New Household</Text>
                    <Text style={styles.radioSubtext}>
                      You'll get a code to share with your partner
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.radioOption}
                  onPress={() => setCreateNewHousehold(false)}
                >
                  <View style={styles.radio}>
                    {!createNewHousehold && <View style={styles.radioSelected} />}
                  </View>
                  <View style={styles.radioLabel}>
                    <Text style={styles.radioText}>Join Existing Household</Text>
                    <Text style={styles.radioSubtext}>
                      Enter the code your partner gave you
                    </Text>
                  </View>
                </TouchableOpacity>

                {!createNewHousehold && (
                  <TextInput
                    style={[styles.input, styles.codeInput]}
                    placeholder="Enter Household Code (e.g., ABC123)"
                    value={partnerCode}
                    onChangeText={setPartnerCode}
                    autoCapitalize="characters"
                    maxLength={6}
                  />
                )}
              </View>

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={handleSignUp}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Create Account</Text>
                )}
              </TouchableOpacity>

              <Text style={styles.infoText}>
                Your account will stay logged in on this device
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF5F7',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 400,
    padding: 30,
    alignSelf: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoEmoji: {
    fontSize: 60,
    marginBottom: 15,
  },
  appName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FF6B9D',
    marginBottom: 5,
  },
  appTagline: {
    fontSize: 16,
    color: '#666',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#F0F0F0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 30,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#999',
  },
  tabTextActive: {
    color: '#FF6B9D',
  },
  formContainer: {
    gap: 15,
  },
  input: {
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  codeInput: {
    marginTop: 10,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 2,
  },
  primaryButton: {
    backgroundColor: '#FF6B9D',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#FF6B9D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  infoText: {
    textAlign: 'center',
    color: '#999',
    fontSize: 16,
    marginTop: 10,
  },
  loadingText: {
    marginTop: 10,
    color: '#666',
    fontSize: 16,
  },
  householdSection: {
    marginTop: 10,
    padding: 15,
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 15,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FF6B9D',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  radioSelected: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FF6B9D',
  },
  radioLabel: {
    flex: 1,
  },
  radioText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  radioSubtext: {
    fontSize: 16,
    color: '#666',
  },
});