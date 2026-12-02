import api from "./api";
import { createAdminCustomerService } from "./createAdminCustomerService.js";

export const adminCustomerApi = createAdminCustomerService(api);
export { createAdminCustomerService };
