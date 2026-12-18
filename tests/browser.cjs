// Run against the compiled SPA. All API calls are intercepted, including writes.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const origin = 'http://clinic.test';
const dist = 'dist/clinic-frontend';
const pages = fs.readFileSync('src/app/demo/components/pages/pages-routing.module.ts', 'utf8');
const clinic = ['/', '/patient', '/patient-list',
    ...Array.from(pages.matchAll(/path: '([\w-]+)'/g), match => '/pages/' + match[1]),
];
const publicPages = ['/landing', '/auth/login', '/auth/register', '/auth/error', '/auth/access', '/reset-password', '/notfound'];
const account = { token: 'test-only', user: { role: 'Owner', name: 'Dr. Owner', email: 'owner@clinic.test', _id: 'owner-1' },
    clinic: { _id: 'clinic-1', clinicName: 'Smile Care Clinic', plan: 'PRO', planExpiresAt: '2099-01-01' } };
const failures = [];
let checks = 0;

async function intercept(route) {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin && (req.isNavigationRequest() || !url.pathname.startsWith('/api/'))) {
        const file = dist + (req.isNavigationRequest() ? '/index.html' : url.pathname);
        if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
        return route.fulfill({ status: 404 });
    }
    if (!url.pathname.startsWith('/api/')) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
        'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 });
    let json = { data: [], count: 0, totalPages: 1 };
    if (req.frame().url().includes('malformed=1')) json = [];
    if (url.pathname === '/api/auth/login') json = account;
    if (url.pathname === '/api/auth/forgot-password') json = { message: 'Test email queued' };
    if (url.pathname.startsWith('/api/auth/reset-password/')) json = { message: 'Password updated' };
    if (url.pathname === '/api/patients') {
        if (req.headers().authorization !== 'Bearer test-only') failures.push('Patient API missing clinic token');
        if (req.frame().url().includes('malformed=1')) return route.fulfill({ headers, json: {} });
        if (req.method() === 'POST') return route.fulfill({ headers, status: 201, json: { data: { _id: 'new-record' } } });
        json = { data: [{ _id: 'fixture', firstName: 'Example', lastName: 'Patient' }], count: 1, totalPages: 1 };
    }
    return route.fulfill({ headers, json });
}

function createStatefulApi() {
    const todayIso = new Date().toISOString().slice(0, 10);
    const localDate = (() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    let seq = 100;
    const nextId = prefix => `${prefix}-${++seq}`;

    const db = {
        plans: [
            { _id: 'plan-q', name: 'Quarterly', description: '3-month plan', price: 6999, durationMonths: 3, staffAllowed: false, features: ['Patient records', 'Appointments'] },
            { _id: 'plan-h', name: 'Half-Yearly', description: '6-month plan', price: 9999, durationMonths: 6, staffAllowed: true, features: ['Patient records', 'Appointments', 'Billing'] },
            { _id: 'plan-y', name: 'Yearly', description: '12-month plan', price: 14999, durationMonths: 12, staffAllowed: true, features: ['Patient records', 'Appointments', 'Billing'] }
        ],
        patients: [
            { _id: 'pat-1', firstName: 'Asha', lastName: 'Rao', gender: 'MA', phone: '9876543210', email: 'asha@example.org', status: 'Active', dob: '1992-05-10', age: 34, medicalConditions: ['Hypertension'], dentalConditions: ['Caries'], doctorName: 'Dr. Arjun Verma' }
        ],
        doctors: [
            { _id: 'doc-1', staffname: 'Dr. Arjun Verma', firstName: 'Arjun', lastName: 'Verma', email: 'arjun@clinic.test', phone: '9811122233', specialization: 'Orthodontics', registrationNumber: 'REG-101', role: 'Doctor' }
        ],
        staff: [
            { _id: 'st-1', staffname: 'Neha Kulkarni', firstName: 'Neha', lastName: 'Kulkarni', email: 'neha@clinic.test', phone: '9822233344', role: 'Staff', department: 'Front Desk', employeeId: 'EMP-10', employmentType: 'FT', employmentStatus: 'AC', accountStatus: 'AC', username: 'neha.k' }
        ],
        categories: [
            { _id: 'cat-1', name: 'General Dentistry', codeType: 'SA', code: '9993', color: '#0d78ad', setAppointmentDuration: true, durationMinutes: 30 }
        ],
        treatments: [
            { _id: 'trm-1', name: 'Dental Checkup', treatmentCategoryId: { _id: 'cat-1', name: 'General Dentistry' }, codeType: 'SA', code: '9993', price: 500, taxRate: 10, duration: 30, status: 'AC', usualSittings: 1 }
        ],
        appointments: [
            { _id: 'appt-1', patientId: { _id: 'pat-1', firstName: 'Asha', lastName: 'Rao', phone: '9876543210' }, doctorId: { _id: 'doc-1', staffname: 'Dr. Arjun Verma' }, date: localDate, time: '10:30', status: 'CONFIRMED', type: 'CO', duration: 30, durationMinutes: 30, reason: 'Checkup' }
        ],
        treatmentRecords: [],
        invoices: [
            { _id: 'inv-1', invoiceNumber: 'INV-1001', patientId: { _id: 'pat-1', firstName: 'Asha', lastName: 'Rao', phone: '9876543210' }, doctorId: { _id: 'doc-1', staffname: 'Dr. Arjun Verma' }, appointmentId: 'appt-1', issuedAt: new Date().toISOString(), totalAmount: 1000, subtotal: 1000, amountPaid: 0, status: 'UNPAID', items: [{ description: 'Dental Checkup', quantity: 1, unitPrice: 1000, total: 1000 }] }
        ],
        insurances: [
            { _id: 'ins-1', insuranceCompany: 'Star Health', companyName: 'Star Corp', policyNumber: 'POL-500', coverageType: 'HE', status: 'AC', startDate: '2026-01-01', endDate: '2026-12-31' }
        ],
        attendanceToday: null,
        attendanceRecords: [
            { _id: 'att-1', staffId: { _id: 'st-1', staffname: 'Neha Kulkarni', department: 'Front Desk' }, date: todayIso, status: 'PRESENT', clockIn: new Date().toISOString(), durationMinutes: 480 }
        ],
        attendanceAuditLogs: [],
        leaveBalances: {
            CASUAL: { leaveType: 'CASUAL', allocated: 12, carryForward: 0, used: 2, pending: 0, available: 10 },
            SICK: { leaveType: 'SICK', allocated: 10, carryForward: 0, used: 1, pending: 0, available: 9 },
            PAID: { leaveType: 'PAID', allocated: 15, carryForward: 0, used: 0, pending: 0, available: 15 },
            UNPAID: { leaveType: 'UNPAID', allocated: 30, carryForward: 0, used: 0, pending: 0, available: 30 },
            OTHERS: { leaveType: 'OTHERS', allocated: 5, carryForward: 0, used: 0, pending: 0, available: 5 }
        },
        leaves: [
            { _id: 'lr-owner', staffId: 'owner-1', employeeName: 'Dr. Owner', employeeRole: 'Owner', department: 'Executive', leaveType: 'CASUAL', durationMode: 'FULL', startDate: '2026-12-26', endDate: '2026-12-26', days: 1, reason: 'Owner personal day', status: 'PENDING' },
            { _id: 'lr-staff-pending', staffId: 'st-1', employeeName: 'Neha Kulkarni', employeeRole: 'Staff', department: 'Front Desk', leaveType: 'SICK', durationMode: 'FULL', startDate: '2026-12-24', endDate: '2026-12-24', days: 1, reason: 'Dental checkup and rest', status: 'PENDING' }
        ],
        attendancePolicy: null,
        notifications: [
            { _id: 'notif-1', title: 'Leave request pending', message: 'Neha Kulkarni submitted Sick Leave for Dec 24.', category: 'LEAVE', read: false, createdAt: new Date().toISOString(), route: '/pages/leaves' }
        ],
        locations: {
            clinics: [{ _id: 'cl-1', clinicName: 'Smile Care Clinic', email: 'owner@clinic.test', phone: '9876543210', plan: 'Yearly', isActive: true }],
            countries: [{ _id: 'co-1', name: 'India', code: 'IN', isActive: true }],
            states: [{ _id: 'st-m1', name: 'Maharashtra', country: { _id: 'co-1', name: 'India' }, isActive: true }],
            cities: [{ _id: 'ci-1', name: 'Pune', state: { _id: 'st-m1', name: 'Maharashtra' }, isActive: true }],
            memberships: [
                { _id: 'plan-q', name: 'Quarterly', description: '3-month plan', price: 6999, durationMonths: 3, staffAllowed: false, features: ['Patient records'] },
                { _id: 'plan-y', name: 'Yearly', description: '12-month plan', price: 14999, durationMonths: 12, staffAllowed: true, features: ['All features'] }
            ],
            treatmentmasters: [{ _id: 'tm-1', name: 'Scaling', description: 'Cleaning', duration: 30, price: 800, status: 'ACTIVE' }],
            labmasters: [{ _id: 'lb-1', name: 'Apex Labs', code: 'APEX', email: 'lab@apex.test', phone: '9800011122', isActive: true }]
        },
        clinicProfile: { _id: 'owner-1', founderId: 'owner-1', clinicName: 'Smile Care Clinic', firstName: 'Dr.', lastName: 'Owner', email: 'owner@clinic.test', phone: '9876543210', role: 'Owner and Doctor', profileRole: 'Owner and Doctor', pincode: '411001', address: 'FC Road' },
        staffProfile: { _id: 'st-1', staffname: 'Neha Kulkarni', firstName: 'Neha', lastName: 'Kulkarni', email: 'neha@clinic.test', phone: '9822233344', role: 'Staff', department: 'Front Desk' }
    };

    return async function handleRoute(route) {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin === origin && (req.isNavigationRequest() || !url.pathname.startsWith('/api/'))) {
            const file = dist + (req.isNavigationRequest() ? '/index.html' : url.pathname);
            if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
            return route.fulfill({ status: 404 });
        }
        if (!url.pathname.startsWith('/api/')) return route.abort();
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
            'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
        if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 });

        const path = url.pathname;
        const method = req.method();
        const body = (() => {
            try { return req.postDataJSON() || {}; } catch {
                const raw = req.postData() || '';
                const form = {};
                for (const match of raw.matchAll(/name="([^"]+)"\r?\n\r?\n([^\r\n-][^\r]*)/g)) {
                    form[match[1]] = match[2];
                }
                return form;
            }
        })();

        // Auth & Registration
        if (path === '/api/founder/register' && method === 'POST') {
            return route.fulfill({ headers, status: 201, json: {
                token: 'new-clinic-token',
                user: { _id: 'owner-new', firstName: body.firstName, lastName: body.lastName, role: 'Owner', profileRole: 'Owner', clinicName: body.clinicName },
                clinic: { _id: 'clinic-new', clinicName: body.clinicName, plan: 'PLATINUM', planExpiresAt: new Date(Date.now() + 28 * 86400000).toISOString() },
                membership: { isTrial: true, trialUsed: true, status: 'ACTIVE' }
            } });
        }
        if (path === '/api/auth/login' && method === 'POST') return route.fulfill({ headers, json: account });
        if (path === '/api/auth/change-password') return route.fulfill({ headers, json: { message: 'Password updated' } });
        if (path === '/api/users/me') {
            return route.fulfill({ headers, json: { user: { ...account.user, plan: 'Yearly', planExpiresAt: '2099-01-01' }, clinic: { ...account.clinic, plan: 'Yearly', planExpiresAt: '2099-01-01' } } });
        }

        // Plans & Payments
        if (path === '/api/plans') return route.fulfill({ headers, json: { data: db.plans } });
        if (path === '/api/payments/create-order' && method === 'POST') {
            return route.fulfill({ headers, json: { keyId: 'rzp_test_key', order: { id: 'order_123', amount: body.amount, currency: 'INR' } } });
        }
        if (path === '/api/payments/verify' && method === 'POST') {
            return route.fulfill({ headers, json: { success: true, verified: true, membership: { plan: 'Yearly', activatedAt: '2026-12-16T00:00:00Z', expiresAt: '2099-01-01T00:00:00Z' } } });
        }

        // Profiles
        if (path === '/api/founder/profile' || path.startsWith('/api/founder/owner-')) {
            if (method === 'PUT') Object.assign(db.clinicProfile, body || {});
            return route.fulfill({ headers, json: { data: db.clinicProfile } });
        }
        if (path === '/api/profile') {
            if (method === 'PUT') Object.assign(db.staffProfile, body || {});
            return route.fulfill({ headers, json: { data: db.staffProfile } });
        }

        // Patients
        if (path === '/api/patients/autocomplete') {
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const list = db.patients.filter(p => `${p.firstName} ${p.lastName} ${p.phone}`.toLowerCase().includes(q));
            return route.fulfill({ headers, json: { data: list } });
        }
        if (path === '/api/patients') {
            if (method === 'POST') {
                const created = { _id: nextId('pat'), status: 'Active', ...body };
                db.patients.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const filtered = db.patients.filter(p => !q || `${p.firstName} ${p.lastName} ${p.phone}`.toLowerCase().includes(q));
            return route.fulfill({ headers, json: { data: filtered, count: filtered.length, totalPages: 1, conditions: ['Hypertension', 'Diabetes'] } });
        }
        if (path.startsWith('/api/patients/')) {
            const parts = path.split('/');
            const id = parts[3];
            if (parts[4] === 'attachments') return route.fulfill({ headers, json: { data: [] } });
            const idx = db.patients.findIndex(p => p._id === id);
            if (method === 'PUT' && idx >= 0) { db.patients[idx] = { ...db.patients[idx], ...body }; return route.fulfill({ headers, json: { data: db.patients[idx] } }); }
            if (method === 'DELETE' && idx >= 0) { db.patients.splice(idx, 1); return route.fulfill({ headers, json: { message: 'Patient deleted' } }); }
            return route.fulfill({ headers, json: { data: db.patients[idx] || db.patients[0] } });
        }

        // Doctors
        if (path === '/api/doctors/autocomplete') {
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const items = db.doctors.filter(d => d.staffname.toLowerCase().includes(q)).map(d => ({ label: d.staffname, value: d._id }));
            return route.fulfill({ headers, json: { data: items } });
        }
        if (path === '/api/doctors') {
            if (method === 'POST') {
                const created = { _id: nextId('doc'), ...body };
                db.doctors.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const list = db.doctors.filter(d => !q || `${d.staffname} ${d.email} ${d.phone}`.toLowerCase().includes(q));
            return route.fulfill({ headers, json: { data: list, count: list.length, totalPages: 1 } });
        }
        if (path.startsWith('/api/doctors/')) {
            const parts = path.split('/');
            const id = parts[3];
            if (parts[4] === 'attachments') return route.fulfill({ headers, json: { data: [] } });
            const idx = db.doctors.findIndex(d => d._id === id);
            if (method === 'PUT' && idx >= 0) { db.doctors[idx] = { ...db.doctors[idx], ...body }; return route.fulfill({ headers, json: { data: db.doctors[idx] } }); }
            if (method === 'DELETE' && idx >= 0) { db.doctors.splice(idx, 1); return route.fulfill({ headers, json: { message: 'Doctor deleted' } }); }
            return route.fulfill({ headers, json: { data: db.doctors[idx] || db.doctors[0] } });
        }

        // Staff
        if (path === '/api/staff') {
            if (method === 'POST') {
                const created = { _id: nextId('st'), role: 'Staff', ...body };
                db.staff.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const list = db.staff.filter(s => !q || `${s.staffname} ${s.email} ${s.phone}`.toLowerCase().includes(q));
            return route.fulfill({ headers, json: { data: list, count: list.length, totalPages: 1 } });
        }
        if (path.startsWith('/api/staff/')) {
            const parts = path.split('/');
            const id = parts[3];
            if (parts[4] === 'attachments') return route.fulfill({ headers, json: { data: [] } });
            const idx = db.staff.findIndex(s => s._id === id);
            if (method === 'PUT' && idx >= 0) { db.staff[idx] = { ...db.staff[idx], ...body }; return route.fulfill({ headers, json: { data: db.staff[idx] } }); }
            if (method === 'DELETE' && idx >= 0) { db.staff.splice(idx, 1); return route.fulfill({ headers, json: { message: 'Staff deleted' } }); }
            return route.fulfill({ headers, json: { data: db.staff[idx] || db.staff[0] } });
        }

        // Categories & Treatment Masters
        if (path === '/api/treatmentmaster/categories') {
            if (method === 'POST') {
                const created = { _id: nextId('cat'), ...body };
                db.categories.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            return route.fulfill({ headers, json: { data: db.categories, count: db.categories.length, totalPages: 1 } });
        }
        if (path.startsWith('/api/treatmentmaster/categories/')) {
            const id = path.split('/')[4];
            const idx = db.categories.findIndex(c => c._id === id);
            if (method === 'PUT' && idx >= 0) { db.categories[idx] = { ...db.categories[idx], ...body }; return route.fulfill({ headers, json: { data: db.categories[idx] } }); }
            return route.fulfill({ headers, json: { data: db.categories[0] } });
        }
        if (path === '/api/treatmentmaster') {
            if (method === 'POST') {
                const cat = db.categories.find(c => c._id === body.treatmentCategoryId) || db.categories[0];
                const created = { _id: nextId('trm'), ...body, treatmentCategoryId: cat };
                db.treatments.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            const catFilter = url.searchParams.get('treatmentCategoryId');
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const list = db.treatments.filter(t => (!catFilter || (t.treatmentCategoryId?._id || t.treatmentCategoryId) === catFilter) && (!q || t.name.toLowerCase().includes(q)));
            return route.fulfill({ headers, json: { data: list, count: list.length, totalPages: 1, page: 1 } });
        }
        if (path.startsWith('/api/treatmentmaster/')) {
            const id = path.split('/')[3];
            const idx = db.treatments.findIndex(t => t._id === id);
            if (method === 'PUT' && idx >= 0) { db.treatments[idx] = { ...db.treatments[idx], ...body }; return route.fulfill({ headers, json: { data: db.treatments[idx] } }); }
            if (method === 'DELETE' && idx >= 0) { db.treatments.splice(idx, 1); return route.fulfill({ headers, json: { message: 'Deleted' } }); }
            return route.fulfill({ headers, json: { data: db.treatments[idx] || db.treatments[0] } });
        }

        // Appointments & Calendar & Dashboard
        if (path === '/api/dashboard/appointments') {
            const byStatus = {
                PENDING: db.appointments.filter(a => a.status === 'PENDING').length,
                CONFIRMED: db.appointments.filter(a => a.status === 'CONFIRMED').length,
                COMPLETED: db.appointments.filter(a => a.status === 'COMPLETED').length,
                CANCELLED: db.appointments.filter(a => a.status === 'CANCELLED').length
            };
            return route.fulfill({ headers, json: { total: db.appointments.length, byStatus } });
        }
        if (path === '/api/appointments/calendar') {
            return route.fulfill({ headers, json: { data: db.appointments } });
        }
        if (path === '/api/appointments') {
            if (method === 'POST') {
                const pat = db.patients.find(p => p._id === body.patientId) || db.patients[0];
                const doc = db.doctors.find(d => d._id === body.doctorId) || db.doctors[0];
                const created = {
                    _id: nextId('appt'),
                    patientId: pat,
                    doctorId: doc,
                    date: typeof body.date === 'string' ? body.date.slice(0, 10) : localDate,
                    time: body.time || '11:00',
                    status: body.status === 'CF' ? 'CONFIRMED' : body.status === 'CO' ? 'COMPLETED' : 'PENDING',
                    type: body.type || 'CO',
                    duration: body.durationMinutes || 30,
                    durationMinutes: body.durationMinutes || 30,
                    reason: body.reason || ''
                };
                db.appointments.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            const status = url.searchParams.get('status');
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const list = db.appointments.filter(a => (!status || a.status === status) && (!q || `${a.patientId?.firstName} ${a.patientId?.lastName} ${a.doctorId?.staffname}`.toLowerCase().includes(q)));
            return route.fulfill({ headers, json: { data: list, count: list.length, totalPages: 1 } });
        }
        if (path.startsWith('/api/appointments/')) {
            const id = path.split('/')[3];
            const idx = db.appointments.findIndex(a => a._id === id);
            if (method === 'PUT' && idx >= 0) { db.appointments[idx] = { ...db.appointments[idx], ...body }; return route.fulfill({ headers, json: { data: db.appointments[idx] } }); }
            if (method === 'DELETE' && idx >= 0) { db.appointments[idx].status = 'CANCELLED'; return route.fulfill({ headers, json: { message: 'Cancelled' } }); }
            return route.fulfill({ headers, json: { data: { appointment: db.appointments[idx] || db.appointments[0] } } });
        }

        // Treatment records
        if (path === '/api/treatments') {
            if (method === 'POST') {
                const created = { _id: nextId('tr'), ...body };
                db.treatmentRecords.push(created);
                const appt = db.appointments.find(a => a._id === body.appointmentId);
                if (appt) appt.treatmentId = created._id;
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            return route.fulfill({ headers, json: { data: db.treatmentRecords, count: db.treatmentRecords.length, totalPages: 1 } });
        }

        // Invoices & Payments
        if (path === '/api/invoices' && method === 'POST') {
            const pat = db.patients.find(p => p._id === body.patientId) || db.patients[0];
            const total = Number(body.subtotal || 500) - Number(body.discountAmount || 0);
            const created = {
                _id: nextId('inv'),
                invoiceNumber: 'INV-' + (1000 + db.invoices.length + 1),
                patientId: pat,
                doctorId: db.doctors[0],
                appointmentId: body.appointmentId,
                issuedAt: new Date().toISOString(),
                totalAmount: total,
                subtotal: body.subtotal || total,
                amountPaid: 0,
                status: 'UNPAID',
                items: body.items || [{ description: 'Dental Checkup', quantity: 1, unitPrice: total, total }]
            };
            db.invoices.unshift(created);
            return route.fulfill({ headers, status: 201, json: { data: created } });
        }
        if (path === '/api/invoices' && method === 'GET') {
            const state = url.searchParams.get('paymentState');
            const list = db.invoices.filter(i => !state || state === 'ALL' || i.status === state);
            return route.fulfill({ headers, json: { data: list, count: list.length, totalPages: 1 } });
        }
        if (path.endsWith('/payments') && method === 'POST') {
            const id = path.split('/')[3];
            const inv = db.invoices.find(i => i._id === id);
            if (inv) {
                inv.amountPaid = Number(inv.amountPaid || 0) + Number(body.amount || 0);
                inv.paymentMethod = body.method;
                inv.status = inv.amountPaid >= inv.totalAmount ? 'PAID' : 'PARTIALLY_PAID';
            }
            return route.fulfill({ headers, json: { data: inv } });
        }

        // Insurances
        if (path === '/api/insurances') {
            if (method === 'POST') {
                const created = { _id: nextId('ins'), ...body };
                db.insurances.push(created);
                return route.fulfill({ headers, status: 201, json: { data: created } });
            }
            const q = (url.searchParams.get('search') || '').toLowerCase();
            const list = db.insurances.filter(i => !q || `${i.insuranceCompany} ${i.policyNumber}`.toLowerCase().includes(q));
            return route.fulfill({ headers, json: { data: list, count: list.length, totalPages: 1 } });
        }
        if (path.startsWith('/api/insurances/')) {
            const id = path.split('/')[3];
            const idx = db.insurances.findIndex(i => i._id === id);
            if (method === 'PUT' && idx >= 0) { db.insurances[idx] = { ...db.insurances[idx], ...body }; return route.fulfill({ headers, json: { data: db.insurances[idx] } }); }
            if (method === 'DELETE' && idx >= 0) { db.insurances.splice(idx, 1); return route.fulfill({ headers, json: { message: 'Deleted' } }); }
            return route.fulfill({ headers, json: { data: db.insurances[idx] || db.insurances[0] } });
        }

        // Attendance
        if (path === '/api/attendance/me/today') return route.fulfill({ headers, json: { data: db.attendanceToday } });
        if (path === '/api/attendance/clock-in' && method === 'POST') {
            db.attendanceToday = { status: 'PRESENT', clockIn: new Date().toISOString() };
            return route.fulfill({ headers, json: { message: 'Clocked in' } });
        }
        if (path === '/api/attendance/clock-out' && method === 'POST') {
            db.attendanceToday = { ...(db.attendanceToday || {}), status: 'PRESENT', clockOut: new Date().toISOString() };
            return route.fulfill({ headers, json: { message: 'Clocked out' } });
        }
        if (path === '/api/attendance/me' || path === '/api/attendance') {
            return route.fulfill({ headers, json: { data: db.attendanceRecords, count: db.attendanceRecords.length, totalPages: 1 } });
        }
        if (path === '/api/attendance/summary') {
            return route.fulfill({ headers, json: { data: [{ staffname: 'Neha Kulkarni', role: 'Staff', present: 20, absent: 0, late: 0, totalHours: 160 }] } });
        }
        if (path.match(/^\/api\/attendance\/[^/]+\/correct$/) && method === 'PATCH') {
            const id = path.split('/')[3];
            const rec = db.attendanceRecords.find(r => r._id === id);
            if (rec) {
                const prev = rec.status;
                rec.status = body.status || rec.status;
                db.attendanceAuditLogs.unshift({
                    _id: nextId('audit'),
                    createdAt: new Date().toISOString(),
                    actorName: 'Dr. Owner',
                    employeeName: rec.staffId?.staffname || 'Staff',
                    summary: `${prev} -> ${rec.status}`,
                    reason: body.reason
                });
            }
            return route.fulfill({ headers, json: { data: rec } });
        }
        if (path === '/api/attendance/audit-logs') {
            return route.fulfill({ headers, json: { data: db.attendanceAuditLogs } });
        }

        // Leaves, Policies & Notifications
        if (path === '/api/leaves/balances/me') {
            return route.fulfill({ headers, json: { data: Object.values(db.leaveBalances) } });
        }
        if (path === '/api/leaves/me') {
            return route.fulfill({ headers, json: { data: db.leaves.filter(l => l.staffId === 'st-1') } });
        }
        if (path === '/api/leaves' && method === 'GET') {
            const pendingCount = db.leaves.filter(l => l.status === 'PENDING').length;
            return route.fulfill({ headers, json: { data: db.leaves, pendingCount } });
        }
        if (path === '/api/leaves' && method === 'POST') {
            const created = {
                _id: nextId('lr'),
                staffId: 'st-1',
                employeeName: 'Neha Kulkarni',
                employeeRole: 'Staff',
                department: 'Front Desk',
                status: 'PENDING',
                ...body,
                days: Number(body.days || 1)
            };
            db.leaves.unshift(created);
            const bal = db.leaveBalances[created.leaveType];
            if (bal) { bal.pending += created.days; bal.available = Math.max(0, bal.allocated - bal.used - bal.pending); }
            return route.fulfill({ headers, status: 201, json: { data: created } });
        }
        if (path.startsWith('/api/leaves/') && method === 'DELETE') {
            const id = path.split('/')[3];
            const item = db.leaves.find(l => l._id === id);
            if (item && item.status === 'PENDING') {
                item.status = 'CANCELLED';
                const bal = db.leaveBalances[item.leaveType];
                if (bal) { bal.pending = Math.max(0, bal.pending - item.days); bal.available = bal.allocated - bal.used - bal.pending; }
            }
            return route.fulfill({ headers, json: { data: item } });
        }
        if (path.endsWith('/approve') && method === 'POST') {
            const id = path.split('/')[3];
            const item = db.leaves.find(l => l._id === id);
            if (item && item.status === 'PENDING') {
                item.status = 'APPROVED';
                item.reviewerComment = body.comment || 'Approved';
                const bal = db.leaveBalances[item.leaveType];
                if (bal) { bal.pending = Math.max(0, bal.pending - item.days); bal.used += item.days; bal.available = Math.max(0, bal.allocated - bal.used - bal.pending); }
                db.attendanceRecords.unshift({ _id: nextId('att'), staffId: { _id: item.staffId, staffname: item.employeeName }, date: item.startDate, status: 'ON_LEAVE', durationMinutes: 0 });
            }
            return route.fulfill({ headers, json: { data: item } });
        }
        if (path.endsWith('/reject') && method === 'POST') {
            const id = path.split('/')[3];
            const item = db.leaves.find(l => l._id === id);
            if (item && item.status === 'PENDING') {
                item.status = 'REJECTED';
                item.reviewerComment = body.reason || 'Rejected';
                const bal = db.leaveBalances[item.leaveType];
                if (bal) { bal.pending = Math.max(0, bal.pending - item.days); bal.available = bal.allocated - bal.used - bal.pending; }
            }
            return route.fulfill({ headers, json: { data: item } });
        }
        if (path === '/api/holidays') return route.fulfill({ headers, json: { data: [] } });
        if (path === '/api/leave-policies') {
            if (method === 'PUT') db.attendancePolicy = body;
            return route.fulfill({ headers, json: { data: db.attendancePolicy } });
        }
        if (path === '/api/notifications' && method === 'GET') {
            return route.fulfill({ headers, json: { data: db.notifications } });
        }
        if (path.endsWith('/read-all') && method === 'PATCH') {
            db.notifications.forEach(n => { n.read = true; });
            return route.fulfill({ headers, json: { ok: true } });
        }

        // Conditions
        if (path === '/api/conditions') {
            return route.fulfill({ headers, json: { data: [{ name: 'Hypertension', status: 'AC' }, { name: 'Caries', status: 'AC' }] } });
        }


        return route.fulfill({ headers, json: { data: [], count: 0, totalPages: 1 } });
    };
}

async function visit(page, path, expected = path, mode) {
    await page.goto(origin + '/?case=' + (++checks) + (mode === 'malformed' ? '&malformed=1' : '') + '#' + path);
    await page.waitForURL(url => url.hash === '#' + expected);
    await page.waitForFunction(() => document.querySelector('app-root')?.innerText.trim().length > 0);
    await page.waitForLoadState('networkidle');
    assert.equal(new URL(page.url()).hash, '#' + expected);
    if (process.env.CLINIC_SCREENSHOTS && mode === 'mobile') {
        await page.screenshot({ path: process.env.CLINIC_SCREENSHOTS + '/' + path.replaceAll('/', '_') + '.png' });
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.equal(overflow, 0, 'horizontal overflow by ' + overflow + 'px');
}

async function run(browser, mode, cases, session) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: mode === 'mobile'
        ? { width: 360, height: 800 } : mode === 'tablet' ? { width: 768, height: 1024 } : { width: 1440, height: 900 } });
    await context.route('**/*', intercept);
    if (session) await context.addInitScript(data => {
        if (window !== window.top) return;
        sessionStorage.setItem('token', data.token);
        sessionStorage.setItem('user', JSON.stringify(data.user));
        if (data.clinic) sessionStorage.setItem('clinic', JSON.stringify(data.clinic));
    }, session);
    const before = checks;
    await Promise.all(Array.from({ length: Math.min(4, cases.length) }, async () => {
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', err => failures.push(page.url() + ' ' + err.message));
        page.on('console', msg => {
            if (msg.type() === 'error' && msg.text().startsWith('ERROR')) failures.push(page.url() + ' ' + msg.text().slice(0, 150));
        });
        while (cases.length) {
            const [path, expected, action] = cases.shift();
            try {
                await visit(page, path, expected, mode);
                if (action) await action(page);
            } catch (error) {
                console.error(mode, path, error.message.slice(0, 320));
                failures.push(mode + ' ' + path + ' ' + error.message.slice(0, 250));
            }
        }
    }));
    await context.close();
    console.log(mode, checks - before);
}

async function login(page, founderLogin = false) {
    const submit = page.locator('button[type=submit]').first();
    if (!founderLogin) {
        assert(await submit.isDisabled());
        await page.getByText('Forgot password?').click();
        await page.getByLabel('Email address').fill('test@example.org');
        await page.getByText('Send Reset Link').click();
        await page.getByRole('status').filter({ hasText: '15 minutes' }).waitFor();
        await page.getByText('Back to login', { exact: false }).click();
    }
    await page.locator('input[formcontrolname=email]').fill('test@example.org');
    await page.locator('input[type=password]').fill('Example123!');
    await submit.click();
    await page.waitForURL(url => url.hash === '#/');
    assert.equal(await page.evaluate(() => localStorage.getItem('token')), null);
    if (!founderLogin) {
        await page.goto(origin + '/#/pages/patient-list');
        await page.locator('.patient-name-button').filter({ hasText: 'Example' }).waitFor();
    }
}

async function patientEntry(page) {
    await page.getByRole('button', { name: 'Add Patient' }).click();
    const field = name => page.locator('input[formcontrolname=' + name + ']');
    const submit = page.locator('button[type=submit]').first();
    await submit.click();
    await page.getByText('First name is required.').waitFor();
    await field('firstName').fill('Example');
    await field('lastName').fill('Patient');
    await page.locator('p-select[formcontrolname=gender]').click();
    await page.getByRole('option', { name: 'Male', exact: true }).click();
    await submit.click();
    await page.getByText('Phone is required.').waitFor();
    await field('phone').fill('123');
    await field('email').fill('invalid@');
    await submit.click();
    await page.getByText('Enter a valid email address.').waitFor();
    await field('phone').fill('9123456789');
    await field('email').fill('example@test.invalid');
    const posted = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/patients'));
    await submit.click();
    const data = (await posted).postDataJSON();
    assert.equal(data.firstName, 'Example');
    assert.equal(data.phone, '9123456789');
    await page.waitForURL(url => url.hash === '#/pages/patient-list');
}

async function invalidPhone(page) {
    const phone = page.locator('input[formcontrolname=phone]').first();
    await phone.fill('abc');
    await phone.blur();
    await page.locator('.clinic-field-error').filter({ hasText: 'phone number' }).first().waitFor();
    await phone.fill('9123456789');
    await phone.blur();
    await page.locator('.clinic-field-error').filter({ hasText: 'phone number' }).first().waitFor({ state: 'hidden' });
}

async function runManualQaJourneys(browser) {
    const trackPage = async (context) => {
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', err => failures.push('qa ' + page.url() + ' ' + err.message));
        page.on('console', msg => {
            if (msg.type() === 'error' && msg.text().startsWith('ERROR')) failures.push('qa ' + page.url() + ' ' + msg.text().slice(0, 150));
        });
        return page;
    };

    // Journey A: Guest -> Landing -> Registration -> Membership Checkout -> Dashboard -> Profile -> Logout
    {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
        await context.route('**/*', createStatefulApi());
        await context.addInitScript(() => {
            window.Razorpay = class {
                constructor(opts) { this.opts = opts; }
                on() {}
                open() {
                    setTimeout(() => this.opts.handler({
                        razorpay_order_id: this.opts.order_id,
                        razorpay_payment_id: 'pay_test_1',
                        razorpay_signature: 'sig_test_1'
                    }), 20);
                }
            };
        });
        const page = await trackPage(context);

        await page.goto(origin + '/#/landing');
        await page.locator('a.nav-login').click();
        await page.waitForURL(u => u.hash === '#/auth/login');
        await page.getByRole('link', { name: 'Create an account' }).click();
        await page.waitForURL(u => u.hash === '#/auth/register');

        await page.locator('#firstName').fill('Kiran');
        await page.locator('#lastName').fill('Mehta');
        await page.locator('#clinicName').fill('Sunrise Dental');
        await page.locator('#email').fill('kiran@sunrise.test');
        await page.locator('#phone').fill('9876501234');
        await page.locator('input#password').fill('Clinic@123');
        await page.locator('input#confirmPassword').fill('Clinic@123');
        await page.locator('button[type=submit]').click();
        await page.waitForURL(u => u.hash === '#/');
        await page.locator('.membership-pill', { hasText: 'Trial' }).waitFor();
        await page.locator('.layout-sidebar').getByText('Staff', { exact: true }).first().waitFor();
        await page.evaluate(() => {
            const clinic = JSON.parse(sessionStorage.getItem('clinic'));
            sessionStorage.setItem('clinic', JSON.stringify({ ...clinic, planExpiresAt: new Date(0) }));
            window.dispatchEvent(new Event('focus'));
        });
        await page.waitForURL(u => u.hash === '#/pages/membership');
        await page.getByText('Your free month has ended').waitFor();
        checks++;

        // Membership locked layout & checkout flow
        await page.locator('.layout-wrapper.membership-only').waitFor();
        await page.getByRole('button', { name: 'Buy 1 Year membership' }).click();
        await page.waitForURL(u => u.hash === '#/');
        await page.locator('.welcome-card h1').waitFor();
        checks++;

        // Unknown route shows cleaned 404 page
        await page.goto(origin + '/#/does-not-exist');
        await page.waitForURL(u => u.hash === '#/notfound');
        const notFoundText = await page.locator('body').innerText();
        assert(!notFoundText.includes('Ultricies') && !notFoundText.includes('Sakai'), '404 still contains template text');
        await page.getByRole('link', { name: /Clinic Dashboard/i }).click();
        await page.waitForURL(u => u.hash === '#/');
        checks++;

        await context.close();
    }

    // Journey B: Full Clinic Owner End-to-End Workflows (Patients, Staff, Doctors, Categories, Treatments, Appointments, Calendar, Invoices, Insurance, Profile)
    {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
        await context.route('**/*', createStatefulApi());
        await context.addInitScript(data => {
            if (window !== window.top) return;
            sessionStorage.setItem('token', data.token);
            sessionStorage.setItem('user', JSON.stringify(data.user));
            sessionStorage.setItem('clinic', JSON.stringify(data.clinic));
        }, account);
        const page = await trackPage(context);

        // 1. Dashboard populated activity & period toggles
        await page.goto(origin + '/#/');
        await page.locator('.activity-row').filter({ hasText: 'Asha Rao' }).waitFor();
        await page.getByRole('button', { name: 'Today', exact: true }).click();
        await page.getByRole('button', { name: 'Month', exact: true }).click();
        await page.getByRole('button', { name: 'All years' }).click();
        checks++;

        // 2. Patient CRUD + Book Appointment Dialog + ConfirmDialog Delete
        await page.goto(origin + '/#/pages/patient-list');
        await page.locator('.patient-name-button').filter({ hasText: 'Asha Rao' }).waitFor();
        await page.getByRole('button', { name: 'Add Patient' }).click();
        await page.waitForURL(u => u.hash === '#/pages/patient');

        // Verify normalized default radio ('PH') is checked on Contact tab
        await page.getByRole('tab', { name: /Contact/i }).click();
        assert.equal(await page.locator('input[formcontrolname="preferredContactMethod"][value="PH"]').isChecked(), true);
        await page.getByRole('tab', { name: /Personal Information/i }).click();

        await page.locator('input[formcontrolname=firstName]').fill('Vikram');
        await page.locator('input[formcontrolname=lastName]').fill('Desai');
        await page.locator('p-select[formcontrolname=gender]').click();
        await page.getByRole('option', { name: 'Male', exact: true }).click();
        await page.getByRole('tab', { name: /Contact/i }).click();
        await page.locator('input[formcontrolname=phone]').fill('9898989898');
        await page.getByRole('button', { name: /Create patient, then book appointment/i }).click();

        // Book Appointment dialog should preselect and lock Vikram Desai
        const apptDialog = page.locator('.p-dialog').filter({ hasText: 'Book Appointment' });
        await apptDialog.waitFor();
        assert.equal(await apptDialog.locator('p-autocomplete[formcontrolname=patientName] input').inputValue(), 'Vikram Desai');
        assert.equal(await apptDialog.locator('p-autocomplete[formcontrolname=patientName] input').isDisabled(), true);
        await apptDialog.locator('.p-dialog-close-button').click();
        checks++;

        // Delete Vikram Desai via PrimeNG ConfirmDialog on Patient List
        await page.goto(origin + '/#/pages/patient-list');
        const vikramRow = page.locator('tr').filter({ hasText: 'Vikram Desai' });
        await vikramRow.waitFor();
        await vikramRow.getByRole('button', { name: 'Delete patient' }).click();
        await page.locator('.p-confirmdialog').waitFor();
        await page.locator('.p-confirmdialog-accept-button').click();
        await vikramRow.waitFor({ state: 'detached' });
        checks++;

        // 3. Staff & Doctor Lists + ConfirmDialog Delete
        await page.goto(origin + '/#/pages/staff-list');
        await page.locator('tr').filter({ hasText: 'Neha Kulkarni' }).waitFor();
        await page.getByRole('button', { name: 'Edit staff' }).first().click();
        await page.waitForURL(u => u.hash.startsWith('#/pages/staff'));
        await page.getByRole('tab', { name: 'Employment' }).click();
        assert.equal(await page.locator('input[formcontrolname=employeeId]').inputValue(), 'EMP-10');
        await page.goto(origin + '/#/pages/staff-list');
        await page.locator('tr').filter({ hasText: 'Neha Kulkarni' }).getByRole('button', { name: 'Delete staff' }).click();
        await page.locator('.p-confirmdialog-accept-button').click();
        await page.locator('tr').filter({ hasText: 'Neha Kulkarni' }).waitFor({ state: 'detached' });
        checks++;

        // 4. Treatment Categories & Treatment List + ConfirmDialog Delete
        await page.goto(origin + '/#/pages/treatment-categories');
        await page.locator('td').filter({ hasText: 'General Dentistry' }).waitFor();
        await page.getByRole('button', { name: 'Add Category' }).click();
        await page.locator('.p-dialog input[formcontrolname=name]').fill('Orthodontics');
        await page.getByRole('button', { name: 'Save Category' }).click();
        await page.locator('td').filter({ hasText: 'Orthodontics' }).waitFor();

        await page.goto(origin + '/#/pages/treatment-list');
        await page.locator('tr').filter({ hasText: 'Dental Checkup' }).waitFor();
        await page.locator('tr').filter({ hasText: 'Dental Checkup' }).getByRole('button', { name: 'Delete treatment' }).click();
        await page.locator('.p-confirmdialog-accept-button').click();
        await page.locator('tr').filter({ hasText: 'Dental Checkup' }).waitFor({ state: 'detached' });

        // Create a new treatment via Treatment Form
        await page.getByRole('button', { name: 'Add Treatment' }).click();
        await page.waitForURL(u => u.hash === '#/pages/treatment');
        await page.locator('#treatment-name').fill('Root Canal');
        await page.locator('#treatment-category').click();
        await page.getByRole('option', { name: 'General Dentistry' }).click();
        await page.locator('#treatment-price').fill('1200');
        await page.locator('#treatment-tax').fill('10');
        assert.equal(await page.locator('#treatment-total').inputValue(), '1,320.00');
        await page.getByRole('button', { name: 'Create Treatment' }).click();
        await page.waitForURL(u => u.hash === '#/pages/treatment-list');
        await page.locator('tr').filter({ hasText: 'Root Canal' }).waitFor();
        checks++;

        // 5. Appointment Calendar & Appointment List + Record Treatment + Cancel Appointment ConfirmDialog
        await page.goto(origin + '/#/pages/appointment-calendar');
        await page.locator('.clinic-calendar-event').filter({ hasText: 'Asha Rao' }).waitFor();
        await page.getByRole('button', { name: 'Week', exact: true }).click();
        await page.getByRole('button', { name: 'Month', exact: true }).click();
        await page.getByRole('button', { name: 'Day', exact: true }).click();

        await page.goto(origin + '/#/pages/appointment-list');
        // Schedule a new appointment with the Time Picker dialog
        await page.getByRole('button', { name: 'New Appointment' }).click();
        await page.waitForURL(u => u.hash.startsWith('#/pages/appointment'));
        await page.locator('p-autocomplete[formcontrolname=patientName] input').fill('Asha');
        await page.getByRole('option', { name: /Asha Rao/i }).click();
        await page.locator('p-autocomplete[formcontrolname=doctorId] input').fill('Arjun');
        await page.getByRole('option', { name: /Dr\. Arjun Verma/i }).click();
        await page.locator('#appointment-date').click();
        await page.locator('.p-datepicker-today .p-datepicker-day').click();
        await page.locator('#appointment-time').click();
        await page.getByRole('button', { name: 'Type time' }).click();
        await page.locator('#appointment-keyboard-time').fill('11:30');
        await page.getByRole('button', { name: 'Set time', exact: true }).click();
        await page.getByRole('button', { name: 'Schedule Appointment' }).click();
        await page.waitForURL(u => u.hash === '#/pages/appointment-list');

        const apptRow = page.locator('tr').filter({ hasText: 'Asha Rao' }).first();
        await apptRow.waitFor();
        await apptRow.getByRole('button', { name: 'Cancel appointment' }).click();
        await page.locator('.p-confirmdialog-accept-button').click();
        const cancelDialog = page.locator('.p-dialog').filter({ hasText: 'Cancellation reason' });
        await cancelDialog.waitFor();
        await cancelDialog.locator('textarea').fill('Patient rescheduled');
        await cancelDialog.getByRole('button', { name: 'Confirm cancellation' }).click();
        await cancelDialog.waitFor({ state: 'detached' });
        checks++;

        // 5b. Record Treatment -> Auto-issues Invoice & opens Invoice List
        await page.locator('tr').filter({ hasText: 'Asha Rao' }).nth(1).getByRole('button', { name: 'Record treatment' }).click();
        await page.waitForURL(u => u.hash.startsWith('#/pages/treatment-record'));
        await page.locator('#diagnosis').fill('Cavity filling');
        await page.locator('#treatment-category-0').click();
        await page.getByRole('option', { name: 'General Dentistry' }).click();
        await page.locator('#treatment-name-0').click();
        await page.getByRole('option', { name: /Root Canal/i }).click();
        await page.locator('#treatment-discount-0').fill('200');
        await page.getByRole('button', { name: 'Save treatment and issue invoice' }).click();
        await page.waitForURL(u => u.hash === '#/pages/invoice-list');
        await page.locator('tr').filter({ hasText: 'INV-1002' }).waitFor();
        checks++;

        // 5c. Manual Invoice Create flow
        await page.goto(origin + '/#/pages/invoice-create');
        await page.locator('aside p-autocomplete input').fill('Asha');
        await page.getByRole('option', { name: /Asha Rao/i }).click();
        await page.locator('.items-table p-autocomplete input').first().fill('Root Canal');
        await page.getByRole('option', { name: /Root Canal/i }).click();
        await page.getByRole('button', { name: 'Create Invoice' }).click();
        await page.waitForURL(u => u.hash === '#/pages/invoice-list');
        await page.locator('tr').filter({ hasText: 'INV-1003' }).waitFor();
        checks++;

        // 6. Invoice Creation + Partial Payment + Preview Modal
        await page.goto(origin + '/#/pages/invoice-list');
        const invRow = page.locator('tr').filter({ hasText: 'INV-1001' });
        await invRow.waitFor();
        await invRow.getByRole('button', { name: 'Actions for invoice INV-1001' }).click();
        await page.getByRole('button', { name: 'View invoice' }).click();
        await page.locator('.invoice-preview-shell').waitFor();
        await page.getByRole('button', { name: 'Close invoice preview' }).click();

        await invRow.getByRole('button', { name: 'Actions for invoice INV-1001' }).click();
        await page.getByRole('button', { name: 'Record payment' }).click();
        const payRow = page.locator('tr.payment-row');
        await payRow.locator('input[name=amount]').fill('400');
        await payRow.locator('input[name=reference]').fill('UPI-4001');
        await payRow.getByRole('button', { name: 'Save payment' }).click();
        await invRow.locator('.status').filter({ hasText: 'Partially Paid' }).waitFor();
        checks++;

        // 7. Insurance List ConfirmDialog Delete
        await page.goto(origin + '/#/pages/insurance-list');
        const insRow = page.locator('tr').filter({ hasText: 'Star Health' });
        await insRow.waitFor();
        await insRow.getByRole('button', { name: 'Delete insurance' }).click();
        await page.locator('.p-confirmdialog-accept-button').click();
        await insRow.waitFor({ state: 'detached' });
        checks++;

        // 8. Founder Profile tabs & Clinic edit + Logout via topbar
        await page.goto(origin + '/#/pages/profile');
        await page.getByRole('button', { name: 'Contact', exact: true }).click();
        await page.locator('#founder-whatsapp').fill('9876543210');
        await page.getByRole('button', { name: 'Professional', exact: true }).click();
        await page.locator('#founder-professionalBio').waitFor();
        await page.getByRole('button', { name: 'Contact', exact: true }).click();
        assert.equal(await page.locator('#founder-whatsapp').inputValue(), '9876543210');
        await page.getByRole('button', { name: 'Working hours' }).click();
        await page.getByRole('button', { name: 'Access' }).click();
        await page.getByRole('button', { name: 'Edit Clinic' }).click();
        await page.locator('#clinicName').fill('Smile Care Plus');
        await page.getByRole('button', { name: 'Save Clinic' }).click();
        await page.locator('.clinic-logo-heading').filter({ hasText: 'Smile Care Plus' }).waitFor();

        await page.getByRole('button', { name: 'Profile', exact: true }).click();
        await page.getByText('LogOut').click();
        await page.waitForURL(u => u.hash === '#/auth/login');
        assert.equal(await page.evaluate(() => sessionStorage.getItem('token')), null);
        checks++;

        await context.close();
    }

    // Journey C: Doctor & Staff Role Restrictions + Attendance Clock-In/Out
    {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
        await context.route('**/*', createStatefulApi());
        await context.addInitScript(data => {
            if (window !== window.top) return;
            sessionStorage.setItem('token', data.token);
            sessionStorage.setItem('user', JSON.stringify(data.user));
            sessionStorage.setItem('clinic', JSON.stringify(data.clinic));
        }, { ...account, user: { role: 'Staff', profileRole: 'Staff', name: 'Neha Kulkarni', _id: 'st-1' } });
        const page = await trackPage(context);

        // Staff are limited to appointments, patients and doctors: attendance, leave and the dashboard are closed.
        for (const blocked of ['/pages/attendance', '/pages/leaves', '/pages/invoice-list']) {
            await page.goto(origin + '/#' + blocked);
            await page.waitForURL(u => u.hash === '#/auth/access');
        }
        await page.goto(origin + '/#/');
        await page.waitForURL(u => u.hash === '#/pages/patient-list');
        const staffMenu = await page.locator('.layout-sidebar').innerText();
        assert(!/Attendance|Leave|Invoice/.test(staffMenu), 'staff menu exposes owner pages');
        checks++;

        // Doctor calendar hides + New button
        await page.evaluate(() => sessionStorage.setItem('user', JSON.stringify({ role: 'Doctor', profileRole: 'Doctor', name: 'Dr. Arjun Verma', _id: 'doc-1' })));
        await page.goto(origin + '/#/pages/appointment-calendar');
        assert.equal(await page.locator('.calendar-new-button').count(), 0);
        assert.equal(await page.locator('.calendar-doctor-filter').count(), 0);
        checks++;

        await context.close();
    }

}

async function auditUiContrastAndLayout(browser) {
    const viewports = [
        { name: 'desktop', width: 1440, height: 900 },
        { name: 'tablet', width: 768, height: 1024 },
        { name: 'mobile', width: 390, height: 844 }
    ];
    const clinicRoutes = [
        '/', '/pages/patient-list', '/pages/patient', '/pages/staff-list', '/pages/doctor-list',
        '/pages/staff', '/pages/appointment-list', '/pages/appointment-calendar', '/pages/appointment',
        '/pages/treatment-list', '/pages/treatment-categories', '/pages/treatment',
        '/pages/treatment-record', '/pages/invoice-list', '/pages/invoice-create',
        '/pages/insurance-list', '/pages/insurance', '/pages/attendance', '/pages/leaves',
        '/pages/membership', '/pages/profile'
    ];
    const guestRoutes = ['/landing', '/auth/login', '/auth/register', '/reset-password/test', '/notfound', '/auth/access', '/auth/error'];

    const evaluatePageAudit = async (page, routePath, viewportName) => {
        if (page.viewportSize().width <= 800) {
            const clipped = await page.locator('[data-records] td[data-label], [data-records] td button').evaluateAll(elements =>
                elements.filter(el => {
                    const rect = el.getBoundingClientRect();
                    return rect.width && (rect.left < -1 || rect.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 3);
                }).map(el => el.dataset.label || el.getAttribute('aria-label')));
            assert.deepEqual(clipped, [], routePath + ' ' + viewportName + ' clipped record fields: ' + clipped.join(', '));
        }
        const result = await page.evaluate(() => {
            const parseColor = (str) => {
                if (!str || str === 'transparent') return null;
                const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
                if (!m) return null;
                return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
            };
            const blendOver = (fg, bg) => {
                const a = fg.a;
                return {
                    r: fg.r * a + bg.r * (1 - a),
                    g: fg.g * a + bg.g * (1 - a),
                    b: fg.b * a + bg.b * (1 - a),
                    a: 1
                };
            };
            const effectiveBg = (el) => {
                const layers = [];
                let cur = el;
                while (cur && cur.nodeType === 1) {
                    const c = parseColor(getComputedStyle(cur).backgroundColor);
                    if (c && c.a > 0) layers.push(c);
                    cur = cur.parentElement;
                }
                let base = { r: 255, g: 255, b: 255, a: 1 };
                for (let i = layers.length - 1; i >= 0; i--) {
                    base = blendOver(layers[i], base);
                }
                return base;
            };
            const luminance = ({ r, g, b }) => {
                const chan = [r, g, b].map(v => {
                    const s = v / 255;
                    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
                });
                return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
            };
            const ratio = (fg, bg) => {
                const l1 = luminance(fg);
                const l2 = luminance(bg);
                return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            };
            const isVisible = (el) => {
                const rect = el.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return false;
                const style = getComputedStyle(el);
                return style.display !== 'none' && style.visibility !== 'hidden' && parseFloat(style.opacity || '1') > 0.1;
            };

            const contrastIssues = [];
            const harshBlackButtons = [];
            const rootStyle = getComputedStyle(document.documentElement);
            const hasPastelCanvas = Boolean(rootStyle.getPropertyValue('--pastel-canvas').trim());

            const selectors = 'h1, h2, h3, p, small, label, td, dt, dd, legend, .section-label, .eyebrow, .panel-kicker, button, a, th, .status, .status-badge, .status-pill, .flag, .record-badge, .popular-tag, .metric-share, .activity-status, .sa-alert, .error-text, .success-text, .clinic-field-error';
            for (const el of document.querySelectorAll(selectors)) {
                if (!isVisible(el)) continue;
                const style = getComputedStyle(el);
                if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
                if (style.backgroundColor === 'rgb(23, 23, 23)') {
                    harshBlackButtons.push((el.textContent || el.className || el.tagName).trim().slice(0, 40));
                }
                const text = (el.innerText || '').trim();
                if (!text) continue;
                const bg = effectiveBg(el);
                const rawFg = parseColor(style.color);
                if (!rawFg) continue;
                const fg = rawFg.a < 1 ? blendOver(rawFg, bg) : rawFg;
                const r = ratio(fg, bg);
                const fontSize = parseFloat(style.fontSize || '14');
                const bold = parseInt(style.fontWeight || '400', 10) >= 700;
                const minRatio = (fontSize >= 24 || (fontSize >= 18.66 && bold)) ? 3.0 : 4.5;
                if (r < minRatio) {
                    contrastIssues.push({
                        el: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).trim().split(/\s+/).slice(0, 2).join('.') : ''),
                        text: text.slice(0, 35),
                        ratio: Number(r.toFixed(2)),
                        required: minRatio,
                        fg: style.color,
                        bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`
                    });
                }
            }

            const fieldIssues = [];
            for (const input of document.querySelectorAll('.p-input-icon-left > input, .rupee-input > input, .p-datepicker > input, .p-autocomplete > input, input.p-inputtext, textarea.p-textarea')) {
                if (!isVisible(input)) continue;
                const r = input.getBoundingClientRect();
                const style = getComputedStyle(input);
                const name = input.id || input.placeholder || input.getAttribute('aria-label') || input.tagName;
                if (r.left < -1 || r.right > innerWidth + 1) fieldIssues.push(name + ' outside viewport');
                if (!parseFloat(style.borderLeftWidth) && !parseFloat(getComputedStyle(input.parentElement).borderLeftWidth)) {
                    fieldIssues.push(name + ' missing field border');
                }
                const prefix = input.parentElement.querySelector(':scope.p-input-icon-left > .pi:first-child, :scope.rupee-input > span:first-child');
                if (prefix && isVisible(prefix)) {
                    const icon = prefix.getBoundingClientRect();
                    if (Math.abs(icon.top + icon.height / 2 - r.top - r.height / 2) > 3 ||
                        icon.right > r.left + parseFloat(style.paddingLeft)) fieldIssues.push(name + ' misplaced prefix');
                }
            }

            const datePickerIssues = [];
            for (const dp of document.querySelectorAll('p-datepicker')) {
                if (!isVisible(dp)) continue;
                const s = getComputedStyle(dp);
                const r = dp.getBoundingClientRect();
                const inp = dp.querySelector('input');
                const ir = inp ? inp.getBoundingClientRect() : null;
                if (s.paddingTop !== '0px' || s.boxShadow !== 'none' || r.height > 44 || (ir && ir.height > 44)) {
                    datePickerIssues.push(`p-datepicker padding=${s.paddingTop} shadow=${s.boxShadow} h=${r.height.toFixed(0)} inputH=${ir?.height.toFixed(0)}`);
                }
            }

            const zeroSizeIcons = [];
            for (const ic of document.querySelectorAll('.action-btn i.pi, .pl-icon i.pi, .pf-icon i.pi, .layout-menu ul a i.pi')) {
                const parentBtn = ic.closest('a, button, .pl-icon, .pf-icon');
                if (!parentBtn || !isVisible(parentBtn)) continue;
                const ir = ic.getBoundingClientRect();
                if (ir.width <= 0 || ir.height <= 0 || !getComputedStyle(ic).fontFamily.toLowerCase().includes('primeicons')) {
                    zeroSizeIcons.push(ic.className);
                }
            }

            const overflow = document.documentElement.scrollWidth - window.innerWidth;
            return { hasPastelCanvas, overflow, fieldIssues, contrastIssues: contrastIssues.slice(0, 5), harshBlackButtons, datePickerIssues, zeroSizeIcons: zeroSizeIcons.slice(0, 5) };
        });

        if (!result.hasPastelCanvas) failures.push(`audit ${viewportName} ${routePath}: missing --pastel-canvas token`);
        if (result.overflow > 1) failures.push(`audit ${viewportName} ${routePath}: horizontal overflow +${result.overflow}px`);
        for (const issue of result.fieldIssues) failures.push(`field ${viewportName} ${routePath}: ${issue}`);
        for (const btn of result.harshBlackButtons) failures.push(`audit ${viewportName} ${routePath}: harsh #171717 button (${btn})`);
        for (const dp of result.datePickerIssues) failures.push(`datepicker ${viewportName} ${routePath}: ${dp}`);
        for (const ic of result.zeroSizeIcons) failures.push(`icon ${viewportName} ${routePath}: missing/zero-size PrimeIcon (${ic})`);
        for (const issue of result.contrastIssues) {
            failures.push(`contrast ${viewportName} ${routePath}: ${issue.el} "${issue.text}" ${issue.ratio}:1 < ${issue.required}:1 (${issue.fg} on ${issue.bg})`);
        }
        checks++;
    };

    for (const vp of viewports) {
        // Guest & public pages
        {
            const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: vp.width, height: vp.height } });
            await context.route('**/*', createStatefulApi());
            const page = await context.newPage();
            for (const route of guestRoutes) {
                await page.goto(origin + '/#' + route);
                await page.waitForLoadState('networkidle');
                await page.waitForTimeout(150);
                await evaluatePageAudit(page, route, vp.name);
            }
            // Check visible keyboard focus outline via Tab navigation at desktop
            if (vp.name === 'desktop') {
                await page.goto(origin + '/#/auth/login');
                await page.locator('#identifier').waitFor();
                await page.keyboard.press('Tab');
                const focusCheck = await page.evaluate(() => {
                    const active = document.activeElement;
                    const s = active ? getComputedStyle(active) : null;
                    return {
                        tag: active?.tagName,
                        outlineStyle: s?.outlineStyle,
                        boxShadow: s?.boxShadow
                    };
                });
                assert(focusCheck.outlineStyle !== 'none' || (focusCheck.boxShadow && focusCheck.boxShadow !== 'none'),
                    `Focus indicator missing on active element ${focusCheck.tag}`);
                checks++;
            }
            await context.close();
        }
        // Authenticated Clinic routes
        {
            const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: vp.width, height: vp.height } });
            await context.route('**/*', createStatefulApi());
            await context.addInitScript(data => {
                if (window !== window.top) return;
                sessionStorage.setItem('token', data.token);
                sessionStorage.setItem('user', JSON.stringify(data.user));
                sessionStorage.setItem('clinic', JSON.stringify(data.clinic));
            }, account);
            const page = await context.newPage();
            for (const route of clinicRoutes) {
                await page.goto(origin + '/#' + route);
                await page.waitForLoadState('networkidle');
                await page.waitForTimeout(200);
                await evaluatePageAudit(page, route, vp.name);
            }
            // Verify open DatePicker calendar panel fits cleanly without clipping or contrast issues
            await page.goto(origin + '/#/pages/patient');
            await page.locator('p-datepicker[formcontrolname=dob] button').click();
            await page.locator('.p-datepicker-panel').waitFor();
            await evaluatePageAudit(page, '/pages/patient[datepicker-open]', vp.name);
            await page.keyboard.press('Escape');

            await page.goto(origin + '/#/pages/appointment');
            const trigger = page.locator('#appointment-time');
            const beforeTime = await trigger.innerText();
            await trigger.click();
            const picker = page.locator('.appointment-clock-dialog');
            const mark = value => picker.locator('.appointment-clock-face').getByRole('button', { name: value, exact: true });
            await mark('10').click();
            await mark('25').click();
            await picker.getByRole('button', { name: 'AM', exact: true }).click();
            await evaluatePageAudit(page, '/pages/appointment[clock]', vp.name);
            await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
            await picker.waitFor({ state: 'hidden' });
            assert.equal(await trigger.innerText(), beforeTime);
            await trigger.click();
            await picker.getByRole('button', { name: 'Type time' }).click();
            const typedTime = page.locator('#appointment-keyboard-time');
            const applyTime = picker.getByRole('button', { name: 'Set time', exact: true });
            await typedTime.fill('20:31');
            assert(await applyTime.isDisabled());
            await typedTime.fill('20:30');
            await applyTime.click();
            assert.match(await trigger.innerText(), /8:30 PM/);

            // Audit open dialog/popover states across viewports
            await page.goto(origin + '/#/pages/patient-list');
            await page.getByRole('button', { name: 'Filters' }).click();
            await page.locator('.patient-filter-panel').waitFor();
            await evaluatePageAudit(page, '/pages/patient-list[filters-popover]', vp.name);
            await page.getByRole('button', { name: 'Close filters' }).click();

            await page.goto(origin + '/#/pages/treatment-categories');
            await page.getByRole('button', { name: 'Add Category' }).click();
            await page.locator('.p-dialog').waitFor();
            await evaluatePageAudit(page, '/pages/treatment-categories[add-dialog]', vp.name);
            await page.keyboard.press('Escape');

            await page.goto(origin + '/#/pages/invoice-list');
            const auditInvBtn = page.locator('tr').filter({ hasText: 'INV-1001' }).getByRole('button', { name: 'Actions for invoice INV-1001' });
            await auditInvBtn.waitFor();
            await auditInvBtn.scrollIntoViewIfNeeded();
            await auditInvBtn.click();
            const viewInvoiceBtn = page.locator('.invoice-action-menu').getByRole('button', { name: 'View invoice' });
            await viewInvoiceBtn.waitFor();
            await viewInvoiceBtn.click();
            await page.locator('.invoice-preview-shell').waitFor();
            await evaluatePageAudit(page, '/pages/invoice-list[preview-modal]', vp.name);
            await page.getByRole('button', { name: 'Close invoice preview' }).click();

            await context.close();
        }
    }
}

async function checkPasswordFields(browser) {
    for (const [session, routes] of [
        [null, [['/auth/login', 1], ['/auth/register', 2], ['/reset-password/test', 2]]],
        [account, [['/pages/profile', 3]]],
    ]) {
        const context = await browser.newContext({ serviceWorkers: 'block' });
        await context.route('**/*', createStatefulApi());
        if (session) await context.addInitScript(data => {
            for (const key of ['token', 'user', 'clinic']) {
                if (data[key]) sessionStorage.setItem(key, key === 'token' ? data[key] : JSON.stringify(data[key]));
            }
        }, session);
        for (const [route, count] of routes) {
            const page = await context.newPage();
            page.setDefaultTimeout(6000);
            page.on('pageerror', err => failures.push(route + ': ' + err.message));
            await page.goto(origin + '/#' + route);
            if (route === '/pages/profile') await page.getByRole('button', { name: 'Change Password', exact: true }).first().click();
            const fields = page.locator('app-password-field');
            await fields.last().waitFor();
            assert.equal(await fields.count(), count, route);
            for (const width of [1280, 768, 390, 320]) {
                await page.setViewportSize({ width, height: 840 });
                for (const field of await fields.all()) {
                    const input = field.locator('input');
                    const toggle = field.getByRole('button');
                    const sample = 'Example123!'.repeat(4);
                    await input.fill(sample);
                    for (const type of ['password', 'text']) {
                        assert.equal(await input.getAttribute('type'), type, route);
                        assert.equal(await input.inputValue(), sample, route);
                        const aligned = await field.evaluate(el => {
                            const input = el.querySelector('input');
                            const button = el.querySelector('button');
                            const r = input.getBoundingClientRect();
                            const b = button.getBoundingClientRect();
                            const style = getComputedStyle(input);
                            return input.labels.length && button.getAttribute('aria-controls') === input.id &&
                                r.left >= -1 && r.right <= innerWidth + 1 && parseFloat(style.borderLeftWidth) >= 1 &&
                                parseFloat(style.paddingLeft) >= 10 && r.right - parseFloat(style.paddingRight) <= b.left &&
                                b.right <= r.right && r.right - b.right < 4 && b.width >= 36 && b.height >= 34 &&
                                Math.abs(b.top + b.height / 2 - r.top - r.height / 2) < 2;
                        });
                        assert.ok(aligned, route + ' ' + width + 'px ' + type + ' field geometry');
                        if (type === 'password') await toggle.click();
                        else await toggle.press('Space');
                    }
                    assert.equal(await input.getAttribute('type'), 'password');
                    checks++;
                }
            }
            await page.close();
        }
        await context.close();
    }
}

async function checkRecoveryAndStaff(browser) {
    for (const width of [390, 1440]) {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 860 } });
        await context.route('**/*', createStatefulApi());
        const page = await context.newPage();
        page.setDefaultTimeout(7000);
        page.on('pageerror', err => failures.push('Recovery and staff: ' + err.message));
        const button = name => page.getByRole('button', { name, exact: true });
        const field = name => page.locator('input[formcontrolname="' + name + '"]');
        const email = 'qa-staff@clinic.test';
        const token = 'a'.repeat(64);
        const requestBodies = [];
        await page.route('**/api/auth/forgot-password', route => {
            requestBodies.push(route.request().postDataJSON());
            return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { success: true } });
        });
        await page.goto(origin + '/#/auth/login');
        await page.locator('#identifier').fill(email);
        await button('Forgot password?').click();
        const resetEmail = page.locator('#reset-email');
        assert.equal(await resetEmail.inputValue(), email);
        await resetEmail.fill('invalid');
        assert.ok(await button('Send Reset Link').isDisabled());
        await resetEmail.fill(email);
        await button('Send Reset Link').click();
        await page.locator('.success-text').filter({ hasText: '15 minutes' }).waitFor();
        assert.deepEqual(requestBodies, [{ email }]);
        checks++;

        await page.route('**/api/auth/reset-password/*', route => {
            const expired = route.request().url().endsWith('/expired');
            return route.fulfill({ status: expired ? 400 : 200, headers: { 'access-control-allow-origin': '*' },
                json: { message: expired ? 'Invalid or expired reset token' : 'Password updated' } });
        });
        for (const key of ['expired', token]) {
            await page.goto(origin + '/#/reset-password/' + key);
            await field('password').fill('Example123!');
            await field('confirmPassword').fill('OtherPassword!');
            assert.ok(await button('Reset Password').isDisabled());
            await field('confirmPassword').fill('Example123!');
            const request = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/reset-password/' + key));
            await button('Reset Password').click();
            assert.deepEqual((await request).postDataJSON(), { newPassword: 'Example123!' });
            if (key === 'expired') {
                await button('Request a new link').click();
                await resetEmail.waitFor();
            } else {
                await page.locator('.success-text').waitFor();
                assert.equal(await page.locator('input[type=password]').count(), 0);
                await page.getByText(/Sign in with new password/).click();
                await page.locator('#identifier').waitFor();
            }
            checks++;
        }

        await page.evaluate(data => {
            sessionStorage.setItem('token', data.token);
            sessionStorage.setItem('user', JSON.stringify(data.user));
            sessionStorage.setItem('clinic', JSON.stringify(data.clinic));
        }, account);
        await page.goto(origin + '/#/pages/staff-list');
        await button('Add Staff').click();
        await button('Create Staff').click();
        await page.getByText('Check the highlighted fields before saving.').waitFor();
        await field('firstName').fill('Anita');
        await field('lastName').fill('Shah');
        await field('email').fill(email);
        await field('phone').fill('9000000111');
        await page.getByRole('tab', { name: 'Access' }).click();
        assert.equal(await page.locator('input[type=password]').count(), 0);
        await page.locator('.setup-note').getByText(email).waitFor();
        const posted = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/staff'));
        await button('Create Staff').click();
        const body = (await posted).postDataJSON();
        assert.equal(body.staffname, 'Anita Shah');
        assert.equal(body.email, email);
        assert.equal(body.profileRole, 'ST');
        assert.ok(!('password' in body) && !('sendInvite' in body));
        await page.locator('.setup-result').getByText(email).waitFor();
        await button('Done').click();
        await page.locator('tr').filter({ hasText: 'Anita Shah' }).waitFor();
        checks++;
        await context.close();
    }
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        await run(browser, 'mobile', [['/pages/patient-list', undefined, patientEntry],
            ['/pages/staff', undefined, invalidPhone], ['/pages/staff?isUser=Doctor', undefined, invalidPhone]], account);
        await run(browser, 'mobile', [
            ['/pages/patient-list', undefined, async page => {
                const toggle = page.getByRole('button', { name: 'Toggle navigation' });
                await toggle.click();
                await page.locator('.layout-mobile-active').waitFor();
                await page.keyboard.press('Escape');
                await page.locator('.layout-mobile-active').waitFor({ state: 'detached' });
                await page.getByRole('button', { name: 'Filters' }).click();
                await page.getByRole('button', { name: 'Close filters' }).click();
            }],
            ['/pages/insurance', undefined, async page => {
                const company = page.locator('input[formcontrolname=insuranceCompany]');
                await company.fill('   ');
                await company.blur();
                await page.getByText('This field is required.').first().waitFor();
                await company.fill('Test Insurance');
                await page.locator('input[formcontrolname=premiumAmount]').fill('-1');
                await page.locator('input[formcontrolname=premiumAmount]').blur();
                assert(await page.locator('button[type=submit]').isDisabled());
            }],
            ['/pages/treatment', undefined, async page => {
                await page.locator('#treatment-tax').fill('101');
                await page.locator('#treatment-tax').blur();
                await page.getByText('Maximum value is 100.').waitFor();
            }],
            ['/pages/treatment-record', undefined, async page => {
                await page.locator('#diagnosis').fill('   ');
                await page.locator('#diagnosis').blur();
                await page.getByText('This field is required.').first().waitFor();
            }]
        ], account);
        await run(browser, 'registration', [['/auth/register', undefined, invalidPhone]]);
        await run(browser, 'guest', [...clinic.map(p => [p, '/landing']),
            ...publicPages.map(p => [p]), ['/unknown', '/notfound']]);
        await run(browser, 'expired', [['/', '/pages/membership'], ['/patient', '/pages/membership']],
            { ...account, clinic: { plan: 'PRO', planExpiresAt: '2020-01-01' } });
        await run(browser, 'clinic', [...clinic.map(p => [p, p]),
            ], account);
        for (const profileRole of ['Doctor', 'Staff']) {
            await run(browser, profileRole, [['/pages/appointment-list'], ['/pages/attendance','/auth/access']], { ...account, user:{role:profileRole} });
        }
        for (const size of ['mobile', 'tablet']) {
            await run(browser, size, [...publicPages].map(p => [p]));
            await run(browser, size, clinic.map(p => [p]), account);
        }
        await run(browser, 'malformed', ['/pages/patient-list', '/pages/staff-list', '/pages/doctor-list', '/pages/treatment', '/pages/treatment-categories'].map(p => [p]), account);
        await run(browser, 'forms', [['/auth/login', undefined, login],
            ['/reset-password/test', undefined, async page => {
                for (const input of await page.locator('input[type=password]').all()) await input.fill('Example123!');
                await page.locator('button[type=submit]').click();
                await page.getByText('Password updated').first().waitFor();
            }]]);
        await checkPasswordFields(browser);
        await checkRecoveryAndStaff(browser);
        await runManualQaJourneys(browser);
        await runAttendanceAndLeaveE2E(browser);
        await auditUiContrastAndLayout(browser);
    } finally {
        await browser.close();
    }
    console.log(checks, 'browser scenarios');
    assert.deepEqual(failures, []);
}
async function runAttendanceAndLeaveE2E(browser) {
    // 1) Doctor and Staff have no attendance or leave pages and no dashboard check-in.
    for (const user of [
        { _id: 'st-1', name: 'Neha Kulkarni', role: 'Staff', profileRole: 'Staff', home: '#/pages/patient-list' },
        { _id: 'doc-1', name: 'Dr. Arjun Verma', role: 'Doctor', profileRole: 'Doctor', home: '#/pages/appointment-list' }
    ]) {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
        await context.route('**/*', createStatefulApi());
        await context.addInitScript(u => {
            if (window !== window.top) return;
            sessionStorage.setItem('token', 'member-test');
            sessionStorage.setItem('user', JSON.stringify(u));
            sessionStorage.setItem('clinic', JSON.stringify({ _id: 'clinic-1', clinicName: 'Smile Care Clinic', plan: 'Yearly', planExpiresAt: '2099-01-01' }));
        }, user);
        const page = await context.newPage();
        page.on('pageerror', err => failures.push('att-' + user.role + ' ' + err.message));
        const clockCalls = [];
        page.on('request', r => { if (/\/api\/attendance\/(clock-|me)/.test(r.url())) clockCalls.push(r.url()); });
        await page.goto(origin + '/#/');
        await page.waitForURL(u => u.hash === user.home);
        for (const blocked of ['/pages/attendance', '/pages/leaves']) {
            await page.goto(origin + '/#' + blocked);
            await page.waitForURL(u => u.hash === '#/auth/access');
        }
        assert.deepEqual(clockCalls, [], user.role + ' triggered self-attendance calls');
        checks++;
        await context.close();
    }

    // 2) Owner & Owner and Doctor must NOT see Check In / Check Out on Dashboard or Attendance,
    //    MUST see Leave Policy tab on /pages/leaves, can approve staff leave (blocking self-approval), and correct attendance.
    for (const ownerProfile of [
        { _id: 'owner-1', name: 'Dr. Owner', role: 'Owner', profileRole: 'Owner' },
        { _id: 'owner-doc-1', name: 'Dr. Owner Doctor', role: 'Owner and Doctor', profileRole: 'Owner and Doctor' }
    ]) {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
        await context.route('**/*', createStatefulApi());
        await context.addInitScript(user => {
            if (window !== window.top) return;
            sessionStorage.setItem('token', 'owner-test');
            sessionStorage.setItem('user', JSON.stringify(user));
            sessionStorage.setItem('clinic', JSON.stringify({ _id: 'clinic-1', clinicName: 'Smile Care Clinic', plan: 'Yearly', planExpiresAt: '2099-01-01' }));
        }, ownerProfile);
        const page = await context.newPage();
        page.on('pageerror', err => failures.push('att-owner ' + err.message));

        await page.goto(origin + '/#/');
        await page.locator('.shift-quick-card').waitFor();
        assert.equal(await page.locator('.shift-quick-card button', { hasText: /Check In|Check Out/i }).count(), 0);
        await page.locator('.shift-quick-card a', { hasText: 'Leave Policies' }).click();
        await page.waitForURL(url => url.hash.startsWith('#/pages/leaves'));
        await page.getByRole('tab', { name: /Leave Policy/i }).waitFor();
        checks++;

        if (ownerProfile._id === 'owner-1') {
            await page.getByRole('tab', { name: /Leave Requests/i }).click();
            await page.locator('.queue-row', { hasText: 'Dr. Owner' }).click();
            await page.getByText(/Self-approval is not permitted/i).waitFor();
            await page.locator('.queue-row', { hasText: 'Neha Kulkarni' }).click();
            await page.getByRole('button', { name: /Approve & Mark On Leave/i }).click();
            await page.getByText('Leave approved').first().waitFor();

            await page.goto(origin + '/#/pages/attendance');
            assert.equal(await page.locator('button', { hasText: /Clock in|Clock out/i }).count(), 0);
            await page.setViewportSize({ width: 390, height: 844 });
            const filters = page.getByRole('button', { name: 'Filters', exact: true });
            await filters.click();
            await page.locator('#attendance-filters').getByRole('button', { name: 'Reset' }).click();
            await filters.click();
            assert.equal(await filters.getAttribute('aria-expanded'), 'false');
            checks++;
            await page.getByRole('button', { name: 'Correct attendance' }).first().click();
            await page.locator('.p-dialog textarea').waitFor();
            await page.locator('.p-dialog textarea').fill('Verified morning shift clock-in correction');
            await page.getByRole('button', { name: /Save & Log Audit/i }).click();
            await page.getByText('Correction saved').first().waitFor();
            await page.getByRole('tab', { name: /Correction Audit Log/i }).click();
            await page.getByText('Verified morning shift clock-in correction').waitFor();
            checks++;
        }
        await context.close();
    }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
