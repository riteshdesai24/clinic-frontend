import { FormsModule } from '@angular/forms';
import { TreatmentExcelUploadComponent } from 'src/app/shared/treatment-excel-upload.component';
import { ListPaginationComponent } from 'src/app/shared/list-pagination.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ConfirmationService } from 'primeng/api';
import { TreatmentListRoutingModule } from './treatment-list-routing.module';
import { TreatmentListComponent } from './treatment-list.component';
@NgModule({ declarations: [TreatmentListComponent], imports: [CommonModule, FormsModule, TreatmentListRoutingModule, ButtonModule, InputTextModule, TableModule, TooltipModule, ConfirmDialogModule, ListPaginationComponent, TreatmentExcelUploadComponent], providers: [ConfirmationService] })
export class TreatmentListModule {}
