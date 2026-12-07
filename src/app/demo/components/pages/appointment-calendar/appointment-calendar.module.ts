import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { RouterModule } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { FullCalendarModule } from '@fullcalendar/angular';
import { AppointmentCalendarRoutingModule } from './appointment-calendar-routing.module';
import { AppointmentCalendarComponent } from './appointment-calendar.component';

@NgModule({
    declarations: [AppointmentCalendarComponent],
    imports: [
        CommonModule,
        FormsModule,
        AutoCompleteModule,
        AppointmentCalendarRoutingModule,
        RouterModule,
        FullCalendarModule,
        ButtonModule,
    ],
})
export class AppointmentCalendarModule {}
