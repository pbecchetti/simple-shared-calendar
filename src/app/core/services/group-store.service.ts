import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  Auth,
  deleteUser,
  GoogleAuthProvider,
  reauthenticateWithPopup,
  User,
  user,
} from '@angular/fire/auth';
import { Group, GroupService, groupsNeedingAnotherAdmin, isGroupAdmin } from './group.service';
import { largerPhoto, UserService } from './user.service';

/** Firebase only deletes an account signed in recently (5 minutes); keep a margin. */
const RECENT_LOGIN_MS = 4 * 60 * 1000;

/** The account must sign in again before it can be deleted. */
export class RecentLoginRequiredError extends Error {
  constructor() {
    super('Reconnecte-toi avant de supprimer ton compte');
  }
}

/**
 * Shared state for the current user's groups, so the side menu and the
 * pages on the right stay in sync (e.g. after creating or joining a group).
 */
@Injectable({
  providedIn: 'root',
})
export class GroupStore {
  private auth = inject(Auth);
  private groupService = inject(GroupService);
  private userService = inject(UserService);

  readonly currentUser = toSignal(user(this.auth), { initialValue: undefined });
  readonly groups = signal<Group[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  /** Name chosen in the profile (defaults to the Google name). */
  readonly profileName = signal('');
  /** Photo shown for the current user, or null to show their initials. */
  readonly profilePhoto = signal<string | null>(null);
  /** The user chose to hide their account photo. */
  readonly photoHidden = signal(false);

  /** Admin groups whose invitation code was already checked this session. */
  private joinCodesChecked = new Set<string>();

  /** Groups that need another admin before the account can be deleted. */
  readonly groupsBlockingDeletion = computed(() =>
    groupsNeedingAnotherAdmin(this.groups(), this.currentUser()?.uid ?? ''),
  );

  constructor() {
    effect(() => {
      const currentUser = this.currentUser();
      if (currentUser) {
        void this.init(currentUser);
      } else {
        this.groups.set([]);
        this.joinCodesChecked.clear();
        this.profileName.set('');
        this.profilePhoto.set(null);
        this.photoHidden.set(false);
      }
    });
  }

  async createGroup(name: string, unavailabilityThreshold: number): Promise<string> {
    const uid = this.requireUid();
    const groupId = await this.groupService.createGroup(name, uid, unavailabilityThreshold);
    await this.reload();
    return groupId;
  }

  async joinGroup(joinCode: string): Promise<string> {
    const uid = this.requireUid();
    const groupId = await this.groupService.joinGroup(joinCode, uid);
    await this.reload();
    return groupId;
  }

  async updateProfileName(name: string): Promise<void> {
    const uid = this.requireUid();
    await this.userService.updateName(uid, name);
    this.profileName.set(name);
  }

  /** True when the Google or Facebook account has a photo to show. */
  hasAccountPhoto(): boolean {
    return !!this.currentUser()?.photoURL;
  }

  async setPhotoHidden(hidden: boolean): Promise<void> {
    const uid = this.requireUid();
    const photo = await this.userService.setPhotoHidden(
      uid,
      hidden,
      this.currentUser()?.photoURL ?? null,
    );
    this.photoHidden.set(hidden);
    this.profilePhoto.set(photo);
  }

  async reload(): Promise<void> {
    const uid = this.currentUser()?.uid;
    if (!uid) {
      return;
    }
    this.loading.set(true);
    try {
      this.loadError.set('');
      const groups = await this.groupService.getUserGroups(uid);
      this.groups.set(groups);
      // Once per group and session: reloads overlap (sign-in, join, create…), and two
      // runs on the same group could each replace its code.
      const toCheck = groups.filter(
        (group) => isGroupAdmin(group, uid) && !this.joinCodesChecked.has(group.id),
      );
      toCheck.forEach((group) => this.joinCodesChecked.add(group.id));
      if (toCheck.length > 0) {
        void this.storeJoinCodes(uid, toCheck);
      }
    } catch (error) {
      console.error('loadGroups failed', error);
      this.loadError.set(`Impossible de charger vos groupes : ${(error as Error).message}`);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Deletes the account: leaves every group (erasing the user's unavailabilities),
   * deletes their profile, then the sign-in account itself.
   * Must be called from a click: Google may open a popup to confirm the identity.
   */
  async deleteAccount(): Promise<void> {
    const currentUser = this.currentUser();
    if (!currentUser) {
      throw new Error('Utilisateur non connecté');
    }
    await this.confirmIdentity(currentUser);
    const uid = currentUser.uid;
    const groups = await this.groupService.getUserGroups(uid);
    await this.groupService.leaveAllGroups(groups, uid);
    await this.userService.deleteProfile(uid);
    await deleteUser(currentUser);
  }

  /** Firebase refuses to delete an account whose last sign-in is not recent. */
  private async confirmIdentity(currentUser: User): Promise<void> {
    const lastSignIn = Date.parse(currentUser.metadata.lastSignInTime ?? '');
    if (Date.now() - lastSignIn < RECENT_LOGIN_MS) {
      return;
    }
    if (currentUser.providerData.some((provider) => provider.providerId === 'google.com')) {
      await reauthenticateWithPopup(currentUser, new GoogleAuthProvider());
      return;
    }
    // E-mail link accounts can only confirm with a new link: they sign in again.
    throw new RecentLoginRequiredError();
  }

  private async init(currentUser: User): Promise<void> {
    // E-mail link accounts have no name: start from the part before the @.
    const defaultName = currentUser.displayName || (currentUser.email ?? '').split('@')[0];
    this.profileName.set(defaultName);
    this.profilePhoto.set(largerPhoto(currentUser.photoURL));
    try {
      const profile = await this.userService.ensureUserDoc(
        currentUser.uid,
        defaultName,
        currentUser.email ?? '',
        currentUser.photoURL,
      );
      this.profileName.set(profile.name);
      this.profilePhoto.set(profile.photoURL);
      this.photoHidden.set(profile.photoHidden);
    } catch (error) {
      console.error('ensureUserDoc failed', error);
    }
    await this.reload();
  }

  /** Older groups: their admins store the invitation code where joining looks it up. */
  private async storeJoinCodes(uid: string, adminGroups: Group[]): Promise<void> {
    let replaced = false;
    for (const group of adminGroups) {
      try {
        replaced = (await this.groupService.ensureJoinCode(group)) === 'replaced' || replaced;
      } catch (error) {
        console.error('ensureJoinCode failed', group.id, error);
        this.joinCodesChecked.delete(group.id);
      }
    }
    if (replaced) {
      this.groups.set(await this.groupService.getUserGroups(uid));
    }
  }

  private requireUid(): string {
    const uid = this.currentUser()?.uid;
    if (!uid) {
      throw new Error('Utilisateur non connecté');
    }
    return uid;
  }
}
