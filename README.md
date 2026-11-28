# Bot Discord — Cộng Đồng Tạp Việt Hóa Game

Bot Discord chuyên dụng cho cộng đồng **Tạp Việt Hóa Game**, tích hợp sẵn:
1. **`/new` (Việt Hóa Mới)**: Dán link Steam (hoặc App ID) -> tự động truy vấn **Tên game & Ảnh bìa chuẩn từ Steam**, điền Phiên bản / Người dịch / Ghi chú qua bảng Modal, tự động đăng thẻ Embed màu xanh lá `[Hoàn Thành] <Tên Game> VIỆT HÓA` kèm **2 nút liên kết** (`Tải app Launcher cài đặt` & `Trang game tapviethoa.online`).
2. **`/update` (Cập Nhật Việt Hóa)**: Hỗ trợ cập nhật **1 game hoặc lên tới 10 game cùng lúc** (mỗi dòng 1 link Steam) trong duy nhất 1 tin nhắn, tự lấy Tên + Ảnh bìa từng game với màu xanh dương `[Cập Nhật] <Tên Game> VIỆT HÓA`, chỉ ping `@everyone` 1 lần và gắn 2 nút bấm ở cuối.
3. **Chống Spam Đa Kênh / Lọc Nick Bị Hack**: Tự động phát hiện tài khoản rải tin nhắn/ảnh/link quảng cáo vào `>= 3` kênh khác nhau trong vòng `15 giây` -> **Xóa sạch tin nhắn spam ở mọi kênh + Gửi DM cảnh báo bảo mật + Kick khỏi server + Gửi báo cáo chi tiết** vào kênh `⛔báo-cáo-report` (`1576210942281257191`).
4. **Cổng HTTP API cho `Team102_Publisher.exe`**: Bấm Publish trên tool là Bot tự động đăng bài lên Discord (xem chi tiết tại [`docs/TEAM102_PUBLISHER_API.md`](./docs/TEAM102_PUBLISHER_API.md)).

---

## 1. Chuẩn bị Bot trên Discord Developer Portal

1. Truy cập [Discord Developer Portal](https://discord.com/developers/applications) -> Tạo Application mới (hoặc chọn App **Tạp Việt Hóa Game**).
2. Vào mục **Bot**:
   - Bấm **Reset Token** để lấy `DISCORD_TOKEN`.
   - Kéo xuống phần **Privileged Gateway Intents** -> Bật **`MESSAGE CONTENT INTENT`** -> Bấm **Save Changes**.
3. Vào mục **OAuth2 -> URL Generator**:
   - Tích chọn Scopes: `bot`, `applications.commands`.
   - Tích chọn Bot Permissions:
     - `View Channels`
     - `Send Messages`
     - `Embed Links`
     - `Attach Files`
     - `Mention Everyone`
     - `Manage Messages` *(để xóa tin nhắn spam)*
     - `Kick Members` *(để kick tài khoản bị hack spam)*
   - Mở URL vừa tạo để mời Bot vào server (lưu ý kéo **Role của Bot** nằm cao hơn các Role thành viên thường để Bot có quyền Kick khi phát hiện nick bị hack).

---

## 2. Cấu hình & Khởi chạy

1. Tạo file `.env` từ file mẫu `.env.example`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Mở file `.env` và điền các thông số:
   - `DISCORD_TOKEN`: Token của Bot.
   - `CLIENT_ID`: Application ID của Bot.
   - `GUILD_ID`: ID Server Discord của bạn.
   - `NEW_TRANSLATION_CHANNEL_ID`: ID kênh thông báo Việt Hóa Mới.
   - `UPDATE_TRANSLATION_CHANNEL_ID`: ID kênh thông báo Cập Nhật Việt Hóa (có thể điền trùng với kênh trên nếu đăng chung 1 kênh).
   - `MOD_LOG_CHANNEL_ID`: Đã đặt sẵn `1576210942281257191` (`⛔báo-cáo-report`).
   - `PUBLISHER_API_KEY`: Đổi thành một chuỗi mật khẩu bất kỳ của riêng bạn để dùng cho `Team102_Publisher.exe`.

3. Biên dịch & chạy Bot:
   > **Lưu ý trên Windows PowerShell**: Nếu máy chặn `npm.ps1`, hãy gõ `npm.cmd` thay cho `npm`.
   ```powershell
   # Chạy chế độ phát triển (tự khởi động lại khi sửa code)
   npm.cmd run dev

   # Hoặc biên dịch ra JavaScript và chạy ổn định dài hạn
   npm.cmd run build
   npm.cmd start
   ```
   *(Ngay khi khởi động, Bot sẽ tự động đăng ký 2 lệnh `/new` và `/update` lên server của bạn!)*

---

## 3. Hướng dẫn sử dụng lệnh trên Discord

Chỉ **Admin / Moderator** mới thấy và dùng được 2 lệnh này:

### Lệnh `/new` (Việt Hóa Mới)
- Gõ `/new` -> dán link Steam vào ô `steam` (ví dụ: `https://store.steampowered.com/app/2849080/Kingdom_Rush_5_Alliance_TD/`).
- Tùy chọn: đính kèm `anh_bia` nếu muốn dùng ảnh tự thiết kế thay cho ảnh Steam, hoặc chỉnh `ping_everyone`.
- Bảng Modal bật lên để điền nhanh: **Phiên bản**, **Nhóm/Người dịch**, **Lời nhắn hướng dẫn**, rồi bấm **Submit**.

### Lệnh `/update` (Cập Nhật Việt Hóa — 1 hoặc nhiều game)
- Gõ `/update` -> Bảng Modal bật lên:
  - **Cập nhật 1 game**: Dán 1 link Steam vào ô đầu tiên.
  - **Cập nhật nhiều game cùng lúc (tối đa 10 game)**: Xuống dòng, mỗi dòng dán 1 link Steam:
    ```text
    https://store.steampowered.com/app/2849080/Kingdom_Rush_5_Alliance_TD/
    https://store.steampowered.com/app/1245620/ELDEN_RING/ | v1.3 Fix lỗi dịch DLC
    ```
  - **Game ngoài Steam**: Nhập theo cú pháp `Tên Game | https://link-anh-bia.jpg | Ghi chú (tùy chọn)`.
