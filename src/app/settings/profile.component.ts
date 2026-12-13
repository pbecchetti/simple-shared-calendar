import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GroupStore } from '../core/services/group-store.service';
import { AvatarComponent } from '../layout/avatar.component';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, PageHeaderComponent, AvatarComponent],
  template: `
    <app-page-header
      eyebrow="Paramètres"
      title="Mon profil"
      subtitle="Ton nom et ta photo sont ceux que voient les autres membres de tes groupes"
    />

    <form (ngSubmit)="save()" class="card max-w-2xl space-y-8 p-5 sm:p-8">
      <div class="flex flex-wrap items-center gap-4">
        <app-avatar
          [photoUrl]="store.profilePhoto()"
          [name]="name() || store.profileName()"
          [size]="72"
        />
        <div class="min-w-0 flex-1 space-y-1">
          <p class="label-caps">Photo</p>
          @if (store.photoHidden()) {
            <p class="text-sm text-muted">Tes initiales s’affichent à la place de ta photo.</p>
          } @else if (store.hasAccountPhoto()) {
            <p class="text-sm text-muted">Photo de ton compte Google ou Facebook.</p>
          } @else {
            <p class="text-sm text-muted">
              Ton compte Google ou Facebook n’a pas de photo : tes initiales s’affichent.
            </p>
          }
        </div>
        @if (store.photoHidden()) {
          <button
            type="button"
            (click)="togglePhoto(false)"
            [disabled]="photoBusy()"
            class="rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:border-accent hover:text-accent disabled:opacity-50"
          >
            Afficher ma photo
          </button>
        } @else if (store.hasAccountPhoto()) {
          <button
            type="button"
            (click)="togglePhoto(true)"
            [disabled]="photoBusy()"
            class="rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:border-accent hover:text-accent disabled:opacity-50"
          >
            Utiliser mes initiales
          </button>
        }
      </div>

      <label class="block">
        <span class="label-caps">Nom affiché</span>
        <input name="name" [(ngModel)]="name" class="field" autocomplete="name" />
      </label>

      <div>
        <span class="label-caps">Email</span>
        <p class="py-2 text-lg text-muted">{{ store.currentUser()?.email }}</p>
      </div>

      @if (error()) {
        <p class="error">{{ error() }}</p>
      }

      <div class="flex items-center gap-4">
        <button type="submit" [disabled]="saving()" class="btn-primary">Enregistrer</button>
        @if (saved()) {
          <span class="text-sm text-accent">Enregistré</span>
        }
      </div>
    </form>
  `,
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
