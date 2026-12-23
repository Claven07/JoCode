<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Ein unabhängiger Open-Source-Arbeitsbereich für KI-Coding-Agents.</p>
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

### Installation und Build aus dem Quellcode

Installiere die Abhängigkeiten im Repository-Stammverzeichnis:

```bash
bun install
```

#### Terminal-Oberfläche

Starte die Terminal-Oberfläche. Gib ein Verzeichnis an, um ein anderes Projekt zu öffnen, oder `.`, um dieses Repository zu öffnen:

```bash
bun dev [directory]
```

#### Webanwendung

Die Webanwendung braucht einen lokalen JoCode-Server, der auf Port 4096 läuft. Starte zuerst den Server:

```bash
bun dev serve --port 4096
```

Starte danach in einem separaten Terminal die Webanwendung:

```bash
bun --cwd packages/app dev
```

Erstelle die Webanwendung:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Erstelle die eigenständige Windows-x64-CLI-Datei und das portable ZIP-Archiv (siehe [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) und [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) für Installation, Voraussetzungen und Überprüfung):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Benutzerinstallation unter Windows aus dem lokal erzeugten Build-Verzeichnis des Repositorys, nachdem der Windows-Build abgeschlossen ist (`%LOCALAPPDATA%\Programs\JoCode`, ohne Administratorrechte oder Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Prüfungen

```bash
bun run check
```

### Agents

JoCode enthält zwei eingebaute Agents, zwischen denen du im Terminal mit `Shift+Tab` und in der Webanwendung mit `Mod+.` wechseln kannst.

- **build** - Standard-Agent mit vollem Zugriff für Entwicklungsarbeit
- **plan** - Nur-Lese-Agent für Analyse und Code-Exploration
  - Verweigert Datei-Edits standardmäßig
  - Ideal zum Erkunden unbekannter Codebases oder zum Planen von Änderungen

Außerdem ist ein **general**-Subagent für komplexe Suchen und mehrstufige Aufgaben enthalten.
Dieser wird intern genutzt und kann in Nachrichten mit `@general` aufgerufen werden.

Mehr dazu unter [Agents](./README.md#agents--architecture).

### Dokumentation

Allgemeine Infos zum Projekt findest du in der [**Haupt-README von JoCode**](./README.md).

### Beitragen

Wenn du zu JoCode beitragen möchtest, lies bitte unsere [Contributing Docs](./CONTRIBUTING.md), bevor du einen Pull Request einreichst.

### Auf JoCode aufbauen

Wenn du an einem Projekt arbeitest, das mit JoCode zusammenhängt und "jocode" als Teil seines Namens verwendet (z.B. "jocode-dashboard" oder "jocode-mobile"), füge bitte einen Hinweis in deine README ein, dass es nicht vom JoCode-Team gebaut wird und nicht in irgendeiner Weise mit uns verbunden ist.

---
