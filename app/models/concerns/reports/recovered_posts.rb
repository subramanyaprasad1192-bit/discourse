# frozen_string_literal: true

module Reports::RecoveredPosts
  extend ActiveSupport::Concern

  class_methods do
    def report_recovered_posts(report)
      category_id, include_subcategories = report.add_category_filter

      # A "recovered post" is one whose soft-deletion was undone. Discourse
      # records that as a UserHistory row with action :recover_post; the row's
      # created_at is the moment of recovery, and post_id links to the post.
      countable =
        UserHistory.where(action: UserHistory.actions[:recover_post]).where.not(post_id: nil)

      if category_id
        # Join through the post to its topic so we can filter by category.
        # Use with_deleted in case the post is deleted again later — we still
        # want the recovery event counted.
        countable =
          countable.joins(
            "INNER JOIN posts ON posts.id = user_histories.post_id " \
              "INNER JOIN topics ON topics.id = posts.topic_id",
          )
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
          "user_histories.created_at >= ? AND user_histories.created_at <= ?",
          report.start_date,
          report.end_date,
        )
        .group("date(user_histories.created_at)")
        .order("date(user_histories.created_at)")
        .count
        .each { |date, count| report.data << { x: date, y: count } }

      add_counts report, countable, "user_histories.created_at"
    end
  end
end
