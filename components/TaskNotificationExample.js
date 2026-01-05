import React from 'react';
import { View, Button, Alert } from 'react-native';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { sendNotificationToHouseholdMember } from '../services/notificationService';

/**
 * Example component showing how to create a task and notify household members
 */
export default function TaskNotificationExample({ 
  currentUserId, 
  currentUserName,
  householdId, 
  householdMembers 
}) {

  const createTaskAndNotify = async () => {
    try {
      // Step 1: Create the task in Firestore
      const taskRef = await addDoc(collection(db, 'tasks'), {
        householdId: householdId, // CRITICAL: Always include household ID
        title: 'Buy groceries',
        description: 'Milk, eggs, bread',
        assignedTo: null, // Or assign to specific user
        createdBy: currentUserId,
        createdAt: serverTimestamp(),
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
        completed: false,
      });

      console.log('Task created:', taskRef.id);

      // Step 2: Notify all OTHER household members
      const otherMembers = householdMembers.filter(
        member => member.id !== currentUserId
      );

      // Send notification to each member
      const notificationPromises = otherMembers.map(member => 
        sendNotificationToHouseholdMember(
          currentUserId,
          householdId,
          member.id,
          'New Task Added',
          `${currentUserName} added: Buy groceries`,
          { 
            type: 'task_added', 
            taskId: taskRef.id,
            taskTitle: 'Buy groceries'
          }
        )
      );

      await Promise.all(notificationPromises);

      Alert.alert(
        'Success', 
        `Task created and ${otherMembers.length} member(s) notified`
      );

    } catch (error) {
      console.error('Error creating task:', error);
      Alert.alert('Error', error.message);
    }
  };

  const assignTaskAndNotify = async (taskId, assigneeUserId, assigneeName) => {
    try {
      // Update task with assignee
      // (You would have a proper update function)
      
      // Notify the assignee
      await sendNotificationToHouseholdMember(
        currentUserId,
        householdId,
        assigneeUserId,
        'Task Assigned to You',
        `${currentUserName} assigned you: Buy groceries`,
        { 
          type: 'task_assigned', 
          taskId: taskId 
        }
      );

      Alert.alert('Success', `${assigneeName} has been notified`);

    } catch (error) {
      console.error('Error assigning task:', error);
      Alert.alert('Error', error.message);
    }
  };

  const completeTaskAndNotify = async (taskId, taskTitle) => {
    try {
      // Update task as completed
      // (You would have a proper update function)
      
      // Notify all other household members
      const otherMembers = householdMembers.filter(
        member => member.id !== currentUserId
      );

      const notificationPromises = otherMembers.map(member => 
        sendNotificationToHouseholdMember(
          currentUserId,
          householdId,
          member.id,
          'Task Completed',
          `${currentUserName} completed: ${taskTitle}`,
          { 
            type: 'task_completed', 
            taskId: taskId 
          }
        )
      );

      await Promise.all(notificationPromises);

      Alert.alert('Success', 'Task completed and household notified');

    } catch (error) {
      console.error('Error completing task:', error);
      Alert.alert('Error', error.message);
    }
  };

  return (
    <View style={{ padding: 20 }}>
      <Button 
        title="Create Task & Notify Household" 
        onPress={createTaskAndNotify} 
      />
    </View>
  );
}