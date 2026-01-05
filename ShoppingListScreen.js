import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  StyleSheet,
  Animated,
} from 'react-native';
import { collection, addDoc, onSnapshot, updateDoc, deleteDoc, doc, query, orderBy, where } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import Storage from './storage';

const CATEGORIES = [
  { id: 'produce', name: 'Produce', emoji: '🥬', color: '#4CAF50' },
  { id: 'dairy', name: 'Dairy', emoji: '🥛', color: '#2196F3' },
  { id: 'meat', name: 'Meat', emoji: '🥩', color: '#F44336' },
  { id: 'bakery', name: 'Bakery', emoji: '🥖', color: '#FF9800' },
  { id: 'pantry', name: 'Pantry', emoji: '🥫', color: '#795548' },
  { id: 'frozen', name: 'Frozen', emoji: '🧊', color: '#00BCD4' },
  { id: 'snacks', name: 'Snacks', emoji: '🍿', color: '#FFC107' },
  { id: 'beverages', name: 'Beverages', emoji: '🥤', color: '#9C27B0' },
  { id: 'household', name: 'Household', emoji: '🧹', color: '#607D8B' },
  { id: 'other', name: 'Other', emoji: '📦', color: '#9E9E9E' },
];

export default function ShoppingListScreen() {
  const [items, setItems] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newItem, setNewItem] = useState({
    name: '',
    quantity: '1',
    category: CATEGORIES[0],
    notes: '',
  });
  const [filter, setFilter] = useState('active'); // active, inCart, purchased

  const fadeAnim = new Animated.Value(1);

  useEffect(() => {
    const unsubscribe = loadShoppingItems();
    return () => unsubscribe && unsubscribe();
  }, []);

  const loadShoppingItems = async () => {
    try {
      const householdId = await Storage.getItem('householdId');
      if (!householdId) return;

      const itemsRef = collection(db, 'shopping-list');
      const q = query(itemsRef, where('householdId', '==', householdId), orderBy('timestamp', 'desc'));

      const unsubscribe = onSnapshot(q, snapshot => {
        const itemsList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setItems(itemsList);
      });

      return unsubscribe;
    } catch (error) {
      console.error('Error loading shopping items:', error);
    }
  };

  const addItem = async () => {
    if (!newItem.name.trim()) {
      Alert.alert('Error', 'Please enter an item name');
      return;
    }

    try {
      const householdId = await Storage.getItem('householdId');
      const displayName = await Storage.getItem('displayName');
      const currentUserId = auth.currentUser?.uid;

      const itemData = {
        name: newItem.name,
        quantity: newItem.quantity,
        category: newItem.category.id,
        categoryName: newItem.category.name,
        categoryEmoji: newItem.category.emoji,
        categoryColor: newItem.category.color,
        notes: newItem.notes,
        inCart: false,
        purchased: false,
        householdId,
        addedBy: currentUserId,
        addedByName: displayName || 'Partner',
        timestamp: new Date(),
      };

      const docRef = await addDoc(collection(db, 'shopping-list'), itemData);
      console.log('✅ Shopping item added:', docRef.id);

      // Create notification for partner
      try {
        await addDoc(collection(db, 'notifications'), {
          type: 'shopping_item_added',
          householdId: householdId,
          senderId: currentUserId,
          senderName: displayName || 'Your partner',
          title: '🛒 Shopping Item Added',
          body: `${newItem.category.emoji} ${newItem.name} (${newItem.quantity})`,
          data: {
            itemId: docRef.id,
            screen: 'Shopping',
            category: newItem.category.name,
          },
          timestamp: new Date(),
          read: false,
        });

        console.log('🔔 Shopping item notification queued');
      } catch (notifError) {
        console.error('⚠️ Failed to queue notification:', notifError);
      }

      setNewItem({ name: '', quantity: '1', category: CATEGORIES[0], notes: '' });
      setShowAddModal(false);
    } catch (error) {
      console.error('Error adding item:', error);
      Alert.alert('Error', 'Failed to add item');
    }
  };

  const toggleInCart = async (item) => {
    try {
      const itemRef = doc(db, 'shopping-list', item.id);
      const newInCartStatus = !item.inCart;
      
      await updateDoc(itemRef, {
        inCart: newInCartStatus,
        inCartTime: newInCartStatus ? new Date() : null,
      });

      // Notify partner when item is added to cart
      if (newInCartStatus) {
        const householdId = await Storage.getItem('householdId');
        const displayName = await Storage.getItem('displayName');
        const currentUserId = auth.currentUser?.uid;

        try {
          await addDoc(collection(db, 'notifications'), {
            type: 'shopping_item_in_cart',
            householdId: householdId,
            senderId: currentUserId,
            senderName: displayName || 'Your partner',
            title: '🛒 Item Added to Cart',
            body: `${item.categoryEmoji} ${item.name}`,
            data: {
              itemId: item.id,
              screen: 'Shopping',
            },
            timestamp: new Date(),
            read: false,
          });

          console.log('🔔 In cart notification queued');
        } catch (notifError) {
          console.error('⚠️ Failed to queue notification:', notifError);
        }
      }
    } catch (error) {
      console.error(error);
    }
  };

  const togglePurchased = async (item) => {
    try {
      const itemRef = doc(db, 'shopping-list', item.id);
      const newPurchasedStatus = !item.purchased;
      
      await updateDoc(itemRef, {
        purchased: newPurchasedStatus,
        purchasedTime: newPurchasedStatus ? new Date() : null,
        purchasedBy: newPurchasedStatus ? auth.currentUser?.uid : null,
      });

      animatePurchased();

      // Notify partner when item is purchased
      if (newPurchasedStatus) {
        const householdId = await Storage.getItem('householdId');
        const displayName = await Storage.getItem('displayName');
        const currentUserId = auth.currentUser?.uid;

        try {
          await addDoc(collection(db, 'notifications'), {
            type: 'shopping_item_purchased',
            householdId: householdId,
            senderId: currentUserId,
            senderName: displayName || 'Your partner',
            title: '✅ Item Purchased',
            body: `${item.categoryEmoji} ${item.name}`,
            data: {
              itemId: item.id,
              screen: 'Shopping',
            },
            timestamp: new Date(),
            read: false,
          });

          console.log('🔔 Purchase notification queued');
        } catch (notifError) {
          console.error('⚠️ Failed to queue notification:', notifError);
        }
      }
    } catch (error) {
      console.error(error);
    }
  };

  const deleteItem = async (itemId) => {
    try {
      await deleteDoc(doc(db, 'shopping-list', itemId));
      console.log('✅ Shopping item deleted');
    } catch (error) {
      console.error(error);
    }
  };

  const clearPurchasedItems = async () => {
    try {
      const purchasedItems = items.filter(item => item.purchased);
      
      if (purchasedItems.length === 0) return;

      const deletePromises = purchasedItems.map(item => 
        deleteDoc(doc(db, 'shopping-list', item.id))
      );
      
      await Promise.all(deletePromises);
      console.log('✅ Cleared', purchasedItems.length, 'purchased items');

      // Optional: Notify partner about bulk clear
      const householdId = await Storage.getItem('householdId');
      const displayName = await Storage.getItem('displayName');
      const currentUserId = auth.currentUser?.uid;

      try {
        await addDoc(collection(db, 'notifications'), {
          type: 'shopping_list_cleared',
          householdId: householdId,
          senderId: currentUserId,
          senderName: displayName || 'Your partner',
          title: '🧹 Shopping List Cleared',
          body: `Removed ${purchasedItems.length} purchased items`,
          data: {
            screen: 'Shopping',
            itemCount: purchasedItems.length,
          },
          timestamp: new Date(),
          read: false,
        });

        console.log('🔔 Clear list notification queued');
      } catch (notifError) {
        console.error('⚠️ Failed to queue notification:', notifError);
      }
    } catch (error) {
      console.error('Error clearing purchased items:', error);
    }
  };

  const getFilteredItems = () => {
    switch (filter) {
      case 'active': return items.filter(i => !i.inCart && !i.purchased);
      case 'inCart': return items.filter(i => i.inCart && !i.purchased);
      case 'purchased': return items.filter(i => i.purchased);
      default: return items;
    }
  };

  const filteredItems = getFilteredItems();

  // Counts for badges
  const counts = {
    active: items.filter(i => !i.inCart && !i.purchased).length,
    inCart: items.filter(i => i.inCart && !i.purchased).length,
    purchased: items.filter(i => i.purchased).length,
  };

  const animatePurchased = () => {
    Animated.sequence([
      Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F8F9FA' }}>
      {/* Header */}
      <Text style={{ fontSize: 24, fontWeight: 'bold', margin: 20 }}>Shopping List</Text>

      {/* Add Item Button */}
      <View style={{ paddingHorizontal: 20, marginBottom: 10 }}>
        <TouchableOpacity
          onPress={() => setShowAddModal(true)}
          style={{ backgroundColor: '#4CAF50', padding: 12, borderRadius: 10, alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontWeight: 'bold' }}>+ Add Item</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterContainer}>
        {['active', 'inCart', 'purchased'].map(f => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.filterTab, filter === f && styles.filterTabActive]}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {f === 'active' ? 'Active' : f === 'inCart' ? 'In Cart' : 'Purchased'}
            </Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{counts[f]}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {/* Clear Purchased Button */}
      {items.some(i => i.purchased) && (
        <View style={{ paddingHorizontal: 20, marginVertical: 10 }}>
          <TouchableOpacity
            onPress={clearPurchasedItems}
            style={{ backgroundColor: '#ff6b6b', padding: 12, borderRadius: 10, alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontWeight: 'bold' }}>Clear Purchased Items</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Items List */}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}>
        {filteredItems.map(item => (
          <Animated.View key={item.id} style={{ opacity: fadeAnim }}>
            <View style={[styles.itemCard, { borderLeftColor: item.categoryColor }]}>
              <TouchableOpacity onPress={() => setShowAddModal(true)}>
                <Text style={[styles.itemName, item.purchased && styles.itemNameCompleted]}>
                  {item.name} • Qty: {item.quantity}
                </Text>
                {item.notes ? <Text style={styles.itemNotes}>{item.notes}</Text> : null}
                {item.addedByName && (
                  <Text style={styles.addedByText}>Added by {item.addedByName}</Text>
                )}
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', marginTop: 8 }}>
                {!item.purchased && (
                  <TouchableOpacity
                    onPress={() => toggleInCart(item)}
                    style={[styles.actionButton, item.inCart && styles.actionButtonActive]}
                  >
                    <Text style={styles.actionButtonText}>{item.inCart ? '✓ In Cart' : 'Add to Cart'}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => togglePurchased(item)}
                  style={[styles.actionButton, item.purchased && styles.actionButtonActive]}
                >
                  <Text style={styles.actionButtonText}>{item.purchased ? '✓ Purchased' : 'Mark Purchased'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteItem(item.id)} style={{ marginLeft: 10 }}>
                  <Text style={{ fontSize: 18, color: 'red' }}>🗑️</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Animated.View>
        ))}
      </ScrollView>

      {/* Add/Edit Item Modal */}
      <Modal visible={showAddModal} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Item</Text>
            <TextInput
              placeholder="Item Name"
              value={newItem.name}
              onChangeText={(text) => setNewItem({ ...newItem, name: text })}
              style={styles.input}
            />
            <TextInput
              placeholder="Quantity"
              value={newItem.quantity}
              onChangeText={(text) => setNewItem({ ...newItem, quantity: text })}
              style={styles.input}
            />
            <ScrollView horizontal style={{ marginVertical: 10 }}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setNewItem({ ...newItem, category: cat })}
                  style={[
                    styles.categoryChip,
                    { backgroundColor: cat.color },
                    newItem.category.id === cat.id && styles.categoryChipSelected
                  ]}
                >
                  <Text style={styles.categoryChipEmoji}>{cat.emoji}</Text>
                  <Text style={styles.categoryChipText}>{cat.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput
              placeholder="Notes"
              value={newItem.notes}
              onChangeText={(text) => setNewItem({ ...newItem, notes: text })}
              style={[styles.input, { minHeight: 60 }]}
              multiline
            />
            <TouchableOpacity
              onPress={addItem}
              style={[styles.saveButton, { backgroundColor: '#4CAF50' }]}
            >
              <Text style={styles.saveButtonText}>Save Item</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowAddModal(false)}
              style={[styles.saveButton, { backgroundColor: '#ccc', marginTop: 10 }]}
            >
              <Text style={styles.saveButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  filterContainer: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 10 },
  filterTab: { flex: 1, padding: 10, alignItems: 'center', borderRadius: 10, backgroundColor: '#eee', marginHorizontal: 3, flexDirection: 'row', justifyContent: 'center' },
  filterTabActive: { backgroundColor: '#4CAF50' },
  filterText: { color: '#666', fontWeight: '600', marginRight: 6 },
  filterTextActive: { color: '#fff' },
  badge: { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 6, paddingVertical: 2, minWidth: 24, alignItems: 'center' },
  badgeText: { color: '#4CAF50', fontWeight: 'bold' },
  itemCard: { backgroundColor: '#fff', borderRadius: 12, padding: 15, marginBottom: 12, borderLeftWidth: 4 },
  itemName: { fontSize: 16, fontWeight: '600', marginBottom: 4 },
  itemNameCompleted: { textDecorationLine: 'line-through', color: '#999' },
  itemNotes: { fontSize: 14, fontStyle: 'italic', color: '#666', marginTop: 4 },
  addedByText: { fontSize: 12, color: '#999', marginTop: 4 },
  actionButton: { flex: 1, padding: 10, backgroundColor: '#ddd', borderRadius: 8, alignItems: 'center', marginRight: 8 },
  actionButtonActive: { backgroundColor: '#4CAF50' },
  actionButtonText: { color: '#333', fontWeight: '600' },
  modalContainer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '90%' },
  modalTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 15 },
  input: { backgroundColor: '#f8f8f8', padding: 12, borderRadius: 10, marginBottom: 10 },
  saveButton: { padding: 15, borderRadius: 10, alignItems: 'center' },
  saveButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  categoryChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, marginRight: 8 },
  categoryChipSelected: { borderWidth: 2, borderColor: '#fff' },
  categoryChipEmoji: { fontSize: 18, marginRight: 6 },
  categoryChipText: { fontSize: 14, fontWeight: '600', color: '#fff' },
});