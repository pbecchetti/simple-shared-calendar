import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FirestoreError } from 'firebase/firestore';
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

  /** Filled in when the page is opened from an invite link (?code=ABC123). */
  code = (inject(ActivatedRoute).snapshot.queryParamMap.get('code') ?? '')
    .trim()
    .toUpperCase()
    .slice(0, 12);
  protected readonly invited = this.code !== '';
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
    } catch (error) {
      console.error('joinGroup failed', error);
      // The service's own errors are written for the user; Firestore's are not.
      this.error.set(
        error instanceof FirestoreError || !(error instanceof Error)
          ? 'Impossible de rejoindre le groupe, réessaie.'
          : error.message,
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
