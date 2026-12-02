# Đánh giá hệ thống gợi ý Hybrid AI — MIN EMBROIDERY

*Báo cáo phục vụ luận văn; dữ liệu và kết quả tính đến 12/10/2026. K = 5. Các phép thử mô phỏng không đại diện cho hành vi khách hàng thật.*

## 1. Phương pháp gợi ý

Mỗi sản phẩm được biểu diễn bằng văn bản chuẩn hóa gồm **tên, danh mục, mô tả**. `ProductEmbeddingService` tạo `contentHash` SHA-256, dùng `GeminiEmbeddingProvider` với model `gemini-embedding-001` để nhận vector 3.072 chiều, rồi lưu trong `product_embeddings`. Khi đọc gợi ý, hệ thống chỉ lấy embedding hợp lệ đã lưu; không gọi Gemini cho từng request.

Ở Home, `UserPreferenceService` tạo vector sở thích từ VIEW và sản phẩm thuộc đơn COMPLETED. Trọng số VIEW là `1 × timeDecay`; PURCHASE là `3 × quantity × timeDecay`, với chu kỳ giảm một nửa 30 ngày. Vector người dùng là trung bình có trọng số của các vector sản phẩm trong lịch sử. `RecommendationCandidateService` lấy sản phẩm đang bán và còn hàng. `PopularityService` cộng số lượng đã mua từ đơn COMPLETED, dùng `log(1 + quantity)` và chuẩn hóa theo catalog ứng viên. `RecommendationRankingService` chấm điểm:

\[
S_{Home}(p)=\alpha\,\mathrm{semanticNorm}(u,p)+\beta\,\mathrm{popularityNorm}(p)-0{,}05\,\mathbf{1}[p\text{ đã mua}].
\]

Trong đó `semanticNorm = clamp((cosine + 1)/2, 0, 1)`. A dùng `(α,β)=(0,85;0,15)`, B `(0,95;0,05)`, C `(1;0)`. C **vẫn có** vector hành vi có trọng số và trừ điểm hàng đã mua; không đồng nghĩa với đối chứng *Embedding Only* (trung bình embedding lịch sử không trọng số). Product Detail so embedding của sản phẩm đang xem với ứng viên, dùng cùng semantic–popularity score nhưng không cần vector người dùng hay trừ điểm đã mua. Khi thiếu profile Home hoặc embedding sản phẩm hiện tại ở Product Detail, `RecommendationService` chuyển sang `RuleBasedRecommendationBaseline`; ứng viên thiếu embedding vẫn được xếp hạng bằng phần điểm còn lại.

## 2. Giao thức đánh giá và ý nghĩa chỉ số

**Purchase History Similarity@5** là phép đo *snapshot hiện tại*: lấy trung bình vector embedding các sản phẩm trong đơn COMPLETED theo **quantity** (không dùng VIEW, không time decay), rồi so với từng sản phẩm trong Top 5 thật của Home. Với một gợi ý `p`:

\[
\mathrm{rawCosine}(p)=\cos(PurchaseVector,Embedding(p)),\qquad
\mathrm{similarity\%}(p)=100\,\mathrm{clamp}\!\left(\frac{\mathrm{rawCosine}(p)+1}{2},0,1\right).
\]

`AveragePurchaseSimilarity@5` là trung bình các item có embedding hợp lệ; item thiếu embedding là N/A, không bị tính thành 0. Đây là **độ gần trong không gian vector**, không phải xác suất mua, độ tin cậy hay accuracy. Ví dụ cosine 0,90 được hiển thị 95% do phép biến đổi tuyến tính, không có nghĩa 95% khách sẽ mua.

**Strict temporal evaluation** dùng một purchase làm ground truth và chỉ dùng VIEW/PURCHASE cùng popularity có thời điểm **trước** `orders.completed_at` của purchase đó (`< cutoff`). Purchase chỉ đủ điều kiện khi lịch sử trước cutoff tạo được cả simple và weighted user vector từ persisted embeddings. Ba đối chứng Baseline, Embedding Only, Hybrid cùng dùng một tập mẫu. Đơn cũ không biết `completed_at` và mẫu cold-start bị loại khỏi phép so sánh cá nhân hóa. HitRate@5 là tỷ lệ target có mặt trong Top 5; NDCG@5 còn thưởng cho target đứng gần đầu danh sách; Coverage là số sản phẩm khác nhau từng được đề xuất chia cho 49 sản phẩm eligible. Coverage này là *catalog coverage*, khác với số danh mục khác nhau trong Top 5 của một user.

Sáu **controlled scenarios** dùng embedding một sản phẩm mẫu làm vector sở thích giả định, loại chính sản phẩm mẫu khỏi 48 ứng viên còn lại. Chúng kiểm tra ranking theo các hướng sở thích khác nhau, **không phải** lịch sử mua của sáu khách hàng.

## 3. Kết quả tách theo nguồn dữ liệu

### A. User thật trong `min_embroidery_dev`

Snapshot sau khi cập nhật danh mục kẹp tóc có **1 user đủ purchase history (#1)** và 5 cặp gợi ý được đánh giá. Top 5 Home là `#61, #60, #56, #58, #57`, với raw cosine lần lượt `0,9971; 0,9519; 0,8938; 0,8870; 0,8874`. Độ tương đồng chuẩn hóa lần lượt là `99,85%; 97,59%; 94,69%; 94,35%; 94,37%`; trung bình **96,17%**. Hai sản phẩm đứng đầu (#61, #60) đã được mua, nên mức trung bình cao một phần do hệ thống gợi ý lại sản phẩm rất gần với purchase profile. Chỉ ba món chưa mua có trung bình **94,47%**. Lịch sử còn có #1 nhưng embedding không usable do sản phẩm inactive; nó không góp vào purchase vector. Một user không đủ để suy ra chất lượng chung hoặc chứng minh tỷ lệ mua thực tế.

### B. Sáu controlled scenarios trên catalog dev

Đơn vị trong cột chênh lệch là **điểm phần trăm** so với trung bình 48 ứng viên của chính scenario. Sáu scenario đã được tái lập từ bản sao lưu embedding dev và file popularity dev xuất trước đó. JSON/CSV mới chứa 18 Top 5, raw cosine, độ tương đồng chuẩn hóa và checksum nguồn. **ID/thứ tự Top 5 cùng các tỷ lệ làm tròn hai chữ số đều khớp bảng thử nghiệm trước**. Đây là tái lập từ snapshot đã lưu, không phải truy vấn DB live tại thời điểm viết báo cáo.

| Vector sở thích giả định | A: TB@5 / chênh lệch | B: TB@5 / chênh lệch | C: TB@5 / chênh lệch | Nhận xét nội dung |
| --- | ---: | ---: | ---: | --- |
| #56 Kẹp tóc | 94,07% / +7,21 | 94,07% / +7,21 | 94,07% / +7,21 | Cả năm gợi ý là kẹp tóc. |
| #15 Tranh Đức Mẹ | 93,36% / +2,92 | 95,60% / +5,16 | 95,60% / +5,16 | B/C ưu tiên tranh Đức Mẹ; A đưa kẹp tóc #61 lên đầu. |
| #13 Tranh thánh giá | 94,03% / +3,35 | 95,72% / +5,04 | 95,72% / +5,04 | Tranh và món khác loại nhưng cùng họa tiết thánh giá có thể liên quan. |
| #48 Đồng hồ | 92,67% / +3,55 | 94,02% / +4,90 | 94,02% / +4,90 | Gợi ý chéo loại sản phẩm nhưng gần chủ đề hình thêu. |
| #50 Thiệp | 91,80% / +2,44 | 93,87% / +4,51 | 93,87% / +4,51 | B/C ưu tiên thiệp hơn; A có kẹp tóc kém phù hợp. |
| #54 Bookmark | 88,44% / +1,49 | 89,41% / +2,46 | 90,39% / +3,45 | Yếu nhất; chỉ có một bookmark eligible và đã bị loại khỏi candidates. |

Ở cấu hình A, #61 đứng đầu **6/6** kịch bản, ngay cả với tranh Đức Mẹ (#61 chỉ đạt 83,42% trong khi tranh #21 đạt 96,82%). Đây là bằng chứng về sự lấn át của popularity trên catalog nhỏ. B/C giảm rõ hiện tượng ấy. Cùng danh mục chỉ là tín hiệu tham khảo: thiệp, đồng hồ và tranh có thể chia sẻ họa tiết hoặc mục đích quà tặng.

### C. Bộ purchase history mô phỏng trong `min_embroidery_eval`

Bộ dữ liệu có **8 synthetic users, 30 synthetic COMPLETED orders và 49 sản phẩm eligible**. Các đơn synthetic được giả định hoàn tất ngay khi tạo (`completed_at = created_at`); đây là **giả định của bộ mô phỏng**, không áp dụng cho đơn gốc sao chép từ dev. Bảng snapshot dưới là trung bình trên 8 users, đo Purchase Similarity của Top 5 Home; nó **khác giao thức** strict temporal ở bảng tiếp theo.

| Cấu hình | Purchase Similarity@5 | Mốc catalog | Cao hơn mốc | Chưa mua/5 | Số danh mục/Top 5 | Sản phẩm khác nhau trong 40 vị trí |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A 85/15 | 93,99% | 92,04% | +1,96 đpt | 3,88 | 3,00 | 10 |
| B 95/5 | 94,68% | 92,04% | +2,64 đpt | 4,50 | 2,38 | 14 |
| C 100/0 | 95,25% | 92,04% | +3,21 đpt | 4,63 | 1,63 | 22 |

Sản phẩm #61 xuất hiện trong Top 5 của `5/8` users với A, `2/8` với B và `1/8` với C. C phân phối gợi ý ra nhiều sản phẩm hơn trên *toàn bộ users*, nhưng mỗi Top 5 có ít danh mục hơn; đây là hai khái niệm diversity khác nhau. Không dùng Purchase Similarity cao nhất làm tiêu chí duy nhất để chọn trọng số.

### So sánh A/B/C theo strict temporal evaluation

Có **32 ground-truth candidates**: 22 mẫu cá nhân hóa hợp lệ từ 8 users, 8 cold-start và 2 mẫu thiếu thời điểm hoàn tất; cả ba cấu hình dùng cùng 22 mẫu. Đối chứng chung: Baseline đạt HitRate@5 `22,73%`, NDCG@5 `0,174`, Coverage `51,02%`; Embedding Only lần lượt `50,00%`, `0,266`, `61,22%`.

| Home Hybrid | HitRate@5 | NDCG@5 | Coverage | Số hit/22 |
| --- | ---: | ---: | ---: | ---: |
| A 85/15 | 22,73% | 0,157 | 26,53% | 5 |
| B 95/5 | 36,36% | 0,212 | 44,90% | 8 |
| C 100/0 | **54,55%** | **0,415** | **65,31%** | **12** |

A có nhiều popularity nên một số sản phẩm bán nhiều lặp lại giữa các user dù không phải target phù hợp. Trong snapshot synthetic, #50 xuất hiện ở Top 5 của **8/8** users với A nhưng chỉ **1/8** với C. Giảm beta giúp thứ hạng bám profile hơn; C có 12 hit so với 8 của B và 5 của A. Đây là kết quả trên **22 mẫu synthetic đủ điều kiện**, không chứng minh C sẽ thắng trên khách thật. B là phương án trung gian: vẫn giữ tín hiệu phổ biến, cải thiện rõ A và có 4,50 món chưa mua/Top 5, nhưng đánh đổi 4 hit và NDCG thấp hơn C trong phép thử này.

## 4. Nhận xét, hạn chế và đề xuất demo

**Quyết định demo:** trình diễn C (100/0) trong môi trường demo để minh họa cá nhân hóa theo nội dung và lịch sử hành vi; giữ B (95/5) làm phương án so sánh. Đây **chưa phải quyết định thay đổi production config**. C đạt HitRate/NDCG/Coverage tốt nhất trên cùng 22 mẫu và không để popularity kéo một sản phẩm lên cho mọi sở thích. Không gọi C là “thuần embedding”: VIEW/PURCHASE có trọng số, time decay và purchased penalty vẫn còn. **Chưa có đủ bằng chứng khách thật để chốt trọng số production**. Popularity vẫn có vai trò ở cold-start/rule-based fallback; beta=0 của Home cá nhân hóa không có nghĩa bỏ fallback.

Giới hạn cần ghi trong luận văn: (1) dữ liệu đánh giá phần lớn là **synthetic**, chỉ có một user dev với lịch sử mua usable; (2) catalog nhỏ, 49 sản phẩm eligible, một số nhóm như Bookmark/Đồng hồ rất ít mặt hàng; (3) strict temporal dùng timestamp `completed_at` cho order nhưng vẫn dùng **embedding, metadata và trạng thái catalog hiện tại**, vì không có snapshot lịch sử; (4) đơn COMPLETED cũ thiếu `completed_at` bị loại, không đoán thời gian; (5) chưa có người đánh giá độc lập chấm mức liên quan, cũng chưa có A/B test hành vi mua thật. Vì thế các chỉ số là **exploratory**, không phải cam kết accuracy hoặc mức cải thiện ngoài thực tế.

## 5. Nguồn đối chiếu

- Code: `ProductEmbeddingService`, `GeminiEmbeddingProvider`, `UserPreferenceService`, `RecommendationService`, `RecommendationRankingService`, `PopularityService`, `VectorMath`, `PurchaseHistorySimilarityEvaluator`, `RecommendationEvaluationService`, `OrderItemRepository` trong `minembroidery-backend/src/main/java/com/minembroidery/shop/`.
- User dev: `/private/tmp/min_embroidery_purchase_similarity_after_hairclip_category_20261011.json`.
- Synthetic snapshot: `/private/tmp/min_embroidery_eval_20261011/recommendation_comparison.json` (chỉ dùng `userResults.synthetic=true` cho bảng 8 users; **không** dùng mục `temporal` cũ 23 mẫu).
- Strict temporal: `/private/tmp/min_embroidery_eval_20261011/temporal_strict_a.json`, `temporal_strict_b.json`, `temporal_strict_c.json`.
- Controlled scenarios: `recommendation-evidence/controlled_scenarios_abc_20261012.json` và `.csv`; nguồn snapshot và SHA-256 nằm trong JSON. Có thể đưa vào phụ lục với nhãn *controlled test*, không gọi là dữ liệu khách thật.
