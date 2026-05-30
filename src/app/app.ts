import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { lastValueFrom } from 'rxjs';
import { BaseChartDirective } from 'ng2-charts';
import { ChartData, ChartOptions } from 'chart.js';
import { DbService } from './db.service';
import { AnalyzeService, ProfileResult } from './analyze.service';
import { StatsService, StatsData } from './stats.service';

export type Period = 'today' | 'week' | 'month';

export const CATEGORY_COLORS = [
  '#c800df', '#e60076', '#fb7185', '#f97316',
  '#f59e0b', '#0f766e', '#0284c7', '#7c3aed',
];

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

type CloudItem = { text: string; count: number; color: string; fontSize: number };

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  private db = inject(DbService);
  private statsService = inject(StatsService);
  private analyzeService = inject(AnalyzeService);

  period = signal<Period>('today');
  loading = signal(false);
  analyzing = signal(false);
  profilingLoading = signal(false);
  toasts = signal<Toast[]>([]);
  private toastId = 0;

  stats: StatsData | null = null;
  profile: ProfileResult | null = null;

  readonly periodLabels: Record<Period, string> = {
    today: '오늘',
    week: '이번 주',
    month: '이번 달',
  };

  // --- Radar ---
  radarData: ChartData<'radar'> = { labels: [], datasets: [] };
  radarOptions: ChartOptions<'radar'> = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      r: {
        beginAtZero: true,
        max: 100,
        ticks: { stepSize: 20, font: { size: 11 }, backdropColor: 'transparent' },
        pointLabels: { font: { size: 12 }, color: '#3f244e' },
        grid: { color: 'rgba(200, 0, 223, 0.12)' },
        angleLines: { color: 'rgba(200, 0, 223, 0.12)' },
      },
    },
    plugins: { legend: { display: false } },
  };

  // --- Donut ---
  donutData: ChartData<'doughnut'> = { labels: [], datasets: [] };
  donutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '60%',
    plugins: {
      legend: {
        position: 'right',
        labels: { padding: 16, font: { size: 13 }, color: '#4b5563' },
      },
    },
  };

  // --- Word Cloud ---
  cloudData: CloudItem[] = [];

  // --- Heatmap ---
  readonly heatmapType: any = 'matrix';
  heatmapData: any = { datasets: [] };
  heatmapOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: {
        type: 'linear',
        min: -0.5,
        max: 23.5,
        offset: false,
        ticks: {
          stepSize: 1,
          callback: (v: number) => `${Math.round(v)}`,
          color: '#6b7280',
        },
        grid: { display: false },
        title: { display: true, text: '시간 (0–23시)', color: '#4b5563' },
      },
      y: {
        type: 'linear',
        min: -0.5,
        max: 6.5,
        offset: false,
        reverse: true,
        ticks: {
          stepSize: 1,
          callback: (v: number) => DAY_LABELS[Math.round(v)] ?? '',
          color: '#6b7280',
        },
        grid: { display: false },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items: any[]) => {
            if (!items[0]) return '';
            const d = items[0].raw as { x: number; y: number; v: number };
            return `${DAY_LABELS[d.y]} ${d.x}시`;
          },
          label: (item: any) => `방문 수: ${(item.raw as { v: number }).v}`,
        },
      },
    },
  };

  // --- Line ---
  lineData: ChartData<'line'> = { labels: [], datasets: [] };
  lineOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { color: '#6b7280' },
        grid: { color: 'rgba(148, 163, 184, 0.2)' },
        title: { display: true, text: '방문 수', color: '#4b5563' },
      },
      x: {
        ticks: { color: '#6b7280' },
        grid: { display: false },
        title: { display: true, text: '날짜', color: '#4b5563' },
      },
    },
    plugins: { legend: { position: 'top', labels: { color: '#4b5563' } } },
  };

  ngOnInit(): void {
    this.loadData();
  }

  setPeriod(p: Period): void {
    this.period.set(p);
    this.loadData();
  }

  async loadData(): Promise<void> {
    this.loading.set(true);
    try {
      const visits = await this.db.getAll(this.period());
      this.stats = this.statsService.compute(visits);
      this.buildCharts(this.stats);
    } catch (e) {
      this.showToast('데이터 로드 오류: ' + (e as Error).message, 'error');
    } finally {
      this.loading.set(false);
    }
  }

  async runAnalyze(): Promise<void> {
    this.analyzing.set(true);
    try {
      const unanalyzed = await this.db.getUnanalyzed();
      if (!unanalyzed.length) {
        this.showToast('분석할 항목이 없습니다.', 'info');
        return;
      }
      const results = await lastValueFrom(this.analyzeService.analyze(unanalyzed));
      await Promise.all(
        results.map(r => this.db.updateAnalyzed(r.id, { category: r.category, keywords: r.keywords }))
      );
      await this.loadData();
      this.showToast(`${results.length}개 항목 분석 완료`, 'success');
    } catch (e) {
      this.showToast('분석 오류: ' + (e as Error).message, 'error');
    } finally {
      this.analyzing.set(false);
    }
  }

  async generateProfile(): Promise<void> {
    if (!this.stats?.topKeywords.length) {
      this.showToast('키워드 없음. 먼저 분석하기를 실행하세요.', 'info');
      return;
    }
    this.profilingLoading.set(true);
    try {
      const result = await lastValueFrom(
        this.analyzeService.profile(this.stats.topKeywords.map(k => k.text))
      );
      this.profile = result;
      this.buildRadar(result);
      this.showToast('프로필이 생성되었습니다.', 'success');
    } catch (e) {
      this.showToast('프로필 생성 오류: ' + (e as Error).message, 'error');
    } finally {
      this.profilingLoading.set(false);
    }
  }

  dismissToast(id: number): void {
    this.toasts.update(ts => ts.filter(t => t.id !== id));
  }

  get periodLabel(): string {
    return this.periodLabels[this.period()];
  }

  get dominantCategory(): string {
    return this.stats?.categories[0]?.name ?? '데이터 없음';
  }

  get dominantCategoryCount(): number {
    return this.stats?.categories[0]?.count ?? 0;
  }

  get radarPeak(): string {
    if (!this.profile?.radar.length) return '분석 대기 중';
    return [...this.profile.radar].sort((a, b) => b.value - a.value)[0].axis;
  }

  private buildCharts(stats: StatsData): void {
    this.buildDonut(stats);
    this.buildCloud(stats);
    this.buildHeatmap(stats);
    this.buildLine(stats);
  }

  private buildRadar(profile: ProfileResult): void {
    this.radarData = {
      labels: profile.radar.map(r => r.axis),
      datasets: [
        {
          label: '관심사 강도',
          data: profile.radar.map(r => r.value),
          backgroundColor: 'rgba(200, 0, 223, 0.18)',
          borderColor: '#c800df',
          borderWidth: 2,
          pointBackgroundColor: '#e60076',
          pointBorderColor: '#fff',
          pointRadius: 4,
        },
      ],
    };
  }

  private buildDonut(stats: StatsData): void {
    this.donutData = {
      labels: stats.categories.map(c => c.name),
      datasets: [
        {
          data: stats.categories.map(c => c.count),
          backgroundColor: stats.categories.map(
            (_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length]
          ),
          borderWidth: 0,
          hoverOffset: 8,
        },
      ],
    };
  }

  private buildCloud(stats: StatsData): void {
    const counts = stats.topKeywords.map(k => k.count);
    const minCount = Math.min(...counts, 0);
    const maxCount = Math.max(...counts, 1);
    const range = Math.max(maxCount - minCount, 1);

    this.cloudData = stats.topKeywords.map((kw, i) => ({
      text: kw.text,
      count: kw.count,
      color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      fontSize: 14 + ((kw.count - minCount) / range) * 20,
    }));
  }

  private buildHeatmap(stats: StatsData): void {
    const maxCount = Math.max(...stats.heatmap.map(h => h.count), 1);
    this.heatmapData = {
      datasets: [
        {
          label: '방문 빈도',
          data: stats.heatmap.map(h => ({ x: h.hour, y: h.day, v: h.count })),
          backgroundColor: (ctx: any) => {
            const v = (ctx.dataset.data[ctx.dataIndex] as { v: number })?.v ?? 0;
            return `rgba(200, 0, 223, ${0.12 + (v / maxCount) * 0.8})`;
          },
          borderColor: 'rgba(255,255,255,0.72)',
          borderWidth: 1,
          width: ({ chart }: any) => {
            const area = chart.chartArea;
            return area ? Math.max((area.width / 24) - 2, 4) : 10;
          },
          height: ({ chart }: any) => {
            const area = chart.chartArea;
            return area ? Math.max((area.height / 7) - 2, 4) : 10;
          },
        },
      ],
    };
  }

  private buildLine(stats: StatsData): void {
    const allCats = [...new Set(stats.line.flatMap(d => Object.keys(d.categories)))];
    this.lineData = {
      labels: stats.line.map(d => d.date),
      datasets: allCats.map((cat, i) => ({
        label: cat,
        data: stats.line.map(d => d.categories[cat] ?? 0),
        borderColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
        backgroundColor: CATEGORY_COLORS[i % CATEGORY_COLORS.length] + '26',
        fill: false,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5,
      })),
    };
  }

  private showToast(message: string, type: Toast['type']): void {
    const id = ++this.toastId;
    this.toasts.update(ts => [...ts, { id, message, type }]);
    setTimeout(() => this.dismissToast(id), 4000);
  }
}
