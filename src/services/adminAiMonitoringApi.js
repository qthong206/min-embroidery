import api from "./api";
import { createAdminAiMonitoringService } from "./createAdminAiMonitoringService.js";

export const adminAiMonitoringApi = createAdminAiMonitoringService(api);
