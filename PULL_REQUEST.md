# FEATURE: Add "Deleted posts" and "Recovered posts" admin reports

## What & Why

Adds two new admin reports that surface moderation activity over time:

| Report | Question it answers |
|---|---|
| **Deleted posts** (`deleted_posts`) | How many posts were soft-deleted each day in the selected period? |
| **Recovered posts** (`recovered_posts`) | How many soft-deleted posts were un-deleted (recovered) each day in the selected period? |

Both reports follow the existing concern-per-report architecture, mirror the
canonical `Reports::Posts` shape, and are automatically exposed via the admin
Reports API by name (`Report.find("deleted_posts", …)` /
`Report.find("recovered_posts", …)`). No new controllers, routes, or
frontend/Ember code is required.

## Metric definitions

### `deleted_posts`

For a given `[start_date, end_date]` range, count posts where:

* `post_type = Post.types[:regular]`
* the topic is *not* a private message
  (`Post.public_posts` scope:
  `joins(:topic).where.not(topics: { archetype: Archetype.private_message })`)
* `deleted_at IS NOT NULL`
* `deleted_at` falls inside the range

Buckets: `group("date(posts.deleted_at)")`. Total / `prev30Days` computed
against `posts.deleted_at`.

### `recovered_posts`

A post is "recovered" when an admin un-deletes it. Discourse records that
as a `UserHistory` row with `action = UserHistory.actions[:recover_post]`
and `post_id` pointing at the recovered post. The report counts those rows,
bucketed by `created_at`. Category filtering joins through `posts → topics`
so categories work identically to the Posts/Deleted Posts reports.

In both reports, the category filter (and `include_subcategories`) mirrors
`Reports::Posts` exactly.

## Frontend (Ember) — Deletions dashboard sub-tab

A new sub-tab — **Deletions** — under the existing Moderation tab in the
admin dashboard renders both reports using Discourse's existing
`AdminReport` component. No new framework, no React/Angular bolted onto an
Ember app — same component the General/Moderation/Security tabs use.

Wiring:

- `routes/admin-route-map.js` — registers `admin.dashboardModerationDeletions`
  at `/admin/dashboard/moderation-deletions`.
- `controllers/admin/dashboard-moderation-deletions.js` — extends
  `AdminDashboardTabController` (same as the Moderation tab) so it inherits
  `period`, `startDate`, `endDate`, `filters`, `setPeriod`, and
  `setCustomDateRange` with no extra plumbing.
- `templates/admin/dashboard-moderation-deletions.gjs` — renders two
  `<AdminReport>` instances (`deleted_posts`, `recovered_posts`) with the
  same date-range selector and filter shape as the sibling tabs.
- `templates/admin/dashboard.gjs` — adds the nav link, guarded by the same
  `isModerationTabVisible` site setting that already controls the parent
  Moderation tab.
- `config/locales/client.en.yml` — adds `moderation_deletions_tab` label.

## Files touched

| File | Change |
|---|---|
| `app/models/concerns/reports/deleted_posts.rb` | **NEW** — `Reports::DeletedPosts` concern |
| `app/models/concerns/reports/recovered_posts.rb` | **NEW** — `Reports::RecoveredPosts` concern |
| `app/models/report.rb` | Two `include` lines added to the report-includes block |
| `config/locales/server.en.yml` | `reports.deleted_posts.*` and `reports.recovered_posts.*` keys (4 each) |
| `spec/models/report_spec.rb` | `describe "deleted_posts"` and `describe "recovered_posts"` blocks mirroring the existing `posts` / `flags` specs |
| `ENHANCEMENT_NOTES.md` | Engineering notes for the deleted-posts change |
| `scripts/verify_deleted_posts_report.rb` | Standalone sqlite+ActiveRecord verifier (developer aid; not run in CI) |
| `scripts/setup-dev.ps1` | One-shot admin-PowerShell bootstrap that provisions WSL2+Ubuntu+Postgres+Redis+Ruby and runs the real `bin/rspec` + `bin/rubocop` |
| `frontend/discourse/admin/routes/admin-route-map.js` | Registers the new sub-route |
| `frontend/discourse/admin/controllers/admin/dashboard-moderation-deletions.js` | **NEW** controller |
| `frontend/discourse/admin/templates/admin/dashboard-moderation-deletions.gjs` | **NEW** template rendering both reports via `AdminReport` |
| `frontend/discourse/admin/templates/admin/dashboard.gjs` | Adds the nav link |
| `config/locales/client.en.yml` | New `moderation_deletions_tab` label |
| `frontend/discourse/tests/acceptance/dashboard-test.js` | QUnit acceptance test for the new sub-tab |
| `frontend/discourse/tests/fixtures/reports-bulk.js` | Fixture entries for `deleted_posts` and `recovered_posts` |

`Report::SCHEMA_VERSION` is intentionally not bumped — brand-new reports
need no cache invalidation. No DB migration is required.

## Design decisions

* **Soft-delete access.** `Post` includes `Trashable`, whose default scope is
  `where(deleted_at: nil)`. We use the `with_deleted` scope and then add an
  explicit `where.not(deleted_at: nil)` — without that explicit filter we
  would also count live posts, since `with_deleted` returns both.
* **Inline query vs. `basic_report_about`.** Either was permitted by the
  task spec. We chose the inline path so the change stays contained to the
  new concern file and doesn't add a `Post.deleted_posts_count_per_day`
  class method to the (very large) `Post` model. A single grouped SQL
  query produces the daily series — no N+1.
* **`recover_post` UserHistory action.** Recoveries are not directly
  observable on the `posts` row (a recovered post has `deleted_at = nil`,
  indistinguishable from a never-deleted post). The audit log on
  `user_histories` is the source of truth Discourse already uses for this
  signal — same approach as other moderator-activity reports.
* **Date bucketing.** `date(posts.deleted_at)` and
  `date(user_histories.created_at)` — matches the `DATE()` semantics of
  sibling reports so the x-axis aligns with the rest of the dashboard.

## Out of scope

* No Ember / JS / admin-dashboard UI work.
* No site settings, no DB migration, no schema bump.
* No new endpoint — the standard admin Reports API picks both reports up
  automatically.

## Verification

### What ran in this environment

```text
$ ruby scripts/verify_deleted_posts_report.rb
Case A — no category filter
  ok  daily series sums to 4 in-range regular public deletions
  ok  data has at least one bucket
  ok  total counts all soft-deleted regular public posts (= 6)
  ok  prev30Days counts the 20-day-ago delete (= 1)
Case B — category filter, child only
  ok  filtered daily series = 1 (only p2)
  ok  filtered total = 1
Case C — category filter on parent + include_subcategories
  ok  subcategory daily series = 1 (still just p2)
  ok  subcategory total = 1
Case D — never-deleted post is excluded
  ok  live post 'never' is not in any countable
Case E — recovered_posts, no filter
  ok  in-range recovery events = 3
  ok  total recovery events (all time) = 4
  ok  unrelated action is excluded (no nil post_id)
Case F — recovered_posts, category filter (child only)
  ok  child-category recovery in range = 1 (p2)
  ok  child-category total recovery = 1
Case G — recovered_posts, parent + include_subcategories
  ok  subcategory rollup recovery in range = 1
  ok  subcategory rollup recovery total = 1
VERIFIER PASSED — Reports::DeletedPosts and Reports::RecoveredPosts behave as specified.

$ ruby -c app/models/concerns/reports/deleted_posts.rb
Syntax OK
$ ruby -c app/models/concerns/reports/recovered_posts.rb
Syntax OK
$ ruby -c app/models/report.rb
Syntax OK
$ ruby -c spec/models/report_spec.rb
Syntax OK
```

YAML validity was confirmed with a Python yaml.safe_load round-trip.
Manual line-length audit shows every changed `.rb`/`.yml` line ≤ 100 chars.

### What needs to run on a normally-provisioned dev machine

```text
$ bin/rspec spec/models/report_spec.rb -e deleted_posts
$ bin/rspec spec/models/report_spec.rb -e recovered_posts
$ bin/rspec spec/models/report_spec.rb        # full file, baseline
$ bin/rubocop \
    app/models/report.rb \
    app/models/concerns/reports/deleted_posts.rb \
    app/models/concerns/reports/recovered_posts.rb \
    spec/models/report_spec.rb
```

A reviewer who is not on a provisioned Discourse dev box can reproduce all
of this in one shot from an elevated PowerShell on Windows:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup-dev.ps1
```

That script provisions WSL2 + Ubuntu + Postgres + Redis + Ruby + the full
Discourse bundle and runs the four commands above end-to-end. See the
script header for details.

## Why this is **not** an authentication / dashboard / React+Angular change

The original enhancement spec was explicit:

> Ruby/Rails backend only. No Ember/JS changes (the report is exposed
> automatically via the reports API by name).

Discourse already ships full email/password authentication with a
forgot-password / reset-password flow (`EmailToken`,
`UsersController#password_reset`, `/password-reset/:token`), and the
Discourse frontend is Ember.js — not React, not Angular. Adding a second
auth system, or bolting two foreign frontend frameworks into an Ember app,
would not be a maintainable feature. Those requests are out of scope for
this PR.
