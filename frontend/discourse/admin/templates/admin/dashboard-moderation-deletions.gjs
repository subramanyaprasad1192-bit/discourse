import AdminReport from "discourse/admin/components/admin-report";
import DashboardPeriodSelector from "discourse/admin/components/dashboard-period-selector";
import PluginOutlet from "discourse/components/plugin-outlet";
import lazyHash from "discourse/helpers/lazy-hash";
import { i18n } from "discourse-i18n";

// "Moderation deletions" sub-tab. Renders the two new reports that this PR
// adds (deleted_posts, recovered_posts) using the same AdminReport component
// the other dashboard tabs already use.
export default <template>
  <div class="sections moderation-deletions">
    <PluginOutlet
      @name="admin-dashboard-moderation-deletions-top"
      @connectorTagName="div"
    />

    <div class="section-title">
      <h2>{{i18n "admin.dashboard.moderation_deletions_tab"}}</h2>

      <DashboardPeriodSelector
        @period={{@controller.period}}
        @setPeriod={{@controller.setPeriod}}
        @startDate={{@controller.startDate}}
        @endDate={{@controller.endDate}}
        @setCustomDateRange={{@controller.setCustomDateRange}}
      />
    </div>

    <div class="main-section">
      <AdminReport
        @dataSourceName="deleted_posts"
        @filters={{@controller.filters}}
        @reportOptions={{@controller.reportTableOptions}}
      />

      <AdminReport
        @dataSourceName="recovered_posts"
        @filters={{@controller.filters}}
        @reportOptions={{@controller.reportTableOptions}}
      />

      <PluginOutlet
        @name="admin-dashboard-moderation-deletions-bottom"
        @connectorTagName="div"
        @outletArgs={{lazyHash filters=@controller.filters}}
      />
    </div>
  </div>
</template>
