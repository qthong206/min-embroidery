# Demo Home Recommendation với cấu hình C

Mục tiêu: trình diễn C (`alpha=1.0`, `beta=0.0`) trên **backend demo/dev**, giữ nguyên source và production config. B (`0.95/0.05`) là phương án so sánh. Không bật backfill hoặc evaluation runner chỉ để demo API.

## Cách bật

1. Trước khi chạy, ghi lại giá trị hiện tại của `RECOMMENDATION_RANKING_ALPHA` và `RECOMMENDATION_RANKING_BETA` trong **Run Configuration của backend demo**. Nếu chưa đặt, `application.properties` dùng mặc định `0.85` và `0.15`.
2. Chỉ tại Run Configuration của backend demo, đặt `RECOMMENDATION_RANKING_ALPHA=1.0` và `RECOMMENDATION_RANKING_BETA=0.0`. Không sửa file config dùng chung, không đặt biến toàn hệ thống/production. `RecommendationProperties` chuẩn hóa tổng hai trọng số; cặp 1.0/0.0 được chấp nhận.
3. Khởi động lại backend demo để Spring đọc biến môi trường mới. Đảm bảo kết nối tới DB demo/dev được phép, không phải production. Kiểm tra `RECOMMENDATION_EMBEDDING_BACKFILL=false` và `RECOMMENDATION_EVALUATION_ENABLED=false`; không cần gọi Gemini nếu persisted embeddings còn valid.
4. Với user có VIEW/PURCHASE history và embedding hợp lệ, gọi `GET /api/recommendations` bằng phiên đăng nhập được cấp quyền. Trình bày rằng `RecommendationService.recommend` dùng Home user vector, xếp hạng với semantic weight 1.0, popularity weight 0.0 và vẫn trừ `0.05` cho sản phẩm đã mua. API không xuất score/alpha/beta; xác minh cấu hình qua Run Configuration và kết quả/log backend (`engine=HYBRID_AI` ở DEBUG nếu bật), không suy ra từ thứ tự Top 5 một mình.
5. Có thể đổi riêng Run Configuration demo sang B (`0.95/0.05`) rồi restart để so sánh trên **cùng user và catalog**. Đây chỉ là phép trình diễn, không thay kết quả strict temporal đã xuất.

## Cold-start và khôi phục

- Guest hoặc user không có preference vector usable vẫn đi `RuleBasedRecommendationBaseline`. Beta=0 **không tắt fallback** và không xóa tín hiệu popularity trong baseline. Product Detail thiếu embedding sản phẩm đang xem cũng fallback như trước.
- Sau demo, khôi phục **đúng hai giá trị đã ghi ở bước 1** (hoặc xóa hai override để trở về mặc định `0.85/0.15`) rồi restart backend demo. Kiểm tra lại Run Configuration. Không đụng cấu hình production.

Nguồn code: `src/main/resources/application.properties`, `RecommendationProperties`, `RecommendationService`, `RecommendationRankingService`, `RuleBasedRecommendationBaseline` trong `minembroidery-backend`.
