import { PasswordFieldComponent } from 'src/app/shared/password-field.component';
import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { AccessMatrixComponent } from '../../shared/access-matrix/access-matrix.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ProfileRoutingModule } from './profile-routing.module';
import { ProfileComponent } from './profile.component';

@NgModule({
  declarations: [ProfileComponent],
  imports: [FieldFeedbackDirective, PasswordFieldComponent, AccessMatrixComponent, CommonModule, ReactiveFormsModule, ButtonModule, DatePickerModule, InputTextModule, AutoCompleteModule, ProgressSpinnerModule, ProfileRoutingModule]
})
export class ProfileModule {}
