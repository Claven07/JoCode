<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Niezależna, otwartoźródłowa przestrzeń robocza dla agentów AI do kodowania.</p>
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

### Instalacja i budowanie ze źródeł

Zainstaluj zależności z katalogu głównego repozytorium:

```bash
bun install
```

#### Interfejs terminalowy

Uruchom interfejs terminalowy. Podaj katalog, aby otworzyć inny projekt, lub `.`, aby otworzyć to repozytorium:

```bash
bun dev [directory]
```

#### Aplikacja webowa

Aplikacja webowa wymaga lokalnego serwera JoCode działającego na porcie 4096. Najpierw uruchom serwer:

```bash
bun dev serve --port 4096
```

Następnie w osobnym terminalu uruchom aplikację webową:

```bash
bun --cwd packages/app dev
```

Zbuduj aplikację webową:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Zbuduj samodzielny plik wykonywalny CLI dla Windows x64 oraz przenośne archiwum ZIP (instrukcje instalacji, wymagania wstępne i weryfikację znajdziesz w [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) i [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md)):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Instalacja dla użytkownika w systemie Windows z katalogu wygenerowanego lokalnie w repozytorium po zakończeniu budowania dla Windows (`%LOCALAPPDATA%\Programs\JoCode`, bez uprawnień administratora i bez Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Sprawdzenia

```bash
bun run check
```

### Agents

JoCode zawiera dwóch wbudowanych agentów, między którymi możesz przełączać się skrótem `Shift+Tab` w terminalu lub `Mod+.` w aplikacji webowej.

- **build** - Domyślny agent z pełnym dostępem do pracy developerskiej
- **plan** - Agent tylko do odczytu do analizy i eksploracji kodu
  - Domyślnie odmawia edycji plików
  - Idealny do poznawania nieznanych baz kodu lub planowania zmian

Dodatkowo jest subagent **general** do złożonych wyszukiwań i wieloetapowych zadań.
Jest używany wewnętrznie i można go wywołać w wiadomościach przez `@general`.

Dowiedz się więcej o [agents](./README.md#agents--architecture).

### Dokumentacja

Ogólne informacje o projekcie znajdziesz w [**głównym pliku README JoCode**](./README.md).

### Współtworzenie

Jeśli chcesz współtworzyć JoCode, przeczytaj [contributing docs](./CONTRIBUTING.md) przed wysłaniem pull requesta.

### Budowanie na JoCode

Jeśli pracujesz nad projektem związanym z JoCode i używasz "jocode" jako części nazwy (na przykład "jocode-dashboard" lub "jocode-mobile"), dodaj proszę notatkę do swojego README, aby wyjaśnić, że projekt nie jest tworzony przez zespół JoCode i nie jest z nami w żaden sposób powiązany.

---
