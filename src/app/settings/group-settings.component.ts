import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CUSTOM_BANNER, PRESET_BANNERS, presetBannerSrc, resizeBanner } from '../core/banners';
import { inviteLink } from '../core/invite';
import { GroupStore } from '../core/services/group-store.service';
import { Group, GroupService, isGroupAdmin } from '../core/services/group.service';
import { UserProfile, UserService } from '../core/services/user.service';
import { AvatarComponent } from '../layout/avatar.component';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-group-settings',
  imports: [FormsModule, RouterLink, PageHeaderComponent, AvatarComponent],
  templateUrl: './group-settings.component.html',
})
export class GroupSettingsComponent {
  groupId = input.required<string>();

  private groupService = inject(GroupService);
  private userService = inject(UserService);
  private router = inject(Router);
  protected store = inject(GroupStore);

  protected group = signal<Group | null>(null);
  protected members = signal<UserProfile[]>([]);
  protected loading = signal(true);
  protected error = signal('');

  protected name = signal('');
  protected threshold = signal(1);
  protected savingSettings = signal(false);
  protected settingsSaved = signal(false);
  protected codeCopied = signal(false);
  protected linkCopied = signal(false);
  /** Phones offer their share sheet (WhatsApp, SMS…); computers copy the link. */
  protected readonly canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  protected inviteUrl = computed(() => {
    const code = this.group()?.joinCode;
    return code ? inviteLink(code) : '';
  });

  protected readonly presets = PRESET_BANNERS.map((banner) => ({
    ...banner,
    src: presetBannerSrc(banner.id),
  }));
  protected readonly customBanner = CUSTOM_BANNER;
  protected bannerSrc = signal<string | null>(null);
  protected bannerBusy = signal(false);
  protected bannerError = signal('');
  protected busyMemberId = signal<string | null>(null);
  protected dangerBusy = signal(false);
  protected dangerError = signal('');
  /** The action waiting for an in-page confirmation, e.g. 'regenerate', 'leave', 'remove:<id>'. */
  protected confirming = signal<string | null>(null);
  protected deleteConfirmation = signal('');
  protected deleteNameMatches = computed(
    () => this.deleteConfirmation().trim() === (this.group()?.name ?? '').trim(),
  );

  protected uid = computed(() => this.store.currentUser()?.uid);
  protected isAdmin = computed(() => {
    const group = this.group();
    return !!group && isGroupAdmin(group, this.uid());
  });

  constructor() {
    effect(() => {
      const groupId = this.groupId();
      if (this.uid()) {
        void this.load(groupId);
      }
    });
  }

  protected isMemberAdmin(memberId: string): boolean {
    return this.group()?.adminIds.includes(memberId) ?? false;
  }

  protected isLastAdmin(memberId: string): boolean {
    const adminIds = this.group()?.adminIds ?? [];
    return adminIds.length === 1 && adminIds[0] === memberId;
  }

  async saveSettings(): Promise<void> {
    const group = this.group();
    const name = this.name().trim();
    const threshold = Number(this.threshold());
    if (!group || !name || !(threshold >= 1 && threshold <= 1000)) {
      this.error.set('Indique un nom et un seuil entre 1 et 1000.');
      return;
    }
    await this.run(async () => {
      this.settingsSaved.set(false);
      this.savingSettings.set(true);
      try {
        await this.groupService.updateSettings(group.id, {
          name,
          unavailabilityThreshold: threshold,
        });
        this.group.set({ ...group, name, unavailabilityThreshold: threshold });
        this.settingsSaved.set(true);
        await this.store.reload();
      } finally {
        this.savingSettings.set(false);
      }
    }, 'Impossible d’enregistrer les réglages.');
  }

  async copyLink(): Promise<void> {
    const url = this.inviteUrl();
    if (!url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this.linkCopied.set(true);
      setTimeout(() => this.linkCopied.set(false), 1500);
    } catch (error) {
      console.error('copy failed', error);
    }
  }

  async shareLink(): Promise<void> {
    const url = this.inviteUrl();
    if (!url) {
      return;
    }
    try {
      await navigator.share({
        title: this.group()?.name,
        text: `Rejoins « ${this.group()?.name} » sur notre calendrier partagé`,
        url,
      });
    } catch (error) {
      // Closing the share sheet is not an error.
      if ((error as DOMException).name !== 'AbortError') {
        console.error('share failed', error);
      }
    }
  }

  async copyCode(): Promise<void> {
    const code = this.group()?.joinCode;
    if (!code) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      this.codeCopied.set(true);
      setTimeout(() => this.codeCopied.set(false), 1500);
    } catch (error) {
      console.error('copy failed', error);
    }
  }

  ask(action: string): void {
    this.error.set('');
    this.dangerError.set('');
    this.deleteConfirmation.set('');
    this.confirming.set(action);
  }

  cancelConfirm(): void {
    this.confirming.set(null);
    this.deleteConfirmation.set('');
  }

  async pickBanner(bannerId: string): Promise<void> {
    const group = this.group();
    if (!group || group.banner === bannerId) {
      return;
    }
    await this.runBanner(async () => {
      await this.groupService.setPresetBanner(group, bannerId);
      const updated = { ...group, banner: bannerId };
      this.group.set(updated);
      this.bannerSrc.set(presetBannerSrc(bannerId));
    });
  }

  async uploadBanner(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const group = this.group();
    if (!file || !group) {
      return;
    }
    await this.runBanner(async () => {
      const image = await resizeBanner(file);
      await this.groupService.uploadBanner(group.id, image);
      this.group.set({ ...group, banner: CUSTOM_BANNER });
      this.bannerSrc.set(image);
    });
  }

  private async runBanner(action: () => Promise<void>): Promise<void> {
    this.bannerError.set('');
    this.bannerBusy.set(true);
    try {
      await action();
    } catch (error) {
      console.error('banner update failed', error);
      const denied = (error as { code?: string }).code === 'permission-denied';
      this.bannerError.set(
        denied
          ? 'Accès refusé par Firestore : vérifie que les dernières règles sont publiées.'
          : error instanceof Error && !('code' in error)
            ? error.message
            : 'Impossible de changer la bannière.',
      );
    } finally {
      this.bannerBusy.set(false);
    }
  }

  async regenerateCode(): Promise<void> {
    const group = this.group();
    if (!group) {
      return;
    }
    this.confirming.set(null);
    await this.run(async () => {
      const joinCode = await this.groupService.regenerateJoinCode(group.id);
      this.group.set({ ...group, joinCode });
      await this.store.reload();
    }, 'Impossible de générer un nouveau code.');
  }

  async toggleAdmin(member: UserProfile): Promise<void> {
    const group = this.group();
    if (!group) {
      return;
    }
    const makeAdmin = !this.isMemberAdmin(member.id);
    const isSelf = member.id === this.uid();
    if (!makeAdmin && isSelf && this.confirming() !== `demote:${member.id}`) {
      this.ask(`demote:${member.id}`);
      return;
    }
    this.confirming.set(null);
    await this.runForMember(member.id, async () => {
      const adminIds = await this.groupService.setAdmin(group, member.id, makeAdmin);
      this.group.set({ ...group, adminIds });
      await this.store.reload();
      if (isSelf && !makeAdmin) {
        await this.router.navigate(['/group', group.id]);
      }
    });
  }

  async removeMember(member: UserProfile): Promise<void> {
    const group = this.group();
    if (!group) {
      return;
    }
    this.confirming.set(null);
    await this.runForMember(member.id, async () => {
      const { memberIds, adminIds } = await this.groupService.removeMember(group, member.id);
      this.group.set({ ...group, memberIds, adminIds });
      this.members.update((members) => members.filter((m) => m.id !== member.id));
    });
  }

  async leaveGroup(): Promise<void> {
    const group = this.group();
    const uid = this.uid();
    if (!group || !uid) {
      return;
    }
    await this.runDanger(async () => {
      await this.groupService.leaveGroup(group, uid);
      await this.store.reload();
      await this.router.navigate(['/groups']);
    }, 'Impossible de quitter le groupe.');
  }

  async deleteGroup(): Promise<void> {
    const group = this.group();
    const uid = this.uid();
    if (!group || !uid || !this.deleteNameMatches()) {
      return;
    }
    await this.runDanger(async () => {
      await this.groupService.deleteGroup(group, uid);
      await this.store.reload();
      await this.router.navigate(['/groups']);
    }, 'Impossible de supprimer le groupe.');
  }

  /** Like run(), but shows the error next to the danger-zone buttons. */
  private async runDanger(action: () => Promise<void>, message: string): Promise<void> {
    this.dangerError.set('');
    this.dangerBusy.set(true);
    try {
      await action();
    } catch (error) {
      console.error(message, error);
      const denied = (error as { code?: string }).code === 'permission-denied';
      this.dangerError.set(
        denied
          ? `${message} Accès refusé par Firestore : vérifie que les dernières règles sont publiées.`
          : message,
      );
    } finally {
      this.dangerBusy.set(false);
    }
  }

  private async load(groupId: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const group = await this.groupService.getGroup(groupId);
      this.group.set(group);
      this.bannerSrc.set(await this.groupService.getBannerSrc(group));
      this.name.set(group.name);
      this.threshold.set(group.unavailabilityThreshold);
      this.members.set(await this.userService.getProfiles(group.memberIds));
    } catch (error) {
      console.error('load group settings failed', error);
      this.error.set('Impossible de charger le groupe.');
    } finally {
      this.loading.set(false);
    }
  }

  private async runForMember(memberId: string, action: () => Promise<void>): Promise<void> {
    this.busyMemberId.set(memberId);
    try {
      await this.run(action, 'L’action n’a pas pu aboutir.');
    } finally {
      this.busyMemberId.set(null);
    }
  }

  private async run(action: () => Promise<void>, message: string): Promise<void> {
    this.error.set('');
    try {
      await action();
    } catch (error) {
      console.error(message, error);
      this.error.set(message);
    }
  }
}
