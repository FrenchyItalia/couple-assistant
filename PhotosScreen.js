import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  StyleSheet
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { collection, addDoc, onSnapshot, query, orderBy, deleteDoc, doc } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { useTheme } from './ThemeContext';
import Storage from './storage';

export default function PhotosScreen() {
  const { theme } = useTheme();
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('Date Ideas');

  const CATEGORIES = ['Date Ideas', 'Memories', 'Events', 'Random'];

  useEffect(() => {
    loadPhotos();
  }, [selectedCategory]);

  const loadPhotos = async () => {
    try {
      const householdId = await Storage.getItem('householdId');
      
      if (!householdId) {
        console.error('No household ID found');
        return;
      }

      console.log(`📥 Loading photos for category: ${selectedCategory}`);

      const photosRef = collection(db, 'photos');
      const q = query(
        photosRef,
        orderBy('createdAt', 'desc')
      );

      onSnapshot(q, (snapshot) => {
        const photosList = snapshot.docs
          .map(doc => ({
            id: doc.id,
            ...doc.data()
          }))
          .filter(photo => 
            photo.householdId === householdId && 
            photo.category === selectedCategory
          );
        
        console.log(`✅ Loaded ${photosList.length} photos for ${selectedCategory}`);
        setPhotos(photosList);
      });
    } catch (error) {
      console.error('Error loading photos:', error);
    }
  };

  const pickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please allow access to your photos');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled) {
        await uploadImage(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Could not pick image');
    }
  };

  const uploadImage = async (uri) => {
    setUploading(true);

    try {
      const householdId = await Storage.getItem('householdId');
      const userId = auth.currentUser?.uid;

      console.log('📤 Starting upload process...');
      console.log('📥 Household ID:', householdId);
      console.log('👤 User ID:', userId);

      if (!householdId) {
        throw new Error('No household ID found');
      }

      // Upload to Cloudinary
      console.log('Uploading photo...');
      console.log('Starting upload to Cloudinary...');
      console.log('Image URI:', uri);

      const formData = new FormData();
      formData.append('file', {
        uri: uri,
        type: 'image/jpeg',
        name: 'photo.jpg',
      });
      formData.append('upload_preset', 'couple-app');
      formData.append('folder', 'couple-app');

      console.log('Uploading to Cloudinary...');
      
      const cloudinaryResponse = await fetch(
        'https://api.cloudinary.com/v1_1/dsd74fbfy/image/upload',
        {
          method: 'POST',
          body: formData,
        }
      );

      console.log('Upload response status:', cloudinaryResponse.status);

      if (!cloudinaryResponse.ok) {
        throw new Error('Cloudinary upload failed');
      }

      const cloudinaryData = await cloudinaryResponse.json();
      console.log('Upload response:', cloudinaryData);

      const photoUrl = cloudinaryData.secure_url;
      console.log('✅ Upload successful!');

      // Save to Firestore
      console.log('Saving to Firebase...');
      await addDoc(collection(db, 'photos'), {
        url: photoUrl,
        category: selectedCategory,
        householdId: householdId,
        uploadedBy: userId,
        createdAt: new Date(),
      });

      Alert.alert('✓ Success!', 'Photo uploaded successfully');
    } catch (error) {
      console.error('Upload failed:', error);
      Alert.alert('Upload Failed', error.message);
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = async (photoId) => {
    Alert.alert(
      'Delete Photo',
      'Are you sure you want to delete this photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'photos', photoId));
              console.log('✅ Photo deleted');
            } catch (error) {
              console.error('Error deleting photo:', error);
              Alert.alert('Error', 'Could not delete photo');
            }
          }
        }
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Category Tabs */}
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        style={styles.categoriesContainer}
        contentContainerStyle={{ paddingHorizontal: 10 }}
      >
        {CATEGORIES.map((category) => (
          <TouchableOpacity
            key={category}
            style={[
              styles.categoryTab,
              selectedCategory === category && {
                backgroundColor: theme.primary,
              }
            ]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text style={[
              styles.categoryTabText,
              selectedCategory === category && { color: 'white' }
            ]}>
              {category}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Upload Button */}
      <TouchableOpacity
        style={[styles.uploadButton, { backgroundColor: theme.primary }]}
        onPress={pickImage}
        disabled={uploading}
      >
        {uploading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.uploadButtonText}>📷 Upload Photo</Text>
        )}
      </TouchableOpacity>

      {/* Photos Grid */}
      <ScrollView 
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 10, paddingBottom: 100 }}
      >
        {photos.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <Text style={{ color: theme.textSecondary, fontSize: 16 }}>
              No photos yet. Upload one!
            </Text>
          </View>
        ) : (
          <View style={styles.photosGrid}>
            {photos.map((photo) => (
              <TouchableOpacity
                key={photo.id}
                style={styles.photoContainer}
                onLongPress={() => deletePhoto(photo.id)}
              >
                <Image
                  source={{ uri: photo.url }}
                  style={styles.photo}
                  resizeMode="cover"
                />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  categoriesContainer: {
    maxHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
  },
  categoryTab: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginHorizontal: 5,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
  },
  categoryTabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  uploadButton: {
    margin: 15,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  uploadButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  photoContainer: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#f0f0f0',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
});