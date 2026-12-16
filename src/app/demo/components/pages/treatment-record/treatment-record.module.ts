import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { MultiSelectModule } from 'primeng/multiselect';
import { TreatmentRecordRoutingModule } from './treatment-record-routing.module';
import { TreatmentRecordComponent } from './treatment-record.component';

@NgModule({
  declarations: [TreatmentRecordComponent],
  imports: [FieldFeedbackDirective,CommonModule, ReactiveFormsModule, ButtonModule, DatePickerModule, SelectModule, MultiSelectModule, InputTextModule, TextareaModule, TreatmentRecordRoutingModule]
})
export class TreatmentRecordModule {}
