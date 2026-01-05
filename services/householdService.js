/**
 * Check if user is in a household
 */
export async function getUserHousehold(userId) {
  try {
    const userDoc = await getDoc(doc(db, 'users', userId));
    
    if (!userDoc.exists()) {
      return null;
    }

    const userData = userDoc.data();
    return userData.householdId || null;
  } catch (error) {
    console.error('Error getting user household:', error);
    throw error;
  }
}

/**
 * Leave current household
 */
export async function leaveHousehold(userId, householdId) {
  try {
    // Remove user from household members array
    const householdRef = doc(db, 'households', householdId);
    const householdDoc = await getDoc(householdRef);
    
    if (!householdDoc.exists()) {
      throw new Error('Household not found');
    }

    const members = householdDoc.data().members || [];
    const updatedMembers = members.filter(memberId => memberId !== userId);

    await updateDoc(householdRef, {
      members: updatedMembers,
    });

    // Clear household from user document
    await updateDoc(doc(db, 'users', userId), {
      householdId: null,
      role: null,
    });

    console.log(`User ${userId} left household ${householdId}`);
    return true;
  } catch (error) {
    console.error('Error leaving household:', error);
    throw error;
  }
}