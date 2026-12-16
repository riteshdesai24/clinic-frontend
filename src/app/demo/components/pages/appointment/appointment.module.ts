import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { AppointmentRoutingModule } from './appointment-routing.module';
import { AppointmentSharedModule } from './shared/appointment-shared.module';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { SelectModule } from 'primeng/select';

@NgModule({
  imports: [
    CommonModule,
    AppointmentRoutingModule,
    AppointmentSharedModule,

    AutoCompleteModule,
    ButtonModule,
    InputTextModule,
    DatePickerModule,
    SelectModule,
    TextareaModule
  ]
})
export class AppointmentModule { }
