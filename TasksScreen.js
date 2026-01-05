import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  Modal,
} from 'react-native';
import { collection, addDoc, onSnapshot, updateDoc, deleteDoc, doc, query, orderBy, where } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { useTheme } from './ThemeContext';
import Storage from './storage';

const CATEGORIES = [
  { name: 'Groceries', color: '#FF6B6B', emoji: '🛒' },
  { name: 'Date Ideas', color: '#FF69B4', emoji: '💕' },
  { name: 'Home Tasks', color: '#4ECDC4', emoji: '🏠' },
  { name: 'Bills', color: '#FFE66D', emoji: '💰' },
  { name: 'Health', color: '#95E1D3', emoji: '🏥' },
  { name: 'Other', color: '#A8E6CF', emoji: '📌' },
];

export default function TasksScreen() {
  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState('');
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]);
  const { theme } = useTheme();

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    try {
      const householdId = await Storage.getItem('householdId');
      const q = query(
        collection(db, 'tasks'),
        where('householdId', '==', householdId),
        orderBy('timestamp', 'desc')
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const tasksList = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setTasks(tasksList);
      });

      return unsubscribe;
    } catch (error) {
      console.error('Error loading tasks:', error);
    }
  };

  const addTask = async () => {
    if (newTask.trim() === '') return;

    try {
      const householdId = await Storage.getItem('householdId');
      const displayName = await Storage.getItem('displayName');
      const currentUserId = auth.currentUser?.uid;

      console.log('✅ Adding task with householdId:', householdId);

      const taskData = {
        text: newTask,
        completed: false,
        category: selectedCategory.name,
        categoryColor: selectedCategory.color,
        categoryEmoji: selectedCategory.emoji,
        householdId: householdId,
        timestamp: new Date(),
        createdBy: currentUserId || 'unknown',
        createdByName: displayName || 'Partner',
      };

      const docRef = await addDoc(collection(db, 'tasks'), taskData);
      console.log('✅ Task saved with ID:', docRef.id);

      // Create notification for partner
      try {
        await addDoc(collection(db, 'notifications'), {
          type: 'task_added',
          householdId: householdId,
          senderId: currentUserId,
          senderName: displayName || 'Your partner',
          title: '✅ New Task Added',
          body: `${selectedCategory.emoji} ${newTask}`,
          data: {
            taskId: docRef.id,
            screen: 'Tasks',
            category: selectedCategory.name,
          },
          timestamp: new Date(),
          read: false,
        });

        console.log('🔔 Task notification queued for partner');
      } catch (notifError) {
        console.error('⚠️ Failed to queue notification:', notifError);
      }

      setNewTask('');
    } catch (error) {
      console.error('❌ Error adding task:', error);
      Alert.alert('Error', 'Could not add task. Please try again.');
    }
  };

  const toggleTask = async (taskId, currentStatus) => {
    try {
      const taskRef = doc(db, 'tasks', taskId);
      const task = tasks.find(t => t.id === taskId);
      
      await updateDoc(taskRef, {
        completed: !currentStatus,
        completedAt: !currentStatus ? new Date() : null,
        completedBy: !currentStatus ? auth.currentUser?.uid : null,
      });

      // Send notification if completing task
      if (!currentStatus && task) {
        const householdId = await Storage.getItem('householdId');
        const displayName = await Storage.getItem('displayName');
        const currentUserId = auth.currentUser?.uid;

        try {
          await addDoc(collection(db, 'notifications'), {
            type: 'task_completed',
            householdId: householdId,
            senderId: currentUserId,
            senderName: displayName || 'Your partner',
            title: '✅ Task Completed',
            body: `${task.categoryEmoji} ${task.text}`,
            data: {
              taskId: taskId,
              screen: 'Tasks',
            },
            timestamp: new Date(),
            read: false,
          });

          console.log('🔔 Task completion notification queued');
        } catch (notifError) {
          console.error('⚠️ Failed to queue completion notification:', notifError);
        }
      }
    } catch (error) {
      console.error('Error updating task:', error);
      Alert.alert('Error', 'Could not update task.');
    }
  };

  const deleteTask = async (taskId) => {
    try {
      console.log('🗑️ Deleting task:', taskId);
      await deleteDoc(doc(db, 'tasks', taskId));
      console.log('✅ Task deleted successfully');
    } catch (error) {
      console.error('❌ Error deleting task:', error);
      Alert.alert('Error', 'Could not delete task: ' + error.message);
    }
  };

  const renderTask = ({ item }) => (
    <View style={[
      styles.taskContainer,
      {
        borderLeftColor: item.categoryColor,
        borderLeftWidth: 4,
        backgroundColor: theme.cardBackground
      }
    ]}>
      <TouchableOpacity
        style={styles.checkbox}
        onPress={() => toggleTask(item.id, item.completed)}
      >
        <View style={[
          styles.checkboxInner,
          { borderColor: theme.primary },
          item.completed && { backgroundColor: theme.primary }
        ]}>
          {item.completed && <Text style={styles.checkmark}>✓</Text>}
        </View>
      </TouchableOpacity>

      <View style={styles.taskContent}>
        <Text style={[
          styles.taskText,
          { color: theme.textPrimary },
          item.completed && styles.taskTextCompleted
        ]}>
          {item.text}
        </Text>
        <Text style={[styles.categoryText, { color: theme.textSecondary }]}>
          {item.categoryEmoji} {item.category}
        </Text>
        {item.createdByName && (
          <Text style={[styles.createdByText, { color: theme.textSecondary }]}>
            Added by {item.createdByName}
          </Text>
        )}
      </View>

      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => deleteTask(item.id)}
      >
        <Text style={styles.deleteButtonText}>🗑️</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Category Selection & Input */}
      <View style={styles.inputSection}>
        <TouchableOpacity
          style={[styles.categoryButton, { backgroundColor: selectedCategory.color }]}
          onPress={() => setShowCategoryModal(true)}
        >
          <Text style={styles.categoryButtonText}>{selectedCategory.emoji}</Text>
        </TouchableOpacity>

        <TextInput
          style={[styles.input, {
            borderColor: theme.border,
            color: theme.textPrimary
          }]}
          placeholder="Add a new task..."
          placeholderTextColor={theme.textSecondary}
          value={newTask}
          onChangeText={setNewTask}
          onSubmitEditing={addTask}
        />

        <TouchableOpacity style={styles.addButton} onPress={addTask}>
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Tasks List */}
      <FlatList
        data={tasks}
        renderItem={renderTask}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.tasksList}
        ListEmptyComponent={
          <View style={{ padding: 40, alignItems: 'center' }}>
            <Text style={{ color: theme.textSecondary, fontSize: 16 }}>
              No tasks yet. Add one above!
            </Text>
          </View>
        }
      />

      {/* Category Selection Modal */}
      <Modal
        visible={showCategoryModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCategoryModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Category</Text>

            {CATEGORIES.map((category) => (
              <TouchableOpacity
                key={category.name}
                style={[styles.categoryOption, { backgroundColor: category.color }]}
                onPress={() => {
                  setSelectedCategory(category);
                  setShowCategoryModal(false);
                }}
              >
                <Text style={styles.categoryOptionText}>
                  {category.emoji} {category.name}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowCategoryModal(false)}
            >
              <Text style={styles.closeButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  inputSection: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: 'white',
    alignItems: 'center',
  },
  categoryButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  categoryButtonText: {
    fontSize: 24,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginRight: 10,
  },
  addButton: {
    backgroundColor: '#007AFF',
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonText: {
    color: 'white',
    fontSize: 30,
  },
  tasksList: {
    padding: 10,
  },
  taskContainer: {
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
  checkbox: {
    marginRight: 15,
  },
  checkboxInner: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkmark: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  taskContent: {
    flex: 1,
  },
  taskText: {
    fontSize: 16,
    color: '#333',
  },
  taskTextCompleted: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  categoryText: {
    fontSize: 14,
    color: '#666',
    marginTop: 5,
  },
  createdByText: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
    fontStyle: 'italic',
  },
  deleteButton: {
    padding: 5,
  },
  deleteButtonText: {
    fontSize: 24,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    width: '80%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  categoryOption: {
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  categoryOptionText: {
    fontSize: 18,
    color: 'white',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  closeButton: {
    marginTop: 10,
    padding: 15,
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
  },
  closeButtonText: {
    textAlign: 'center',
    fontSize: 16,
  },
});