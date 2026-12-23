<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Et uavhengig arbeidsområde med åpen kildekode for AI-kodeagenter.</p>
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

### Installasjon og bygging fra kildekode

Installer avhengighetene fra roten av depotet:

```bash
bun install
```

#### Terminalgrensesnitt

Start terminalgrensesnittet. Oppgi en mappe for å åpne et annet prosjekt, eller `.` for å åpne dette depotet:

```bash
bun dev [directory]
```

#### Webapplikasjon

Webapplikasjonen trenger en lokal JoCode-server som kjører på port 4096. Start serveren først:

```bash
bun dev serve --port 4096
```

Start deretter webapplikasjonen i en egen terminal:

```bash
bun --cwd packages/app dev
```

Bygg webapplikasjonen:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Bygg den frittstående Windows x64 CLI-kjørbare filen og det portable ZIP-arkivet (se [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) og [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) for installasjon, forutsetninger og verifisering):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Brukerinstallasjon på Windows fra depotets lokalt genererte byggmappe når Windows-bygget er ferdig (`%LOCALAPPDATA%\Programs\JoCode`, uten administratorrettigheter eller Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Kontroller

```bash
bun run check
```

### Agents

JoCode har to innebygde agents du kan bytte mellom med `Shift+Tab` i terminalen eller `Mod+.` i webapplikasjonen.

- **build** - Standard, agent med full tilgang for utviklingsarbeid
- **plan** - Skrivebeskyttet agent for analyse og kodeutforsking
  - Nekter filendringer som standard
  - Ideell for å utforske ukjente kodebaser eller planlegge endringer

Det finnes også en **general**-subagent for komplekse søk og flertrinnsoppgaver.
Den brukes internt og kan kalles via `@general` i meldinger.

Les mer om [agents](./README.md#agents--architecture).

### Dokumentasjon

For generell informasjon om prosjektet, [**se JoCodes hoved-README**](./README.md).

### Bidra

Hvis du vil bidra til JoCode, les [contributing docs](./CONTRIBUTING.md) før du sender en pull request.

### Bygge på JoCode

Hvis du jobber med et prosjekt som er relatert til JoCode og bruker "jocode" som en del av navnet; for eksempel "jocode-dashboard" eller "jocode-mobile", legg inn en merknad i README som presiserer at det ikke er bygget av JoCode-teamet og ikke er tilknyttet oss på noen måte.

---
