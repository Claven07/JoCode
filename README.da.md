<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Et uafhængigt open source-arbejdsområde til AI-kodeagenter.</p>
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

### Installation og bygning fra kildekode

Installer afhængighederne fra repoets rodmappe:

```bash
bun install
```

#### Terminalgrænseflade

Start terminalgrænsefladen. Angiv en mappe for at åbne et andet projekt, eller `.` for at åbne dette repo:

```bash
bun dev [directory]
```

#### Webapplikation

Webapplikationen kræver en lokal JoCode-server, der kører på port 4096. Start serveren først:

```bash
bun dev serve --port 4096
```

Start derefter webapplikationen i en separat terminal:

```bash
bun --cwd packages/app dev
```

Byg webapplikationen:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Byg den selvstændige Windows x64 CLI-eksekverbare fil og det portable ZIP-arkiv (se [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) og [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) for installation, forudsætninger og verifikation):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Brugerinstallation på Windows fra repoets lokalt genererede build-mappe, når Windows-builden er færdig (`%LOCALAPPDATA%\Programs\JoCode`, uden administratorrettigheder eller Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Kontroller

```bash
bun run check
```

### Agents

JoCode har to indbyggede agents, som du kan skifte mellem med `Shift+Tab` i terminalen eller `Mod+.` i webapplikationen.

- **build** - Standard, agent med fuld adgang til udviklingsarbejde
- **plan** - Skrivebeskyttet agent til analyse og kodeudforskning
  - Afviser filredigering som standard
  - Ideel til at udforske ukendte kodebaser eller planlægge ændringer

Derudover findes der en **general**-subagent til komplekse søgninger og flertrinsopgaver.
Den bruges internt og kan kaldes via `@general` i beskeder.

Læs mere om [agents](./README.md#agents--architecture).

### Dokumentation

For generel information om projektet, [**se JoCodes hoved-README**](./README.md).

### Bidrag

Hvis du vil bidrage til JoCode, så læs vores [contributing docs](./CONTRIBUTING.md) før du sender en pull request.

### Bygget på JoCode

Hvis du arbejder på et projekt der er relateret til JoCode og bruger "jocode" som en del af navnet; f.eks. "jocode-dashboard" eller "jocode-mobile", så tilføj en note i din README, der tydeliggør at projektet ikke er bygget af JoCode-teamet og ikke er tilknyttet os på nogen måde.

---
