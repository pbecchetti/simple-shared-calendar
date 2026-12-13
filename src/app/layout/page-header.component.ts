import { Component, input } from '@angular/core';

/** Banner + eyebrow + big title + italic subtitle, shared by every page on the right. */
@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.component.html',
})
export class PageHeaderComponent {
  /** Set to false to hide the banner on a page. */
  banner = input(true);
  /** Image to show in the banner; the default mosaic when empty. */
  bannerSrc = input<string | null>(null);
  /** Keeps the banner's space empty while a group's banner is loading. */
  bannerPending = input(false);
  eyebrow = input('');
  title = input.required<string>();
  subtitle = input('');
}
