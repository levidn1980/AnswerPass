# Đưa AnswerPass lên App Store bằng Codemagic

Codemagic build app trên máy Mac của họ, nên bạn không cần Mac.
Tổng thời gian lần đầu: khoảng 1–2 giờ, phần lớn là chờ Apple.

> **Lưu ý trước khi nộp App Store:** giao diện AnswerPass chạy bên trong app (WebView).
> App chỉ bọc trang web thường bị từ chối theo mục 4.2 (Minimum Functionality).
> Bản này đã có tính năng gốc của iOS: lưu file CSV/PDF qua bảng chia sẻ (Files, AirDrop, Mail)
> và rung nhẹ (haptics). Hãy kiểm tra kỹ các tính năng này trên TestFlight (Phần C) trước khi nộp.

---

## Phần A – Apple (làm trên trình duyệt)

### A1. Đăng ký mã định danh (Bundle ID)

1. Vào https://developer.apple.com/account → **Certificates, IDs & Profiles** → **Identifiers** → nút **+**.
2. Chọn **App IDs** → **App** → Continue.
3. Description: `AnswerPass`. Bundle ID: chọn **Explicit**, nhập mã riêng, ví dụ `com.levidn.answerpass`.
4. Bấm Continue → Register.

Ghi lại mã này, gọi là **BUNDLE_ID**.

### A2. Tạo hồ sơ app trên App Store Connect

1. Vào https://appstoreconnect.apple.com → **Apps** → nút **+** → **New App**.
2. Platform: iOS. Name: `AnswerPass` (nếu tên đã có người dùng, thêm chữ, ví dụ `AnswerPass Forms`).
3. Primary language: English. Bundle ID: chọn mã ở bước A1. SKU: `answerpass`.
4. Bấm Create. Mở **App Information**, ghi lại số **Apple ID** (chỉ gồm chữ số), gọi là **APPLE_ID**.

### A3. Tạo khóa API cho Codemagic

1. App Store Connect → **Users and Access** → **Integrations** → **App Store Connect API**.
2. Bấm **+**, đặt tên `Codemagic`, quyền **App Manager** → Generate.
3. Tải file `.p8` về (**chỉ tải được một lần**, cất kỹ, không đưa lên GitHub).
4. Ghi lại **Issuer ID** và **Key ID**.

---

## Phần B – Codemagic

### B1. Tạo tài khoản và thêm app

1. Vào https://codemagic.io → **Sign up with GitHub**.
2. **Add application** → GitHub → chọn kho `AnswerPass` → loại dự án **React Native App**.

### B2. Kết nối khóa API của Apple

1. Codemagic → **Teams** → team của bạn → **Team integrations** → **Developer Portal** → **Connect**.
2. Tên: `codemagic` (đúng chữ này, vì file `codemagic.yaml` dùng tên này).
3. Nhập Issuer ID, Key ID và chọn file `.p8` → Save.

### B3. Chứng chỉ và hồ sơ ký app

1. Codemagic → **Teams** → **codemagic.yaml settings** → **Code signing identities**.
2. Tab **iOS certificates** → **Generate certificate** → loại **Apple Distribution** → chọn khóa `codemagic`.
3. Tab **iOS provisioning profiles** → **Fetch profiles**. Nếu danh sách trống:
   - Vào developer.apple.com → **Profiles** → **+** → **App Store Connect** → chọn BUNDLE_ID
     → chọn chứng chỉ Codemagic vừa tạo → đặt tên `AnswerPass App Store` → Generate.
   - Quay lại Codemagic, bấm **Fetch profiles** lần nữa và chọn hồ sơ này.

### B4. Điền 3 giá trị vào code (sửa ngay trên GitHub)

Mở kho AnswerPass trên github.com, bấm vào file, bấm biểu tượng bút chì để sửa, rồi **Commit changes**:

| File | Tìm | Đổi thành |
|---|---|---|
| `app.json` | `com.yourname.answerpass` (2 chỗ) | BUNDLE_ID của bạn |
| `codemagic.yaml` | `com.yourname.answerpass` | BUNDLE_ID của bạn |
| `codemagic.yaml` | `0000000000` | APPLE_ID của bạn |

### B5. Build

1. Codemagic → app AnswerPass → **Start new build** → workflow **AnswerPass iOS - App Store** → nhánh `main`.
2. Chờ khoảng 15–30 phút. Khi xong, bản build tự lên App Store Connect.
3. Từ lần sau, mỗi lần có code mới đẩy lên nhánh `main`, Codemagic tự build.

Nếu build lỗi: mở bước bị đỏ, chụp màn hình phần log cuối và gửi cho Claude.

---

## Phần C – Thử trên điện thoại (TestFlight)

1. App Store Connect → AnswerPass → **TestFlight** → chờ bản build hết trạng thái "Processing".
2. **Internal Testing** → tạo nhóm → thêm email Apple ID của bạn.
3. Trên iPhone: cài app **TestFlight**, mở lời mời → **Install**.

Yêu cầu iOS 17.5 trở lên. AnswerPass là app cho iPhone; trên iPad app vẫn mở được ở chế độ phóng to của iPhone.

**Kiểm tra trên máy thật trước khi nộp** (đây là phần không thử được trên Artifact):

- [ ] Mở một form mẫu → Results → Export → **Spreadsheet file**: bảng chia sẻ iOS hiện ra, chọn "Save to Files" được file `.csv`.
- [ ] Export → **PDF report**: bảng chia sẻ hiện ra với file `.pdf`, mở xem được.
- [ ] Nếu có iPad: mở app (chế độ phóng to), xuất file và bật Kiosk vẫn chạy, không văng app.
- [ ] Danh sách lớp → **Save table** và Trang chủ → **Save backup file** đều mở bảng chia sẻ.
- [ ] Bấm chọn đáp án, nộp bài, gõ sai PIN: máy rung nhẹ. Tắt **Haptics** ở trang chủ thì hết rung.
- [ ] Bắt đầu Kiosk lần đầu: phải tạo PIN, PIN dễ (1234, 1111) bị từ chối.
- [ ] Sửa một form rồi đóng app (không bấm Save): mở lại thì form vẫn như lúc lưu gần nhất. Bấm **Drafts** thì form nằm ở mục Drafts trên trang chủ.
- [ ] Chạm đúp và kéo trang: không phóng to, không nảy. Bấm vào ô nhập: bàn phím không che ô.

Nếu mục nào lỗi, chụp màn hình gửi Claude để sửa.

---

## Phần D – Nộp lên App Store

Trong App Store Connect → AnswerPass → phiên bản 1.0, điền. Toàn bộ chữ và ảnh có sẵn trong thư mục `store/` (`STORE-LISTING.md`, `PRIVACY.md`, `screenshots/`):

- **Screenshots**: 7 ảnh iPhone 6.9 inch trong `store/screenshots/`. App chỉ cho iPhone nên không cần ảnh iPad.
- **Description, Keywords, Support URL, Privacy Policy URL** (bắt buộc có link chính sách quyền riêng tư).
- **App Privacy**: nếu app không gửi dữ liệu đi đâu, chọn **Data Not Collected**.
- **Category**: Productivity (chính), Education (phụ). Không chọn Kids.
- **Build**: chọn bản đã lên TestFlight → **Add for Review** → **Submit for Review**.

Muốn Codemagic tự nộp sau mỗi lần build: trong `codemagic.yaml`, đổi `submit_to_app_store: false` thành `true`.

---

## Cập nhật app về sau

- Toàn bộ app nằm trong `web/index.html`. Khi Claude sửa AnswerPass, chỉ cần thay file này rồi đẩy lên `main`.
- Codemagic tự đóng gói lại `html.js`, tăng số build và gửi lên TestFlight.
