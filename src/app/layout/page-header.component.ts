import { Component, input } from '@angular/core';

/** Banner + eyebrow + big title + italic subtitle, shared by every page on the right. */
@Component({
  selector: 'app-page-header',
  template: `
    <img
      src="banner.svg"
      alt=""
      class="mb-6 h-24 w-full rounded-2xl object-cover shadow-sm md:h-32"
    />
    <div class="mb-6 flex items-end justify-between gap-6">
      <div>
        @if (eyebrow()) {
          <p class="mb-2 text-sm font-medium tracking-[0.14em] text-accent uppercase">
            {{ eyebrow() }}
          </p>
        }
        <h1 class="text-3xl font-semibold tracking-tight md:text-4xl">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="mt-2 font-serif text-lg text-muted italic">{{ subtitle() }}</p>
        }
      </div>
      <div class="shrink-0 pb-1">
        <ng-content />
      </div>
    </div>
  `,
})
export class PageHeaderComponent {
  eyebrow = input('');
  title = input.required<string>();
  subtitle = input('');
}
