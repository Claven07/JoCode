<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">為 AI Coding Agent 打造的獨立開源工作空間。</p>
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

### 安裝與從原始碼建置

在儲存庫根目錄安裝相依套件：

```bash
bun install
```

#### 終端機介面

啟動終端機介面。傳入目錄可開啟其他專案，傳入 `.` 則開啟此儲存庫：

```bash
bun dev [directory]
```

#### Web 應用程式

Web 應用程式需要一個在 4096 連接埠上執行的本機 JoCode 伺服器。請先啟動伺服器：

```bash
bun dev serve --port 4096
```

接著在另一個終端機中啟動 Web 應用程式：

```bash
bun --cwd packages/app dev
```

建置 Web 應用程式：

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

建置獨立的 Windows x64 CLI 執行檔與可攜式 ZIP 壓縮檔（安裝說明、前置條件與驗證方式請參閱 [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) 與 [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md)）：

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Windows 建置完成後，從儲存庫中在本機產生的建置目錄進行 Windows 使用者層級安裝（`%LOCALAPPDATA%\Programs\JoCode`，不需系統管理員權限或 Bun）：

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### 執行檢查

```bash
bun run check
```

### Agents

JoCode 內建了兩種 Agent，您可以在終端機中使用 `Shift+Tab`、在 Web 應用程式中使用 `Mod+.` 快速切換。

- **build** - 預設模式，具備完整權限的 Agent，適用於開發工作。
- **plan** - 唯讀模式，適用於程式碼分析與探索。
  - 預設禁止修改檔案。
  - 非常適合用來探索陌生的程式碼庫或規劃變更。

此外，JoCode 還包含一個 **general** 子 Agent，用於處理複雜搜尋與多步驟任務。此 Agent 供系統內部使用，亦可透過在訊息中輸入 `@general` 來呼叫。

了解更多關於 [Agents](./README.md#agents--architecture) 的資訊。

### 線上文件

關於專案的整體資訊，請參閱 JoCode 的 [**主要 README**](./README.md)。

### 參與貢獻

如果您有興趣參與 JoCode 的開發，請在提交 Pull Request 前先閱讀我們的 [貢獻指南 (Contributing Docs)](./CONTRIBUTING.md)。

### 基於 JoCode 進行開發

如果您正在開發與 JoCode 相關的專案，並在名稱中使用了 "jocode"（例如 "jocode-dashboard" 或 "jocode-mobile"），請在您的 README 中加入聲明，說明該專案並非由 JoCode 團隊開發，且與我們沒有任何隸屬關係。

---
