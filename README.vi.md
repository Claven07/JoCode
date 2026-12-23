<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Không gian làm việc độc lập, mã nguồn mở dành cho các agent lập trình AI.</p>
<p align="center">
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

---

### Cài đặt và build từ mã nguồn

Cài đặt các gói phụ thuộc từ thư mục gốc của repository:

```bash
bun install
```

#### Giao diện terminal

Khởi động giao diện terminal. Truyền vào một thư mục để mở dự án khác, hoặc `.` để mở repository này:

```bash
bun dev [directory]
```

#### Ứng dụng web

Ứng dụng web cần một máy chủ JoCode cục bộ đang chạy trên cổng 4096. Hãy khởi động máy chủ trước:

```bash
bun dev serve --port 4096
```

Sau đó, khởi động ứng dụng web trong một terminal riêng:

```bash
bun --cwd packages/app dev
```

Build ứng dụng web:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Build tệp thực thi CLI độc lập cho Windows x64 và tệp nén ZIP di động (xem [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) và [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) để biết hướng dẫn cài đặt, điều kiện tiên quyết và xác minh):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Cài đặt cho người dùng trên Windows từ thư mục build được tạo cục bộ trong repository sau khi bản build Windows hoàn tất (`%LOCALAPPDATA%\Programs\JoCode`, không cần quyền quản trị hoặc Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Kiểm tra

```bash
bun run check
```

### Agents (Đại diện)

JoCode bao gồm hai agent được tích hợp sẵn mà bạn có thể chuyển đổi bằng `Shift+Tab` trong terminal hoặc `Mod+.` trong ứng dụng web.

- **build** - Agent mặc định, có toàn quyền truy cập cho công việc lập trình
- **plan** - Agent chỉ đọc dùng để phân tích và khám phá mã nguồn
  - Mặc định từ chối việc chỉnh sửa tệp
  - Lý tưởng để khám phá các codebase lạ hoặc lên kế hoạch thay đổi

Ngoài ra còn có một subagent **general** dùng cho các tìm kiếm phức tạp và tác vụ nhiều bước.
Agent này được sử dụng nội bộ và có thể gọi bằng cách dùng `@general` trong tin nhắn.

Tìm hiểu thêm về [agents](./README.md#agents--architecture).

### Tài liệu

Để biết thông tin chung về dự án, [**hãy xem README chính của JoCode**](./README.md).

### Đóng góp

Nếu bạn muốn đóng góp cho JoCode, vui lòng đọc [tài liệu hướng dẫn đóng góp](./CONTRIBUTING.md) trước khi gửi pull request.

### Xây dựng trên nền tảng JoCode

Nếu bạn đang làm việc trên một dự án liên quan đến JoCode và sử dụng "jocode" như một phần của tên dự án, ví dụ "jocode-dashboard" hoặc "jocode-mobile", vui lòng thêm một ghi chú vào README của bạn để làm rõ rằng dự án đó không được xây dựng bởi đội ngũ JoCode và không liên kết với chúng tôi dưới bất kỳ hình thức nào.

---
