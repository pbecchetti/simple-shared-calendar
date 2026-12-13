import { Component, input } from '@angular/core';

/** Banner + eyebrow + big title + italic subtitle, shared by every page on the right. */
@Component({
  selector: 'app-page-header',
  template: `
    @if (banner()) {
      @if (bannerPending()) {
        <div
          class="mb-4 h-20 w-full rounded-2xl bg-sidebar sm:mb-6 sm:h-24 md:h-32"
          aria-hidden="true"
        ></div>
      } @else {
        <img
          [src]="bannerSrc() || 'banners/mosaique.svg'"
          alt=""
          class="mb-4 h-20 w-full rounded-2xl object-cover shadow-sm sm:mb-6 sm:h-24 md:h-32"
        />
      }
    }
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div class="min-w-0">
        @if (eyebrow()) {
          <p class="mb-2 text-sm font-medium tracking-[0.14em] text-accent uppercase">
            {{ eyebrow() }}
          </p>
        }
        <h1 class="text-2xl font-semibold tracking-tight break-words sm:text-3xl md:text-4xl">
          {{ title() }}
        </h1>
        @if (subtitle()) {
          <p class="mt-2 font-serif text-lg text-muted italic">{{ subtitle() }}</p>
        }
      </div>
      <div class="shrink-0 sm:pb-1">
        <ng-content />
      </div>
    </div>
  `,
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
