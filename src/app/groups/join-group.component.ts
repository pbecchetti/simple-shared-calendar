import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GroupStore } from '../core/services/group-store.service';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-join-group',
  imports: [FormsModule, PageHeaderComponent],
  template: `
    <app-page-header
      eyebrow="Invitation"
      title="Rejoindre un groupe"
      subtitle="Saisis le code que l’on t’a partagé"
    />

    <form (ngSubmit)="joinGroup()" class="card max-w-2xl space-y-8 p-5 sm:p-8">
      <label class="block">
        <span class="label-caps">Code d'invitation</span>
        <input
          name="code"
          [(ngModel)]="code"
          placeholder="ABC123"
          class="field font-serif text-3xl tracking-[0.2em] uppercase"
        />
      </label>

      @if (error()) {
        <p class="error">{{ error() }}</p>
      }

      <button type="submit" [disabled]="submitting()" class="btn-primary">Rejoindre</button>
    </form>
  `,
})
export class JoinGroupComponent {
  private store = inject(GroupStore);
  private router = inject(Router);

  code = '';
  submitting = signal(false);
  error = signal('');

  async joinGroup(): Promise<void> {
    if (!this.code.trim()) {
      return;
    }
    this.error.set('');
    this.submitting.set(true);
    try {
      const groupId = await this.store.joinGroup(this.code.trim().toUpperCase());
      await this.router.navigate(['/group', groupId]);
    } catch {
      this.error.set('Code invalide');
    } finally {
      this.submitting.set(false);
    }
  }
}
