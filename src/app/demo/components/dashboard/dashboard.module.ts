import { ListPaginationComponent } from 'src/app/shared/list-pagination.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DashboardComponent } from './dashboard.component';
import { DashboardsRoutingModule } from './dashboard-routing.module';
import { ChartModule } from 'primeng/chart';
import { DatePickerModule } from 'primeng/datepicker';
import { FormsModule } from '@angular/forms';

@NgModule({
    imports: [
        CommonModule,
        DashboardsRoutingModule,
        ChartModule,
        DatePickerModule,
        FormsModule,
        ListPaginationComponent
    ],
    declarations: [DashboardComponent]
})
export class DashboardModule { }
