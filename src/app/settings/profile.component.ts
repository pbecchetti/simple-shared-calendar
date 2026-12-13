import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GroupStore } from '../core/services/group-store.service';
import { AvatarComponent } from '../layout/avatar.component';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, RouterLink, PageHeaderComponent, AvatarComponent],
  templateUrl: './profile.component.html',
})
export class ProfileComponent {
  protected store = inject(GroupStore);

  name = signal('');
  saving = signal(false);
  saved = signal(false);
  error = signal('');
  photoBusy = signal(false);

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
}
