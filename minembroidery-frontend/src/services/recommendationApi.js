import api from "./api";
import { createRecommendationService } from "./createRecommendationService";

export const recommendationApi = createRecommendationService(api);
