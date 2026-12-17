import { clinicViewRole } from 'src/app/core/session';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/demo/service/auth.service';
import { MembershipAccessService } from 'src/app/core/membership-access.service';

declare global {
  interface Window { Razorpay?: any; }
}

interface MembershipPlan {
  id: string;
  name: string;
  description: string;
  features: string[];
  price: number;
  durationMonths: number;
  staffAllowed: boolean;
}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-membership',
  templateUrl: './membership.component.html',
  styleUrls: ['./membership.component.scss']
})
export class MembershipComponent implements OnInit {
  private readonly sessionToken = sessionStorage.getItem('token');
  readonly canBuy = clinicViewRole(this.readStoredObject('user')) === 'ADMIN';
  monthlyView = false;
  pending = false;
  get activating(): boolean {
    return !this.status.active && !this.status.expiredTrial && this.router.url?.includes('activation=pending');
  }
  checking = false;
  get status() { return this.membershipAccess.status(); }

  checkAccess(): void {
    if (this.checking || this.busyPlan) return;
    this.checking = true;
    const token = sessionStorage.getItem('token');
    const previousExpiry = this.currentPlanExpiresAt;
    this.auth.getCurrentUser().subscribe({
      next: response => {
        this.checking = false;
        if (!token || token !== sessionStorage.getItem('token')) return;
        const { clinic, membership } = response;
        if (!clinic || !membership) {
          this.showMessage('Could not confirm clinic access. Please sign in again.', 'error');
          return;
        }
        sessionStorage.setItem('clinic', JSON.stringify(clinic));
        sessionStorage.setItem('membership', JSON.stringify(membership));
        window.dispatchEvent(new Event('clinic-membership-updated'));
        this.readCurrentMembership();
        if (this.status.active && (!this.pending || (!this.status.trial &&
            this.currentPlanExpiresAt !== previousExpiry))) {
          void this.router.navigate(['/']);
        } else {
          this.showMessage('No change yet. If you paid, please wait before checking again.', 'error');
        }
      },
      error: () => {
        this.checking = false;
        this.showMessage('Unable to check membership. Try again.', 'error');
      }
    });
  }

  private plans: MembershipPlan[] = [];
  planColumns = [
    { months: 3, label: '3 Months', plan: null as MembershipPlan | null },
    { months: 6, label: '6 Months', plan: null as MembershipPlan | null },
    { months: 12, label: '1 Year', plan: null as MembershipPlan | null }
  ];
  comparisonFeatures: string[] = [];
  loadingPlans = false;
  plansError = '';
  busyPlan = '';
  message = '';
  messageType: 'success' | 'error' = 'success';
  currentPlanName = '';
  currentPlanExpiresAt = '';
  currentPlan: MembershipPlan | null = null;

  constructor(private auth: AuthService, private membershipAccess: MembershipAccessService, private router: Router) {
    this.readCurrentMembership();
  }

  ngOnInit(): void {
    this.loadingPlans = true;
    this.auth.getPlans().subscribe({
      next: response => {
        const records = Array.isArray(response?.data) ? response.data : Array.isArray(response) ? response : [];
        this.plans = records.map((record: any) => ({
          id: String(record?._id || record?.id || record?.name || ''),
          name: String(record?.name || ''),
          description: String(record?.description || ''),
          features: Array.isArray(record?.features)
            ? record.features.map((feature: any) => String(feature)).filter(Boolean)
            : typeof record?.features === 'string'
              ? record.features.split(/[\n,;]+/).map((feature: string) => feature.trim()).filter(Boolean)
              : [],
          price: Number(record?.price),
          durationMonths: Number(record?.durationMonths || 1),
          staffAllowed: record?.staffAllowed === true
        })).filter((plan: MembershipPlan) => !!plan.name && Number.isFinite(plan.price) && plan.price >= 0);
        const features = new Set<string>();
        for (const column of this.planColumns) {
          column.plan = this.plans.find(plan => plan.durationMonths === column.months && plan.price > 0) ?? null;
          for (const feature of column.plan?.features ?? []) features.add(feature);
        }
        this.comparisonFeatures = [...features].filter(feature => feature.toLowerCase() !== 'staff accounts');
        this.readCurrentMembership();
        this.loadingPlans = false;
      },
      error: error => {
        this.plansError = error?.error?.message || 'Could not load memberships. Please try again.';
        this.loadingPlans = false;
      }
    });
  }

  private durationLabel(plan: MembershipPlan): string {
    return plan.durationMonths === 12 ? '1 year' : `${plan.durationMonths} ${plan.durationMonths === 1 ? 'month' : 'months'}`;
  }

  private readCurrentMembership(): void {
    const storedClinic = this.readStoredObject('clinic') || {};
    const storedUser = this.readStoredObject('user') || {};
    const userClinic = storedUser.clinic || {};
    this.currentPlanName = String(storedClinic.plan || storedUser.plan || userClinic.plan || '').trim();
    this.currentPlanExpiresAt = storedClinic.planExpiresAt || storedUser.planExpiresAt || userClinic.planExpiresAt || '';
    const currentName = this.currentPlanName.toLowerCase();
    this.currentPlan = this.plans.find(plan =>
      plan.name.toLowerCase() === currentName || plan.id.toLowerCase() === currentName
    ) || null;
  }

  private readStoredObject(key: string): any {
    try {
      return JSON.parse(sessionStorage.getItem(key) || '{}');
    } catch {
      return {};
    }
  }

  async buy(plan: MembershipPlan): Promise<void> {
    if (this.busyPlan || this.pending || this.checking) return;
    this.message = '';
    this.busyPlan = plan.name;

    try {
      await this.loadRazorpay();
      this.auth.createPaymentOrder(plan.price * 100, plan.name).subscribe({
        next: (response) => this.openCheckout(response, plan),
        error: (error) => {
          this.busyPlan = '';
          this.showMessage(error?.error?.message || 'Could not start checkout. Please try again.', 'error');
        }
      });
    } catch {
      this.busyPlan = '';
      this.showMessage('Secure checkout is unavailable right now. Please try again later.', 'error');
    }
  }

  private openCheckout(response: any, plan: MembershipPlan): void {
    const payload = response?.data?.data || response?.data || response;
    const order = payload?.order || response?.order || payload;
    const key = response?.keyId || response?.key_id || response?.razorpay_key_id || response?.key || response?.razorpayKeyId
      || response?.data?.keyId || response?.data?.key_id || response?.data?.razorpay_key_id || response?.data?.key || response?.data?.razorpayKeyId
      || payload?.keyId || payload?.key_id || payload?.razorpay_key_id || payload?.key || payload?.razorpayKeyId
      || order?.key_id;
    const orderId = order?.id || order?.orderId || payload?.orderId;

    if (response?.success === false || payload?.success === false) {
      this.busyPlan = '';
      this.showMessage(response?.message || payload?.message || 'The payment order could not be created.', 'error');
      return;
    }

    if (!key || !orderId || !window.Razorpay) {
      this.busyPlan = '';
      this.showMessage('The payment order was created, but checkout details are missing. Ensure the API returns the Razorpay key ID and order ID.', 'error');
      return;
    }

    const orderAmount = Number(order?.amount);
    if (!Number.isSafeInteger(orderAmount) || orderAmount <= 0 || orderAmount !== Math.round(plan.price * 100) || order.currency !== 'INR') {
      this.busyPlan = '';
      this.showMessage('The order amount does not match the selected membership. Please contact the clinic.', 'error');
      return;
    }

    let finished = false;
    const checkout = new window.Razorpay({
      key,
      amount: orderAmount,
      currency: order.currency,
      name: 'Techno My clinic',
      description: `${plan.name} membership (${this.durationLabel(plan)})`,
      order_id: orderId,
      handler: (payment: any) => {
        if (finished || this.sessionToken !== sessionStorage.getItem('token')) return;
        finished = true;
        if (payment?.razorpay_order_id !== orderId || !payment?.razorpay_payment_id || !payment?.razorpay_signature) {
          this.busyPlan = '';
          this.showMessage('Razorpay did not return the required payment details. Please contact the clinic before retrying.', 'error');
          return;
        }
        this.auth.verifyPayment({
          razorpay_order_id: orderId,
          razorpay_payment_id: payment.razorpay_payment_id,
          razorpay_signature: payment.razorpay_signature
        }).subscribe({
          next: result => {
            if (this.sessionToken !== sessionStorage.getItem('token')) return;
            this.busyPlan = '';
            if (result?.success === false && ['authorized', 'created'].includes(result?.status)) {
              this.pending = true;
              this.showMessage('Payment pending. Check your status before making another payment.', 'error');
              return;
            }
            const membership = result?.membership;
            const start = Date.parse(membership?.activatedAt);
            const end = Date.parse(membership?.expiresAt);
            if (result?.success !== true || result?.verified === false || membership?.plan !== plan.name ||
                !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end <= Date.now()) {
              this.showMessage('Membership could not be confirmed. Contact the clinic before paying again.', 'error');
              return;
            }
            this.membershipAccess.savePlan(membership.plan, membership.activatedAt, membership.expiresAt);
            this.refreshCurrentUserAndReturnToDashboard(membership.plan, membership.activatedAt, membership.expiresAt);
          },
          error: () => {
            this.pending = true;
            this.busyPlan = '';
            this.showMessage('We could not verify this payment. Please contact the clinic before retrying.', 'error');
          }
        });
      },
      modal: {
        ondismiss: () => {
          if (!finished) this.busyPlan = '';
        }
      },
      theme: { color: '#4055c7' }
    });

    checkout.on('payment.failed', () => {
      this.busyPlan = '';
      this.showMessage('Payment did not go through. You can try again.', 'error');
    });
    checkout.open();
  }

  private refreshCurrentUserAndReturnToDashboard(planName: string, activatedAt: string, expiresAt: string): void {
    this.auth.getCurrentUser().subscribe({
      next: response => {
        if (this.sessionToken !== sessionStorage.getItem('token')) return;
        const data = response?.data?.data || response?.data || response;
        const user = response?.user || data?.user;
        const clinic = response?.clinic || data?.clinic;
        if (user) {
          sessionStorage.setItem('user', JSON.stringify(user));
        }
        if (clinic) {
          sessionStorage.setItem('clinic', JSON.stringify(clinic));
        }
        this.membershipAccess.savePlan(
          clinic?.plan || user?.plan || planName,
          clinic?.planActivatedAt || user?.planActivatedAt || activatedAt,
          clinic?.planExpiresAt || user?.planExpiresAt || expiresAt,
          clinic
        );
        this.showMessage(`${planName} membership activated successfully.`, 'success');
        this.router.navigate(['/']);
      },
      error: () => {
        this.showMessage('Payment is verified, but account details could not be refreshed. Please reload your dashboard.', 'error');
        this.router.navigate(['/']);
      }
    });
  }

  private loadRazorpay(): Promise<void> {
    if (window.Razorpay) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]');
      const script = existing || document.createElement('script');
      if (!existing) {
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.dataset['razorpayCheckout'] = 'true';
        document.head.appendChild(script);
      }
      script.onload = () => window.Razorpay ? resolve() : reject();
      script.onerror = () => { script.remove(); reject(); };
    });
  }

  private showMessage(message: string, type: 'success' | 'error'): void {
    this.message = message;
    this.messageType = type;
  }
}
