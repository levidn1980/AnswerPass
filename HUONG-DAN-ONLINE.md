# Bật tính năng "Answer on their own phones" (QR code cho từng Form)

Học sinh quét QR → làm bài trên điện thoại của các em (trong trình duyệt, không cần cài app) → bài gửi về máy chủ → điện thoại của bạn tải về khi bấm **Get new answers** hoặc mở **Results**.

Máy chủ dùng **Supabase** (gói Free). Bạn làm 5 bước dưới đây một lần. Khi chưa làm, nút này **không hiện** trong app, mọi thứ khác vẫn chạy như cũ.

## Bước 1 – Tạo dự án Supabase

1. Vào https://supabase.com → **Start your project** → đăng nhập bằng GitHub.
2. **New project**:
   - Name: `AnswerPass`
   - Database Password: bấm **Generate**, lưu lại ở nơi an toàn (app không cần mật khẩu này)
   - Region: **Southeast Asia (Singapore)**
   - Gói: **Free**
   - Nếu thấy ô **Enable Data API**: để **bật**.
3. Bấm **Create new project**, đợi 1–2 phút.

## Bước 2 – Tạo bảng và quyền

1. Trên GitHub, mở file `supabase/setup.sql` → bấm nút **Copy raw file** (biểu tượng 2 tờ giấy).
2. Supabase → **SQL Editor** → **New query** → dán → **Run**.
3. Thấy **Success. No rows returned** là xong.

## Bước 3 – Lấy 2 giá trị

- **Project URL**: nút **Connect** ở đầu trang (hoặc Project Settings → Data API), dạng `https://abcdxyz.supabase.co`.
- **Publishable key**: Project Settings → **API Keys**, dạng `sb_publishable_...`.

Chỉ dùng **publishable key**. **Không** dùng secret key hay service_role key.

## Bước 4 – Dán vào GitHub

1. GitHub → file `docs/a/config.js` → biểu tượng bút chì.
2. Dán vào giữa 2 dấu nháy:
   ```js
   window.AP_CFG = {
     url: 'https://abcdxyz.supabase.co',
     key: 'sb_publishable_xxxxxxxx'
   };
   ```
3. **Commit changes**.

## Bước 5 – Bật GitHub Pages và build lại app

1. Nếu chưa bật: repo → **Settings** → **Pages** → Branch **main**, thư mục **/docs** → **Save**.
2. Mở thử https://levidn1980.github.io/AnswerPass/a/ → phải thấy dòng "Scan the QR code you were given to open a form."
3. Codemagic → **Start new build** → workflow **AnswerPass iOS - App Store** (bước này tự đưa config vào app).
4. Cài bản mới trên TestFlight.

## Cách thử

1. Mở "5-Minute Check: Fractions" → **Collect** → **Answer on their own phones** → **Create QR code** → **Create QR code**.
2. Dùng điện thoại khác (hoặc máy tính) quét mã → **Tap to start** → chọn tên → làm bài → **Submit**.
3. Trên iPhone của bạn: **Results** (tự tải) hoặc **Get new answers** → bài mới xuất hiện, có điểm.
4. Thử **Pause answers** → quét lại → phải báo form đang đóng. Bấm **Open again**.
5. Thử **Stop sharing online** → quét lại → báo form không nhận câu trả lời.

## Cần biết

- Gói Free của Supabase **tự tạm dừng** dự án nếu một tuần liền không có hoạt động. Supabase gửi email cảnh báo trước; mở dự án trên trang Supabase (Resume project) là chạy lại. Gói Pro (khoảng 25 USD/tháng) không bị tạm dừng.
- Ai có QR code cũng mở được form và gửi bài, nhưng **không** xem được bài của người khác. Chỉ chiếc iPhone tạo QR mới tải được bài (nó giữ một khóa bí mật).
- Đáp án đúng **không** gửi lên mạng; điểm được tính trên iPhone của bạn, nên học sinh không thấy điểm ngay trên máy các em.
- Danh sách tên trong lớp **có** gửi lên để học sinh chọn tên.
- Vì giờ app có gửi dữ liệu lên máy chủ, mục **App Privacy** trên App Store Connect phải khai "Yes, we collect data" (xem bảng trong `store/STORE-LISTING.md`). Trang Privacy Policy đã được cập nhật.
