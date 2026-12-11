import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GroupStore } from '../core/services/group-store.service';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-create-group',
  imports: [FormsModule, PageHeaderComponent],
  template: `
    <app-page-header
      eyebrow="Nouveau groupe"
      title="Créer un groupe"
      subtitle="Donne-lui un nom, puis partage le code d’invitation"
    />

    <form (ngSubmit)="createGroup()" class="card max-w-2xl space-y-8 p-5 sm:p-8">
      <label class="block">
        <span class="label-caps">Nom du groupe</span>
        <input name="name" [(ngModel)]="name" placeholder="Vacances d’été" class="field" />
      </label>

      <label class="block">
        <span class="label-caps">Seuil d’indisponibilité</span>
        <span class="mt-1 block font-serif text-muted italic">
          Nombre minimum de personnes indisponibles pour bloquer un jour
        </span>
        <input
          name="threshold"
          type="number"
          min="1"
          [(ngModel)]="threshold"
          class="field w-24 font-serif text-3xl"
        />
      </label>

      @if (error()) {
        <p class="error">{{ error() }}</p>
      }

      <button type="submit" [disabled]="submitting()" class="btn-primary">Créer le groupe</button>
    </form>
  `,
})
export class CreateGroupComponent {
  private store = inject(GroupStore);
  private router = inject(Router);

  name = '';
  threshold = 1;
  submitting = signal(false);
  error = signal('');

  async createGroup(): Promise<void> {
    if (!this.name.trim() || this.threshold < 1) {
      this.error.set('Indique un nom et un seuil d’au moins 1.');
      return;
    }
    this.error.set('');
    this.submitting.set(true);
    try {
      const groupId = await this.store.createGroup(this.name.trim(), this.threshold);
      await this.router.navigate(['/group', groupId]);
    } catch (error) {
      console.error('createGroup failed', error);
      this.error.set('Impossible de créer le groupe.');
    } finally {
      this.submitting.set(false);
    }
  }
}
