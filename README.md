# Tiếng Anh 12 Global Success — Web Học Tập (Trường THPT Hàm Rồng)

Ứng dụng web hỗ trợ học sinh lớp 12 (12A26, 12A19) học tập tuần tự từ **Unit 5 đến Unit 10** theo bộ học liệu Global Success.

## Tính năng chính (V1)
- **Giao diện 2 màu Xanh dương & Trắng** đơn giản, rõ ràng, dễ nhìn.
- **Học tuần tự nghiêm ngặt**:
  - Hoàn thành **Phần I (Vocabulary)** → mở khóa **Phần II (Grammar)** → **Phần III (Listening)** → **Phần IV (Reading)** → **Phần V (Writing)** → **Phần VI (Speaking)**.
  - Hoàn thành đủ 6 phần của Unit hiện tại → mở khóa Unit tiếp theo.
- **Từ vựng & Mẫu câu tích hợp IPA + Âm thanh**:
  - Hỗ trợ đọc giọng Anh–Anh / Anh–Mỹ, tốc độ chuẩn & chậm (Web Speech API).
  - Phần **Writing (Bài mẫu)** & **Speaking (Gợi ý)** đều có nút nghe âm thanh mẫu.
- **Phần Nghe (Listening) 2 chế độ**:
  - **Chế độ Học**: Tua đi tua lại thoải mái (`-10s`, `+10s`, thanh tua, chỉnh tốc độ, xem tapescript).
  - **Chế độ Thi**: Chỉ phát **1 lần duy nhất**, khóa tua/tạm dừng/nghe lại.
- **Đăng nhập học sinh & Đồng bộ Google Sheet**:
  - Học sinh nhập **Họ và tên** + **Số điện thoại** (sẽ nâng cấp tài khoản ở V2).
  - Lưu tiến trình cục bộ theo SĐT và tự động gửi điểm về Google Sheet qua Apps Script.

## Hướng dẫn kết nối Google Sheet (2 phút)
1. Tạo 1 Google Sheet mới.
2. Vào **Tiện ích mở rộng (Extensions) → Apps Script**.
3. Dán toàn bộ nội dung file `google-apps-script/Code.gs` vào và Lưu.
4. Nhấn **Triển khai (Deploy) → Triển khai mới (New deployment)** → Chọn loại **Ứng dụng web (Web app)**:
   - Thực thi với tư cách: **Tôi (Me)**
   - Ai có quyền truy cập: **Bất kỳ ai (Anyone)**
5. Sao chép URL Web App (`https://script.google.com/macros/s/.../exec`) và:
   - Cách 1: Dán trực tiếp vào nút **⚙ Google Sheet** trên giao diện web.
   - Cách 2: Dán vào biến `DEFAULT_WEBHOOK_URL` trong `js/sheets.js` trước khi deploy lên Vercel để mọi học sinh tự động đồng bộ.

## Hướng dẫn đăng lên Vercel
- Không cần build (`npm run build`), chỉ cần đẩy thư mục `english-12-v2` lên GitHub và import vào **Vercel** (Framework Preset: `Other`), hoặc kéo thả trực tiếp thư mục vào Vercel Dashboard.
