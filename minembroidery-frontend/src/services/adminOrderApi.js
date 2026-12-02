import api from "./api";
import { createAdminOrderService } from "./createAdminOrderService.js";

export const adminOrderApi = createAdminOrderService(api);
export { createAdminOrderService };
