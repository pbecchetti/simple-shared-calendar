import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GroupStore } from '../core/services/group-store.service';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-create-group',
  imports: [FormsModule, PageHeaderComponent],
  templateUrl: './create-group.component.html',
})
export class CreateGroupComponent {
  private store = inject(GroupStore);
  private router = inject(Router);

  name = '';
  threshold = 1;
  submitting = signal(false);
  error = signal('');

  async createGroup(): Promise<void> {
    const threshold = Number(this.threshold);
    if (!this.name.trim() || !(threshold >= 1 && threshold <= 1000)) {
      this.error.set('Indique un nom et un seuil entre 1 et 1000.');
      return;
    }
    this.error.set('');
    this.submitting.set(true);
    try {
      const groupId = await this.store.createGroup(this.name.trim(), threshold);
      await this.router.navigate(['/group', groupId]);
    } catch (error) {
      console.error('createGroup failed', error);
      this.error.set('Impossible de créer le groupe.');
    } finally {
      this.submitting.set(false);
    }
  }
}
