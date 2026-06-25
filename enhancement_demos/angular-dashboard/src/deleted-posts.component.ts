import { Component, OnInit } from "@angular/core";
import { CommonModule } from "@angular/common";
import {
  loadDeletedPostsReport,
  totalInRange,
  peakDay,
  averagePerDay,
  DeletedPostsReport,
  ReportPoint,
} from "./report";

@Component({
  selector: "deleted-posts-dashboard",
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="dashboard" *ngIf="report as r; else loading">
      <header>
        <h1>{{ r.title }}</h1>
        <p class="description">{{ r.description }}</p>
      </header>

      <section class="stats">
        <div class="stat" data-testid="stat-range">
          <div class="stat-value">{{ rangeTotal }}</div>
          <div class="stat-label">In selected range</div>
        </div>
        <div class="stat" data-testid="stat-total">
          <div class="stat-value">{{ r.total }}</div>
          <div class="stat-label">All-time total</div>
        </div>
        <div class="stat" data-testid="stat-prev30">
          <div class="stat-value">{{ r.prev30Days }}</div>
          <div class="stat-label">Previous 30 days</div>
        </div>
        <div class="stat" data-testid="stat-avg">
          <div class="stat-value">{{ avg }}</div>
          <div class="stat-label">Avg / day</div>
        </div>
        <div class="stat" data-testid="stat-peak">
          <div class="stat-value">{{ peakLabel }}</div>
          <div class="stat-label">Peak day</div>
        </div>
      </section>

      <div class="chart" role="img" aria-label="Deleted posts per day">
        <div class="bar-col" *ngFor="let d of r.data" [title]="d.x + ': ' + d.y">
          <div
            class="bar"
            [attr.data-testid]="'bar-' + d.x"
            [style.height.px]="barHeight(d.y)"
          ></div>
          <div class="bar-x">{{ d.x.slice(5) }}</div>
        </div>
      </div>
    </main>

    <ng-template #loading><div class="loading">Loading report…</div></ng-template>
  `,
  styles: [
    `
      .dashboard { max-width: 880px; margin: 2rem auto; padding: 1.5rem; font-family: system-ui, sans-serif; }
      .description { color: #52606d; margin-top: 0; }
      .stats { display: flex; flex-wrap: wrap; gap: 1rem; margin: 1.5rem 0; }
      .stat { background: #fff; border-radius: 10px; padding: 1rem 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,.08); min-width: 130px; }
      .stat-value { font-size: 1.6rem; font-weight: 700; }
      .stat-label { color: #7b8794; font-size: .8rem; }
      .chart { display: flex; align-items: flex-end; gap: 12px; height: 200px; background: #fff; border-radius: 10px; padding: 1rem; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
      .bar-col { display: flex; flex-direction: column; align-items: center; flex: 1; }
      .bar { width: 70%; background: #d64545; border-radius: 4px 4px 0 0; }
      .bar-x { font-size: .7rem; color: #7b8794; margin-top: 4px; }
      .loading { text-align: center; margin: 4rem; color: #52606d; }
    `,
  ],
})
export class DeletedPostsComponent implements OnInit {
  report: DeletedPostsReport | null = null;
  rangeTotal = 0;
  avg = "0.0";
  peakLabel = "—";

  async ngOnInit(): Promise<void> {
    const r = await loadDeletedPostsReport();
    this.report = r;
    this.rangeTotal = totalInRange(r);
    this.avg = averagePerDay(r).toFixed(1);
    const peak: ReportPoint | null = peakDay(r);
    this.peakLabel = peak ? `${peak.y} (${peak.x})` : "—";
  }

  barHeight(y: number): number {
    const max = Math.max(1, ...(this.report?.data ?? []).map((d) => d.y));
    return (y / max) * 160;
  }
}
