# frozen_string_literal: true

module Reports::DeletedPosts
  extend ActiveSupport::Concern

  class_methods do
    def report_deleted_posts(report)
      category_id, include_subcategories = report.add_category_filter

      countable =
        Post
          .with_deleted
          .public_posts
          .where(post_type: Post.types[:regular])
          .where.not(deleted_at: nil)

      if category_id
        if include_subcategories
          countable =
            countable.where(
              "topics.category_id IN (?)",
              Category.subcategory_ids(category_id),
            )
        else
          countable = countable.where("topics.category_id = ?", category_id)
        end
      end

      report.data = []
      countable
        .where(
          "posts.deleted_at >= ? AND posts.deleted_at <= ?",
          report.start_date,
          report.end_date,
        )
        .group("date(posts.deleted_at)")
        .order("date(posts.deleted_at)")
        .count
        .each { |date, count| report.data << { x: date, y: count } }

      add_counts report, countable, "posts.deleted_at"
    end
  end
end
