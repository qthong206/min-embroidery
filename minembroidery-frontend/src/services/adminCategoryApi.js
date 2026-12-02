import api from "./api";
import { createAdminCategoryService } from "./createAdminCategoryService.js";

export const adminCategoryApi = createAdminCategoryService(api);
export { createAdminCategoryService };
