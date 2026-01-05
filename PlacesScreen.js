import React from 'react';
import { Platform, View, Text, StyleSheet } from 'react-native';

// Only import web version on web platform
let PlacesScreenWeb = null;

if (Platform.OS === 'web') {
  try {
    PlacesScreenWeb = require('./PlacesScreenWeb').default;
  } catch (e) {
    console.log('PlacesScreenWeb not available:', e);
  }
}

export default function PlacesScreen() {
  // Show message on non-web platforms
  if (Platform.OS !== 'web' || !PlacesScreenWeb) {
    return (
      <View style={styles.container}>
        <Text style={styles.message}>
          📍 Places feature is available on web only.{'\n\n'}
          Please open this app in a web browser to use the Places feature.
        </Text>
      </View>
    );
  }

  // Render web version
  return (
    <View style={styles.container}>
      <PlacesScreenWeb />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  message: {
    flex: 1,
    textAlign: 'center',
    padding: 40,
    fontSize: 16,
    color: '#666',
  },
});