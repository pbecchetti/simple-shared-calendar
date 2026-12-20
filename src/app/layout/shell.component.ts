import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth, signOut } from '@angular/fire/auth';
import { GroupStore } from '../core/services/group-store.service';
import { PwaService } from '../core/services/pwa.service';
import { AvatarComponent } from './avatar.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AvatarComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
  host: { '(document:keydown.escape)': 'menuOpen.set(false)' },
})
export class ShellComponent {
  private auth = inject(Auth);
  private router = inject(Router);
  protected store = inject(GroupStore);
  protected pwa = inject(PwaService);

  /** Mobile only: the menu slides in over the page. */
  protected menuOpen = signal(false);
  /** md breakpoint and up: the menu is always shown, never a drawer. */
  protected isDesktop = signal(true);

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));

    if (typeof window !== 'undefined') {
      const query = window.matchMedia('(min-width: 768px)');
      this.isDesktop.set(query.matches);
      query.addEventListener('change', (event) => this.isDesktop.set(event.matches));
    }
  }

  async logout(): Promise<void> {
    try {
      await signOut(this.auth);
      await this.router.navigateByUrl('/signin');
    } catch (error) {
      console.error('sign out error', error);
    }
  }
}
