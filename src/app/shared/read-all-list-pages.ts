import { EMPTY, Observable, expand, firstValueFrom, reduce } from 'rxjs';

export function readAllListPages<T>(
  read: (page: number) => Observable<{ page?: number; totalPages?: number; data?: T[] }>
): Promise<T[]> {
  return firstValueFrom(read(1).pipe(
    expand(response => (response.page ?? 1) < (response.totalPages ?? 1) ? read((response.page ?? 1) + 1) : EMPTY, 1),
    reduce((records: T[], response) => {
      for (const record of response.data ?? []) records.push(record);
      return records;
    }, [])
  ));
}
