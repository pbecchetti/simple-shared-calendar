import { Injectable } from '@angular/core';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { firestore } from '../firebase';

export interface UnavailabilityEntry {
  userId: string;
  dateStr: string;
}

@Injectable({
  providedIn: 'root',
})
export class UnavailabilityService {
  async toggle(groupId: string, userId: string, dateStr: string): Promise<void> {
    const ref = doc(firestore, 'groups', groupId, 'unavailabilities', `${dateStr}_${userId}`);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, { userId, dateStr });
    }
  }

  async getUnavailableUserIds(groupId: string, dateStr: string): Promise<string[]> {
    const q = query(
      collection(firestore, 'groups', groupId, 'unavailabilities'),
      where('dateStr', '==', dateStr),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data()['userId'] as string);
  }

  /** Every member's unavailabilities between two days (inclusive, yyyy-MM-dd). */
  async getForRange(groupId: string, start: string, end: string): Promise<UnavailabilityEntry[]> {
    const q = query(
      collection(firestore, 'groups', groupId, 'unavailabilities'),
      where('dateStr', '>=', start),
      where('dateStr', '<=', end),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({
      userId: d.data()['userId'] as string,
      dateStr: d.data()['dateStr'] as string,
    }));
  }

  async getUnavailableDatesForUser(groupId: string, userId: string): Promise<string[]> {
    const q = query(
      collection(firestore, 'groups', groupId, 'unavailabilities'),
      where('userId', '==', userId),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data()['dateStr'] as string);
  }
}
