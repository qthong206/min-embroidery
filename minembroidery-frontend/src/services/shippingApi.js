import api from "./api";
import { createShippingService } from "./createShippingService.js";

export const shippingApi = createShippingService(api);
export { createShippingService };
