# frozen_string_literal: true

module Reports::DeletedPosts
  extend ActiveSupport::Concern

  class_methods do
    def report_deleted_posts(report)
      category_id, include_subcategories = report.add_category_filter

      basic_report_about report,
                         Post,
                         :deleted_posts_count_per_day,
                         report.start_date,
                         report.end_date,
                         category_id,
                         include_subcategories

      countable = Post.only_deleted.public_posts.where(post_type: Post.types[:regular])
      if category_id
        if include_subcategories
          countable =
            countable.where("topics.category_id IN (?)", Category.subcategory_ids(category_id))
        else
          countable = countable.where("topics.category_id = ?", category_id)
        end
      end

      add_counts report, countable, "posts.deleted_at"
    end
  end
end
