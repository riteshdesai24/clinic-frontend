import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({ providedIn: 'root' })
export class LocationCatalogService {
  private readonly baseUrl = `${environment.apiUrl}/api/locations`;

  constructor(private http: HttpClient) {}

  list(resource: 'countries'|'states'|'cities'): Observable<any> {
    return this.http.get(`${this.baseUrl}/${resource}`);
  }

}
