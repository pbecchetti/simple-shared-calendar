import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  Auth,
  AuthCredential,
  AuthProvider,
  FacebookAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  signInWithPopup,
  signOut,
  user,
} from '@angular/fire/auth';

type ProviderId = 'google' | 'facebook';

const PROVIDER_LABELS: Record<ProviderId, string> = {
  google: 'Google',
  facebook: 'Facebook',
};

/** Popup closed or replaced by another one: not worth an error message. */
const SILENT_ERRORS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

@Component({
  selector: 'app-signin',
  imports: [RouterLink],
  templateUrl: './signin.html',
  styleUrl: './signin.css',
})
export class Signin {
  private auth: Auth = inject(Auth);
  private router = inject(Router);

  currentUser = toSignal(user(this.auth), { initialValue: undefined });
  loginError = signal('');
  busy = signal<ProviderId | null>(null);

  /**
   * Facebook credential refused because the same e-mail already has an account
   * (created with Google). It is linked once the user signs in with Google.
   */
  private pendingCredential: AuthCredential | null = null;

  constructor() {
    effect(() => {
      if (this.currentUser() && !this.busy()) {
        void this.router.navigateByUrl('/');
      }
    });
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
    if (code === 'auth/account-exists-with-different-credential') {
      this.pendingCredential =
        providerId === 'facebook'
          ? FacebookAuthProvider.credentialFromError(error as never)
          : GoogleAuthProvider.credentialFromError(error as never);
      const other = providerId === 'facebook' ? 'google' : 'facebook';
      this.loginError.set(
        `Un compte existe déjà avec cette adresse e-mail. Connecte-toi avec ${PROVIDER_LABELS[other]} : ton compte ${PROVIDER_LABELS[providerId]} y sera relié.`,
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
        `La connexion avec ${PROVIDER_LABELS[providerId]} n’est pas encore activée.`,
      );
      return;
    }
    this.loginError.set('Erreur de connexion, réessaie.');
  }
}
