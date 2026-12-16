import { RouterModule } from '@angular/router';
import { NgModule } from '@angular/core';
import { NotfoundComponent } from './demo/components/notfound/notfound.component';
import { AuthGuard } from './guards/auth.guard';

@NgModule({
    imports: [
        RouterModule.forRoot([
            { path: 'auth', loadChildren: () => import('./demo/components/auth/auth.module').then(m => m.AuthModule) },
            { path: 'reset-password', loadChildren: () => import('./demo/components/auth/reset-password/reset-password.module').then(m => m.ResetPasswordModule) },

            { path: 'landing', loadChildren: () => import('./demo/components/landing/landing.module').then(m => m.LandingModule) },
            { path: 'notfound', component: NotfoundComponent },
            { path: 'patient', canActivate: [AuthGuard], loadChildren: () => import('./demo/components/pages/patient/patient.module').then(m => m.PatientModule) },
            { path: 'superadmin', loadChildren: () => import('./superadmin/superadmin.module').then(m => m.SuperAdminModule) },

            { path: '', loadChildren: () => import('./layout/app.layout.module').then(m => m.AppLayoutModule) },
            { path: '**', redirectTo: '/notfound' },
        ], {
            scrollPositionRestoration: 'enabled',
            anchorScrolling: 'enabled',
            onSameUrlNavigation: 'reload'
        })
    ],
    exports: [RouterModule]
})
export class AppRoutingModule {}
