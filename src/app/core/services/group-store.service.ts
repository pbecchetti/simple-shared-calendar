import { effect, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, User, user } from '@angular/fire/auth';
import { Group, GroupService } from './group.service';
import { largerPhoto, UserService } from './user.service';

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

  constructor() {
    effect(() => {
      const currentUser = this.currentUser();
      if (currentUser) {
        void this.init(currentUser);
      } else {
        this.groups.set([]);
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
      this.groups.set(await this.groupService.getUserGroups(uid));
    } catch (error) {
      console.error('loadGroups failed', error);
      this.loadError.set(`Impossible de charger vos groupes : ${(error as Error).message}`);
    } finally {
      this.loading.set(false);
    }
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

  private requireUid(): string {
    const uid = this.currentUser()?.uid;
    if (!uid) {
      throw new Error('Utilisateur non connecté');
    }
    return uid;
  }
}
