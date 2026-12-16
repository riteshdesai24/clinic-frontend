import { clinicViewRole } from 'src/app/core/session';
import { ChangeDetectionStrategy, Component, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CalendarOptions, DatesSetArg, EventClickArg } from '@fullcalendar/core';
import { FullCalendarComponent } from '@fullcalendar/angular';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import { Subject, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-appointment-calendar',
    templateUrl: './appointment-calendar.component.html',
    styleUrls: ['./appointment-calendar.component.scss'],
})
export class AppointmentCalendarComponent {
    @ViewChild('calendar') calendarComponent?: FullCalendarComponent;
    appointments: any[] = [];
    todayAppointments: any[] = [];
    todayAppointmentsLoading = false;
    calendarLoadError: string | null = null;
    activeStatusFilter = 'ALL';
    activeDoctorId = '';
    doctorFilter: { label: string; value: string } | string | null = null;
    activeView: 'timeGridDay' | 'timeGridWeek' | 'dayGridMonth' = 'timeGridDay';
    calendarTitle = '';
    isDoctor = false;
    doctorOptions: { label: string; value: string }[] = [];
    doctorSearchMessage = 'No doctors found.';
    private readonly doctorQueries = new Subject<string>();
    private calendarEvents: any[] = [];
    private calendarRequestId = 0;

    calendarOptions: CalendarOptions = {
        plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
        initialView: 'timeGridDay',
        headerToolbar: false,
        weekends: true,
        selectable: true,
        editable: false,
        dayMaxEvents: true,
        displayEventTime: true,
        eventDisplay: 'block',
        allDaySlot: false,
        slotMinTime: '08:00:00',
        slotMaxTime: '22:00:00',
        eventMinHeight: 64,
        views: {
            timeGridDay: { eventMinHeight: 76 },
        },
        slotDuration: '01:00:00',
        scrollTime: '08:00:00',
        height: 'auto',
        nowIndicator: true,
        events: [],
        dateClick: this.onDateClick.bind(this),
        eventClick: this.onEventClick.bind(this),
        eventDidMount: (arg) => {
            const details = arg.event.extendedProps as Record<string, any>;
            arg.el.title = [
                `Patient: ${details['patient'] || 'Unknown'}`,
                details['doctor'] && `Doctor: ${details['doctor']}`,
                details['date'] && `Date: ${details['date']}`,
                details['time'] && `Time: ${details['time']}`,
                details['treatment'] && `Treatment: ${details['treatment']}`,
                details['status'] && `Status: ${details['status']}`,
                details['notes'] && `Notes: ${details['notes']}`,
            ].filter(Boolean).join('\n');
        },
        datesSet: this.onDatesSet.bind(this),
        eventContent: (arg) => this.renderCalendarEvent(arg),
    };

    constructor(
        private api: AuthService,
        private router: Router,
    ) {
        try {
            const user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
            const role = clinicViewRole(user);
            this.isDoctor = role === 'DOCTOR' || role === 'DR';
        } catch {
            this.isDoctor = false;
        }
        this.doctorQueries.pipe(
            switchMap((query) => {
                this.doctorSearchMessage = 'No doctors found.';
                return this.api.getDoctorAutocomplete(query).pipe(
                    map((response) => this.asRecords(response?.data)),
                    catchError(() => {
                        this.doctorSearchMessage = 'Could not load doctors. Try again.';
                        return of([]);
                    }),
                );
            }),
            takeUntilDestroyed(),
        ).subscribe((options) => this.doctorOptions = options);
    }

    setCalendarView(view: 'timeGridDay' | 'timeGridWeek' | 'dayGridMonth'): void {
        this.activeView = view;
        this.calendarComponent?.getApi().changeView(view);
    }

    moveCalendar(direction: -1 | 1): void {
        const calendar = this.calendarComponent?.getApi();
        if (!calendar) return;
        direction < 0 ? calendar.prev() : calendar.next();
    }

    goToToday(): void { this.calendarComponent?.getApi().today(); }

    searchDoctors(query: string): void {
        this.doctorQueries.next(query.trim());
    }

    setDoctorFilter(doctorId: string): void {
        this.activeDoctorId = doctorId;
        this.applyStatusFilter();
    }

    openNewAppointment(date?: Date): void {
        if (this.isDoctor || (date && this.isBeforeToday(date))) return;

        this.router.navigate(['/pages/appointment'], {
            queryParams: {
                date: date
                    ? this.toLocalDateString(date)
                    : this.toLocalDateString(new Date()),
                returnUrl: this.router.url,
            },
        });
    }

    setStatusFilter(status: string): void {
        this.activeStatusFilter = status;
        this.applyStatusFilter();
    }

    getStatusCount(status: string): number {
        if (status === 'ALL') return this.calendarEvents.length;
        return this.calendarEvents.filter((event) =>
            String(event.extendedProps?.status || '').toUpperCase() === status,
        ).length;
    }

    private applyStatusFilter(): void {
        this.calendarOptions.events = this.calendarEvents.filter((event) => {
            const matchesStatus = this.activeStatusFilter === 'ALL' ||
                String(event.extendedProps?.status || '').toUpperCase() === this.activeStatusFilter;
            const matchesDoctor = !this.activeDoctorId || String(event.extendedProps?.doctorId || '') === this.activeDoctorId;
            return matchesStatus && matchesDoctor;
        });
    }

    private onDatesSet(arg: DatesSetArg): void {
        this.calendarTitle = arg.view.title;
        this.activeView = arg.view.type as 'timeGridDay' | 'timeGridWeek' | 'dayGridMonth';
        const requestId = ++this.calendarRequestId;
        this.todayAppointmentsLoading = true;
        const months = this.getCalendarMonths(arg.start, arg.end);
        const calendarRequests = months.map(({ year, month }) =>
            this.api.getAppointmentCalendar({ year, month }),
        );

        forkJoin({
            calendar: forkJoin(calendarRequests),
            appointments: this.api.getAppointmentList({ page: 1, limit: 1000 }).pipe(catchError(() => of(null))),
            patients: this.api.getPatientList(1, 1000).pipe(catchError(() => of(null))),
        }).subscribe({
            next: ({ calendar, appointments, patients }: any) => {
                if (requestId !== this.calendarRequestId) return;

                const appointmentRecords = this.asRecords(appointments?.data);
                const patientRecords = this.asRecords(patients?.data);
                const appointmentById = new Map(
                    appointmentRecords.map((record: any) => [this.idOf(record), record]),
                );
                const patientById = new Map(
                    patientRecords.map((record: any) => [this.idOf(record), record]),
                );
                const today = this.toLocalDateString(new Date());
                this.todayAppointments = appointmentRecords
                    .filter((appointment: any) => this.dateKey(appointment.date || appointment.appointmentDate) === today)
                    .map((appointment: any) => {
                        const patientId = this.idOf(appointment.patientId || appointment.patient);
                        const patient = patientById.get(patientId) || {};
                        return {
                            ...appointment,
                            patient: typeof appointment.patient === 'object' && appointment.patient
                                ? appointment.patient
                                : patient,
                            patientId: appointment.patientId || patientId,
                        };
                    })
                    .sort((left: any, right: any) =>
                        this.timeSortValue(left.time || left.appointmentTime) -
                        this.timeSortValue(right.time || right.appointmentTime),
                    );
                this.todayAppointmentsLoading = false;
                const records = calendar.flatMap((response: any) =>
                    this.asRecords(response?.data),
                );
                this.appointments = records;
                this.calendarLoadError = null;
                this.calendarEvents = records.map(
                    (appointment: any) => {
                        const relatedAppointment = appointmentById.get(this.idOf(appointment)) || {};
                        const patientId = this.idOf(appointment.patientId || appointment.patient) ||
                            this.idOf(relatedAppointment.patientId || relatedAppointment.patient);
                        const patient = patientById.get(patientId) || {};
                        const appointmentWithPatient = {
                            ...relatedAppointment,
                            ...appointment,
                            patientName:
                                appointment.patientName || appointment.patient_name ||
                                relatedAppointment.patientName || relatedAppointment.patient_name,
                            patient,
                            patientId: appointment.patientId || relatedAppointment.patientId,
                            doctor:
                                (typeof appointment.doctor === 'object' && appointment.doctor) ||
                                relatedAppointment.doctor || appointment.doctor,
                            doctorId:
                                (typeof appointment.doctorId === 'object' && appointment.doctorId) ||
                                relatedAppointment.doctorId || appointment.doctorId,
                        };
                        const date =
                            appointment.date || appointment.appointmentDate;
                        const time =
                            appointment.time ||
                            appointment.appointmentTime ||
                            '09:00';
                        const patientName = this.getPatientName(appointmentWithPatient);
                        const doctorName = this.getDoctorName(appointmentWithPatient);
                        const statusColor = this.getStatusColor(
                            appointment.status,
                        );

                        return {
                            id: appointment._id,
                            title: `${this.formatTime12(time)} • Patient: ${patientName} • Dr: ${doctorName}`,
                            start: this.normalizeDate(date, this.to24HourTime(time)),
                            end: this.appointmentEnd(date, time, appointment.durationMinutes || appointment.duration || relatedAppointment.durationMinutes || 30),
                            backgroundColor: statusColor,
                            borderColor: statusColor,
                            textColor: '#0f172a',
                            extendedProps: {
                                status: appointment.status,
                                doctor: doctorName,
                                doctorId: this.idOf(appointment.doctorId || appointment.doctor || relatedAppointment.doctorId || relatedAppointment.doctor),
                                patient: patientName,
                                appointmentType: appointment.type || appointment.appointmentType || relatedAppointment.type || relatedAppointment.appointmentType || 'Appointment',
                                time: this.formatTime12(time),
                                treatment:
                                    appointment.treatmentName ||
                                    appointment.treatmentType ||
                                    appointment.procedureName ||
                                    '',
                                date: this.formatDate(date),
                                notes: appointment.notes || appointment.reason || '',
                                appointmentId: appointment._id,
                            },
                        };
                    },
                );
                this.applyStatusFilter();
            },
            error: () => {
                if (requestId !== this.calendarRequestId) return;
                this.appointments = [];
                this.todayAppointments = [];
                this.todayAppointmentsLoading = false;
                this.calendarEvents = [];
                this.calendarOptions.events = [];
                this.calendarLoadError =
                    'Could not load appointments. Please try again.';
            },
        });
    }

    private getCalendarMonths(
        start: Date,
        end: Date,
    ): Array<{ year: number; month: number }> {
        // Legacy bookings store local midnight as a UTC timestamp, which can
        // place the first or last visible day in a different API month.
        const firstVisibleDate = new Date(Math.min(start.getTime(), Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())));
        const firstMonth = new Date(firstVisibleDate.getUTCFullYear(), firstVisibleDate.getUTCMonth(), 1);
        const lastDay = new Date(end.getTime() - 1);
        const lastVisibleDate = new Date(Math.max(lastDay.getTime(), Date.UTC(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate())));
        const lastMonth = new Date(
            lastVisibleDate.getUTCFullYear(),
            lastVisibleDate.getUTCMonth(),
            1,
        );
        const months: Array<{ year: number; month: number }> = [];

        for (
            const monthStart = firstMonth;
            monthStart <= lastMonth;
            monthStart.setMonth(monthStart.getMonth() + 1)
        ) {
            months.push({
                year: monthStart.getFullYear(),
                month: monthStart.getMonth() + 1,
            });
        }

        return months;
    }

    private asRecords(data: any): any[] {
        if (Array.isArray(data)) return data;
        if (!data || typeof data !== 'object') return [];
        if (Array.isArray(data.appointments)) return data.appointments;
        if (Array.isArray(data.patients)) return data.patients;
        return Object.values(data).flatMap((value: any) =>
            Array.isArray(value) ? value : [],
        );
    }

    private idOf(value: any): string {
        if (value && typeof value === 'object') {
            value = value._id || value.id || value.value;
        }
        return value == null ? '' : String(value);
    }

    private formatDate(value: any): string {
        const day = this.dateKey(value);
        return day ? new Date(day + 'T00:00:00').toLocaleDateString() : '';
    }

    private dateKey(value: any): string {
        if (!value) return '';
        if (typeof value === 'string') {
            const calendarDate = value.trim().match(/^(\d{4}-\d{2}-\d{2})(?:T00:00:00(?:\.0+)?Z)?$/)?.[1];
            if (calendarDate) return calendarDate;
        }
        const date = value instanceof Date ? value : new Date(value);
        return Number.isNaN(date.getTime()) ? '' : this.toLocalDateString(date);
    }

    private timeSortValue(value: any): number {
        const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
        if (!match) return Number.MAX_SAFE_INTEGER;
        const hour = Number(this.to24HourTime(value).slice(0, 2));
        return hour * 60 + Number(match[2]);
    }

    private onDateClick(arg: any): void {
        this.openNewAppointment(arg.date as Date);
    }

    private onEventClick(arg: EventClickArg): void {
        const appointmentId = (arg.event.extendedProps as any)?.[
            'appointmentId'
        ];
        if (appointmentId) {
            this.router.navigate(['/pages/appointment'], {
                queryParams: {
                    id: appointmentId,
                    view: true,
                    returnUrl: this.router.url,
                },
            });
        }
    }

    private isBeforeToday(date: Date): boolean {
        const selected = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return selected < today;
    }

    private normalizeDate(
        dateValue: string | Date | null,
        timeValue?: string,
    ): string {
        const datePart = this.dateKey(dateValue) || this.toLocalDateString(new Date());
        const time = /^\d{2}:\d{2}$/.test(timeValue || '')
            ? timeValue
            : '09:00';
        return `${datePart}T${time}:00`;
    }

    private appointmentEnd(dateValue: any, timeValue: any, duration: number): string {
        const start = new Date(this.normalizeDate(dateValue, this.to24HourTime(timeValue)));
        start.setMinutes(start.getMinutes() + Math.max(15, Number(duration) || 30));
        const year = start.getFullYear();
        const month = String(start.getMonth() + 1).padStart(2, '0');
        const day = String(start.getDate()).padStart(2, '0');
        const hours = String(start.getHours()).padStart(2, '0');
        const minutes = String(start.getMinutes()).padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}:00`;
    }

    private to24HourTime(value: any): string {
        const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
        if (!match) return '09:00';
        let hour = Number(match[1]);
        if (match[3]?.toUpperCase() === 'PM' && hour < 12) hour += 12;
        if (match[3]?.toUpperCase() === 'AM' && hour === 12) hour = 0;
        return `${String(hour).padStart(2, '0')}:${match[2]}`;
    }

    private renderCalendarEvent(arg: any): { domNodes: HTMLElement[] } {
        const details = arg.event.extendedProps as Record<string, any>;
        const event = document.createElement('div');
        event.className = `clinic-calendar-event clinic-calendar-event-${String(details['status'] || 'pending').toLowerCase()}`;
        const heading = document.createElement('div');
        heading.className = 'clinic-calendar-event-heading';
        const patient = document.createElement('strong');
        patient.textContent = String(details['patient'] || 'Patient');
        heading.appendChild(patient);
        const status = document.createElement('span');
        status.className = 'clinic-calendar-event-status';
        status.textContent = String(details['status'] || 'Scheduled').replaceAll('_', ' ');
        heading.appendChild(status);
        const time = document.createElement('small');
        time.textContent = String(details['time'] || arg.timeText || '');
        const doctor = document.createElement('small');
        doctor.textContent = String(details['doctor'] || '');
        const type = document.createElement('small');
        type.textContent = String(details['appointmentType'] || 'Appointment');
        event.append(heading, time, doctor, type);
        return { domNodes: [event] };
    }

    getPatientName(appointment: any): string {
        const possibleNames = [
            appointment.patientName,
            appointment.patient_name,
            appointment.patientname,
            appointment.patientFullName,
            appointment.patient_full_name,
            appointment.patient,
            appointment.patientId,
            appointment.patientDetails,
            appointment.patient_details,
        ];

        for (const value of possibleNames) {
            const name = this.nameFromValue(value);
            if (name) return name;
        }
        return 'Patient';
    }

    private getDoctorName(appointment: any): string {
        const doctor = appointment.doctorId || appointment.doctor;
        if (typeof doctor === 'string' && doctor.trim()) {
            return appointment.doctorName || appointment.doctor_name || 'Doctor';
        }
        if (doctor && typeof doctor === 'object') {
            const name =
                doctor.staffname ||
                doctor.name ||
                doctor.fullName ||
                [doctor.firstName || doctor.first_name, doctor.lastName || doctor.last_name]
                    .filter(Boolean)
                    .join(' ');
            if (name) return String(name).trim();
        }
        return appointment.doctorName || appointment.doctor_name || 'Doctor';
    }

    private nameFromValue(value: any): string {
        if (typeof value === 'string') {
            const trimmed = value.trim();
            return /^[a-f\d]{24}$/i.test(trimmed) ? '' : trimmed;
        }
        if (!value || typeof value !== 'object') return '';

        const directName = [
            value.name,
            value.patientName,
            value.patient_name,
            value.patientname,
            value.fullName,
            value.full_name,
            value.displayName,
            value.display_name,
            [
                value.firstName || value.first_name,
                value.middleName || value.middle_name,
                value.lastName || value.last_name,
            ].filter(Boolean).join(' '),
        ].find((candidate) => typeof candidate === 'string' && candidate.trim());

        if (directName) return directName.trim();

        // Some appointment responses wrap the populated patient record.
        for (const nested of [value.patient, value.patientId, value.details]) {
            const nestedName = this.nameFromValue(nested);
            if (nestedName) return nestedName;
        }
        return '';
    }

    private formatTime12(value: any): string {
        if (!value) return '—';
        const match = String(value)
            .trim()
            .match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
        if (!match) return String(value);
        let hour = Number(match[1]);
        const minute = Number(match[2]);
        const meridiem = String(match[3] || '').toUpperCase();
        if (meridiem) {
            if (hour < 1 || hour > 12 || minute > 59) return String(value);
        } else if (hour > 23 || minute > 59) {
            return String(value);
        }
        const suffix = meridiem || (hour >= 12 ? 'PM' : 'AM');
        const displayHour = hour % 12 || 12;
        return `${String(displayHour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${suffix}`;
    }

    private getStatusColor(status: string): string {
        switch (String(status || '').toUpperCase()) {
            case 'CONFIRMED':
            case 'SCHEDULED':
                return '#dff2fe';
            case 'IN_PROGRESS':
                return '#ede9fe';
            case 'COMPLETED':
                return '#d5f5e5';
            case 'CANCELLED':
                return '#ffe0e5';
            case 'PENDING':
            default:
                return '#fef0c7';
        }
    }

    private toLocalDateString(date: Date): string {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
}
