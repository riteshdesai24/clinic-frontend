import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { sessionRole } from '../core/session';
import { inject, NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { CanActivateFn, Router, RouterModule, Routes } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { SuperAdminLoginComponent } from './superadmin-login.component';
import { SuperAdminDashboardComponent } from './superadmin-dashboard.component';

const requireSuperAdmin: CanActivateFn = () =>
  sessionRole() === 'SUPER_ADMIN' || inject(Router).parseUrl('/superadmin/login');

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: SuperAdminLoginComponent },
  { path: 'register', redirectTo: 'login' },
  { path: 'dashboard', pathMatch: 'full', redirectTo: 'clinics' },
  { path: 'clinics', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'clinics' } },
  { path: 'countries', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'countries' } },
  { path: 'states', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'states' } },
  { path: 'cities', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'cities' } },
  { path: 'memberships', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'memberships' } },
  { path: 'treatmentmasters', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'treatmentmasters' } },
  { path: 'labmasters', canActivate: [requireSuperAdmin], component: SuperAdminDashboardComponent, data: { resource: 'labmasters' } }
];

@NgModule({
  declarations: [SuperAdminLoginComponent, SuperAdminDashboardComponent],
  imports: [FieldFeedbackDirective,CommonModule, ReactiveFormsModule, ButtonModule, InputTextModule, TextareaModule, AutoCompleteModule, RouterModule.forChild(routes)]
})
export class SuperAdminModule {}
