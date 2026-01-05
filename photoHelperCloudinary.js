import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import { uploadPhotoToCloudinary } from './cloudinaryConfig';
import { sendPhotoUploadedNotification } from './notificationHelper';

// Request permission to access photo library
export async function requestPhotoPermissions() {
  if (Platform.OS === 'web') {
    return true; // Web doesn't need explicit permission
  }
  
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert(
      'Permission Needed',
      'We need access to your photos to share them!'
    );
    return false;
  }
  return true;
}

// Request permission to use camera
export async function requestCameraPermissions() {
  if (Platform.OS === 'web') {
    Alert.alert('Camera Not Available', 'Please use "Choose Photo" on web browsers.');
    return false;
  }
  
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert(
      'Permission Needed',
      'We need camera permission to take photos!'
    );
    return false;
  }
  return true;
}

// Pick a photo from library (works on web & native)
export async function pickPhoto() {
  const hasPermission = await requestPhotoPermissions();
  if (!hasPermission) return null;

  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 1, // Full quality!
      exif: false,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      return result.assets[0].uri;
    }
    return null;
  } catch (error) {
    console.error('Error picking photo:', error);
    Alert.alert('Error', 'Failed to pick photo');
    return null;
  }
}

// Take a photo with camera (native only)
export async function takePhoto() {
  const hasPermission = await requestCameraPermissions();
  if (!hasPermission) return null;

  try {
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 1, // Full quality!
      exif: false,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      return result.assets[0].uri;
    }
    return null;
  } catch (error) {
    console.error('Error taking photo:', error);
    Alert.alert('Error', 'Failed to take photo');
    return null;
  }
}

// Upload photo and return data for Firebase
export async function uploadPhoto(uri, albumName = 'general') {
  try {
    console.log('Uploading photo...');
    
    // Upload to Cloudinary
    const cloudinaryData = await uploadPhotoToCloudinary(uri);
    
    // Return data formatted for Firebase
    return {
      url: cloudinaryData.url,
      publicId: cloudinaryData.publicId,
      albumName: albumName,
      timestamp: new Date(),
      width: cloudinaryData.width,
      height: cloudinaryData.height,
      format: cloudinaryData.format,
    };
  } catch (error) {
    console.error('Upload error:', error);
    throw error;
  }
}