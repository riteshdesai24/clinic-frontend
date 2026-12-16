import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TreatmentExcelUploadComponent } from './treatment-excel-upload.component';

describe('TreatmentExcelUploadComponent', () => {
    let fixture: ComponentFixture<TreatmentExcelUploadComponent>;
    let component: TreatmentExcelUploadComponent;
    let http: HttpTestingController;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TreatmentExcelUploadComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()]
        }).compileComponents();

        fixture = TestBed.createComponent(TreatmentExcelUploadComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
    });

    it('rejects non-xlsx or oversized files before queuing', () => {
        const invalid = new File(['bad'], 'treatments.csv', { type: 'text/csv' });
        component.selectFile({ files: [invalid], value: 'treatments.csv' } as unknown as HTMLInputElement);
        expect(component.file).toBeNull();
        expect(component.message).toContain('.xlsx');
    });

    it('never reports a negative failed row count when skipped rows exceed errors', () => {
        const workbook = new File(['xlsx'], 'treatments.xlsx');
        component.file = workbook;
        let emitted = false;
        component.imported.subscribe(() => { emitted = true; });

        component.upload();
        http.expectOne(req => req.url.endsWith('/api/treatmentmaster/import'))
            .flush({ created: 3, skipped: 2, errors: [] });

        expect(emitted).toBe(true);
        expect(component.message).toBe('3 added, 2 duplicates skipped, 0 failed.');
    });
});
