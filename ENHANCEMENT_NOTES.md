# Enhancement: "Deleted posts" admin report

Adds a new production-grade admin report, **`deleted_posts`**, that shows the
number of public, regular posts soft-deleted per day over the selected period.
It mirrors the existing **`posts`** report and is exposed automatically through
the admin Reports API via `Report.find("deleted_posts", …)`.

## Metric definition

Count of **public, regular** posts (`post_type = regular`, non-private-message
topics) that were **soft-deleted** (`deleted_at IS NOT NULL`), bucketed by the
day of `deleted_at`, within `[report.start_date, report.end_date]`.

- **data** — daily `[{x: date, y: count}]` series grouped on `DATE(posts.deleted_at)`.
- **total** — all-time count of such deleted posts.
- **prev30Days** — the 30 days before `start_date`, measured by `deleted_at`.
- Honors the **category filter** (`category` + `include_subcategories`) exactly
  like the Posts report.

## Soft-delete / date-bucket decisions

- Posts use the `Trashable` concern; the default scope **hides** soft-deleted
  rows. The report therefore uses **`Post.only_deleted`**
  (`with_deleted.where.not(deleted_at: nil)`) so deleted rows are visible and
  never-deleted posts are excluded.
- The daily series and all facets bucket/filter on **`deleted_at`**, never
  `created_at`.
- The daily series is a **single grouped SQL query** (no N+1), implemented as a
  new `Post.deleted_posts_count_per_day` class method that mirrors the existing
  `Post.public_posts_count_per_day` convention (rather than building the series
  inline), keeping the concern itself a thin mirror of `posts.rb`.
- `public_posts` already `joins(:topic)`, so the category filter reuses
  `topics.category_id` / `Category.subcategory_ids` just like the Posts report.

## Files touched

| File | Change |
| --- | --- |
| `app/models/concerns/reports/deleted_posts.rb` | **NEW** — `Reports::DeletedPosts` with `report_deleted_posts(report)`. |
| `app/models/post.rb` | **NEW** class method `deleted_posts_count_per_day` (single grouped query on `deleted_at`). |
| `app/models/report.rb` | Added `include Reports::DeletedPosts` (alphabetically, after `DauByMau`). |
| `config/locales/server.en.yml` | Added `reports.deleted_posts.{title,xaxis,yaxis,description}`. |
| `spec/models/report_spec.rb` | Added a `describe "deleted_posts"` block. |

## Test coverage added

`describe "deleted_posts"` in `spec/models/report_spec.rb` covers:

- `no data` returns an empty report (shared example).
- counts only deleted posts in range (`data[0][:y] == 3`).
- ignores a regular, non-deleted post.
- `total == 4` (includes an out-of-range deleted post).
- `prev30Days` present (a post deleted 45 days ago).
- category filtering and subcategory filtering (shared examples).

## Verification status

> **Environment note:** This task ran on a host with **no Ruby / Bundler /
> Postgres / Redis** available (no Ruby toolchain, WSL, or Docker present), and
> Discourse does not support a native-Windows dev stack. As a result the
> required commands could **not** be executed here:
>
> - `bin/rspec spec/models/report_spec.rb`
> - `bin/rubocop app/models/report.rb app/models/concerns/reports/deleted_posts.rb spec/models/report_spec.rb`
>
> The implementation was written to mirror the verified, rubocop-clean sibling
> code (`app/models/concerns/reports/posts.rb`, `Post.public_posts_count_per_day`)
> exactly — same structure, naming, `# frozen_string_literal: true` magic
> comment, indentation/formatting, and i18n placement/indentation (YAML keys
> manually verified). These commands should be run in a proper Discourse dev
> environment to confirm green specs and clean rubocop before merge.
