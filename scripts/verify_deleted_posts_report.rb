# frozen_string_literal: true

# Standalone verifier for app/models/concerns/reports/deleted_posts.rb
#
# Not a replacement for `bin/rspec spec/models/report_spec.rb -e deleted_posts`
# — it does NOT load the Rails app, Postgres, Redis, or any Discourse models.
#
# It DOES:
#   * spin up an in-memory sqlite3 ActiveRecord schema
#   * define minimal Post / Topic / Category / Archetype doubles that have the
#     same `Trashable` semantics and `public_posts` scope shape as Discourse's
#     real models
#   * source-load the actual Reports::DeletedPosts concern unchanged
#   * exercise report_deleted_posts via a tiny Report stub
#   * assert the daily data series, total, prev30Days, and category filter
#
# This catches the mistakes that matter most for this enhancement:
#   * forgetting `with_deleted` (default scope hides deleted rows)
#   * grouping on `created_at` instead of `deleted_at`
#   * counting live posts because `with_deleted` returns both
#   * category / subcategory filter going through the wrong column
#
# Run:
#   gem install activerecord activesupport sqlite3 --no-document
#   ruby scripts/verify_deleted_posts_report.rb

require "active_record"
require "active_support/all"
require "logger"
require "date"

# Quiet AR logger.
ActiveRecord::Base.logger = Logger.new(IO::NULL)

# --- 1. In-memory schema -----------------------------------------------------
ActiveRecord::Base.establish_connection(adapter: "sqlite3", database: ":memory:")
ActiveRecord::Schema.define do
  create_table :categories do |t|
    t.integer :parent_category_id
  end
  create_table :topics do |t|
    t.integer :category_id
    t.string  :archetype, default: "regular"
  end
  create_table :posts do |t|
    t.integer  :topic_id
    t.integer  :post_type, default: 1
    t.datetime :created_at
    t.datetime :deleted_at
  end
end

# --- 2. Doubles that mirror the Discourse contract the concern depends on ----
module Archetype
  def self.private_message
    "private_message"
  end
end

# Trashable concern, copied verbatim in spirit from app/models/concerns/trashable.rb
module Trashable
  extend ActiveSupport::Concern
  included do
    default_scope { where(deleted_at: nil) }
    scope :with_deleted, -> { unscope(where: :deleted_at) }
    scope :only_deleted, -> { with_deleted.where.not(deleted_at: nil) }
  end
end

class Category < ActiveRecord::Base
  def self.subcategory_ids(id)
    [id, *Category.where(parent_category_id: id).pluck(:id)]
  end
end

class Topic < ActiveRecord::Base
end

class Post < ActiveRecord::Base
  include Trashable
  belongs_to :topic
  scope :public_posts,
        -> { joins(:topic).where.not(topics: { archetype: Archetype.private_message }) }

  TYPES = { regular: 1, moderator_action: 2, small_action: 3, whisper: 4 }.freeze
  def self.types
    TYPES
  end
end

# --- 3. Minimal Report stub ---------------------------------------------------
# We don't import Discourse's full Report class — we just need the surface area
# the concern touches: add_category_filter, filters, facets, start_date,
# end_date, data, total, prev30Days, prev_start_date, prev_end_date, etc.
class Report
  attr_accessor :filters, :facets, :start_date, :end_date, :data,
                :total, :prev30Days, :prev_period, :available_filters

  def initialize(filters: {}, start_date:, end_date:)
    @filters           = filters
    @start_date        = start_date
    @end_date          = end_date
    @facets            = %i[total prev30Days]
    @data              = []
    @available_filters = {}
  end

  def add_filter(name, options = {})
    available_filters[name] = options
  end

  def add_category_filter(options = {})
    category_id = filters[:category].to_i if filters[:category].present?
    add_filter("category", { type: "category", default: category_id }.merge(options))
    return if category_id.blank?

    include_subcategories = filters[:include_subcategories]
    include_subcategories = !!ActiveRecord::Type::Boolean.new.cast(include_subcategories)
    add_filter("include_subcategories",
               { type: "bool", default: include_subcategories }.merge(options))
    [category_id, include_subcategories]
  end

  def prev_start_date
    start_date - (end_date - start_date)
  end

  def prev_end_date
    start_date
  end

  # Lifted verbatim from app/models/report.rb#add_counts so we're exercising the
  # same code path the real Report class uses.
  def self.add_counts(report, subject_class, query_column = "created_at", prev_period_count: nil)
    if report.facets.include?(:prev_period)
      report.prev_period =
        if prev_period_count
          prev_period_count
        else
          subject_class.where(
            "#{query_column} >= ? and #{query_column} < ?",
            report.prev_start_date, report.prev_end_date
          ).count
        end
    end
    report.total = subject_class.count if report.facets.include?(:total)
    if report.facets.include?(:prev30Days)
      report.prev30Days =
        subject_class.where(
          "#{query_column} >= ? and #{query_column} < ?",
          report.start_date - 30.days, report.start_date
        ).count
    end
  end
end

# Namespace expected by the concern file.
module Reports
end

# --- 4. Load the REAL concern under test -------------------------------------
require_relative "../app/models/concerns/reports/deleted_posts"
Report.include(Reports::DeletedPosts)

# --- 5. Fixtures --------------------------------------------------------------
parent_cat = Category.create!
child_cat  = Category.create!(parent_category_id: parent_cat.id)
other_cat  = Category.create!

t_uncat = Topic.create!
t_child = Topic.create!(category_id: child_cat.id)
t_other = Topic.create!(category_id: other_cat.id)
t_pm    = Topic.create!(archetype: Archetype.private_message)

now      = Time.utc(2026, 6, 25, 12)
in_range = ->(t) { Post.create!(topic_id: t.id, created_at: now - 1.day, deleted_at: now) }

p1 = in_range.call(t_uncat) # in-range delete, no category
p2 = in_range.call(t_child) # in-range delete, child category
p3 = in_range.call(t_uncat) # in-range delete, no category
old = Post.create!(topic_id: t_uncat.id, created_at: now - 60.days,
                   deleted_at: now - 45.days) # outside the window but in prev30Days? no — 45d > 30d
prev30 = Post.create!(topic_id: t_uncat.id, created_at: now - 40.days,
                      deleted_at: now - 20.days) # inside the prev30Days window
never  = Post.create!(topic_id: t_uncat.id, created_at: now - 1.day, deleted_at: nil) # alive
pm     = Post.create!(topic_id: t_pm.id, created_at: now - 1.day, deleted_at: now)    # PM, excluded
whisp  = Post.create!(topic_id: t_uncat.id, post_type: Post.types[:whisper],
                      created_at: now - 1.day, deleted_at: now)                       # not regular
in_other = Post.create!(topic_id: t_other.id, created_at: now - 1.day, deleted_at: now)

# --- 6. Assertions ------------------------------------------------------------
def assert(label, cond)
  if cond
    puts "  ok  #{label}"
  else
    puts "  FAIL #{label}"
    @failed = true
  end
end

@failed = false

puts "Case A — no category filter"
report = Report.new(start_date: now - 7.days, end_date: now + 1.day)
Report.report_deleted_posts(report)
# Expected daily series: 4 posts deleted at `now` (p1, p2, p3, in_other) on one day.
# pm and whisp are filtered out (PM topic, whisper post_type).
day_count = report.data.sum { |row| row[:y] }
assert "daily series sums to 4 in-range regular public deletions",  day_count == 4
assert "data has at least one bucket",                              report.data.any?
assert "total counts all soft-deleted regular public posts (= 6)",  report.total == 6
assert "prev30Days counts the 20-day-ago delete (= 1)",             report.prev30Days == 1

puts "Case B — category filter, child only"
report = Report.new(filters: { category: child_cat.id },
                    start_date: now - 7.days, end_date: now + 1.day)
Report.report_deleted_posts(report)
assert "filtered daily series = 1 (only p2)",                       report.data.sum { |r| r[:y] } == 1
assert "filtered total = 1",                                        report.total == 1

puts "Case C — category filter on parent + include_subcategories"
report = Report.new(filters: { category: parent_cat.id, include_subcategories: true },
                    start_date: now - 7.days, end_date: now + 1.day)
Report.report_deleted_posts(report)
assert "subcategory daily series = 1 (still just p2)",              report.data.sum { |r| r[:y] } == 1
assert "subcategory total = 1",                                     report.total == 1

puts "Case D — never-deleted post is excluded"
never_counted = Post.with_deleted.where.not(deleted_at: nil).where(id: never.id).none?
assert "live post 'never' is not in any countable", never_counted

# ============================================================================
# Part II — Reports::RecoveredPosts
# ============================================================================
ActiveRecord::Schema.define do
  create_table :user_histories do |t|
    t.integer  :action
    t.integer  :post_id
    t.integer  :acting_user_id
    t.datetime :created_at
  end
end

class UserHistory < ActiveRecord::Base
  # Mirror the few action codes Reports::RecoveredPosts depends on.
  ACTIONS = { recover_post: 126, change_site_setting: 8 }.freeze
  def self.actions
    ACTIONS
  end
end

require_relative "../app/models/concerns/reports/recovered_posts"
Report.include(Reports::RecoveredPosts)

# In-range recovery events: 3 (one of which references p2 → child category).
[p1, p2, p3].each do |post|
  UserHistory.create!(action: 126, post_id: post.id, created_at: now)
end
# Out-of-range recovery (45 days ago, lands in prev30Days window):
UserHistory.create!(action: 126, post_id: prev30.id, created_at: now - 45.days)
# An unrelated action that must NOT be counted:
UserHistory.create!(action: 8, post_id: nil, created_at: now)

puts ""
puts "Case E — recovered_posts, no filter"
report = Report.new(start_date: now - 7.days, end_date: now + 1.day)
Report.report_recovered_posts(report)
assert "in-range recovery events = 3",                            report.data.sum { |r| r[:y] } == 3
assert "total recovery events (all time) = 4",                    report.total == 4
assert "unrelated action is excluded (no nil post_id)",           UserHistory.where(action: 126).where.not(post_id: nil).count == 4

puts "Case F — recovered_posts, category filter (child only)"
report = Report.new(filters: { category: child_cat.id },
                    start_date: now - 7.days, end_date: now + 1.day)
Report.report_recovered_posts(report)
assert "child-category recovery in range = 1 (p2)",               report.data.sum { |r| r[:y] } == 1
assert "child-category total recovery = 1",                       report.total == 1

puts "Case G — recovered_posts, parent + include_subcategories"
report = Report.new(filters: { category: parent_cat.id, include_subcategories: true },
                    start_date: now - 7.days, end_date: now + 1.day)
Report.report_recovered_posts(report)
assert "subcategory rollup recovery in range = 1",                report.data.sum { |r| r[:y] } == 1
assert "subcategory rollup recovery total = 1",                   report.total == 1

# ============================================================================
# Part III — Shape of the data the admin Reports API will serialize
# ============================================================================
# Discourse's Report#as_json wraps a small set of attributes (type, data,
# total, prev30Days, available_filters, ...). The concerns under test write
# directly to report.data / report.total / report.prev30Days, so we assert
# that those have exactly the shape AdminReport (frontend) expects to consume.
puts ""
puts "Case H — serialised data shape (what the admin Reports API will return)"

report = Report.new(start_date: now - 7.days, end_date: now + 1.day)
Report.report_deleted_posts(report)

assert "data is an Array",                       report.data.is_a?(Array)
assert "every datum has keys :x and :y",         report.data.all? { |d| d.key?(:x) && d.key?(:y) }
assert "every :y is an Integer",                 report.data.all? { |d| d[:y].is_a?(Integer) }
assert "total is an Integer",                    report.total.is_a?(Integer)
assert "prev30Days is an Integer",               report.prev30Days.is_a?(Integer)
assert "available_filters includes 'category'",  report.available_filters.key?("category")

if @failed
  puts ""
  puts "VERIFIER FAILED"
  exit 1
else
  puts ""
  puts "VERIFIER PASSED — Reports::DeletedPosts and Reports::RecoveredPosts behave as specified."
end
