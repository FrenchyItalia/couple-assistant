// storage.js - Universal storage Solution

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

class StorageAdapter {
  constructor() {
    this.isWeb = Platform.OS === 'web';
    console.log(`📦 storageAdapter initialized for ${this.isWeb ? 'WEB' : 'MOBILE'}`);
  }

  get webStorage() {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  }

  async getItem(key) {
    try {
      if (this.isWeb) {
        const value = this.webStorage?.getItem(key);
        console.log(`📥 [WEB] Getting ${key}:`, value ? 'found' : 'not found');
        return value;
      } else {
        return await AsyncStorage.getItem(key);
      }
    } catch (error) {
      console.error(`❌ Error getting item ${key}:`, error);
      return null;
    }
  }

  async setItem(key, value) {
    try {
      if (this.isWeb) {
        this.webStorage?.setItem(key, value);
        console.log(`💾 [WEB] Saved ${key}`);
      } else {
        await AsyncStorage.setItem(key, value);
      }
    } catch (error) {
      console.error(`❌ Error setting item ${key}:`, error);
    }
  }

  async removeItem(key) {
    try {
      if (this.isWeb) {
        this.webStorage?.removeItem(key);
      } else {
        await AsyncStorage.removeItem(key);
      }
    } catch (error) {
      console.error(`❌ Error removing item ${key}:`, error);
    }
  }

  async clear() {
    try {
      if (this.isWeb) {
        this.webStorage?.clear();
      } else {
        await AsyncStorage.clear();
      }
    } catch (error) {
      console.error('❌ Error clearing storage:', error);
    }
  }

  async getAllKeys() {
    try {
      if (this.isWeb) {
        return this.webStorage ? Object.keys(this.webStorage) : [];
      } else {
        return await AsyncStorage.getAllKeys();
      }
    } catch (error) {
      console.error('❌ Error getting all keys:', error);
      return [];
    }
  }
}

export default new StorageAdapter();
