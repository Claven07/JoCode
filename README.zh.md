<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">面向 AI Coding Agent 的独立开源工作空间。</p>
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

### 安装与从源码构建

在仓库根目录安装依赖：

```bash
bun install
```

#### 终端界面

启动终端界面。传入一个目录可打开其他项目，传入 `.` 则打开本仓库：

```bash
bun dev [directory]
```

#### Web 应用

Web 应用需要一个在 4096 端口运行的本地 JoCode 服务器。请先启动服务器：

```bash
bun dev serve --port 4096
```

然后在另一个终端中启动 Web 应用：

```bash
bun --cwd packages/app dev
```

构建 Web 应用：

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

构建独立的 Windows x64 CLI 可执行文件和便携式 ZIP 压缩包（安装说明、前置条件与验证方法请参阅 [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) 和 [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md)）：

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Windows 构建完成后，从仓库中本地生成的构建目录执行 Windows 用户级安装（`%LOCALAPPDATA%\Programs\JoCode`，无需管理员权限或 Bun）：

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### 运行检查

```bash
bun run check
```

### Agents

JoCode 内置两种 Agent，可在终端中用 `Shift+Tab`、在 Web 应用中用 `Mod+.` 快速切换：

- **build** - 默认模式，具备完整权限，适合开发工作
- **plan** - 只读模式，适合代码分析与探索
  - 默认拒绝修改文件
  - 便于探索未知代码库或规划改动

另外还包含一个 **general** 子 Agent，用于复杂搜索和多步任务，内部使用，也可在消息中输入 `@general` 调用。

了解更多 [Agents](./README.md#agents--architecture) 相关信息。

### 文档

项目的总体介绍请查看 JoCode 的 [**主 README**](./README.md)。

### 参与贡献

如有兴趣贡献代码，请在提交 PR 前阅读 [贡献指南 (Contributing Docs)](./CONTRIBUTING.md)。

### 基于 JoCode 进行开发

如果你在项目名中使用了 “jocode”（如 “jocode-dashboard” 或 “jocode-mobile”），请在 README 里注明该项目不是 JoCode 团队官方开发，且不存在隶属关系。

---
