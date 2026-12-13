import { Component, computed, input, linkedSignal } from '@angular/core';

/** Soft background colors for initials, picked from the name so a member keeps the same one. */
const COLORS = ['#f6d7c3', '#d9e8d3', '#d6e4f0', '#efd9ea', '#f3e6bd', '#dcd6f2'];

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return '?';
  }
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

export function colorFor(name: string): string {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return COLORS[Math.abs(hash) % COLORS.length];
}

/** Profile photo, or the person's initials when there is none or it fails to load. */
@Component({
  selector: 'app-avatar',
  templateUrl: './avatar.component.html',
  host: { class: 'inline-block shrink-0 rounded-full' },
})
export class AvatarComponent {
  photoUrl = input<string | null | undefined>(null);
  name = input('');
  size = input(40);
  /** Leave empty when the name is already written next to the avatar. */
  alt = input('');

  /** Reset when the photo changes, so a new photo gets its chance. */
  protected failed = linkedSignal({ source: this.photoUrl, computation: () => false });
  protected letters = computed(() => initials(this.name()));
  protected background = computed(() => colorFor(this.name()));
}
