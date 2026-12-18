import { PasswordFieldComponent } from 'src/app/shared/password-field.component';
import { InputTextModule } from 'primeng/inputtext';
import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ResetPasswordRoutingModule } from './reset-password-routing.module';
import { ResetPasswordComponent } from './reset-password.component';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';


@NgModule({
  declarations: [
    ResetPasswordComponent
  ],
  imports: [FieldFeedbackDirective,
    CommonModule,
    ResetPasswordRoutingModule,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    PasswordFieldComponent
  ]
})
export class ResetPasswordModule { }
