import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { catchError, map, of } from 'rxjs';
import { AuthService } from '../../service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-landing',
    templateUrl: './landing.component.html',
    styleUrls: ['./landing.component.scss']
})
export class LandingComponent {
    readonly plans$ = inject(AuthService).getPlans().pipe(
        map(response => {
            const plans = Array.isArray(response) ? response : response?.data;
            return Array.isArray(plans) ? plans.filter(plan =>
                [3, 6, 12].includes(plan?.durationMonths) && plan.price > 0 && Array.isArray(plan.features)) : [];
        }),
        catchError(() => of([]))
    );
}
