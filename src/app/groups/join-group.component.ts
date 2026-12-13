import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GroupStore } from '../core/services/group-store.service';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-join-group',
  imports: [FormsModule, PageHeaderComponent],
  templateUrl: './join-group.component.html',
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
