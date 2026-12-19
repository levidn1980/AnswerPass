# Đưa AnswerPass lên App Store – các bước còn lại

Mọi nội dung đã có sẵn trong repo:

| Thư mục | Nội dung |
|---|---|
| `fastlane/metadata/en-US/` | Tên, phụ đề, mô tả, từ khóa, văn bản quảng bá, link Privacy và Support |
| `fastlane/metadata/` | Danh mục chính Productivity, danh mục phụ Education |
| `fastlane/metadata/review_information/notes.txt` | Ghi chú cho người duyệt của Apple (mã PIN 2468…) |
| `fastlane/screenshots/en-US/` | 7 ảnh iPhone 1290 × 2796 |
| `docs/` | Trang Privacy Policy và Support (GitHub Pages) |

Tên, email, số điện thoại của bạn **không** nằm trong repo (repo đang công khai). Chúng được cất trên Codemagic.

---

## Bước 1 – Điền tên và email vào 2 trang web

1. Trên GitHub, mở `docs/privacy.html` → bấm biểu tượng bút chì.
2. Thay `{{SUPPORT_NAME}}` bằng tên bạn (hoặc tên công ty), `{{SUPPORT_EMAIL}}` bằng email hỗ trợ, `{{DATE}}` bằng ngày hôm nay (ví dụ `December 19, 2026`). Bấm **Commit changes**.
3. Làm tương tự với `docs/support.html` (chỉ có `{{SUPPORT_EMAIL}}`).

## Bước 2 – Bật GitHub Pages

GitHub Pages miễn phí chỉ chạy với repo **Public** (gói Free).

1. Repo → **Settings** → **Pages**.
2. Source: **Deploy from a branch**. Branch: **main**, thư mục **/docs** → **Save**.
3. Đợi 1–2 phút rồi mở thử:
   - https://levidn1980.github.io/AnswerPass/privacy.html
   - https://levidn1980.github.io/AnswerPass/support.html

## Bước 3 – Cất thông tin liên hệ trên Codemagic

Codemagic → app AnswerPass → **Environment variables**. Tạo 5 biến, tất cả cùng **Variable group** là `review_contact`, đánh dấu **Secret**:

| Tên biến | Giá trị |
|---|---|
| `REVIEW_FIRST_NAME` | Tên |
| `REVIEW_LAST_NAME` | Họ |
| `REVIEW_EMAIL` | Email Apple có thể liên lạc |
| `REVIEW_PHONE` | Số điện thoại có mã nước, ví dụ `+84 912 345 678` |
| `COPYRIGHT_NAME` | Tên hiện ở dòng bản quyền, ví dụ `Nguyen Van A` |

## Bước 4 – Gửi phần mô tả và ảnh lên App Store Connect

1. Codemagic → **Start new build** → chọn workflow **AnswerPass - Store listing** → **Start**.
2. Workflow này **không** build app, **không** tải bản build và **không** nộp duyệt. Nó chỉ điền chữ và ảnh.
3. Khi xong, mở App Store Connect → AnswerPass → phiên bản 1.0 và kiểm tra lại.

(Nếu workflow báo lỗi, chụp màn hình gửi mình. Workflow này chưa được chạy thử lần nào.)

## Bước 5 – Những mục phải bấm tay trên App Store Connect

| Mục | Ở đâu | Chọn gì |
|---|---|---|
| App Privacy | App Privacy → Get Started | **Yes, we collect data** → tick đúng 4 loại trong bảng App Privacy ở `store/STORE-LISTING.md`, tất cả: App Functionality, Not linked, No tracking → Publish |
| Age Rating | App Information → Age Rating | Trả lời **None / No** cho mọi câu → 4+ |
| Content Rights | App Information | **No, it does not contain, show, or access third-party content** |
| Giá | Pricing and Availability | **Free** (0 USD) |
| Quốc gia | Pricing and Availability → Availability | Tất cả, có thể bỏ **China mainland** |
| Bản build | Phiên bản 1.0 → Build → **+** | Chọn bản build mới nhất đã thử trên TestFlight |
| Đăng nhập cho người duyệt | App Review Information | Bỏ chọn **Sign-in required** (app không cần tài khoản) |
| Phát hành | Version Release | **Manually release this version** (an toàn nhất) |

## Trước khi nộp

Làm xong `HUONG-DAN-ONLINE.md` (Supabase) để người duyệt của Apple thử được tính năng QR code.

## Bước 6 – Nộp duyệt

Chỉ làm khi bản build mới đã thử xong trên TestFlight:
phiên bản 1.0 → **Add for Review** → **Submit to App Review**.
