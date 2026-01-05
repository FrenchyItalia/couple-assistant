import { Platform } from 'react-native';

// Cloudinary configuration
const CLOUDINARY_CLOUD_NAME = "dsd74fbfy";
const CLOUDINARY_UPLOAD_PRESET = "couple_app_preset";

export async function uploadPhotoToCloudinary(imageUri) {
  try {
    console.log('Starting upload to Cloudinary...');
    console.log('Image URI:', imageUri);
    
    // Create form data
    const formData = new FormData();
    
    if (Platform.OS === 'web') {
      // WEB: Fetch the blob
      const response = await fetch(imageUri);
      const blob = await response.blob();
      formData.append('file', blob);
    } else {
      // MOBILE: Use file URI with proper type
      const uriParts = imageUri.split('.');
      const fileType = uriParts[uriParts.length - 1];
      
      formData.append('file', {
        uri: imageUri,
        type: `image/${fileType}`,
        name: `photo.${fileType}`,
      });
    }
    
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('folder', 'couple-app'); // Organize uploads
    
    console.log('Uploading to Cloudinary...');
    
    // Upload to Cloudinary
    const uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
      {
        method: 'POST',
        body: formData,
        headers: {
          'Accept': 'application/json',
        },
      }
    );
    
    console.log('Upload response status:', uploadResponse.status);
    
    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('Upload failed with status:', uploadResponse.status, errorText);
      throw new Error(`Upload failed: ${uploadResponse.status}`);
    }
    
    const data = await uploadResponse.json();
    console.log('Upload response:', data);
    
    if (data.secure_url) {
      console.log('✅ Upload successful!');
      return {
        url: data.secure_url,
        publicId: data.public_id,
        width: data.width,
        height: data.height,
        format: data.format,
        createdAt: data.created_at,
      };
    } else {
      throw new Error('No secure_url in response: ' + JSON.stringify(data));
    }
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw error;
  }
}