import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { VisitRecord } from './db.service';

export interface AnalyzeResult {
  id: number;
  category: string;
  keywords: string[];
}

export interface ProfileResult {
  summary: string;
  radar: { axis: string; value: number }[];
}

@Injectable({ providedIn: 'root' })
export class AnalyzeService {
  private http = inject(HttpClient);

  analyze(visits: VisitRecord[]): Observable<AnalyzeResult[]> {
    return this.http.post<AnalyzeResult[]>('/api/analyze', { visits });
  }

  profile(keywords: string[]): Observable<ProfileResult> {
    return this.http.post<ProfileResult>('/api/profile', { keywords });
  }
}
