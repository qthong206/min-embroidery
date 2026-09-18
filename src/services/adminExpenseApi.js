import api from "./api";
import { createAdminExpenseService } from "./createAdminExpenseService.js";

export const adminExpenseApi = createAdminExpenseService(api);
export { createAdminExpenseService };
