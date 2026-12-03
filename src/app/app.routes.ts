import { Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { Signin } from './signin/signin';
import { GroupsComponent } from './groups/groups.component';
import { CreateGroupComponent } from './groups/create-group.component';
import { JoinGroupComponent } from './groups/join-group.component';
import { ShellComponent } from './layout/shell.component';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'signin', component: Signin },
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
    ],
  },
  { path: '**', redirectTo: '' },
];
