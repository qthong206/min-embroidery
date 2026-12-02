# MIN EMBROIDERY

Đồ án tốt nghiệp: website bán sản phẩm thêu, gồm giao diện khách hàng, trang quản trị và hệ thống gợi ý sản phẩm Hybrid AI.

## Cấu trúc

- `minembroidery-backend/`: API Java 21 / Spring Boot; mã nguồn, kiểm thử, Maven Wrapper và migration MySQL.
- `minembroidery-frontend/`: React / Vite; giao diện khách hàng, quản trị, kiểm thử, ảnh sản phẩm và công cụ nhập catalog demo.
- `docs/`: báo cáo đánh giá hệ thống gợi ý AI (bản chụp kết quả ngày 12/10/2026; không mặc định đại diện cho phiên bản hiện tại).
- `recommendation-evidence/`: dữ liệu thử nghiệm mô phỏng, hướng dẫn demo và phiếu chấm gợi ý. Các đường dẫn nguồn trong dữ liệu là thông tin truy xuất của lần đánh giá cũ, không phải file kèm theo repo.

Giữ nguyên tên hai thư mục mã nguồn để sử dụng các đường dẫn và cấu hình chạy hiện có.

## Chạy backend

Yêu cầu JDK 21, MySQL và database có schema phù hợp. Maven Wrapper đi kèm dự án.

```sh
cd minembroidery-backend
mkdir -p config
cp src/main/resources/application-example.properties config/application-local.properties
```

Điền cấu hình cục bộ và cung cấp các biến môi trường còn được tham chiếu trong file mẫu: kết nối database, JWT, đường dẫn Firebase service account, vận chuyển và thanh toán; cấu hình SMTP/OTP khi bật chức năng tương ứng. Không commit file cấu hình riêng hoặc service account.

Database migrations cùng hướng dẫn, preflight và verify nằm trong `minembroidery-backend/database/migrations/`. Đây là các migration tăng dần, không phải bản tạo database hoàn chỉnh từ đầu. Repo không kèm các bản backup SQL cục bộ; cần chuẩn bị database nền phù hợp trước khi chạy migration. Đọc README của từng migration trước khi áp dụng. Chỉ bật profile `auth-mvp` trên database đã được migrate phù hợp theo tài liệu trong `minembroidery-backend/docs/`.

Chạy từ thư mục backend để Spring đọc `./config/application-local.properties`:

```sh
./mvnw spring-boot:run
```

Backend mặc định dùng cổng `8080`. Nếu môi trường hiện tại dùng profile riêng, giữ cấu hình profile tương ứng khi chạy.

## Chạy frontend

Dùng Node.js/npm tương thích với phiên bản Vite khóa trong `package-lock.json`.

```sh
cd minembroidery-frontend
npm ci
cp .env.example .env
npm run dev
```

Frontend dùng `http://localhost:5173`; Vite chuyển tiếp `/api` đến backend ở `http://localhost:8080`. File `.env.example` chứa cấu hình mẫu; `.env` dùng riêng trên máy. Cấu hình Firebase web nằm trong `src/firebase/config.js`; tài khoản Firebase Admin/service account của backend phải được lưu riêng.

## Kiểm tra

```sh
# Từ thư mục frontend
node --test tests/*.test.js
npm run lint
npm run build

# Từ thư mục backend
./mvnw test
```

Một số kiểm thử tích hợp MySQL yêu cầu database/cấu hình kiểm thử riêng; xem điều kiện kích hoạt trong các test tương ứng.

## Quản lý Git

Repo Git chung nằm ở thư mục `Project`, nhánh `main`. Mã nguồn, ảnh dùng bởi ứng dụng, bộ kiểm thử, lockfile, migration và tài liệu được chọn được quản lý cùng nhau.

Lịch sử gốc được giữ nguyên: 54 commit backend và 42 commit frontend trước khi gộp. Hai commit chuyển cây mã nguồn vào thư mục con và một merge commit nối hai lịch sử. Các commit cũ vẫn giữ mã SHA, tác giả, thời gian và nội dung; đường dẫn trong commit cũ tương ứng với cấu trúc từng repo trước khi gộp.

File tạm, kết quả xuất, bản sao database, patch/backup, ghi chú tiến độ/audit cục bộ và cấu hình riêng không nằm trong danh sách quản lý Git. Chúng vẫn được giữ trên máy. `.gitignore` ở gốc chỉ cho phép hai thư mục mã nguồn, `docs/`, `recommendation-evidence/`, README và chính `.gitignore`; khi muốn quản lý thêm thư mục gốc cần bổ sung quy tắc tương ứng.

Repo GitHub (Public): https://github.com/qthong206/min-embroidery. Remote `origin` trỏ đến repo này; nhánh `main` theo dõi `origin/main`.
