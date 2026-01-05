import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, TextInput } from 'react-native';
import { db, auth } from './firebaseConfig';
import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, Timestamp, orderBy } from 'firebase/firestore';
import Storage from './storage';

const CATEGORIES = {
  Personal: '#FF6B6B', Work: '#4D96FF', Anniversary: '#FFD93D', Household: '#6BCB77', Other: '#92A9BD'
};

const REPEAT_OPTIONS = ['none', 'daily', 'weekly', 'monthly'];

export default function CalendarScreen() {
  const [events, setEvents] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedDay, setSelectedDay] = useState(new Date());
  const [range, setRange] = useState({ past: 30, future: 60 });

  // Form State
  const [editingId, setEditingId] = useState(null);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [tempTime, setTempTime] = useState('12:00');
  const [selectedCategory, setSelectedCategory] = useState('Personal');
  const [repeatOption, setRepeatOption] = useState('none');

  useEffect(() => {
    loadEvents();
    setTimeout(() => {
      document.getElementById('today-row')?.scrollIntoView({ block: 'center' });
    }, 800);
  }, []);

  const loadEvents = async () => {
    const hId = await Storage.getItem('householdId');
    const q = query(collection(db, 'events'), where('householdId', '==', hId), orderBy('date', 'asc'));
    const snap = await getDocs(q);
    setEvents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  };

  const jumpToToday = () => {
    document.getElementById('today-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleSave = async () => {
    try {
      const hId = await Storage.getItem('householdId');
      const displayName = await Storage.getItem('displayName');
      const currentUserId = auth.currentUser?.uid;

      const [hours, minutes] = tempTime.split(':');
      const finalDate = new Date(selectedDay);
      finalDate.setHours(parseInt(hours), parseInt(minutes));

      const eventData = {
        title: newEventTitle,
        date: Timestamp.fromDate(finalDate),
        category: selectedCategory,
        repeat: repeatOption,
        householdId: hId,
        createdBy: currentUserId,
        createdByName: displayName || 'Partner',
        updatedAt: Timestamp.now()
      };

      let eventId = editingId;
      const isEditing = !!editingId;

      if (isEditing) {
        // Update existing event
        await updateDoc(doc(db, 'events', editingId), eventData);
        console.log('✅ Event updated:', editingId);
      } else {
        // Create new event
        const docRef = await addDoc(collection(db, 'events'), eventData);
        eventId = docRef.id;
        console.log('✅ Event created:', docRef.id);
      }

      // Create notification for partner
      try {
        const categoryEmoji = {
          Personal: '👤',
          Work: '💼',
          Anniversary: '💕',
          Household: '🏠',
          Other: '📌'
        };

        const emoji = categoryEmoji[selectedCategory] || '📅';
        const formattedDate = finalDate.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });

        await addDoc(collection(db, 'notifications'), {
          type: isEditing ? 'event_updated' : 'event_added',
          householdId: hId,
          senderId: currentUserId,
          senderName: displayName || 'Your partner',
          title: isEditing ? '📅 Event Updated' : '📅 New Event Added',
          body: `${emoji} ${newEventTitle} - ${formattedDate}${repeatOption !== 'none' ? ` (${repeatOption})` : ''}`,
          data: {
            eventId: eventId,
            screen: 'Calendar',
            category: selectedCategory,
            eventDate: finalDate.toISOString(),
          },
          timestamp: new Date(),
          read: false,
        });

        console.log(`🔔 Event ${isEditing ? 'update' : 'creation'} notification queued`);

        // If the event is in the future, schedule a reminder notification
        const now = new Date();
        const daysBefore = 1; // Remind 1 day before
        const reminderDate = new Date(finalDate);
        reminderDate.setDate(reminderDate.getDate() - daysBefore);

        if (reminderDate > now && !isEditing) {
          await addDoc(collection(db, 'scheduledNotifications'), {
            type: 'event_reminder',
            householdId: hId,
            eventId: eventId,
            title: '⏰ Event Reminder',
            body: `Tomorrow: ${emoji} ${newEventTitle}`,
            scheduledFor: Timestamp.fromDate(reminderDate),
            data: {
              eventId: eventId,
              screen: 'Calendar',
            },
            createdAt: Timestamp.now(),
          });

          console.log('⏰ Event reminder scheduled for', reminderDate);
        }

      } catch (notifError) {
        console.error('⚠️ Failed to queue notification:', notifError);
      }

      closeModal();
      loadEvents();
    } catch (error) {
      console.error('❌ Error saving event:', error);
      alert('Failed to save event. Please try again.');
    }
  };

  const handleDelete = async () => {
    if (editingId) {
      const confirmDelete = window.confirm("Are you sure you want to delete this event?");
      if (confirmDelete) {
        try {
          await deleteDoc(doc(db, 'events', editingId));

          // Optional: Notify partner about deletion
          const hId = await Storage.getItem('householdId');
          const displayName = await Storage.getItem('displayName');
          const currentUserId = auth.currentUser?.uid;

          try {
            await addDoc(collection(db, 'notifications'), {
              type: 'event_deleted',
              householdId: hId,
              senderId: currentUserId,
              senderName: displayName || 'Your partner',
              title: '🗑️ Event Deleted',
              body: `${newEventTitle} was removed from the calendar`,
              data: {
                screen: 'Calendar',
              },
              timestamp: new Date(),
              read: false,
            });

            console.log('🔔 Event deletion notification queued');
          } catch (notifError) {
            console.error('⚠️ Failed to queue deletion notification:', notifError);
          }

          closeModal();
          loadEvents();
        } catch (error) {
          console.error('❌ Error deleting event:', error);
          alert('Failed to delete event.');
        }
      }
    }
  };

  const closeModal = () => {
    setModalVisible(false);
    setEditingId(null);
    setNewEventTitle('');
    setRepeatOption('none');
    setSelectedCategory('Personal');
  };

  const days = [];
  for (let i = -range.past; i <= range.future; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    days.push(d);
  }

  return (
    <View style={styles.outerContainer}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>Timeline</Text>
        <TouchableOpacity style={styles.todayBtn} onPress={jumpToToday}>
          <Text style={styles.todayBtnText}>Today</Text>
        </TouchableOpacity>
      </View>

      <div style={{ overflowY: 'auto', height: 'calc(100vh - 100px)', WebkitOverflowScrolling: 'touch' }}>
        {days.map((date) => {
          const isToday = date.toDateString() === new Date().toDateString();
          const dayEvents = events.filter(e => e.date.toDate().toDateString() === date.toDateString());

          return (
            <div key={date.toISOString()} id={isToday ? 'today-row' : undefined} style={{ display: 'flex', minHeight: '100px', borderBottom: '1px solid #f0f0f0', backgroundColor: isToday ? '#fff9f9' : 'transparent' }}>
              <View style={styles.dateColumn}>
                <Text style={[styles.dayLabel, isToday && styles.todayText]}>{date.toLocaleDateString('en-US', { weekday: 'short' })}</Text>
                <Text style={[styles.dateLabel, isToday && styles.todayText]}>{date.getDate()}</Text>
              </View>

              <TouchableOpacity
                style={styles.eventColumn}
                onPress={() => {
                  setSelectedDay(date);
                  setModalVisible(true);
                }}
              >
                {dayEvents.map(ev => (
                  <TouchableOpacity
                    key={ev.id}
                    style={[styles.eventBubble, { backgroundColor: CATEGORIES[ev.category] }]}
                    onPress={() => {
                      setEditingId(ev.id);
                      setNewEventTitle(ev.title);
                      setSelectedCategory(ev.category);
                      setRepeatOption(ev.repeat || 'none');
                      setTempTime(ev.date.toDate().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit' }));
                      setSelectedDay(ev.date.toDate());
                      setModalVisible(true);
                    }}
                  >
                    <Text style={styles.eventText}>{ev.title} {ev.repeat !== 'none' && '🔁'}</Text>
                    <Text style={styles.eventTime}>{ev.date.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                  </TouchableOpacity>
                ))}
                {dayEvents.length === 0 && <View style={styles.dotLine} />}
              </TouchableOpacity>
            </div>
          );
        })}
      </div>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalHeader}>{editingId ? 'Edit Event' : 'New Plan'}</Text>

            <TextInput style={styles.input} placeholder="Event Title" value={newEventTitle} onChangeText={setNewEventTitle} />

            <Text style={styles.label}>Category:</Text>
            <View style={styles.chipRow}>
              {Object.keys(CATEGORIES).map(cat => (
                <TouchableOpacity key={cat} onPress={() => setSelectedCategory(cat)} style={[styles.chip, selectedCategory === cat && styles.activeChip]}>
                  <Text style={[styles.chipText, selectedCategory === cat && { color: '#fff' }]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Repeat:</Text>
            <View style={styles.chipRow}>
              {REPEAT_OPTIONS.map(opt => (
                <TouchableOpacity key={opt} onPress={() => setRepeatOption(opt)} style={[styles.chip, repeatOption === opt && styles.activeChip]}>
                  <Text style={[styles.chipText, repeatOption === opt && { color: '#fff' }]}>{opt}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Time:</Text>
            <input type="time" value={tempTime} onChange={(e) => setTempTime(e.target.value)} style={styles.nativeTime} />

            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={{ color: '#fff', fontWeight: 'bold' }}>Save</Text>
            </TouchableOpacity>

            {editingId && (
              <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
                <Text style={{ color: '#FF6B6B', fontWeight: 'bold' }}>Delete Event</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity onPress={closeModal}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: { flex: 1, backgroundColor: '#fff' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: '#eee' },
  header: { fontSize: 28, fontWeight: 'bold' },
  todayBtn: { backgroundColor: '#FF6B6B', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20 },
  todayBtnText: { color: '#fff', fontWeight: 'bold' },
  dateColumn: { width: 70, alignItems: 'center', justifyContent: 'center' },
  dayLabel: { fontSize: 10, color: '#bbb', fontWeight: 'bold' },
  dateLabel: { fontSize: 24, fontWeight: '300' },
  todayText: { color: '#FF6B6B', fontWeight: 'bold' },
  eventColumn: { flex: 1, padding: 10, justifyContent: 'center' },
  eventBubble: { padding: 10, borderRadius: 10, marginBottom: 5 },
  eventText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  eventTime: { color: '#fff', fontSize: 10, opacity: 0.8 },
  dotLine: { width: 25, height: 2, backgroundColor: '#f0f0f0' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25 },
  modalHeader: { fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  input: { borderBottomWidth: 1, borderColor: '#eee', padding: 10, marginBottom: 20, fontSize: 16 },
  label: { fontSize: 12, color: '#999', marginBottom: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 20 },
  chip: { padding: 8, borderRadius: 15, borderWidth: 1, borderColor: '#eee', marginRight: 8, marginBottom: 8 },
  activeChip: { backgroundColor: '#1a1a1a', borderColor: '#1a1a1a' },
  chipText: { fontSize: 12, textTransform: 'capitalize' },
  nativeTime: { width: '100%', padding: 12, marginBottom: 25, border: '1px solid #eee', borderRadius: 10, fontSize: '16px' },
  saveBtn: { backgroundColor: '#1a1a1a', padding: 18, borderRadius: 15, alignItems: 'center' },
  deleteBtn: { marginTop: 15, padding: 10, alignItems: 'center' },
  cancelText: { textAlign: 'center', marginTop: 15, color: '#999' }
});