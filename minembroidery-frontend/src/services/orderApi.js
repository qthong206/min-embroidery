import api from "./api";
import { createOrderService } from "./createOrderService.js";

export const orderApi = createOrderService(api);
export { createOrderService };
