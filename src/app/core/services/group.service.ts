import { Injectable } from '@angular/core';
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  DocumentData,
  DocumentReference,
  FirestoreError,
  getDocFromServer,
  getDocsFromServer,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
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

const JOIN_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** A 6-character invitation code, drawn from the browser's secure random generator. */
export function generateJoinCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => JOIN_CODE_CHARS[byte % JOIN_CODE_CHARS.length]).join('');
}

/** Codes are document ids: only letters and digits, so a typed value can't reach another path. */
export function isValidJoinCode(code: string): boolean {
  return /^[A-Z0-9]{1,12}$/.test(code);
}

/** A new code may already be taken by another group: another one is drawn. */
const JOIN_CODE_ATTEMPTS = 5;

/** The security rules cap how many groups a profile lists. */
export const MAX_GROUPS_PER_USER = 200;

class JoinCodeTakenError extends Error {
  constructor() {
    super('Impossible de trouver un code d’invitation libre, réessaie.');
  }
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof FirestoreError && error.code === 'permission-denied';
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
    await withFreshJoinCode((joinCode) =>
      runTransaction(firestore, async (tx) => {
        if ((await tx.get(joinCodeDoc(joinCode))).exists()) {
          throw new JoinCodeTakenError();
        }
        tx.set(groupRef, {
          name,
          memberIds: [userId],
          adminIds: [userId],
          joinCode,
          unavailabilityThreshold,
        });
        tx.set(joinCodeDoc(joinCode), { groupId: groupRef.id });
        tx.set(
          doc(firestore, 'users', userId),
          { groupIds: arrayUnion(groupRef.id) },
          { merge: true },
        );
      }),
    );
    return groupRef.id;
  }

  /**
   * Looks the code up, then joins in one batch: the joins document carries the code,
   * which the security rules compare with the group's current code.
   */
  async joinGroup(joinCode: string, userId: string): Promise<string> {
    if (!isValidJoinCode(joinCode)) {
      throw new Error('Code invalide');
    }
    const groupId = (await getDocFromServer(joinCodeDoc(joinCode))).data()?.['groupId'] as
      string | undefined;
    if (!groupId) {
      throw new Error('Code invalide');
    }
    const userGroupIds =
      ((await getDocFromServer(doc(firestore, 'users', userId))).data()?.['groupIds'] as
        string[] | undefined) ?? [];
    // groupIds may still list groups the user was removed from: rejoining them adds nothing.
    if (!userGroupIds.includes(groupId) && userGroupIds.length >= MAX_GROUPS_PER_USER) {
      throw new Error(`Tu fais déjà partie de ${MAX_GROUPS_PER_USER} groupes, le maximum.`);
    }

    const batch = writeBatch(firestore);
    batch.set(joinDoc(groupId, userId), { code: joinCode });
    batch.update(doc(firestore, 'groups', groupId), { memberIds: arrayUnion(userId) });
    batch.set(doc(firestore, 'users', userId), { groupIds: arrayUnion(groupId) }, { merge: true });
    try {
      await batch.commit();
    } catch (error) {
      // A code replaced since the lookup, or a full group: the rules refuse the join.
      if (isPermissionDenied(error)) {
        throw new Error('Code invalide', { cause: error });
      }
      throw error;
    }
    return groupId;
  }

  async getGroup(groupId: string): Promise<Group> {
    const snap = await getDocFromServer(doc(firestore, 'groups', groupId));
    return toGroup(groupId, snap.data());
  }

  async getUserGroups(userId: string): Promise<Group[]> {
    const userSnap = await getDocFromServer(doc(firestore, 'users', userId));
    const groupIds = (userSnap.data()?.['groupIds'] as string[]) ?? [];

    // An admin may have removed the user, or deleted the group: their own groupIds
    // can't be updated by someone else. Those groups can no longer be read (only
    // members read a group), so they are left out here.
    const groups = await Promise.all(
      groupIds.map(async (id) => {
        try {
          const snap = await getDocFromServer(doc(firestore, 'groups', id));
          return snap.exists() ? toGroup(id, snap.data()) : null;
        } catch (error) {
          if (isPermissionDenied(error)) {
            return null;
          }
          throw error;
        }
      }),
    );
    return groups.filter((group): group is Group => !!group?.memberIds.includes(userId));
  }

  /**
   * Groups created before the joinCodes collection: an admin stores their code there,
   * so it keeps working. A code already used by another group is replaced.
   */
  async ensureJoinCode(group: Group): Promise<'kept' | 'replaced'> {
    if (isValidJoinCode(group.joinCode)) {
      const stored = (await getDocFromServer(joinCodeDoc(group.joinCode))).data();
      if (stored?.['groupId'] === group.id) {
        return 'kept';
      }
      if (!stored) {
        await setDoc(joinCodeDoc(group.joinCode), { groupId: group.id });
        return 'kept';
      }
    }
    await this.regenerateJoinCode(group.id);
    return 'replaced';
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

  /**
   * Replaces the group's code: the old one stops working at once. The current code is
   * read in the transaction (another admin may have changed it since the page loaded).
   */
  async regenerateJoinCode(groupId: string): Promise<string> {
    const groupRef = doc(firestore, 'groups', groupId);
    return withFreshJoinCode((joinCode) =>
      runTransaction(firestore, async (tx) => {
        const current = (await tx.get(groupRef)).data()?.['joinCode'] as string | undefined;
        const currentRef = await ownedJoinCodeRef(groupId, current, (ref) => tx.get(ref));
        if ((await tx.get(joinCodeDoc(joinCode))).exists()) {
          throw new JoinCodeTakenError();
        }
        tx.update(groupRef, { joinCode });
        tx.set(joinCodeDoc(joinCode), { groupId });
        if (currentRef) {
          tx.delete(currentRef);
        }
        return joinCode;
      }),
    );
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

  /**
   * Admin action: removes a member, then erases their unavailabilities.
   * memberIds uses arrayRemove, so someone who joined since the page loaded stays.
   */
  async removeMember(
    group: Group,
    userId: string,
  ): Promise<{ memberIds: string[]; adminIds: string[] }> {
    const memberIds = group.memberIds.filter((id) => id !== userId);
    const adminIds = group.adminIds.filter((id) => id !== userId);
    if (adminIds.length === 0) {
      throw new Error('Un groupe doit garder au moins un admin');
    }
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'groups', group.id), {
      memberIds: arrayRemove(userId),
      ...adminIdsWithout(group, userId),
    });
    batch.delete(joinDoc(group.id, userId));
    await batch.commit();
    await this.deleteUnavailabilities(group.id, userId);
    return { memberIds, adminIds };
  }

  /**
   * A member leaves the group, then their unavailabilities are erased (the rules let
   * anyone delete their own, even after leaving). If leaving fails, nothing is lost.
   * The last admin cannot leave.
   */
  async leaveGroup(group: Group, userId: string): Promise<void> {
    if (group.adminIds.includes(userId) && group.adminIds.length === 1) {
      throw new Error('Le dernier admin ne peut pas quitter le groupe');
    }
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'groups', group.id), {
      memberIds: arrayRemove(userId),
      // Plain members only touch memberIds: that's all the security rules let them change.
      ...adminIdsWithout(group, userId),
    });
    batch.update(doc(firestore, 'users', userId), { groupIds: arrayRemove(group.id) });
    batch.delete(joinDoc(group.id, userId));
    await batch.commit();
    await this.deleteUnavailabilities(group.id, userId);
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
    await deleteInBatches(
      (await getDocsFromServer(collection(firestore, 'groups', group.id, 'joins'))).docs.map(
        (d) => d.ref,
      ),
    );

    const current = (await getDocFromServer(doc(firestore, 'groups', group.id))).data()?.[
      'joinCode'
    ] as string | undefined;
    const codeRef = await ownedJoinCodeRef(group.id, current, (ref) => getDocFromServer(ref));

    const batch = writeBatch(firestore);
    if (codeRef) {
      batch.delete(codeRef);
    }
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
    await deleteInBatches(snapshot.docs.map((d) => d.ref));
  }
}

async function deleteInBatches(refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(firestore);
    refs.slice(i, i + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

/** Runs a write with a new code, drawing another one only when the code is taken. */
async function withFreshJoinCode<T>(write: (joinCode: string) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await write(generateJoinCode());
    } catch (error) {
      if (!(error instanceof JoinCodeTakenError) || attempt >= JOIN_CODE_ATTEMPTS) {
        throw error;
      }
    }
  }
}

/**
 * The lookup document of the group's current code, if it points to this group.
 * Older groups may share a code already registered by another group: that document
 * belongs to the other group and must be left alone (the rules refuse to delete it).
 */
async function ownedJoinCodeRef(
  groupId: string,
  code: string | undefined,
  read: (ref: DocumentReference) => Promise<{ data(): DocumentData | undefined }>,
): Promise<DocumentReference | null> {
  if (!code || !isValidJoinCode(code)) {
    return null;
  }
  const ref = joinCodeDoc(code);
  return (await read(ref)).data()?.['groupId'] === groupId ? ref : null;
}

/**
 * adminIds without this user, written in full (older groups have no adminIds stored,
 * see setAdmin), and only when the user is an admin.
 */
function adminIdsWithout(group: Group, userId: string): { adminIds?: string[] } {
  return group.adminIds.includes(userId)
    ? { adminIds: group.adminIds.filter((id) => id !== userId) }
    : {};
}

function joinCodeDoc(code: string): DocumentReference {
  return doc(firestore, 'joinCodes', code);
}

/** The code a member typed to join: the rules check it when they add themselves. */
function joinDoc(groupId: string, userId: string): DocumentReference {
  return doc(firestore, 'groups', groupId, 'joins', userId);
}

/** The uploaded banner lives in its own document, so loading a group stays light. */
function bannerDoc(groupId: string): DocumentReference {
  return doc(firestore, 'groups', groupId, 'banner', 'image');
}
