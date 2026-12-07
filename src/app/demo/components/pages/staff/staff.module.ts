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
import { DropdownModule } from 'primeng/dropdown';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { CalendarModule } from 'primeng/calendar';
import { InputTextareaModule } from 'primeng/inputtextarea';

// Services
import { MessageService } from 'primeng/api';

@NgModule({
  imports: [
    AccessMatrixComponent,
    CommonModule,
    StaffRoutingModule,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    DropdownModule,
    ToastModule,
    TooltipModule,
    CalendarModule,
    InputTextareaModule,
  ],
  declarations: [StaffComponent],
  providers: [MessageService]
})
export class StaffModule { }
