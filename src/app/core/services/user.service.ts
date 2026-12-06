import { Injectable } from '@angular/core';
import { doc, getDocFromServer, setDoc, updateDoc } from 'firebase/firestore';
import { firestore } from '../firebase';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
}

@Injectable({
  providedIn: 'root',
})
export class UserService {
  /**
   * Creates the user document on first sign-in and returns the stored profile.
   * The Google name is only a default: a name changed in the profile is kept.
   */
  async ensureUserDoc(userId: string, name: string, email: string): Promise<UserProfile> {
    const ref = doc(firestore, 'users', userId);
    const snap = await getDocFromServer(ref);
    const storedName = snap.data()?.['name'] as string | undefined;
    const profile = { name: storedName || name, email };
    await setDoc(ref, profile, { merge: true });
    return { id: userId, ...profile };
  }

  async updateName(userId: string, name: string): Promise<void> {
    await updateDoc(doc(firestore, 'users', userId), { name });
  }

  async getProfiles(userIds: string[]): Promise<UserProfile[]> {
    return Promise.all(
      userIds.map(async (id) => {
        const data = (await getDocFromServer(doc(firestore, 'users', id))).data();
        return {
          id,
          name: (data?.['name'] as string | undefined) || 'Sans nom',
          email: (data?.['email'] as string | undefined) ?? '',
        };
      }),
    );
  }
}
