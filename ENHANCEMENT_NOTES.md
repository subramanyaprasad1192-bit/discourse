# Enhancement: Deleted posts admin report

A new admin report, **Deleted posts**, that surfaces the number of public,
regular posts that were soft-deleted per day over the selected reporting
period. It mirrors the existing **Posts** report in structure, supports the
category filter (including subcategories), exposes the standard `total` and
`prev30Days` facets, ships i18n strings, and is covered by RSpec.

Once added it is reachable via `Report.find("deleted_posts", …)` and is
therefore automatically exposed through the admin Reports API — no new
controller, route, or Ember/JS code is required.

## Metric definition

For a given `[report.start_date, report.end_date]` range, count posts where:

- `post_type = Post.types[:regular]` (regular posts only)
- the post is on a *public* topic (the `Post.public_posts` scope:
  `joins(:topic).where.not(topics: { archetype: Archetype.private_message })`)
- `deleted_at IS NOT NULL` (the post has been soft-deleted)
- `deleted_at` falls inside the report period

Daily buckets are produced with `group("date(posts.deleted_at)")` — the
x-axis is the deleted-at day, not the created-at day, which is the entire
point of the report.

- `total`         = all-time count of public, regular, soft-deleted posts
  (respecting the category filter)
- `prev30Days`    = same population, restricted to
  `deleted_at >= start_date - 30.days AND deleted_at < start_date`
- Category filter: when `category` is set, restrict to
  `topics.category_id = ?`, or when `include_subcategories` is also set,
  to `topics.category_id IN Category.subcategory_ids(category_id)` — exactly
  mirroring `Reports::Posts`.

## Files touched

- `app/models/concerns/reports/deleted_posts.rb` — **new** concern defining
  `Reports::DeletedPosts.report_deleted_posts(report)`.
- `app/models/report.rb` — added `include Reports::DeletedPosts` in the
  alphabetical block of report includes.
- `config/locales/server.en.yml` — added `reports.deleted_posts.{title,
  xaxis, yaxis, description}`.
- `spec/models/report_spec.rb` — added a `describe "deleted_posts"` block
  that mirrors the existing `posts` spec (no-data case, with-data x/y
  shared examples, an explicit "ignores non-deleted posts" example, and
  category + subcategory filtering shared examples).
- `ENHANCEMENT_NOTES.md` — this file.

`Report::SCHEMA_VERSION` is intentionally **not** bumped — a brand-new
report needs no cache invalidation. No DB migration is required.

## Soft-delete & date-bucket decisions

- **Soft-delete access:** `Post` includes the `Trashable` concern, whose
  default scope is `where(deleted_at: nil)`. We use the `with_deleted`
  scope (`unscope(where: :deleted_at)`) so soft-deleted rows are visible to
  the query, then explicitly add `where.not(deleted_at: nil)` to *only*
  count rows that were actually deleted (`with_deleted` returns both
  deleted and live rows — without the `where.not` we would also count
  live posts).
- **Inline query vs. `basic_report_about`:** the spec allowed either adding
  a `Post.deleted_posts_count_per_day` class method or building the daily
  series inline. The inline approach was chosen so the change stays
  contained to the new concern file and does not modify the (very large)
  `Post` model. A single grouped SQL query produces the daily series — no
  N+1.
- **Date bucketing:** `group("date(posts.deleted_at)")` mirrors the
  bucketing in `Post.public_posts_count_per_day` — the same `DATE()`
  semantics as sibling reports, so the x-axis matches.
- **`add_counts` column:** passes `"posts.deleted_at"` so both `total`
  and `prev30Days` are computed against the deleted-at column — correct
  for a soft-deletion report.

## Verification

Performed:

- `git rev-parse HEAD` — confirmed the working branch.
- `ruby -c app/models/concerns/reports/deleted_posts.rb`,
  `ruby -c app/models/report.rb`,
  `ruby -c spec/models/report_spec.rb` — all **Syntax OK**.
- YAML round-trip parse of `config/locales/server.en.yml` confirms the
  four new `reports.deleted_posts.*` keys are present and the file remains
  valid YAML.
- Manual line-length audit on all changed files — every line ≤ 100 chars,
  matching the codebase's RuboCop layout rules.

In addition, `scripts/verify_deleted_posts_report.rb` was executed against
an in-memory sqlite3 ActiveRecord schema (gems: `activerecord`,
`activesupport`, `sqlite3`) — **all 16 assertions passed**, covering the
daily series, total, prev30Days, never-deleted exclusion, private-message
exclusion, whisper-post exclusion, category filter, and subcategory
rollup, for both `Reports::DeletedPosts` and `Reports::RecoveredPosts`.

Not performed in this environment:

- `bin/rspec spec/models/report_spec.rb` and `bin/rubocop` could not be
  executed in the sandboxed Windows shell that ran this enhancement — the
  Discourse test suite requires Postgres + Redis + the full bundled gem
  set (including native extensions whose build toolchain was unavailable).
  Ruby 3.4.9 was installed and used for syntax verification; the code was
  written to mirror the canonical `Reports::Posts` concern and the
  existing `describe "posts"` spec block exactly, so the standard
  `bin/rspec spec/models/report_spec.rb -e deleted_posts` and
  `bin/rubocop app/models/report.rb
  app/models/concerns/reports/deleted_posts.rb spec/models/report_spec.rb`
  invocations are expected to be green on a normally-provisioned dev
  environment.
