import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Auth, signOut } from '@angular/fire/auth';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GroupStore, RecentLoginRequiredError } from '../core/services/group-store.service';
import { PwaService } from '../core/services/pwa.service';
import { AvatarComponent } from '../layout/avatar.component';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, RouterLink, PageHeaderComponent, AvatarComponent],
  templateUrl: './profile.component.html',
})
export class ProfileComponent {
  protected store = inject(GroupStore);
  protected pwa = inject(PwaService);
  private auth = inject(Auth);
  private router = inject(Router);

  name = signal('');
  saving = signal(false);
  saved = signal(false);
  error = signal('');
  photoBusy = signal(false);

  /** Account deletion: typed confirmation, then a possible new sign-in. */
  confirmingDelete = signal(false);
  deleteConfirmation = signal('');
  deleteWordMatches = computed(
    () => this.deleteConfirmation().trim().toLowerCase() === 'supprimer',
  );
  deleting = signal(false);
  deleteNeedsLogin = signal(false);
  deleteError = signal('');

  constructor() {
    // Fill the field once the profile is loaded.
    effect(() => {
      const profileName = this.store.profileName();
      if (!untracked(this.name)) {
        this.name.set(profileName);
      }
    });
  }

  async togglePhoto(hidden: boolean): Promise<void> {
    this.error.set('');
    this.photoBusy.set(true);
    try {
      await this.store.setPhotoHidden(hidden);
    } catch (error) {
      console.error('setPhotoHidden failed', error);
      this.error.set('Impossible de modifier la photo.');
    } finally {
      this.photoBusy.set(false);
    }
  }

  async save(): Promise<void> {
    const name = this.name().trim();
    if (!name) {
      this.error.set('Le nom ne peut pas être vide.');
      return;
    }
    this.error.set('');
    this.saved.set(false);
    this.saving.set(true);
    try {
      await this.store.updateProfileName(name);
      this.name.set(name);
      this.saved.set(true);
    } catch (error) {
      console.error('updateProfileName failed', error);
      this.error.set('Impossible d’enregistrer le profil.');
    } finally {
      this.saving.set(false);
    }
  }

  askDelete(): void {
    this.deleteConfirmation.set('');
    this.deleteError.set('');
    this.confirmingDelete.set(true);
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
    this.deleteNeedsLogin.set(false);
    this.deleteError.set('');
  }

  async deleteAccount(): Promise<void> {
    if (!this.deleteWordMatches()) {
      return;
    }
    this.deleteError.set('');
    this.deleting.set(true);
    try {
      await this.store.deleteAccount();
      await this.router.navigate(['/signin'], { queryParams: { compte: 'supprime' } });
    } catch (error) {
      const code = (error as { code?: string }).code ?? '';
      if (error instanceof RecentLoginRequiredError || code === 'auth/requires-recent-login') {
        this.deleteNeedsLogin.set(true);
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // The member closed the Google window: nothing was deleted.
      } else if (code === 'auth/user-mismatch') {
        this.deleteError.set('Choisis le compte Google avec lequel tu es connecté.');
      } else {
        console.error('deleteAccount failed', error);
        this.deleteError.set(`Impossible de supprimer le compte : ${(error as Error).message}`);
      }
    } finally {
      this.deleting.set(false);
    }
  }

  /** Signs out so the member can sign in again, then come back to delete the account. */
  async signInAgain(): Promise<void> {
    await signOut(this.auth);
    await this.router.navigateByUrl('/signin');
  }
}
