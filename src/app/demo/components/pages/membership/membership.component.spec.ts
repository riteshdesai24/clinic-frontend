import './membership.module';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { MembershipAccessService } from 'src/app/core/membership-access.service';
import { AuthService } from 'src/app/demo/service/auth.service';
import { MembershipComponent } from './membership.component';

describe('Membership checkout', () => {
  const plan = { id: 'test', name: 'Quarterly', price: 100, durationMonths: 3,
    features: [], staffAllowed: true, description: '' };
  const payment = { razorpay_order_id: 'order', razorpay_payment_id: 'payment', razorpay_signature: 'signature' };
  const membership = { plan: plan.name, activatedAt: '2099-01-01', expiresAt: '2099-04-01' };
  const mockApi = () => ({ createPaymentOrder: vi.fn(), verifyPayment: vi.fn(), getCurrentUser: vi.fn() });
  const mockAccess = () => ({ hasActivePlan: vi.fn(), savePlan: vi.fn() });
  let api: ReturnType<typeof mockApi>;
  let access: ReturnType<typeof mockAccess>;
  let component: MembershipComponent;
  let callback: (value: typeof payment) => void;
  const original = window.Razorpay;

  beforeEach(() => {
    api = mockApi();
    access = mockAccess();
    api.createPaymentOrder.mockReturnValue(of({ keyId: 'test', order: { id: 'order', amount: 10000, currency: 'INR' } }));
    api.getCurrentUser.mockReturnValue(of({}));
    component = new MembershipComponent(api as unknown as AuthService, access as unknown as MembershipAccessService, { navigate: vi.fn() } as unknown as Router);
    window.Razorpay = class {
      constructor(options: { handler: typeof callback }) { callback = options.handler; }
      on() {}
      open() {}
    };
  });
  afterEach(() => { window.Razorpay = original; });

  it('accepts only one checkout and verification per callback sequence', async () => {
    api.verifyPayment.mockReturnValue(of({ success: true, membership }));
    await Promise.all([component.buy(plan), component.buy(plan)]);
    callback(payment);
    callback(payment);
    expect(api.createPaymentOrder).toHaveBeenCalledTimes(1);
    expect(api.verifyPayment).toHaveBeenCalledOnce();
    expect(api.verifyPayment).toHaveBeenCalledWith(payment);
    expect(access.savePlan).toHaveBeenCalledWith(plan.name, membership.activatedAt, membership.expiresAt);
  });
  it('blocks duplicate purchases while capture is pending', async () => {
    api.verifyPayment.mockReturnValue(of({ success: false, status: 'authorized' }));
    await component.buy(plan);
    callback(payment);
    await component.buy(plan);
    expect(component.pending).toBe(true);
    expect(api.createPaymentOrder).toHaveBeenCalledOnce();
    expect(access.savePlan).not.toHaveBeenCalled();
  });

  it('rejects a callback for a different order', async () => {
    await component.buy(plan);
    callback({ ...payment, razorpay_order_id: 'different' });
    expect(api.verifyPayment).not.toHaveBeenCalled();
    expect(component.busyPlan).toBe('');
  });
  for (const result of [{}, { success: true }, { success: false, membership },
      { success: true, membership: { ...membership, expiresAt: 'invalid' } }]) {
    it('rejects incomplete verification ' + JSON.stringify(result), async () => {
      api.verifyPayment.mockReturnValue(of(result));
      await component.buy(plan);
      callback(payment);
      expect(access.savePlan).not.toHaveBeenCalled();
      expect(component.messageType).toBe('error');
    });
  }
});
