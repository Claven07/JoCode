<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Nezavisan open source radni prostor za AI agente za programiranje.</p>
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

### Instalacija i izgradnja iz izvornog koda

Instalirajte zavisnosti iz korijenskog direktorija repozitorija:

```bash
bun install
```

#### Terminalski interfejs

Pokrenite terminalski interfejs. Navedite direktorij da otvorite drugi projekat, ili `.` da otvorite ovaj repozitorij:

```bash
bun dev [directory]
```

#### Web aplikacija

Web aplikaciji je potreban lokalni JoCode server koji radi na portu 4096. Prvo pokrenite server:

```bash
bun dev serve --port 4096
```

Zatim u zasebnom terminalu pokrenite web aplikaciju:

```bash
bun --cwd packages/app dev
```

Izgradite web aplikaciju:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Izgradite samostalni Windows x64 CLI izvršni fajl i prenosivu ZIP arhivu (pogledajte [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) i [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) za instalaciju, preduslove i provjeru):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Korisnička instalacija na Windows sistemu iz direktorija izgradnje koji se lokalno generiše u repozitoriju, nakon što se Windows izgradnja završi (`%LOCALAPPDATA%\Programs\JoCode`, bez administratorskih prava i bez Bun-a):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Provjere

```bash
bun run check
```

### Agenti

JoCode uključuje dva ugrađena agenta između kojih možeš prebacivati prečicom `Shift+Tab` u terminalu ili `Mod+.` u web aplikaciji.

- **build** - Podrazumijevani agent sa punim pristupom za razvoj
- **plan** - Agent samo za čitanje za analizu i istraživanje koda
  - Podrazumijevano zabranjuje izmjene datoteka
  - Idealan za istraživanje nepoznatih codebase-ova ili planiranje izmjena

Uključen je i **general** pod-agent za složene pretrage i višekoračne zadatke.
Koristi se interno i može se pozvati pomoću `@general` u porukama.

Saznaj više o [agentima](./README.md#agents--architecture).

### Dokumentacija

Za opće informacije o projektu, [**pogledaj glavni JoCode README**](./README.md).

### Doprinosi

Ako želiš doprinositi JoCode-u, pročitaj [upute za doprinošenje](./CONTRIBUTING.md) prije slanja pull requesta.

### Gradnja na JoCode-u

Ako radiš na projektu koji je povezan s JoCode-om i koristi "jocode" kao dio naziva, npr. "jocode-dashboard" ili "jocode-mobile", dodaj napomenu u svoj README da projekat nije napravio JoCode tim i da nije povezan s nama.

---
