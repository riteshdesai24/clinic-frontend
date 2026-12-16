import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';

import { AppointmentComponent } from '../appointment.component';

import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { TextareaModule } from 'primeng/textarea';
import { AutoCompleteModule } from 'primeng/autocomplete';

@NgModule({
  declarations: [AppointmentComponent],
  imports: [FieldFeedbackDirective,
    CommonModule,
    ReactiveFormsModule,
    SelectModule,
    DialogModule,
    InputTextModule,
    ButtonModule,
    DatePickerModule,
    AutoCompleteModule,
    
    TextareaModule
  ],
  exports: [AppointmentComponent]
})
export class AppointmentSharedModule { }
