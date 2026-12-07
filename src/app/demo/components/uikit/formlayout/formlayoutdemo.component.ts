import { Component } from '@angular/core';

@Component({
    templateUrl: './formlayoutdemo.component.html'
})
export class FormLayoutDemoComponent {

    selectedState: any = null;

    states: any[] = [
        {name: 'Arizona', code: 'AZ'},
        {name: 'California', value: 'California'},
        {name: 'Florida', code: 'FL'},
        {name: 'Ohio', code: 'OH'},
        {name: 'Washington', code: 'WA'}
    ];

    dropdownItems = [
        { name: 'Option 1', code: '01' },
        { name: 'Option 2', code: '02' },
        { name: 'Option 3', code: '03' }
    ];

    cities1: any[] = [];

    cities2: any[] = [];

    city1: any = null;

    city2: any = null;

}
