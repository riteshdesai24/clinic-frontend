import { ResetPasswordModule } from './reset-password.module';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResetPasswordComponent } from './reset-password.component';

describe('ResetPasswordComponent', () => {
  let component: ResetPasswordComponent;
  let fixture: ComponentFixture<ResetPasswordComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResetPasswordModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(ResetPasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('explains an incomplete link and disables submission', () => {
    expect(fixture.nativeElement.textContent).toContain('incomplete');
    expect(fixture.nativeElement.querySelector('button[type=submit]').disabled).toBe(true);
  });

  it('rejects mismatched passwords', () => {
    component.token = 'test';
    component.form.setValue({ password: 'Sample123!', confirmPassword: 'Different123!' });
    component.onSubmit();
    expect(component.error).toContain('do not match');
    expect(component.loading).toBe(false);
  });

  it('marks invalid password fields touched on submit so feedback renders', () => {
    component.token = 'test';
    component.onSubmit();
    expect(component.form.get('password')?.touched).toBe(true);
    expect(component.loading).toBe(false);
  });
});
