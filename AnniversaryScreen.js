import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Alert,
  Animated,
  Platform,
} from 'react-native';
import Storage from './storage';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { db, auth } from './firebaseConfig';
import DateTimePicker from './components/DateTimePicker';

const isWeb = Platform.OS === 'web';

const MILESTONES = [
  { days: 7, label: '1 Week', emoji: '📅' },
  { days: 30, label: '1 Month', emoji: '🌙' },
  { days: 90, label: '3 Months', emoji: '🌸' },
  { days: 180, label: '6 Months', emoji: '🌺' },
  { days: 365, label: '1 Year', emoji: '🎉' },
  { days: 730, label: '2 Years', emoji: '💝' },
  { days: 1095, label: '3 Years', emoji: '💖' },
  { days: 1460, label: '4 Years', emoji: '💗' },
  { days: 1825, label: '5 Years', emoji: '💕' },
  { days: 3650, label: '10 Years', emoji: '💎' },
  { days: 5475, label: '15 Years', emoji: '👑' },
  { days: 7300, label: '20 Years', emoji: '🏆' },
  { days: 9125, label: '25 Years', emoji: '🥇' },
  { days: 18250, label: '50 Years', emoji: '🌟' },
];

export default function AnniversaryScreen() {
  const [startDate, setStartDate] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalDays: 0,
    years: 0,
    months: 0,
    days: 0,
    nextMilestone: null,
    achievedMilestones: [],
    daysToNextMilestone: 0,
    progressPercent: 0,
  });
  const [tempDate, setTempDate] = useState(new Date());
  const scaleAnim = React.useRef(new Animated.Value(1)).current;
  
  useEffect(() => {
    loadDate();
  }, []);

  useEffect(() => {
    if (startDate) {
      calculateStats();
      const interval = setInterval(() => {
        calculateStats();
      }, 60000); 
      return () => clearInterval(interval);
    }
  }, [startDate]);

  const loadDate = async () => {
    try {
      const householdId = await Storage.getItem('householdId');
      if (!householdId) return;

      const anniversaryRef = doc(db, 'anniversaries', householdId);
      const anniversaryDoc = await getDoc(anniversaryRef);
      
      if (anniversaryDoc.exists() && anniversaryDoc.data().date) {
        const savedDate = anniversaryDoc.data().date.toDate();
        setStartDate(savedDate);
        setTempDate(savedDate);
      }
    } catch (error) {
      console.error('Error loading anniversary date:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const calculateStats = () => {
    if (!startDate) return;

    const now = new Date();
    const start = new Date(startDate);
    
    const diffTime = Math.abs(now - start);
    const totalDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    let years = now.getFullYear() - start.getFullYear();
    let months = now.getMonth() - start.getMonth();
    let days = now.getDate() - start.getDate();

    if (days < 0) {
      months--;
      const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years--;
      months += 12;
    }

    const achieved = MILESTONES.filter(m => totalDays >= m.days);
    const upcoming = MILESTONES.find(m => totalDays < m.days);

    let daysToNext = 0;
    let progressPercent = 0;

    if (upcoming) {
      daysToNext = upcoming.days - totalDays;
      const lastMilestone = achieved[achieved.length - 1];
      const lastDays = lastMilestone ? lastMilestone.days : 0;
      const range = upcoming.days - lastDays;
      const progress = totalDays - lastDays;
      progressPercent = Math.floor((progress / range) * 100);
    } else {
      progressPercent = 100;
    }

    setStats({
      totalDays, years, months, days,
      nextMilestone: upcoming,
      achievedMilestones: achieved,
      daysToNextMilestone: daysToNext,
      progressPercent,
    });
  };
  
  const saveAnniversaryDate = async (date) => {
    try {
      const householdId = await Storage.getItem('householdId');
      if (!householdId) return;

      const anniversaryRef = doc(db, 'anniversaries', householdId);
      await setDoc(anniversaryRef, {
        date: date,
        householdId: householdId,
        updatedAt: new Date(),
      });
      
      setStartDate(date);
      setShowSetupModal(false);
      setShowDatePicker(false);

      Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 1.2, duration: 200, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();

    } catch (error) {
      Alert.alert('Error', 'Could not save date');
    }
  };

  const handleDateChange = (event, selectedDate) => {
    if (selectedDate) {
      setTempDate(selectedDate);
      if (Platform.OS !== 'ios') {
        setShowDatePicker(false);
        saveAnniversaryDate(selectedDate);
      }
    }
  };

  if (loading) {
    return (
      <View style={[styles.webWindowFix, styles.loadingContainer]}>
        <Text style={styles.loadingText}>Loading statistics...</Text>
      </View>
    );
  }

  return (
    <View style={styles.webWindowFix}>
      <View style={styles.outerContainer}>
        <ScrollView 
          style={styles.content}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={isWeb}
        >
          {startDate ? (
            <>
              {/* Main Stats Card */}
              <Animated.View style={[styles.mainCard, { transform: [{ scale: scaleAnim }] }]}>
                <View style={styles.cardHeader}>
                   <Text style={styles.mainCardTitle}>Together For</Text>
                   <TouchableOpacity onPress={() => setShowSetupModal(true)}>
                      <Text style={{color: '#FF6B9D', fontWeight: 'bold'}}>Edit</Text>
                   </TouchableOpacity>
                </View>
                
                <View style={styles.timeDisplay}>
                  <View style={styles.timeUnit}>
                    <Text style={styles.timeNumber}>{stats.years}</Text>
                    <Text style={styles.timeLabel}>{stats.years === 1 ? 'Year' : 'Years'}</Text>
                  </View>
                  <View style={styles.timeUnit}>
                    <Text style={styles.timeNumber}>{stats.months}</Text>
                    <Text style={styles.timeLabel}>{stats.months === 1 ? 'Month' : 'Months'}</Text>
                  </View>
                  <View style={styles.timeUnit}>
                    <Text style={styles.timeNumber}>{stats.days}</Text>
                    <Text style={styles.timeLabel}>{stats.days === 1 ? 'Day' : 'Days'}</Text>
                  </View>
                </View>

                <View style={styles.totalDaysContainer}>
                  <Text style={styles.totalDaysNumber}>{stats.totalDays.toLocaleString()}</Text>
                  <Text style={styles.totalDaysLabel}>Total Days Together</Text>
                </View>

                <Text style={styles.startDateText}>
                  Since {startDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                </Text>
              </Animated.View>

              {/* Next Milestone Card */}
              {stats.nextMilestone && (
                <View style={styles.milestoneCard}>
                  <Text style={styles.milestoneCardTitle}>Next Milestone</Text>
                  <View style={styles.nextMilestoneContent}>
                    <Text style={styles.milestoneEmoji}>{stats.nextMilestone.emoji}</Text>
                    <View style={styles.milestoneTextContainer}>
                      <Text style={styles.milestoneLabel}>{stats.nextMilestone.label}</Text>
                      <Text style={styles.milestoneCountdown}>
                        in {stats.daysToNextMilestone} {stats.daysToNextMilestone === 1 ? 'day' : 'days'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.progressBarContainer}>
                    <View style={[styles.progressBarFill, { width: `${stats.progressPercent}%` }]} />
                  </View>
                  <Text style={styles.progressText}>{stats.progressPercent}% Complete</Text>
                </View>
              )}

              {/* Achieved Milestones */}
              {stats.achievedMilestones.length > 0 && (
                <View style={styles.achievedSection}>
                  <Text style={styles.achievedTitle}>
                    🎉 Milestones Achieved ({stats.achievedMilestones.length})
                  </Text>
                  <View style={styles.achievedGrid}>
                    {stats.achievedMilestones.map((milestone, index) => (
                      <View key={index} style={styles.achievedBadge}>
                        <Text style={styles.achievedEmoji}>{milestone.emoji}</Text>
                        <Text style={styles.achievedLabel}>{milestone.label}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </>
          ) : (
            <View style={styles.noDateContainer}>
              <Text style={styles.noDateEmoji}>📅</Text>
              <Text style={styles.noDateText}>No Anniversary Date Set</Text>
              <TouchableOpacity style={styles.setDateButton} onPress={() => setShowSetupModal(true)}>
                <Text style={styles.setDateButtonText}>Set Date</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>

      {/* Setup Modal */}
      <Modal visible={showSetupModal} animationType="fade" transparent={true}>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Set Anniversary</Text>
            <TouchableOpacity style={styles.datePickerButton} onPress={() => setShowDatePicker(true)}>
              <Text style={styles.datePickerButtonText}>
                📅 {tempDate.toLocaleDateString()}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveModalButton} onPress={() => saveAnniversaryDate(tempDate)}>
              <Text style={styles.saveModalButtonText}>Save Date</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowSetupModal(false)} style={{marginTop: 15}}>
              <Text style={{color: '#999'}}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {showDatePicker && (
        <DateTimePicker
          value={tempDate}
          mode="date"
          onChange={handleDateChange}
          maximumDate={new Date()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  webWindowFix: {
    ...Platform.select({
      web: {
        position: 'fixed',
        top: 0, left: 0, right: 0, bottom: 0,
        overflow: 'hidden',
      },
      default: { flex: 1 }
    }),
    backgroundColor: '#FFF5F7',
  },
  outerContainer: { flex: 1 },
  scrollContent: {
    padding: 20,
    paddingBottom: 60, // Key for web to see the last badges
  },
  loadingContainer: { justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontSize: 16, color: '#666' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 10 },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 25,
    padding: 25,
    alignItems: 'center',
    shadowColor: '#FF6B9D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
    elevation: 8,
    marginBottom: 20,
  },
  mainCardTitle: { fontSize: 18, color: '#FF6B9D', fontWeight: '600' },
  timeDisplay: { flexDirection: 'row', gap: 15, marginBottom: 20 },
  timeUnit: { alignItems: 'center', minWidth: 60 },
  timeNumber: { fontSize: 40, fontWeight: 'bold', color: '#FF6B9D' },
  timeLabel: { fontSize: 16, color: '#666' },
  totalDaysContainer: {
    alignItems: 'center',
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#FFE4EC',
    width: '100%',
    marginBottom: 10,
  },
  totalDaysNumber: { fontSize: 32, fontWeight: 'bold', color: '#333' },
  totalDaysLabel: { fontSize: 16, color: '#999' },
  startDateText: { fontSize: 16, color: '#BBB', fontStyle: 'italic' },
  milestoneCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    shadowOpacity: 0.1,
    elevation: 4,
  },
  milestoneCardTitle: { fontSize: 16, fontWeight: '600', color: '#999', marginBottom: 10 },
  nextMilestoneContent: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  milestoneEmoji: { fontSize: 40, marginRight: 15 },
  milestoneLabel: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  milestoneCountdown: { fontSize: 16, color: '#FF6B9D' },
  progressBarContainer: { height: 10, backgroundColor: '#F0F0F0', borderRadius: 5, overflow: 'hidden', marginBottom: 8 },
  progressBarFill: { height: '100%', backgroundColor: '#FF6B9D' },
  progressText: { fontSize: 16, color: '#999', textAlign: 'center' },
  achievedSection: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20 },
  achievedTitle: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 15 },
  achievedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  achievedBadge: {
    backgroundColor: '#FFF5F7',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    width: '30%',
    borderWidth: 1,
    borderColor: '#FFE4EC',
  },
  achievedEmoji: { fontSize: 24, marginBottom: 4 },
  achievedLabel: { fontSize: 10, fontWeight: 'bold', color: '#FF6B9D', textAlign: 'center' },
  noDateContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 100 },
  noDateEmoji: { fontSize: 60, marginBottom: 10 },
  noDateText: { fontSize: 18, color: '#666', marginBottom: 20 },
  setDateButton: { backgroundColor: '#FF6B9D', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 20 },
  setDateButtonText: { color: '#FFF', fontWeight: 'bold' },
  modalContainer: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)', padding: 30 },
  modalContent: { backgroundColor: '#FFF', borderRadius: 20, padding: 25, alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#FF6B9D', marginBottom: 20 },
  datePickerButton: { padding: 15, backgroundColor: '#FFF5F7', borderRadius: 10, marginBottom: 20, width: '100%', alignItems: 'center' },
  datePickerButtonText: { color: '#FF6B9D', fontWeight: 'bold' },
  saveModalButton: { backgroundColor: '#FF6B9D', padding: 15, borderRadius: 10, width: '100%', alignItems: 'center' },
  saveModalButtonText: { color: '#FFF', fontWeight: 'bold' },
});