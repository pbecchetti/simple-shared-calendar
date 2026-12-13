import { Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { Signin } from './signin/signin';
import { GroupsComponent } from './groups/groups.component';
import { CreateGroupComponent } from './groups/create-group.component';
import { JoinGroupComponent } from './groups/join-group.component';
import { ShellComponent } from './layout/shell.component';
import { authGuard } from './core/auth.guard';
import { ProfileComponent } from './settings/profile.component';
import { GroupSettingsComponent } from './settings/group-settings.component';
import { PrivacyComponent } from './legal/privacy.component';
import { DataDeletionComponent } from './legal/data-deletion.component';

export const routes: Routes = [
  { path: 'signin', component: Signin },
  // Public pages, also required by Meta for Facebook sign-in.
  { path: 'confidentialite', component: PrivacyComponent, title: 'Politique de confidentialité' },
  {
    path: 'suppression-des-donnees',
    component: DataDeletionComponent,
    title: 'Suppression des données',
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'groups' },
      { path: 'groups', component: GroupsComponent },
      { path: 'groups/new', component: CreateGroupComponent },
      { path: 'groups/join', component: JoinGroupComponent },
      { path: 'group/:groupId', component: HomeComponent },
      { path: 'group/:groupId/settings', component: GroupSettingsComponent },
      { path: 'profile', component: ProfileComponent },
    ],
  },
  { path: '**', redirectTo: '' },
];
