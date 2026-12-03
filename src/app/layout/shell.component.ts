import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth, signOut } from '@angular/fire/auth';
import { GroupStore } from '../core/services/group-store.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
})
export class ShellComponent {
  private auth = inject(Auth);
  private router = inject(Router);
  protected store = inject(GroupStore);

  async logout(): Promise<void> {
    try {
      await signOut(this.auth);
      await this.router.navigateByUrl('/signin');
    } catch (error) {
      console.error('sign out error', error);
    }
  }
}
