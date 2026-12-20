import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  Auth,
  AuthCredential,
  AuthProvider,
  FacebookAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  linkWithCredential,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  user,
} from '@angular/fire/auth';
import { FormsModule } from '@angular/forms';
import { safeRedirect } from '../core/invite';

type ProviderId = 'google' | 'facebook' | 'email';

const PROVIDER_LABELS: Record<ProviderId, string> = {
  google: 'Google',
  facebook: 'Facebook',
  email: 'le lien par e-mail',
};

/**
 * Facebook sign-in is ready but hidden: Meta only opens it to everyone once the
 * app is linked to a verified business portfolio. Set to true to show the button again.
 */
export const FACEBOOK_ENABLED = false;

/** Remembers the address the link was sent to, so opening it on this device signs in directly. */
const EMAIL_STORAGE_KEY = 'emailForSignIn';

/** form: type the address · sent: link sent · confirm: link opened on another device, retype the address */
type EmailStep = 'form' | 'sent' | 'confirm';

/** Popup closed or replaced by another one: not worth an error message. */
const SILENT_ERRORS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

@Component({
  selector: 'app-signin',
  imports: [RouterLink, FormsModule],
  templateUrl: './signin.html',
  styleUrl: './signin.css',
})
export class Signin {
  private auth: Auth = inject(Auth);
  private router = inject(Router);

  currentUser = toSignal(user(this.auth), { initialValue: undefined });
  loginError = signal('');
  busy = signal<ProviderId | null>(null);
  protected readonly facebookEnabled = FACEBOOK_ENABLED;
  /** Arriving right after deleting the account, from Mon profil. */
  protected readonly accountDeleted =
    inject(ActivatedRoute).snapshot.queryParamMap.get('compte') === 'supprime';
  /** Page to open once signed in (an invite link opened while signed out), or home. */
  private readonly redirect = safeRedirect(
    inject(ActivatedRoute).snapshot.queryParamMap.get('redirect'),
  );

  email = signal('');
  emailStep = signal<EmailStep>('form');
  sentTo = signal('');

  /**
   * Facebook credential refused because the same e-mail already has an account
   * (created with Google). It is linked once the user signs in with Google.
   */
  private pendingCredential: AuthCredential | null = null;

  constructor() {
    effect(() => {
      if (this.currentUser() && !this.busy()) {
        void this.router.navigateByUrl(this.redirect);
      }
    });

    // Coming back from the link in the e-mail.
    if (isSignInWithEmailLink(this.auth, window.location.href)) {
      const stored = window.localStorage.getItem(EMAIL_STORAGE_KEY);
      if (stored) {
        void this.completeEmailLink(stored);
      } else {
        this.emailStep.set('confirm');
      }
    }
  }

  /** Sends the sign-in link, or finishes signing in when the link was opened on another device. */
  async submitEmail(): Promise<void> {
    const email = this.email().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.loginError.set('Indique une adresse e-mail valide.');
      return;
    }
    if (this.emailStep() === 'confirm') {
      await this.completeEmailLink(email);
      return;
    }
    this.loginError.set('');
    this.busy.set('email');
    try {
      await sendSignInLinkToEmail(this.auth, email, {
        // The e-mail link comes back here, with the page to open afterwards.
        url:
          this.redirect === '/'
            ? `${window.location.origin}/signin`
            : `${window.location.origin}/signin?redirect=${encodeURIComponent(this.redirect)}`,
        handleCodeInApp: true,
      });
      window.localStorage.setItem(EMAIL_STORAGE_KEY, email);
      this.sentTo.set(email);
      this.emailStep.set('sent');
    } catch (error: unknown) {
      this.handleError('email', error);
    } finally {
      this.busy.set(null);
    }
  }

  /** Back to the form, to fix the address or ask for a new link. */
  changeEmail(): void {
    this.loginError.set('');
    this.emailStep.set('form');
  }

  private async completeEmailLink(email: string): Promise<void> {
    this.loginError.set('');
    this.busy.set('email');
    try {
      await signInWithEmailLink(this.auth, email, window.location.href);
      window.localStorage.removeItem(EMAIL_STORAGE_KEY);
      // Drop the one-time code from the address bar.
      window.history.replaceState(null, '', '/signin');
    } catch (error: unknown) {
      this.emailStep.set('form');
      window.history.replaceState(null, '', '/signin');
      this.handleError('email', error);
    } finally {
      this.busy.set(null);
    }
  }

  async login(providerId: ProviderId): Promise<void> {
    this.loginError.set('');
    this.busy.set(providerId);
    try {
      const result = await signInWithPopup(this.auth, this.createProvider(providerId));
      if (this.pendingCredential) {
        await linkWithCredential(result.user, this.pendingCredential).catch((error: unknown) =>
          console.error('link credential failed', error),
        );
        this.pendingCredential = null;
      }
    } catch (error: unknown) {
      this.handleError(providerId, error);
    } finally {
      this.busy.set(null);
    }
  }

  logout() {
    signOut(this.auth).catch((error: unknown) => console.error('sign out error', error));
  }

  private createProvider(providerId: ProviderId): AuthProvider {
    if (providerId === 'facebook') {
      const provider = new FacebookAuthProvider();
      provider.addScope('email');
      return provider;
    }
    return new GoogleAuthProvider();
  }

  private handleError(providerId: ProviderId, error: unknown): void {
    const code = (error as { code?: string }).code ?? '';
    if (SILENT_ERRORS.includes(code)) {
      return;
    }
    console.error('sign in error', error);
    if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
      this.loginError.set(
        'Ce lien a expiré ou a déjà été utilisé. Demande un nouveau lien ci-dessous.',
      );
      return;
    }
    if (code === 'auth/invalid-email') {
      this.loginError.set(
        'Cette adresse ne correspond pas au lien reçu. Utilise l’adresse à laquelle le lien a été envoyé.',
      );
      return;
    }
    if (code === 'auth/quota-exceeded' || code === 'auth/too-many-requests') {
      this.loginError.set('Trop de demandes pour le moment. Réessaie dans quelques minutes.');
      return;
    }
    if (code === 'auth/account-exists-with-different-credential') {
      this.pendingCredential =
        providerId === 'facebook'
          ? FacebookAuthProvider.credentialFromError(error as never)
          : GoogleAuthProvider.credentialFromError(error as never);
      this.loginError.set(
        `Un compte existe déjà avec cette adresse e-mail. Connecte-toi avec Google ou avec un lien par e-mail : ton compte ${PROVIDER_LABELS[providerId]} y sera relié.`,
      );
      return;
    }
    if (code === 'auth/popup-blocked') {
      this.loginError.set(
        'La fenêtre de connexion a été bloquée par le navigateur. Autorise les pop-ups et réessaie.',
      );
      return;
    }
    if (code === 'auth/operation-not-allowed') {
      this.loginError.set(
        providerId === 'email'
          ? 'La connexion par lien e-mail n’est pas encore activée.'
          : `La connexion avec ${PROVIDER_LABELS[providerId]} n’est pas encore activée.`,
      );
      return;
    }
    this.loginError.set('Erreur de connexion, réessaie.');
  }
}
