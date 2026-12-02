# Mẫu chấm mức liên quan của Top 5 gợi ý

Đây là **phiếu trống cho người đánh giá độc lập**. Không có điểm mẫu hoặc điểm do hệ thống tự điền.

## Cách chuẩn bị và chấm

1. Chọn các trường hợp đã xác định trước (ví dụ sáu controlled scenarios và các profile synthetic). Gắn mã case, lưu lịch sử sở thích/mua và Top 5 của từng cấu hình. Đánh dấu rõ controlled/synthetic; không gọi là khách hàng thật.
2. Mỗi người đánh giá nhận cùng mô tả lịch sử, tên/danh mục/mô tả từng sản phẩm gợi ý. **Ẩn cấu hình A/B/C, hạng gợi ý, cosine và similarity %** khi chấm để giảm thiên lệch. Đảo thứ tự sản phẩm nếu có thể; giữ mã ẩn để ghép kết quả sau.
3. Ít nhất hai người chấm độc lập từng cặp *lịch sử–sản phẩm*. Chấm riêng bốn tiêu chí dưới đây từ 1 đến 5. Nếu thông tin không đủ, ghi `N/A` và lý do, không dùng 0.
4. Sau khi thu phiếu, ghép mã sản phẩm/cấu hình, báo cáo số cặp hợp lệ, trung bình hoặc trung vị mỗi tiêu chí theo cấu hình và mức chênh giữa hai người chấm. Nêu các cặp bất đồng lớn để thảo luận; không sửa điểm của người chấm chỉ để làm đẹp kết quả.

| Điểm | Ý nghĩa chung |
| ---: | --- |
| 1 | Hầu như không liên quan hoặc trái rõ với sở thích đã cho. |
| 2 | Liên quan yếu; chỉ có một nét chung không quan trọng. |
| 3 | Liên quan một phần; có ít nhất một lý do hợp lý nhưng còn khác biệt đáng kể. |
| 4 | Khá phù hợp; cùng chủ đề, loại hoặc mục đích ở mức hữu ích. |
| 5 | Rất phù hợp; khớp rõ nhu cầu thể hiện trong lịch sử. |

**Chủ đề/họa tiết:** so nội dung hình thêu (Đức Mẹ, thánh giá, hoa, màu sắc...). **Loại sản phẩm:** tranh, thiệp, kẹp tóc, đồng hồ, bookmark...; khác loại không tự động là không liên quan. **Mục đích sử dụng:** trang trí, phụ kiện, quà tặng, đồ lưu niệm... **Tổng thể:** nhận định chung từ cả ba góc nhìn, không bắt buộc là trung bình số học của ba điểm trên. Ghi lý do ngắn khi điểm tổng thể khác nhiều các điểm thành phần.

## Bảng điền cho từng người đánh giá

Người đánh giá (mã ẩn danh): ________  Ngày: ________  Bộ case/phiên bản catalog: ________

| Mã case | Loại dữ liệu | Mã sản phẩm ẩn | Tên sản phẩm | Chủ đề/họa tiết 1–5 | Loại sản phẩm 1–5 | Mục đích 1–5 | Tổng thể 1–5 | Lý do ngắn / N/A |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
|  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |

Lưu bảng ánh xạ mã sản phẩm ẩn ↔ product ID/config/rank riêng, chỉ mở sau khi đã nhận đủ phiếu. Khi báo cáo, tách kết quả controlled, synthetic và (nếu có) khách thật; không diễn giải điểm chấm thủ công thành purchase probability.
