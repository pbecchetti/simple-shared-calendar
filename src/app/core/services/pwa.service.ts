import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';

/** Chrome's install prompt (Android, desktop). Not in TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Opened from the home screen (installed app) rather than in a browser tab. */
function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone and iPad (recent iPads present themselves as a Mac with a touch screen). */
function isIos(): boolean {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  );
}

/**
 * Installable app: offers to install it (a button on Android and computers,
 * instructions on iPhone, which has no install prompt) and to reload when a new
 * version has been downloaded by the service worker.
 */
@Injectable({
  providedIn: 'root',
})
export class PwaService {
  private swUpdate = inject(SwUpdate);

  /** A new version is downloaded: reloading the page switches to it. */
  readonly updateReady = signal(false);
  /** The browser can show its install dialog. */
  readonly canInstall = signal(false);
  readonly installed = signal(isStandalone());
  readonly ios = isIos();

  private installPrompt: BeforeInstallPromptEvent | null = null;

  constructor() {
    if (this.swUpdate.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(filter((event) => event.type === 'VERSION_READY'))
        .subscribe(() => this.updateReady.set(true));
      // The cached version can no longer run (files removed from the server): start fresh.
      this.swUpdate.unrecoverable.subscribe(() => window.location.reload());
    }
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.installPrompt = event as BeforeInstallPromptEvent;
      this.canInstall.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.installPrompt = null;
      this.canInstall.set(false);
      this.installed.set(true);
    });
  }

  async install(): Promise<void> {
    const prompt = this.installPrompt;
    if (!prompt) {
      return;
    }
    await prompt.prompt();
    if ((await prompt.userChoice).outcome === 'accepted') {
      this.installPrompt = null;
      this.canInstall.set(false);
    }
  }

  reload(): void {
    window.location.reload();
  }
}
