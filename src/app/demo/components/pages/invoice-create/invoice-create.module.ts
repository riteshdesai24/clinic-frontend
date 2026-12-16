import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';
import { InvoiceCreateComponent } from './invoice-create.component';
import { InvoiceCreateRoutingModule } from './invoice-create-routing.module';

@NgModule({ declarations: [InvoiceCreateComponent], imports: [CommonModule, FormsModule, AutoCompleteModule, ButtonModule, DatePickerModule, SelectModule, InputTextModule, TooltipModule, InvoiceCreateRoutingModule] })
export class InvoiceCreateModule {}
