import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { AccessMatrixComponent } from '../../shared/access-matrix/access-matrix.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { StaffRoutingModule } from './staff-routing.module';
import { StaffComponent } from './staff.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

// PrimeNG
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';

// Services
import { MessageService } from 'primeng/api';

@NgModule({
  imports: [FieldFeedbackDirective,
    AccessMatrixComponent,
    CommonModule,
    StaffRoutingModule,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    SelectModule,
    ToastModule,
    TooltipModule,
    DatePickerModule,
    DialogModule,
    TextareaModule,
  ],
  declarations: [StaffComponent],
  providers: [MessageService]
})
export class StaffModule { }
