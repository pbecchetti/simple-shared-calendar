import { Routes } from '@angular/router';
import { Signin } from './signin/signin';
import { ShellComponent } from './layout/shell.component';
import { authGuard } from './core/auth.guard';

// Pages are loaded on demand: the first visit only downloads the sign-in page and the menu.
export const routes: Routes = [
  { path: 'signin', component: Signin },
  // Public pages, also required by Meta for Facebook sign-in.
  {
    path: 'confidentialite',
    loadComponent: () => import('./legal/privacy.component').then((m) => m.PrivacyComponent),
    title: 'Politique de confidentialité',
  },
  {
    path: 'suppression-des-donnees',
    loadComponent: () =>
      import('./legal/data-deletion.component').then((m) => m.DataDeletionComponent),
    title: 'Suppression des données',
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'groups' },
      {
        path: 'groups',
        loadComponent: () => import('./groups/groups.component').then((m) => m.GroupsComponent),
      },
      {
        path: 'groups/new',
        loadComponent: () =>
          import('./groups/create-group.component').then((m) => m.CreateGroupComponent),
      },
      {
        path: 'groups/join',
        loadComponent: () =>
          import('./groups/join-group.component').then((m) => m.JoinGroupComponent),
      },
      {
        path: 'group/:groupId',
        loadComponent: () => import('./home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'group/:groupId/settings',
        loadComponent: () =>
          import('./settings/group-settings.component').then((m) => m.GroupSettingsComponent),
      },
      {
        path: 'profile',
        loadComponent: () => import('./settings/profile.component').then((m) => m.ProfileComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
