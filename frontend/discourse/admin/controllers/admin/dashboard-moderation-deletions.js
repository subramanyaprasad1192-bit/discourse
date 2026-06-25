import AdminDashboardTabController from "../admin-dashboard-tab";

// Controller for the "Moderation deletions" dashboard sub-tab. Extends the
// shared AdminDashboardTabController so it gets `period`, `startDate`,
// `endDate`, `filters`, `setPeriod`, `setCustomDateRange` for free — same
// surface as the General / Moderation / Security tabs.
export default class AdminDashboardModerationDeletionsController extends AdminDashboardTabController {
  reportTableOptions = {
    table: {
      total: false,
      perPage: 10,
    },
  };
}
