import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export type Period = 'today' | 'week' | 'month';

export interface Category {
  name: string;
  count: number;
}

export interface StatsResponse {
  total_visits: number;
  site_count: number;
  keyword_count: number;
  categories: Category[];
}

export interface RadarAxis {
  axis: string;
  value: number;
}

export interface ProfileResponse {
  summary: string;
  radar: RadarAxis[];
}

export interface HeatmapPoint {
  day: number;
  hour: number;
  count: number;
}

export interface LinePoint {
  date: string;
  categories: Record<string, number>;
}

export interface TrendResponse {
  heatmap: HeatmapPoint[];
  line: LinePoint[];
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  getStats(period: Period): Observable<StatsResponse> {
    return this.http.get<StatsResponse>('/api/stats', { params: { period } });
  }

  getProfile(period: Period): Observable<ProfileResponse> {
    return this.http.get<ProfileResponse>('/api/profile', { params: { period } });
  }

  getTrend(period: Period): Observable<TrendResponse> {
    return this.http.get<TrendResponse>('/api/trend', { params: { period } });
  }
}
