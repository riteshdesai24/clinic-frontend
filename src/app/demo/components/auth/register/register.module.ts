import { PasswordFieldComponent } from 'src/app/shared/password-field.component';
import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RegisterRoutingModule } from './register-routing.module';
import { RegisterComponent } from './register.component';
import { ButtonModule } from 'primeng/button';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';

@NgModule({
    imports: [FieldFeedbackDirective,
        CommonModule,
        RegisterRoutingModule,
        ButtonModule,
        InputTextModule,
        FormsModule,
        ReactiveFormsModule,
        PasswordFieldComponent
    ],
    declarations: [RegisterComponent]
})
export class RegisterModule { }
