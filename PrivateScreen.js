import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert
} from 'react-native';
import { collection, addDoc, onSnapshot, deleteDoc, doc, query, where } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { useTheme } from './ThemeContext';

const CATEGORIES = [
  { id: 'gift-ideas', name: 'Gift Ideas for Partner', emoji: '🎁', color: '#FF69B4' },
  { id: 'surprises', name: 'Surprise Plans', emoji: '🎉', color: '#FFD700' },
  { id: 'personal', name: 'Personal Notes', emoji: '📝', color: '#87CEEB' },
];

export default function PrivateScreen() {
  const { theme } = useTheme();
  const [notes, setNotes] = useState([]);
  const [newNote, setNewNote] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]);

  useEffect(() => {
    if (auth.currentUser) {
      loadPrivateNotes();
    }
  }, [selectedCategory]);

  const loadPrivateNotes = () => {
    const userId = auth.currentUser.uid;
    const notesRef = collection(db, 'users', userId, 'private');
    const q = query(notesRef, where('category', '==', selectedCategory.id));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const notesList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setNotes(notesList);
    });

    return unsubscribe;
  };

  const addNote = async () => {
    if (newNote.trim() === '') return;

    try {
      const userId = auth.currentUser.uid;
      await addDoc(collection(db, 'users', userId, 'private'), {
        text: newNote,
        category: selectedCategory.id,
        timestamp: new Date()
      });
      setNewNote('');
    } catch (error) {
      console.error('Error adding note:', error);
      Alert.alert('Error', 'Failed to add note');
    }
  };

  const deleteNote = async (noteId) => {
    Alert.alert(
      'Delete Note',
      'Are you sure you want to delete this note?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const userId = auth.currentUser.uid;
              await deleteDoc(doc(db, 'users', userId, 'private', noteId));
            } catch (error) {
              console.error('Error deleting note:', error);
            }
          }
        }
      ]
    );
  };

  const renderNote = ({ item }) => (
    <View style={[styles.noteContainer, { backgroundColor: theme.cardBackground }]}>
      <View style={styles.noteContent}>
        <Text style={[styles.noteText, { color: theme.textPrimary }]}>
          {item.text}
        </Text>
        <Text style={[styles.noteDate, { color: theme.textSecondary }]}>
          {item.timestamp?.toDate().toLocaleDateString()}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => deleteNote(item.id)}
      >
        <Text style={styles.deleteButtonText}>🗑️</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>

      {/* Category Selector */}
      <View style={[styles.categoryContainer, { backgroundColor: theme.cardBackground }]}>
       {CATEGORIES.map((category) => (
          <TouchableOpacity
            key={category.id}
            style={[
              styles.categoryButton,
              { backgroundColor: theme.accent },
              selectedCategory.id === category.id && { backgroundColor: category.color }
            ]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text style={styles.categoryEmoji}>{category.emoji}</Text>
            <Text style={[
              styles.categoryText,
              { color: theme.textPrimary },
              selectedCategory.id === category.id && { color: theme.textWhite }
            ]}>
              {category.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Input Area */}
      <View style={[styles.inputContainer, { 
        backgroundColor: theme.cardBackground,
        borderTopColor: theme.border
      }]}>
        <TextInput
          style={[styles.input, { 
            borderColor: theme.border,
            color: theme.textPrimary,
            backgroundColor: theme.cardBackground
          }]}
          value={newNote}
          onChangeText={setNewNote}
          placeholder={`Add to ${selectedCategory.name}...`}
          placeholderTextColor={theme.textLight}
          multiline
        />
        <TouchableOpacity
          style={[styles.addButton, { backgroundColor: selectedCategory.color }]}
          onPress={addNote}
        >
          <Text style={[styles.addButtonText, { color: theme.textWhite }]}>
            Add
          </Text>
        </TouchableOpacity>
      </View>

      {/* Notes List */}
      {notes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyText, { color: theme.textPrimary }]}>
            No notes yet
          </Text>
          <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>
            This is your private space - only you can see what's here
          </Text>
        </View>
      ) : (
        <FlatList
          data={notes}
          renderItem={renderNote}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.notesList}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  categoryContainer: {
    backgroundColor: 'white',
    padding: 10,
  },
  categoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
    marginBottom: 10,
  },
  categoryEmoji: {
    fontSize: 24,
    marginRight: 10,
  },
  categoryText: {
    fontSize: 16,
    color: '#333',
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#ddd',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginRight: 10,
    maxHeight: 100,
  },
  addButton: {
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  addButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  notesList: {
    padding: 10,
  },
  noteContainer: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  noteContent: {
    flex: 1,
  },
  noteText: {
    fontSize: 16,
    color: '#333',
  },
  noteDate: {
    fontSize: 16,
    color: '#999',
    marginTop: 5,
  },
  deleteButton: {
    padding: 5,
  },
  deleteButtonText: {
    fontSize: 24,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#666',
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
});