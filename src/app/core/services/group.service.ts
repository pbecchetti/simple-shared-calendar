import { Injectable } from '@angular/core';
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  DocumentData,
  DocumentReference,
  getDocFromServer,
  getDocsFromServer,
  query,
  updateDoc,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CUSTOM_BANNER, DEFAULT_BANNER, presetBannerSrc } from '../banners';
import { firestore } from '../firebase';

export interface Group {
  id: string;
  name: string;
  joinCode: string;
  unavailabilityThreshold: number;
  memberIds: string[];
  /** Users who manage the group. Groups created before roles existed fall back to their first member. */
  adminIds: string[];
  /** A preset banner id, or CUSTOM_BANNER when an admin uploaded an image. */
  banner: string;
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
    banner: (data?.['banner'] as string | undefined) ?? DEFAULT_BANNER,
  };
}

export function isGroupAdmin(group: Group, userId: string | undefined): boolean {
  return !!userId && group.adminIds.includes(userId);
}

/**
 * Groups this user is the only admin of while other members remain:
 * they must name another admin, or delete the group, before deleting their account.
 */
export function groupsNeedingAnotherAdmin(groups: Group[], userId: string): Group[] {
  return groups.filter(
    (group) =>
      group.adminIds.length === 1 && group.adminIds[0] === userId && group.memberIds.length > 1,
  );
}

/** Firestore accepts at most 500 writes per batch. */
const BATCH_LIMIT = 450;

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

    const groups = await Promise.all(
      groupIds.map(async (id) => {
        const snap = await getDocFromServer(doc(firestore, 'groups', id));
        return toGroup(id, snap.data());
      }),
    );
    // An admin may have removed the user: their own groupIds can't be updated by
    // someone else, so groups they no longer belong to are filtered out here.
    return groups.filter((group) => group.memberIds.includes(userId));
  }

  async updateSettings(
    groupId: string,
    settings: { name: string; unavailabilityThreshold: number },
  ): Promise<void> {
    await updateDoc(doc(firestore, 'groups', groupId), settings);
  }

  /** Image source for the group's banner: a preset SVG, or the uploaded image. */
  async getBannerSrc(group: Group): Promise<string> {
    if (group.banner !== CUSTOM_BANNER) {
      return presetBannerSrc(group.banner);
    }
    const snap = await getDocFromServer(bannerDoc(group.id));
    return (snap.data()?.['image'] as string | undefined) ?? presetBannerSrc(DEFAULT_BANNER);
  }

  /** Picks one of the preset banners, deleting an uploaded image if there was one. */
  async setPresetBanner(group: Group, bannerId: string): Promise<void> {
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'groups', group.id), { banner: bannerId });
    if (group.banner === CUSTOM_BANNER) {
      batch.delete(bannerDoc(group.id));
    }
    await batch.commit();
  }

  /** Saves an uploaded banner (a JPEG data URL from resizeBanner) and selects it. */
  async uploadBanner(groupId: string, image: string): Promise<void> {
    const batch = writeBatch(firestore);
    batch.set(bannerDoc(groupId), { image, updatedAt: serverTimestamp() });
    batch.update(doc(firestore, 'groups', groupId), { banner: CUSTOM_BANNER });
    await batch.commit();
  }

  async regenerateJoinCode(groupId: string): Promise<string> {
    const joinCode = generateJoinCode();
    await updateDoc(doc(firestore, 'groups', groupId), { joinCode });
    return joinCode;
  }

  /**
   * Admin lists are always written in full: older groups have no adminIds stored,
   * and an arrayUnion would drop their default admin (the first member).
   */
  async setAdmin(group: Group, userId: string, admin: boolean): Promise<string[]> {
    const adminIds = admin
      ? [...new Set([...group.adminIds, userId])]
      : group.adminIds.filter((id) => id !== userId);
    if (adminIds.length === 0) {
      throw new Error('Un groupe doit garder au moins un admin');
    }
    await updateDoc(doc(firestore, 'groups', group.id), { adminIds });
    return adminIds;
  }

  /** Admin action: removes a member and erases their unavailabilities. */
  async removeMember(
    group: Group,
    userId: string,
  ): Promise<{ memberIds: string[]; adminIds: string[] }> {
    const memberIds = group.memberIds.filter((id) => id !== userId);
    const adminIds = group.adminIds.filter((id) => id !== userId);
    if (adminIds.length === 0) {
      throw new Error('Un groupe doit garder au moins un admin');
    }
    await this.deleteUnavailabilities(group.id, userId);
    await updateDoc(doc(firestore, 'groups', group.id), { memberIds, adminIds });
    return { memberIds, adminIds };
  }

  /**
   * A member leaves the group: their unavailabilities are erased first,
   * while they are still allowed to delete them. The last admin cannot leave.
   */
  async leaveGroup(group: Group, userId: string): Promise<void> {
    const isAdmin = group.adminIds.includes(userId);
    if (isAdmin && group.adminIds.length === 1) {
      throw new Error('Le dernier admin ne peut pas quitter le groupe');
    }
    await this.deleteUnavailabilities(group.id, userId);

    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'groups', group.id), {
      memberIds: group.memberIds.filter((id) => id !== userId),
      // Plain members only touch memberIds: that's all the security rules let them change.
      ...(isAdmin ? { adminIds: group.adminIds.filter((id) => id !== userId) } : {}),
    });
    batch.update(doc(firestore, 'users', userId), { groupIds: arrayRemove(group.id) });
    await batch.commit();
  }

  /**
   * Admin action: deletes the group and all its unavailabilities.
   * Other members still list the group id in their profile; deleted groups are
   * filtered out when their groups are loaded.
   */
  async deleteGroup(group: Group, userId: string): Promise<void> {
    if (!isGroupAdmin(group, userId)) {
      throw new Error('Seul un admin peut supprimer le groupe');
    }
    await this.deleteUnavailabilities(group.id);

    const batch = writeBatch(firestore);
    if (group.banner === CUSTOM_BANNER) {
      batch.delete(bannerDoc(group.id));
    }
    batch.delete(doc(firestore, 'groups', group.id));
    batch.update(doc(firestore, 'users', userId), { groupIds: arrayRemove(group.id) });
    await batch.commit();
  }

  /**
   * Before an account is deleted: leaves every group, erasing the user's unavailabilities.
   * Groups where the user is the only member are deleted.
   */
  async leaveAllGroups(groups: Group[], userId: string): Promise<void> {
    if (groupsNeedingAnotherAdmin(groups, userId).length > 0) {
      throw new Error('Nomme un autre admin dans tes groupes avant de supprimer ton compte');
    }
    for (const group of groups) {
      const alone = group.memberIds.length === 1 && group.memberIds[0] === userId;
      if (alone && isGroupAdmin(group, userId)) {
        await this.deleteGroup(group, userId);
      } else {
        await this.leaveGroup(group, userId);
      }
    }
  }

  /** Deletes a group's unavailabilities, optionally only one user's, in batches. */
  private async deleteUnavailabilities(groupId: string, userId?: string): Promise<void> {
    const unavailabilities = collection(firestore, 'groups', groupId, 'unavailabilities');
    const snapshot = await getDocsFromServer(
      userId ? query(unavailabilities, where('userId', '==', userId)) : unavailabilities,
    );
    const refs: DocumentReference[] = snapshot.docs.map((d) => d.ref);
    for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(firestore);
      refs.slice(i, i + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  }
}

/** The uploaded banner lives in its own document, so loading a group stays light. */
function bannerDoc(groupId: string): DocumentReference {
  return doc(firestore, 'groups', groupId, 'banner', 'image');
}
