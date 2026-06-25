import { TestBed, ComponentFixture } from "@angular/core/testing";
import { DeletedPostsComponent } from "./deleted-posts.component";
import { sampleDeletedPostsReport } from "./report";

describe("DeletedPostsComponent", () => {
  let fixture: ComponentFixture<DeletedPostsComponent>;

  beforeEach(async () => {
    // Stub fetch so the loader returns the known sample payload (mirrors the
    // real /admin/reports/deleted_posts.json response shape).
    spyOn(window, "fetch").and.resolveTo({
      ok: true,
      json: async () => ({ report: sampleDeletedPostsReport }),
    } as Response);

    await TestBed.configureTestingModule({
      imports: [DeletedPostsComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DeletedPostsComponent);
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
  });

  it("creates the component", () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it("renders the report title", () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector("h1")?.textContent).toContain("Deleted posts");
  });

  it("renders all-time total and prev30Days stats", () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="stat-total"]')?.textContent).toContain("142");
    expect(el.querySelector('[data-testid="stat-prev30"]')?.textContent).toContain("38");
  });

  it("computes the in-range total (41)", () => {
    expect(fixture.componentInstance.rangeTotal).toBe(41);
  });

  it("renders one bar per day", () => {
    const el: HTMLElement = fixture.nativeElement;
    const bars = el.querySelectorAll(".bar");
    expect(bars.length).toBe(7);
  });

  it("labels the peak day", () => {
    expect(fixture.componentInstance.peakLabel).toBe("11 (2026-06-24)");
  });
});
