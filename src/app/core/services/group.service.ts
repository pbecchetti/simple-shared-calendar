import { Injectable } from '@angular/core';
import {
  arrayUnion,
  collection,
  doc,
  DocumentData,
  getDocFromServer,
  getDocsFromServer,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firestore } from '../firebase';

export interface Group {
  id: string;
  name: string;
  joinCode: string;
  unavailabilityThreshold: number;
  memberIds: string[];
  /** Users who manage the group. Groups created before roles existed fall back to their first member. */
  adminIds: string[];
}

export function toGroup(id: string, data: DocumentData | undefined): Group {
  const memberIds = (data?.['memberIds'] as string[] | undefined) ?? [];
  const adminIds =
    (data?.['adminIds'] as string[] | undefined) ?? (memberIds[0] ? [memberIds[0]] : []);
  return {
    id,
    name: (data?.['name'] as string | undefined) ?? id,
    joinCode: (data?.['joinCode'] as string | undefined) ?? '',
    unavailabilityThreshold: (data?.['unavailabilityThreshold'] as number | undefined) ?? 1,
    memberIds,
    adminIds,
  };
}

export function isGroupAdmin(group: Group, userId: string | undefined): boolean {
  return !!userId && group.adminIds.includes(userId);
}

function generateJoinCode(): string {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

@Injectable({
  providedIn: 'root',
})
export class GroupService {
  async createGroup(
    name: string,
    userId: string,
    unavailabilityThreshold: number,
  ): Promise<string> {
    const groupRef = doc(collection(firestore, 'groups'));
    const batch = writeBatch(firestore);
    batch.set(groupRef, {
      name,
      memberIds: [userId],
      adminIds: [userId],
      joinCode: generateJoinCode(),
      unavailabilityThreshold,
    });
    batch.set(
      doc(firestore, 'users', userId),
      { groupIds: arrayUnion(groupRef.id) },
      { merge: true },
    );
    await batch.commit();
    return groupRef.id;
  }

  async joinGroup(joinCode: string, userId: string): Promise<string> {
    const q = query(collection(firestore, 'groups'), where('joinCode', '==', joinCode));
    const snapshot = await getDocsFromServer(q);
    const groupDoc = snapshot.docs[0];
    if (!groupDoc) {
      throw new Error('Code invalide');
    }

    const batch = writeBatch(firestore);
    batch.update(groupDoc.ref, { memberIds: arrayUnion(userId) });
    batch.set(
      doc(firestore, 'users', userId),
      { groupIds: arrayUnion(groupDoc.id) },
      { merge: true },
    );
    await batch.commit();
    return groupDoc.id;
  }

  async getGroup(groupId: string): Promise<Group> {
    const snap = await getDocFromServer(doc(firestore, 'groups', groupId));
    return toGroup(groupId, snap.data());
  }

  async getUserGroups(userId: string): Promise<Group[]> {
    const userSnap = await getDocFromServer(doc(firestore, 'users', userId));
    const groupIds = (userSnap.data()?.['groupIds'] as string[]) ?? [];

    return Promise.all(
      groupIds.map(async (id) => {
        const snap = await getDocFromServer(doc(firestore, 'groups', id));
        return toGroup(id, snap.data());
      }),
    );
  }
}
