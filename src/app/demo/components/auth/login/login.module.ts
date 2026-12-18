import { PasswordFieldComponent } from 'src/app/shared/password-field.component';
import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoginRoutingModule } from './login-routing.module';
import { LoginComponent } from './login.component';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';

@NgModule({
    imports: [FieldFeedbackDirective,
        CommonModule,
        LoginRoutingModule,
        ButtonModule,
        CheckboxModule,
        InputTextModule,
        FormsModule,
        ReactiveFormsModule,
        PasswordFieldComponent
    ],
    declarations: [LoginComponent]
})
export class LoginModule { }
