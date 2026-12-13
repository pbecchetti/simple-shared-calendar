import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { goBack, LEGAL_INFO } from './legal-info';

/** Public privacy policy (required by Meta for Facebook sign-in). */
@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  templateUrl: './privacy.component.html',
})
export class PrivacyComponent {
  protected info = LEGAL_INFO;
  private location = inject(Location);
  private router = inject(Router);

  back(): void {
    goBack(this.location, this.router);
  }
}
