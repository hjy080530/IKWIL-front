import { Injectable } from '@angular/core';
import { VisitRecord } from './db.service';

export interface CategoryStat { name: string; count: number; }
export interface HeatmapPoint { day: number; hour: number; count: number; }
export interface LinePoint { date: string; categories: Record<string, number>; }
export interface KeywordStat { text: string; count: number; }

export interface StatsData {
  total_visits: number;
  site_count: number;
  keyword_count: number;
  categories: CategoryStat[];
  heatmap: HeatmapPoint[];
  line: LinePoint[];
  topKeywords: KeywordStat[];
}

@Injectable({ providedIn: 'root' })
export class StatsService {
  compute(visits: VisitRecord[]): StatsData {
    const total_visits = visits.length;

    const siteSet = new Set<string>();
    for (const v of visits) {
      try { siteSet.add(new URL(v.url).hostname); } catch { /* skip malformed */ }
    }
    const site_count = siteSet.size;

    const kwCount = new Map<string, number>();
    for (const v of visits) {
      for (const kw of v.keywords ?? []) {
        kwCount.set(kw, (kwCount.get(kw) ?? 0) + 1);
      }
    }
    const keyword_count = kwCount.size;

    const catMap = new Map<string, number>();
    for (const v of visits) {
      if (v.category) catMap.set(v.category, (catMap.get(v.category) ?? 0) + 1);
    }
    const categories = [...catMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const heatmapMap = new Map<string, number>();
    for (const v of visits) {
      const d = new Date(v.visitedAt);
      const key = `${d.getDay()}-${d.getHours()}`;
      heatmapMap.set(key, (heatmapMap.get(key) ?? 0) + 1);
    }
    const heatmap: HeatmapPoint[] = [...heatmapMap.entries()].map(([key, count]) => {
      const [day, hour] = key.split('-').map(Number);
      return { day, hour, count };
    });

    const lineMap = new Map<string, Record<string, number>>();
    for (const v of visits) {
      if (!v.category) continue;
      const d = new Date(v.visitedAt);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!lineMap.has(dateStr)) lineMap.set(dateStr, {});
      const cats = lineMap.get(dateStr)!;
      cats[v.category] = (cats[v.category] ?? 0) + 1;
    }
    const line: LinePoint[] = [...lineMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, cats]) => ({ date, categories: cats }));

    const topKeywords = [...kwCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([text, count]) => ({ text, count }));

    return { total_visits, site_count, keyword_count, categories, heatmap, line, topKeywords };
  }
}
