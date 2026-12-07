import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';

import { AppointmentComponent } from '../appointment.component';

import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { AutoCompleteModule } from 'primeng/autocomplete';

@NgModule({
  declarations: [AppointmentComponent],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    DropdownModule,
    DialogModule,
    InputTextModule,
    ButtonModule,
    CalendarModule,
    AutoCompleteModule,
    
    InputTextareaModule
  ],
  exports: [AppointmentComponent]
})
export class AppointmentSharedModule { }
