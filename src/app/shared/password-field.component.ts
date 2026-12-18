import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

@Component({
  selector: 'app-password-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-content select="input" />
    <button type="button" class="password-toggle" [attr.aria-controls]="inputId()"
      [attr.aria-label]="visible() ? 'Hide password' : 'Show password'"
      (click)="visible.set(!visible())">
      <i class="pi" [class.pi-eye]="!visible()" [class.pi-eye-slash]="visible()" aria-hidden="true"></i>
    </button>
  `,
  styles: `
    :host { display: block; position: relative; width: 100%; min-width: 0; }
    .password-toggle {
      position: absolute;
      inset-block: 1px;
      inset-inline-end: 1px;
      width: 42px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: var(--pastel-radius-sm);
      background: transparent;
      color: var(--pastel-ink-muted);
      padding: 0;
      cursor: pointer;
    }
    .password-toggle i { font-size: 1.15rem; }
    .password-toggle:hover { color: var(--pastel-primary-800); background: var(--pastel-primary-50); }
    .password-toggle:focus-visible { outline-offset: -3px; }
    :host:has(input:disabled) button { display: none; }
  `
})
export class PasswordFieldComponent {
  readonly inputId = input.required<string>();
  readonly visible = signal(false);
  get type(): string { return this.visible() ? 'text' : 'password'; }
}
