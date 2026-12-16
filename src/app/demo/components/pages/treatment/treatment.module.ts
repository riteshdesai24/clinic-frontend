import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { TreatmentRoutingModule } from './treatment-routing.module';
import { TreatmentComponent } from './treatment.component';
@NgModule({ declarations: [TreatmentComponent], imports: [FieldFeedbackDirective,CommonModule, ReactiveFormsModule, TreatmentRoutingModule, ButtonModule, SelectModule, InputTextModule, TextareaModule] })
export class TreatmentModule {}
