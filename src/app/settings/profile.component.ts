import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GroupStore } from '../core/services/group-store.service';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, PageHeaderComponent],
  template: `
    <app-page-header
      eyebrow="Paramètres"
      title="Mon profil"
      subtitle="Ce nom est celui que voient les autres membres de tes groupes"
    />

    <form (ngSubmit)="save()" class="card max-w-2xl space-y-8 p-5 sm:p-8">
      <div class="flex items-center gap-4">
        <img src="avatar.svg" alt="Avatar" class="h-16 w-16 rounded-full" />
        <p class="font-serif text-muted italic">La photo de profil arrivera plus tard</p>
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

  constructor() {
    // Fill the field once the profile is loaded.
    effect(() => {
      const profileName = this.store.profileName();
      if (!untracked(this.name)) {
        this.name.set(profileName);
      }
    });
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
