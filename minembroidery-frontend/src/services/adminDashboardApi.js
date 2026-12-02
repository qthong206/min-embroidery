import api from "./api";
import { createAdminDashboardService } from "./createAdminDashboardService.js";

export const adminDashboardApi = createAdminDashboardService(api);
export { createAdminDashboardService };
