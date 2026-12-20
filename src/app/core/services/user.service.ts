import { Injectable } from '@angular/core';
import { deleteDoc, doc, getDocFromServer, setDoc, updateDoc } from 'firebase/firestore';
import { firestore } from '../firebase';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  /** Photo from the Google or Facebook account, or null when there is none or it is hidden. */
  photoURL: string | null;
  /** The member chose to show their initials instead of their photo. */
  photoHidden: boolean;
}

/** Asks the provider for a bigger picture than its small default. */
export function largerPhoto(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  if (url.includes('googleusercontent.com')) {
    return url.replace(/=s\d+(-c)?$/, '=s256-c');
  }
  if (url.includes('graph.facebook.com') && !url.includes('?')) {
    return `${url}?type=large`;
  }
  return url;
}

@Injectable({
  providedIn: 'root',
})
export class UserService {
  /**
   * Creates the user document on first sign-in and returns the stored profile.
   * The account name is only a default: a name changed in the profile is kept.
   * The account photo is refreshed at each sign-in, unless the member hid it.
   */
  async ensureUserDoc(
    userId: string,
    name: string,
    email: string,
    accountPhoto: string | null,
  ): Promise<UserProfile> {
    const ref = doc(firestore, 'users', userId);
    const data = (await getDocFromServer(ref)).data();
    const photoHidden = data?.['photoHidden'] === true;
    const profile = {
      name: (data?.['name'] as string | undefined) || name,
      email,
      photoURL: photoHidden ? null : largerPhoto(accountPhoto),
      photoHidden,
    };
    await setDoc(ref, profile, { merge: true });
    return { id: userId, ...profile };
  }

  async updateName(userId: string, name: string): Promise<void> {
    await updateDoc(doc(firestore, 'users', userId), { name });
  }

  /** Shows the account photo again, or hides it behind the initials. */
  async setPhotoHidden(
    userId: string,
    hidden: boolean,
    accountPhoto: string | null,
  ): Promise<string | null> {
    const photoURL = hidden ? null : largerPhoto(accountPhoto);
    await updateDoc(doc(firestore, 'users', userId), { photoHidden: hidden, photoURL });
    return photoURL;
  }

  async deleteProfile(userId: string): Promise<void> {
    await deleteDoc(doc(firestore, 'users', userId));
  }

  async getProfiles(userIds: string[]): Promise<UserProfile[]> {
    return Promise.all(
      userIds.map(async (id) => {
        const data = (await getDocFromServer(doc(firestore, 'users', id))).data();
        return {
          id,
          name: (data?.['name'] as string | undefined) || 'Sans nom',
          email: (data?.['email'] as string | undefined) ?? '',
          photoURL: (data?.['photoURL'] as string | undefined) || null,
          photoHidden: data?.['photoHidden'] === true,
        };
      }),
    );
  }
}
