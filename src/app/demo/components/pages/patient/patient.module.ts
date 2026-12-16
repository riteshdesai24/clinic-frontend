import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { PatientRoutingModule } from './patient-routing.module';
import { PatientComponent } from './patient.component';
import { PatientProfileComponent } from './patient-profile.component';
import { PatientVisitHistoryModule } from '../patient-visit-history/patient-visit-history.module';

import { FormsModule, ReactiveFormsModule } from '@angular/forms';

/* PrimeNG */
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TextareaModule } from 'primeng/textarea';
import { DatePickerModule } from 'primeng/datepicker';
import { TabsModule } from 'primeng/tabs';
import { MultiSelectModule } from 'primeng/multiselect';
import { DialogModule } from 'primeng/dialog';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { AppointmentSharedModule } from '../appointment/shared/appointment-shared.module';

@NgModule({
  declarations: [
    PatientComponent,
    PatientProfileComponent
  ],
  imports: [FieldFeedbackDirective,
    CommonModule,
    PatientRoutingModule,
    TabsModule,
    FormsModule,
    ReactiveFormsModule,
    MultiSelectModule,
    DialogModule,
    AutoCompleteModule,
    AppointmentSharedModule,
    PatientVisitHistoryModule,

    SelectModule,
    InputTextModule,
    ButtonModule,
    ProgressSpinnerModule,
    TextareaModule,
    DatePickerModule
  ]
})
export class PatientModule { }
