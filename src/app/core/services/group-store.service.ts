import { effect, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, User, user } from '@angular/fire/auth';
import { Group, GroupService } from './group.service';
import { UserService } from './user.service';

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

  constructor() {
    effect(() => {
      const currentUser = this.currentUser();
      if (currentUser) {
        void this.init(currentUser);
      } else {
        this.groups.set([]);
        this.profileName.set('');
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
    this.profileName.set(currentUser.displayName ?? '');
    try {
      const profile = await this.userService.ensureUserDoc(
        currentUser.uid,
        currentUser.displayName ?? '',
        currentUser.email ?? '',
      );
      this.profileName.set(profile.name);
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
