import { Location } from '@angular/common';
import { Router } from '@angular/router';

/** Who runs the site, shown on the public privacy and data deletion pages. */
export const LEGAL_INFO = {
  responsible: 'Pauline Becchetti',
  contactEmail: 'pbecchetti@gmail.com',
  lastUpdated: '13 décembre 2026',
};

/** Back to the previous page, or to the sign-in page when the page was opened directly. */
export function goBack(location: Location, router: Router): void {
  if (window.history.length > 1) {
    location.back();
  } else {
    void router.navigateByUrl('/signin');
  }
}
