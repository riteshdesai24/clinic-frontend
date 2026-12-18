import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

interface Permission {
  scope: string;
  others?: boolean;
}

export type AccessMatrix = Record<string, Record<string, Permission>>;

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-access-matrix',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="matrix-scroll" tabindex="0" role="region" aria-label="Module access">
      <table>
        <thead><tr><th scope="col">Module</th><th *ngFor="let action of actions" scope="col">{{ action.label }}</th></tr></thead>
        <tbody>
          <tr *ngFor="let row of rows">
            <th scope="row">{{ row.label }}</th>
            <td *ngFor="let action of actions">
              <ng-container *ngIf="row.actions.includes(action.key)">
                <select class="p-inputtext" [attr.aria-label]="row.label + ' — ' + action.label"
                  [disabled]="readonly" [ngModel]="permission(row.key, action.key).scope" [ngModelOptions]="{ standalone: true }"
                  (ngModelChange)="setScope(row.key, action.key, $event)">
                  <option *ngFor="let option of scopes" [value]="option.key">{{ option.label }}</option>
                </select>
                <label class="others" *ngIf="action.key === 'edit' || action.key === 'delete'">
                  <input type="checkbox" [disabled]="readonly || ['inherit', 'none'].includes(permission(row.key, action.key).scope)"
                    [checked]="permission(row.key, action.key).others === true"
                    [attr.aria-label]="row.label + ' — ' + action.label + ' records entered by others'"
                    (change)="update(row.key, action.key, { scope: permission(row.key, action.key).scope, others: $any($event.target).checked })">
                  Data entered by others
                </label>
              </ng-container>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .matrix-scroll { overflow-x: auto; border: 1px solid var(--surface-border); border-radius: .75rem; }
    table { width: 100%; min-width: 48rem; border-collapse: collapse; text-align: start; }
    th, td { padding: .8rem; border-bottom: 1px solid var(--surface-border); vertical-align: top; }
    thead th { background: var(--surface-ground); }
    tbody th { width: 21%; font-weight: 600; }
    tbody td { width: 19.75%; }
    tr:last-child > * { border-bottom: 0; }
    select { width: 100%; }
    .others { display: flex; align-items: flex-start; gap: .4rem; margin-top: .5rem; font-size: .8rem; }
  `]
})
export class AccessMatrixComponent {
  @Input() matrix: AccessMatrix | null = null;
  @Input() readonly = false;
  @Output() matrixChange = new EventEmitter<AccessMatrix>();

  readonly actions = [
    { key: 'entry', label: 'Allow Entry' }, { key: 'edit', label: 'Allow Edit' },
    { key: 'delete', label: 'Allow Delete' }, { key: 'report', label: 'View Report' }
  ];
  readonly scopes = [
    { key: 'inherit', label: 'Role default' }, { key: 'none', label: 'No access' },
    { key: 'sameDay', label: 'Same day' }, { key: 'anyDay', label: 'Any day' }
  ];
  readonly rows = [
    { key: 'patient', label: 'Patient', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'appointment', label: 'Appointment', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'treatmentSettings', label: 'Treatment & Package (Settings)', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'clinicalNotes', label: 'Clinical Notes', actions: ['entry', 'edit', 'delete'] },
    { key: 'treatmentPlan', label: 'Treatment Plan & Done', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'prescription', label: 'Prescription & Instruction', actions: ['entry', 'edit', 'delete'] },
    { key: 'receipt', label: 'Receipt & Payment', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'refund', label: 'Refunds & Credit Notes', actions: ['entry', 'edit', 'delete'] },
    { key: 'source', label: 'Source Type & Source', actions: ['edit'] },
    { key: 'salesOwner', label: 'Sales Owner', actions: ['edit'] },
    { key: 'inventory', label: 'Inventory', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'expense', label: 'Expense & Payment', actions: ['entry', 'edit', 'delete', 'report'] },
    { key: 'attendance', label: 'Staff Attendance & Corrections', actions: ['entry', 'edit', 'report'] },
    { key: 'leaveManagement', label: 'Leave Approvals & Policies', actions: ['entry', 'edit', 'delete', 'report'] }
  ];

  permission(row: string, action: string): Permission {
    return this.matrix?.[row]?.[action] ?? { scope: 'inherit' };
  }

  setScope(row: string, action: string, scope: string): void {
    this.update(row, action, {
      scope,
      ...((action === 'edit' || action === 'delete') && {
        others: ['sameDay', 'anyDay'].includes(scope) && this.permission(row, action).others === true
      })
    });
  }

  update(row: string, action: string, permission: Permission): void {
    if (this.readonly) return;
    this.matrixChange.emit({ ...this.matrix, [row]: { ...this.matrix?.[row], [action]: permission } });
  }
}
