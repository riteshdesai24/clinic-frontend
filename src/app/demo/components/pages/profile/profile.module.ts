import { AccessMatrixComponent } from '../../shared/access-matrix/access-matrix.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { ProfileRoutingModule } from './profile-routing.module';
import { ProfileComponent } from './profile.component';

@NgModule({
  declarations: [ProfileComponent],
  imports: [AccessMatrixComponent, CommonModule, ReactiveFormsModule, ButtonModule, CalendarModule, InputTextModule, AutoCompleteModule, ProgressSpinnerModule, ProfileRoutingModule]
})
export class ProfileModule {}
