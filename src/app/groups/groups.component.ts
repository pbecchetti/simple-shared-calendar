import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { GroupStore } from '../core/services/group-store.service';
import { Group, isGroupAdmin } from '../core/services/group.service';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-groups',
  imports: [RouterLink, PageHeaderComponent],
  templateUrl: './groups.component.html',
})
export class GroupsComponent {
  protected store = inject(GroupStore);

  protected today = format(new Date(), 'EEEE d MMMM', { locale: fr });
  protected firstName = computed(() => this.store.currentUser()?.displayName?.split(' ')[0] ?? '');
  protected copiedId = signal<string | null>(null);

  protected isAdmin(group: Group): boolean {
    return isGroupAdmin(group, this.store.currentUser()?.uid);
  }
  private copiedTimer?: ReturnType<typeof setTimeout>;

  async copyCode(groupId: string, code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.copiedId.set(groupId);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copiedId.set(null), 1500);
    } catch (error) {
      console.error('copy failed', error);
    }
  }
}
