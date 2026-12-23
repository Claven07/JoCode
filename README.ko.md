<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">AI 코딩 에이전트를 위한 독립적인 오픈 소스 워크스페이스.</p>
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

### 설치 및 소스 빌드

저장소 루트에서 의존성을 설치합니다:

```bash
bun install
```

#### 터미널 인터페이스

터미널 인터페이스를 시작합니다. 다른 프로젝트를 열려면 디렉터리를, 이 저장소를 열려면 `.` 을 지정합니다:

```bash
bun dev [directory]
```

#### 웹 애플리케이션

웹 애플리케이션을 사용하려면 포트 4096에서 실행 중인 로컬 JoCode 서버가 필요합니다. 먼저 서버를 시작합니다:

```bash
bun dev serve --port 4096
```

그런 다음 별도의 터미널에서 웹 애플리케이션을 시작합니다:

```bash
bun --cwd packages/app dev
```

웹 애플리케이션을 빌드합니다:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

독립 실행형 Windows x64 CLI 실행 파일과 포터블 ZIP 아카이브를 빌드합니다(설치, 사전 요구 사항 및 검증은 [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) 및 [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) 참고):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Windows 빌드가 끝난 뒤 저장소에 로컬로 생성된 빌드 디렉터리에서 Windows 사용자 설치(`%LOCALAPPDATA%\Programs\JoCode`, 관리자 권한 및 Bun 불필요):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### 검사 실행

```bash
bun run check
```

### Agents

JoCode 에는 내장 에이전트 2개가 있으며 터미널에서는 `Shift+Tab` 키, 웹 애플리케이션에서는 `Mod+.` 키로 전환할 수 있습니다.

- **build** - 기본값, 개발 작업을 위한 전체 권한 에이전트
- **plan** - 분석 및 코드 탐색을 위한 읽기 전용 에이전트
  - 기본적으로 파일 편집을 거부
  - 낯선 코드베이스를 탐색하거나 변경을 계획할 때 적합

또한 복잡한 검색과 여러 단계 작업을 위한 **general** 서브 에이전트가 포함되어 있습니다.
내부적으로 사용되며, 메시지에서 `@general` 로 호출할 수 있습니다.

[agents](./README.md#agents--architecture) 에 대해 더 알아보세요.

### 문서

프로젝트에 대한 일반 정보는 JoCode [**메인 README**](./README.md) 를 참고하세요.

### 기여하기

JoCode 에 기여하고 싶다면, Pull Request 를 제출하기 전에 [contributing docs](./CONTRIBUTING.md) 를 읽어주세요.

### JoCode 기반으로 만들기

JoCode 와 관련된 프로젝트를 진행하면서 이름에 "jocode"(예: "jocode-dashboard" 또는 "jocode-mobile") 를 포함한다면, README 에 해당 프로젝트가 JoCode 팀이 만든 것이 아니며 어떤 방식으로도 우리와 제휴되어 있지 않다는 점을 명시해 주세요.

---
