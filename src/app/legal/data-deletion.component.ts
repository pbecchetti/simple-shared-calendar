import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { goBack, LEGAL_INFO } from './legal-info';

/** Public instructions to delete one's data (required by Meta for Facebook sign-in). */
@Component({
  selector: 'app-data-deletion',
  imports: [RouterLink],
  templateUrl: './data-deletion.component.html',
})
export class DataDeletionComponent {
  protected info = LEGAL_INFO;
  private location = inject(Location);
  private router = inject(Router);

  back(): void {
    goBack(this.location, this.router);
  }
}
