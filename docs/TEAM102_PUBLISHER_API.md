# Tài Liệu Kết Nối HTTP API Cho `Team102_Publisher.exe`

Khi Bot đang chạy và `ENABLE_PUBLISHER_API=true` trong `.env`, Bot sẽ mở cổng HTTP cục bộ mặc định tại:
- **Base URL**: `http://127.0.0.1:3102` *(Nếu đặt Bot trên VPS riêng còn `Team102_Publisher.exe` chạy ở máy cá nhân, đổi `API_HOST=0.0.0.0` và mở port/tunnel hoặc trỏ qua domain)*
- **Xác thực**: Gửi Header `x-api-key: <PUBLISHER_API_KEY>` (hoặc `Authorization: Bearer <PUBLISHER_API_KEY>`).

---

## 1. Danh sách Endpoint

### `GET /api/health`
Kiểm tra trạng thái hoạt động của Bot (không cần API Key).
- **Response (`200 OK`)**:
  ```json
  {
    "ok": true,
    "botReady": true,
    "botTag": "Tạp Việt Hóa Game#1234"
  }
  ```

---

### `POST /api/publish/new`
Tự động đăng bài **Việt Hóa Mới** (`[Hoàn Thành] <Tên Game> VIỆT HÓA` + Ảnh bìa Steam + 2 nút Launcher & Web).

- **Headers**:
  - `Content-Type: application/json`
  - `x-api-key: <PUBLISHER_API_KEY>`
- **JSON Body**:
  ```json
  {
    "steamUrl": "https://store.steampowered.com/app/2849080/Kingdom_Rush_5_Alliance_TD/",
    "buildId": "16589421",
    "version": "v1.0 - Hoàn thành",
    "notes": "Các bạn tải về trải nghiệm tiếng Việt trọn vẹn nhé 🥰",
    "webUrl": "https://www.tapviethoa.online/library",
    "pingEveryone": true
  }
  ```
  *(Mặc định `Nhóm / Người dịch` luôn hiển thị là **Tạp Việt Hóa**. Chỉ bắt buộc `steamUrl` hoặc `steamAppId`, các trường khác đều tùy chọn).*

---

### `POST /api/publish/update`
Tự động đăng bài **Cập Nhật Việt Hóa** (`[Cập Nhật] <Tên Game> VIỆT HÓA`) kèm thông báo tương thích phiên bản mới nhất trên Steam và tag `@everyone`. Hỗ trợ **1 game hoặc nhiều game cùng lúc (tối đa 10 game)** chỉ bằng link Steam.

- **JSON Body (Khi cập nhật 1 game)**:
  ```json
  {
    "steamUrl": "https://store.steampowered.com/app/2849080/",
    "buildId": "16601234"
  }
  ```

- **JSON Body (Khi cập nhật nhiều game cùng lúc)**:
  ```json
  {
    "games": [
      "https://store.steampowered.com/app/2849080/",
      "https://store.steampowered.com/app/1245620/"
    ]
  }
  ```

---

## 2. Code mẫu tích hợp vào `Team102_Publisher.exe`

### Nếu `Team102_Publisher.exe` viết bằng C# (.NET / WinForms / WPF)
```csharp
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

public static class DiscordBotPublisher
{
    private static readonly HttpClient Client = new HttpClient();
    private const string BotBaseUrl = "http://127.0.0.1:3102";
    private const string ApiKey = "thay_doi_chuoi_bi_mat_nay_truoc_khi_chay";

    public static async Task PublishNewAsync(string steamUrl, string version, string translator, string notes)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{BotBaseUrl}/api/publish/new");
        request.Headers.Add("x-api-key", ApiKey);

        var payload = new
        {
            steamUrl,
            version,
            translator,
            notes,
            pingEveryone = true
        };

        request.Content = new StringContent(
            JsonSerializer.Serialize(payload),
            Encoding.UTF8,
            "application/json"
        );

        using var response = await Client.SendAsync(request);
        response.EnsureSuccessStatusCode();
    }
}
```

### Nếu `Team102_Publisher.exe` viết bằng Python (PyInstaller / CustomTkinter / PyQt)
```python
import requests

BOT_BASE_URL = "http://127.0.0.1:3102"
API_KEY = "thay_doi_chuoi_bi_mat_nay_truoc_khi_chay"

def notify_discord_new(steam_url: str, version: str = "", translator: str = "Tạp Việt Hóa Game", notes: str = ""):
    resp = requests.post(
        f"{BOT_BASE_URL}/api/publish/new",
        headers={"x-api-key": API_KEY},
        json={
            "steamUrl": steam_url,
            "version": version,
            "translator": translator,
            "notes": notes,
            "pingEveryone": True,
        },
        timeout=15,
    )
    resp.raise_for_status()
    return resp.json()
```
