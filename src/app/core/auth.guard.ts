import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth, user } from '@angular/fire/auth';
import { map, take } from 'rxjs';

/** Signed-out visitors go to the sign-in page, then come back where they were going (an invite link…). */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  return user(auth).pipe(
    take(1),
    map((currentUser) =>
      currentUser
        ? true
        : router.createUrlTree(['/signin'], {
            queryParams: state.url === '/' ? {} : { redirect: state.url },
          }),
    ),
  );
};
