import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Modal,
  Alert,
  ScrollView,
} from 'react-native';
import { collection, addDoc, onSnapshot, updateDoc, deleteDoc, doc, query, orderBy, where } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import { useTheme } from './ThemeContext';
import Storage from './storage';

const OCCASIONS = [
  'Birthday',
  'Christmas',
  'Anniversary',
  'Wedding',
  'Baby Shower',
  'Graduation',
  'Thank You',
  'Just Because'
];

export default function GiftTrackerScreen() {
  const { theme } = useTheme();
  const [gifts, setGifts] = useState([]);
  const [filteredGifts, setFilteredGifts] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState('all');
  const [uniquePeople, setUniquePeople] = useState([]);
  const [newGift, setNewGift] = useState({
    personName: '',
    giftIdea: '',
    price: '',
    store: '',
    link: '',
    occasion: OCCASIONS[0],
    notes: '',
    purchased: false
  });

  useEffect(() => {
    loadGifts();
  }, []);

  // Update filtered gifts when gifts or selectedPerson changes
  useEffect(() => {
    filterGifts();
  }, [gifts, selectedPerson]);

  // Extract unique people whenever gifts change
  useEffect(() => {
    const people = [...new Set(gifts.map(gift => gift.personName))].sort();
    setUniquePeople(people);
  }, [gifts]);

  const loadGifts = async () => {
    try {
      const householdId = await Storage.getItem('householdId');
      if (!householdId) {
        console.log('No household ID');
        return;
      }

      const giftsRef = collection(db, 'shared-gifts');
      const q = query(
        giftsRef,
        where('householdId', '==', householdId)
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const giftList = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        // Sort by person name, then by gift idea
        giftList.sort((a, b) => {
          if (a.personName < b.personName) return -1;
          if (a.personName > b.personName) return 1;
          // If same person, sort by gift idea
          if (a.giftIdea < b.giftIdea) return -1;
          if (a.giftIdea > b.giftIdea) return 1;
          return 0;
        });
        
        setGifts(giftList);
      });

      return unsubscribe;
    } catch (error) {
      console.error('Error loading gifts:', error);
    }
  };

  const filterGifts = () => {
    if (selectedPerson === 'all') {
      setFilteredGifts(gifts);
    } else {
      const filtered = gifts.filter(gift => gift.personName === selectedPerson);
      setFilteredGifts(filtered);
    }
  };

  const addGift = async () => {
    if (newGift.personName.trim() === '' || newGift.giftIdea.trim() === '') {
      Alert.alert('Error', 'Please enter person name and gift idea');
      return;
    }

    try {
      const householdId = await Storage.getItem('householdId');
      const displayName = await Storage.getItem('displayName');
      const currentUserId = auth.currentUser?.uid;

      const giftData = {
        ...newGift,
        householdId: householdId,
        addedBy: currentUserId,
        addedByName: displayName || 'Partner',
        timestamp: new Date()
      };

      const docRef = await addDoc(collection(db, 'shared-gifts'), giftData);
      console.log('✅ Gift idea added:', docRef.id);

      // Create notification for partner
      try {
        const occasionEmoji = {
          'Birthday': '🎂',
          'Christmas': '🎄',
          'Anniversary': '💕',
          'Wedding': '💍',
          'Baby Shower': '👶',
          'Graduation': '🎓',
          'Thank You': '🙏',
          'Just Because': '💝'
        };

        const emoji = occasionEmoji[newGift.occasion] || '🎁';

        await addDoc(collection(db, 'notifications'), {
          type: 'gift_idea_added',
          householdId: householdId,
          senderId: currentUserId,
          senderName: displayName || 'Your partner',
          title: '🎁 New Gift Idea',
          body: `${emoji} ${newGift.giftIdea} for ${newGift.personName}${newGift.price ? ` (${newGift.price})` : ''}`,
          data: {
            giftId: docRef.id,
            screen: 'GiftTracker',
            personName: newGift.personName,
            occasion: newGift.occasion,
          },
          timestamp: new Date(),
          read: false,
        });

        console.log('🔔 Gift idea notification queued');
      } catch (notifError) {
        console.error('⚠️ Failed to queue notification:', notifError);
      }

      // Reset form
      setNewGift({
        personName: '',
        giftIdea: '',
        price: '',
        store: '',
        link: '',
        occasion: OCCASIONS[0],
        notes: '',
        purchased: false
      });
      
      setShowAddModal(false);
      Alert.alert('Success', 'Gift idea added!');
    } catch (error) {
      console.error('Error adding gift:', error);
      Alert.alert('Error', 'Failed to add gift idea');
    }
  };

  const togglePurchased = async (giftId, currentStatus) => {
    try {
      const gift = gifts.find(g => g.id === giftId);
      if (!gift) return;

      const giftRef = doc(db, 'shared-gifts', giftId);
      await updateDoc(giftRef, {
        purchased: !currentStatus,
        purchaseDate: !currentStatus ? new Date() : null,
        purchasedBy: !currentStatus ? auth.currentUser?.uid : null,
      });

      // Notify partner when gift is purchased
      if (!currentStatus) {
        const householdId = await Storage.getItem('householdId');
        const displayName = await Storage.getItem('displayName');
        const currentUserId = auth.currentUser?.uid;

        try {
          const occasionEmoji = {
            'Birthday': '🎂',
            'Christmas': '🎄',
            'Anniversary': '💕',
            'Wedding': '💍',
            'Baby Shower': '👶',
            'Graduation': '🎓',
            'Thank You': '🙏',
            'Just Because': '💝'
          };

          const emoji = occasionEmoji[gift.occasion] || '🎁';

          await addDoc(collection(db, 'notifications'), {
            type: 'gift_purchased',
            householdId: householdId,
            senderId: currentUserId,
            senderName: displayName || 'Your partner',
            title: '✅ Gift Purchased',
            body: `${emoji} ${gift.giftIdea} for ${gift.personName}`,
            data: {
              giftId: giftId,
              screen: 'GiftTracker',
              personName: gift.personName,
            },
            timestamp: new Date(),
            read: false,
          });

          console.log('🔔 Gift purchase notification queued');
        } catch (notifError) {
          console.error('⚠️ Failed to queue notification:', notifError);
        }
      }
    } catch (error) {
      console.error('Error updating gift:', error);
    }
  };

  const deleteGift = async (giftId) => {
    Alert.alert(
      'Delete Gift',
      'Are you sure you want to delete this gift idea?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'shared-gifts', giftId));
              console.log('✅ Gift deleted');
            } catch (error) {
              console.error('❌ Error deleting gift:', error);
              Alert.alert('Error', 'Could not delete gift');
            }
          }
        }
      ]
    );
  };

  const renderGift = ({ item }) => (
    <View style={[
      styles.giftCard,
      { 
        backgroundColor: theme.cardBackground,
        borderLeftColor: theme.primary,
        borderLeftWidth: 4,
      },
      item.purchased && { 
        backgroundColor: theme.accent,
        opacity: 0.6 
      }
    ]}>
      <View style={styles.giftHeader}>
        <View style={styles.giftTitleSection}>
          <Text style={[styles.personName, { color: theme.primary }]}>
            For: {item.personName}
          </Text>
          <Text style={[styles.giftIdea, { color: theme.textPrimary }]}>
            {item.giftIdea}
          </Text>
        </View>
        <TouchableOpacity onPress={() => deleteGift(item.id)}>
          <Text style={styles.deleteButton}>🗑️</Text>
        </TouchableOpacity>
      </View>

      {item.price && (
        <Text style={[styles.giftDetail, { color: theme.textSecondary }]}>
          💰 {item.price}
        </Text>
      )}
      {item.store && (
        <Text style={[styles.giftDetail, { color: theme.textSecondary }]}>
          🏪 {item.store}
        </Text>
      )}
      <Text style={[styles.giftDetail, { color: theme.textSecondary }]}>
        🎉 {item.occasion}
      </Text>
      {item.notes && (
        <Text style={[styles.giftNotes, { color: theme.textLight }]}>
          📝 {item.notes}
        </Text>
      )}
      {item.addedByName && (
        <Text style={[styles.addedByText, { color: theme.textLight }]}>
          Added by {item.addedByName}
        </Text>
      )}

      <TouchableOpacity
        style={[
          styles.purchasedButton,
          { backgroundColor: theme.border },
          item.purchased && { backgroundColor: theme.success }
        ]}
        onPress={() => togglePurchased(item.id, item.purchased)}
      >
        <Text style={[
          styles.purchasedButtonText,
          { color: theme.textPrimary },
          item.purchased && { color: theme.textWhite }
        ]}>
          {item.purchased ? '✓ Purchased' : 'Mark as Purchased'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Add Gift Button */}
      <TouchableOpacity
        style={[styles.addButton, { backgroundColor: theme.primary }]}
        onPress={() => setShowAddModal(true)}
      >
        <Text style={styles.addButtonText}>+ Add Gift Idea</Text>
      </TouchableOpacity>

      {/* Person Filter Buttons */}
      {uniquePeople.length > 0 && (
        <View style={[styles.personFilter, { backgroundColor: theme.cardBackground }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {/* "All" button */}
            <TouchableOpacity
              style={[
                styles.personButton,
                { backgroundColor: theme.border },
                selectedPerson === 'all' && [
                  styles.personButtonActive,
                  { backgroundColor: theme.primary }
                ]
              ]}
              onPress={() => setSelectedPerson('all')}
            >
              <Text style={[
                styles.personButtonText,
                { color: theme.textPrimary },
                selectedPerson === 'all' && [
                  styles.personButtonTextActive,
                  { color: theme.textWhite }
                ]
              ]}>
                All ({gifts.length})
              </Text>
            </TouchableOpacity>

            {/* Person buttons */}
            {uniquePeople.map((person, index) => {
              const personGiftCount = gifts.filter(g => g.personName === person).length;
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.personButton,
                    { backgroundColor: theme.border },
                    selectedPerson === person && [
                      styles.personButtonActive,
                      { backgroundColor: theme.primary }
                    ]
                  ]}
                  onPress={() => setSelectedPerson(person)}
                >
                  <Text style={[
                    styles.personButtonText,
                    { color: theme.textPrimary },
                    selectedPerson === person && [
                      styles.personButtonTextActive,
                      { color: theme.textWhite }
                    ]
                  ]}>
                    {person} ({personGiftCount})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Gift List */}
      {filteredGifts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            {selectedPerson === 'all' 
              ? '🎁 No gift ideas yet' 
              : `No gifts for ${selectedPerson}`}
          </Text>
          <Text style={[styles.emptySubtext, { color: theme.textLight }]}>
            Tap the button above to add one!
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredGifts}
          renderItem={renderGift}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.giftsList}
        />
      )}

      {/* Add Gift Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.modalContainer}>
          <ScrollView style={[styles.modalContent, { backgroundColor: theme.cardBackground }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              🎁 Add Gift Idea
            </Text>

            {/* Person Name */}
            <Text style={[styles.label, { color: theme.textPrimary }]}>
              Person's Name *
            </Text>
            <TextInput
              style={[styles.input, { 
                borderColor: theme.border,
                color: theme.textPrimary,
                backgroundColor: theme.background 
              }]}
              placeholder="e.g., Jeff"
              placeholderTextColor={theme.textLight}
              value={newGift.personName}
              onChangeText={(text) => setNewGift({...newGift, personName: text})}
            />

            {/* Gift Idea */}
            <Text style={[styles.label, { color: theme.textPrimary }]}>
              Gift Idea *
            </Text>
            <TextInput
              style={[styles.input, { 
                borderColor: theme.border,
                color: theme.textPrimary,
                backgroundColor: theme.background 
              }]}
              placeholder="e.g., Wireless headphones"
              placeholderTextColor={theme.textLight}
              value={newGift.giftIdea}
              onChangeText={(text) => setNewGift({...newGift, giftIdea: text})}
            />

            {/* Price */}
            <Text style={[styles.label, { color: theme.textPrimary }]}>
              Price (optional)
            </Text>
            <TextInput
              style={[styles.input, { 
                borderColor: theme.border,
                color: theme.textPrimary,
                backgroundColor: theme.background 
              }]}
              placeholder="e.g., $50"
              placeholderTextColor={theme.textLight}
              value={newGift.price}
              onChangeText={(text) => setNewGift({...newGift, price: text})}
            />

            {/* Store */}
            <Text style={[styles.label, { color: theme.textPrimary }]}>
              Store (optional)
            </Text>
            <TextInput
              style={[styles.input, { 
                borderColor: theme.border,
                color: theme.textPrimary,
                backgroundColor: theme.background 
              }]}
              placeholder="e.g., Amazon"
              placeholderTextColor={theme.textLight}
              value={newGift.store}
              onChangeText={(text) => setNewGift({...newGift, store: text})}
            />

            {/* Occasion */}
            <Text style={[styles.label, { color: theme.textPrimary }]}>
              Occasion
            </Text>
            <View style={styles.occasionButtons}>
              {OCCASIONS.map((occasion) => (
                <TouchableOpacity
                  key={occasion}
                  style={[
                    styles.occasionButton,
                    { backgroundColor: theme.border },
                    newGift.occasion === occasion && [
                      styles.occasionButtonSelected,
                      { backgroundColor: theme.primary }
                    ]
                  ]}
                  onPress={() => setNewGift({...newGift, occasion})}
                >
                  <Text style={[
                    styles.occasionButtonText,
                    { color: theme.textPrimary },
                    newGift.occasion === occasion && [
                      styles.occasionButtonTextSelected,
                      { color: theme.textWhite }
                    ]
                  ]}>
                    {occasion}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Notes */}
            <Text style={[styles.label, { color: theme.textPrimary }]}>
              Notes (optional)
            </Text>
            <TextInput
              style={[styles.input, styles.textArea, { 
                borderColor: theme.border,
                color: theme.textPrimary,
                backgroundColor: theme.background 
              }]}
              placeholder="Any additional notes..."
              placeholderTextColor={theme.textLight}
              value={newGift.notes}
              onChangeText={(text) => setNewGift({...newGift, notes: text})}
              multiline
              numberOfLines={4}
            />

            {/* Buttons */}
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.cancelButton, { backgroundColor: theme.border }]}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={[styles.cancelButtonText, { color: theme.textPrimary }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, { backgroundColor: theme.primary }]}
                onPress={addGift}
              >
                <Text style={styles.saveButtonText}>Save Gift</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  addButton: {
    margin: 15,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  addButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  personFilter: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  personButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
  },
  personButtonActive: {
    // Defined by theme
  },
  personButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  personButtonTextActive: {
    // Defined by theme
  },
  giftsList: {
    padding: 10,
  },
  giftCard: {
    borderRadius: 10,
    padding: 15,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  giftHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  giftTitleSection: {
    flex: 1,
  },
  personName: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  giftIdea: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  deleteButton: {
    fontSize: 20,
  },
  giftDetail: {
    fontSize: 14,
    marginBottom: 5,
  },
  giftNotes: {
    fontSize: 14,
    fontStyle: 'italic',
    marginTop: 5,
  },
  addedByText: {
    fontSize: 12,
    marginTop: 5,
    fontStyle: 'italic',
  },
  purchasedButton: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  purchasedButtonText: {
    fontWeight: 'bold',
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
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    textAlign: 'center',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 20,
  },
  modalContent: {
    borderRadius: 20,
    padding: 20,
    maxHeight: '90%',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 15,
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  occasionButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 5,
  },
  occasionButton: {
    padding: 10,
    borderRadius: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  occasionButtonSelected: {
    // Defined by theme
  },
  occasionButtonText: {
    // Defined by theme
  },
  occasionButtonTextSelected: {
    // Defined by theme
  },
  modalButtons: {
    flexDirection: 'row',
    marginTop: 20,
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  saveButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});