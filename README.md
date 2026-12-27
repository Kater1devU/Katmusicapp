<p align="center">
  <img src="assets/kat-mark.png" width="220" alt="KAT" />
</p>

<p align="center">
  App nghe nhạc cho Android và Windows, giao diện thế giới khối vuông.<br />
  Một tài khoản dùng chung, thư viện tự giống nhau trên mọi máy.
</p>

<p align="center">
  <img src="docs/kat/may-tinh.webp" width="100%" alt="Kat trên máy tính: trang chủ bên trái, player khinh khí cầu bên phải" />
</p>

<p align="center">
  <img src="docs/kat/dien-thoai.webp" width="100%" alt="Kat trên điện thoại: trang chủ và ba player khinh khí cầu, lò sưởi, xe mỏ" />
</p>

## Có gì trong app

**Nghe nhạc**
- Tìm và phát nhạc từ YouTube Music, hết hàng đợi thì tự phát bài liên quan
- Lời bài hát chạy theo nhạc
- Tải về để nghe khi không có mạng
- Nhập playlist từ Spotify và SoundCloud
- Âm thanh 8D, vang, dưới nước, chỉnh tốc độ, equalizer, chuyển bài mượt, cân bằng âm lượng
- Hẹn giờ tắt nhạc

**Giao diện**
- Theme Khối vuông với 4 cảnh: căn nhà, hang động, tuyết, anh đào. Tự trang trí vào Tết, Trung thu, Halloween, Noel…
- 10 kiểu player: lò sưởi, xe mỏ, sàn nhảy, rương đồ, thuyền câu cá, khinh khí cầu, đĩa than và nhiều kiểu khác
- Nhiều theme khác, đặt được ảnh hoặc video làm nền

**Điện thoại**
- Widget, đĩa nhạc trên màn hình khoá, lắc máy để qua bài

**Tài khoản**
- Đăng nhập bằng Google hoặc email
- Bài đã thích, playlist, album đã lưu và lịch sử nghe tự đồng bộ giữa điện thoại và máy tính

## Cài đặt

### Android

Cần Android 7 trở lên, máy 64-bit.

1. Vào tab **Actions**, mở lượt chạy **apk** màu xanh mới nhất.
2. Kéo xuống **Artifacts**, tải `Kat-apk` rồi giải nén.
3. Mở file `.apk` trên điện thoại. Máy hỏi thì cho phép cài từ nguồn này.

Bản mới cài đè lên bản cũ, không mất nhạc đã tải.

### Windows

Cần Windows 10 hoặc 11, 64-bit.

1. Vào tab **Actions**, mở lượt chạy **Kat desktop** màu xanh mới nhất, tải `Kat-desktop`.
2. Giải nén vào một thư mục, ví dụ `D:\KatDesktop`, rồi mở `Kat.exe`.
3. Windows báo "Windows protected your PC" thì chọn **More info → Run anyway**. App chưa mua chứng chỉ ký nên lần đầu sẽ hiện cảnh báo này.

Nhạc đã tải và cài đặt nằm trong thư mục `KatData` cạnh `Kat.exe`. Khi lên bản mới, giải nén đè lên và **giữ lại thư mục đó**.

| Phím | Việc |
|---|---|
| Space | Phát, dừng |
| Ctrl + ← / → | Bài trước, bài sau |
| Ctrl + ↑ / ↓ | Tăng, giảm âm lượng |
| M | Tắt tiếng |
| Ctrl + F | Tìm kiếm |
| F11 | Toàn màn hình |

## Câu hỏi thường gặp

**Máy kia chưa thấy playlist mới?**
App tự cập nhật sau vài phút. Muốn thấy ngay thì tắt app rồi mở lại.

**Google hiện một địa chỉ `….supabase.co` lạ?**
Đó là nơi giữ tài khoản của Kat. App chỉ nhận tên, email và ảnh đại diện, không nhận mật khẩu Google.

**Quên mật khẩu email?**
App chưa có cách tự lấy lại. Nếu email đó là Gmail, hãy bấm **Tiếp tục với Google** để vào cùng tài khoản.

**Tự nhiên không phát được nhạc?**
Có thể YouTube vừa thay đổi. Hãy thử bản Kat mới nhất.

## Dữ liệu của bạn

- **Trên máy chủ:** email, tên, bài đã thích, playlist, album đã lưu và lịch sử nghe. Mỗi tài khoản chỉ đọc được dữ liệu của mình. Người quản lý máy chủ có quyền xem dữ liệu này.
- **Chỉ trên máy bạn:** nhạc đã tải, theme, âm lượng.
- App không có quảng cáo.

## Tự build

<details>
<summary>Dành cho người muốn chạy bản của riêng mình</summary>

### 1. Máy chủ tài khoản (Supabase)

1. Tạo một project ở [supabase.com](https://supabase.com).
2. Mở **SQL Editor**, dán và chạy toàn bộ file [`supabase/kat.sql`](supabase/kat.sql).
3. Trong phần đăng nhập bằng email, tắt **Confirm email**.
4. Điền địa chỉ project và khoá publishable vào [`src/data/sync/home.ts`](src/data/sync/home.ts).

Tuyệt đối không đưa khoá `sb_secret_…` vào code.

### 2. Đăng nhập Google (không bắt buộc)

1. Tạo OAuth client loại **Web application** ở Google Cloud, dán **Callback URL** lấy từ trang Google trong Supabase.
2. Dán Client ID và Client Secret vào Supabase.
3. Trong **Authentication → URL Configuration → Redirect URLs**, thêm:

```
kat://login
http://127.0.0.1:47831/login
```

### 3. Khoá ký APK

```powershell
keytool -genkeypair -keystore kat.jks -alias kat -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Kat"
```

Trong **Settings → Secrets and variables → Actions**, thêm hai secret:

| Tên | Nội dung |
|---|---|
| `KAT_KEY` | File `kat.jks` đổi sang base64 |
| `KAT_KEY_PASS` | Mật khẩu của khoá |

Giữ kỹ file khoá và đừng đưa vào repo. Mất khoá thì bản mới không cài đè lên bản cũ được nữa.

### 4. Build

- **APK:** tự chạy mỗi lần push code, khoảng 40 phút.
- **Windows:** Actions → **Kat desktop** → **Run workflow**, khoảng 5 phút.

Muốn push mà không build APK thì thêm `[skip ci]` vào nội dung commit.

App viết bằng Expo và React Native. Bản Windows là bản web của cùng source, chạy trong Electron (thư mục [`desktop`](desktop)).

</details>

## Lưu ý

Kat là dự án cá nhân, không liên quan tới YouTube, Google, Spotify hay SoundCloud. App lấy nhạc từ YouTube Music theo cách không chính thức nên có thể ngừng chạy bất cứ lúc nào. Chỉ dùng cho mục đích cá nhân, không mua bán.

## Ghi công

- Phát triển từ [ZYX](https://github.com/henrywizzrd/zyx) của Henry Wizzrd, giấy phép MIT
- Lời bài hát: [LRCLIB](https://lrclib.net) và SimpMusic
- Thời tiết: [Open-Meteo](https://open-meteo.com)

Giấy phép: [MIT](LICENSE)
