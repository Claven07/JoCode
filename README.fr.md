<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="Logo JoCode">
    </picture>
  </a>
</p>
<p align="center">L'agent de codage IA open source.</p>
<p align="center">
  <a href="https://opencode.ai/discord"><img alt="Discord" src="https://img.shields.io/discord/1391832426048651334?style=flat-square&label=discord" /></a>
  <a href="https://www.npmjs.com/package/@opencode/cli"><img alt="npm" src="https://img.shields.io/npm/v/@opencode/cli?style=flat-square" /></a>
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

[![JoCode Terminal UI](services/site/public/v1/docs/assets/lander/screenshot.png)](https://github.com/Claven07/JoCode)

---

### Installation et compilation depuis les sources

#### Application web

Lancez l'application web JoCode localement depuis la racine du dépôt :

```bash
bun install
bun --cwd packages/app dev
```

Compilez l'application web :

```bash
bun --cwd packages/app build
```

#### CLI Windows x64

Compilez l'exécutable CLI autonome Windows x64 et l'archive ZIP portable (voir [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) et [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) pour l'installation, les prérequis et la vérification) :

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Installation utilisateur sous Windows à partir d'un build portable extrait (`%LOCALAPPDATA%\Programs\JoCode`, sans droits d'administrateur ni Bun) :

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Vérifications

```bash
bun run check
```

### Agents

JoCode inclut deux agents intégrés que vous pouvez basculer avec la touche `Tab`.

- **build** - Par défaut, agent avec accès complet pour le travail de développement
- **plan** - Agent en lecture seule pour l'analyse et l'exploration du code
  - Refuse les modifications de fichiers par défaut
  - Demande l'autorisation avant d'exécuter des commandes bash
  - Idéal pour explorer une base de code inconnue ou planifier des changements

Un sous-agent **general** est aussi inclus pour les recherches complexes et les tâches en plusieurs étapes.
Il est utilisé en interne et peut être invoqué via `@general` dans les messages.

En savoir plus sur les [agents](https://opencode.ai/docs/agents).

### Documentation

Pour plus d'informations sur la configuration de JoCode, [**consultez notre documentation**](https://opencode.ai/docs).

### Contribuer

Si vous souhaitez contribuer à JoCode, lisez nos [docs de contribution](./CONTRIBUTING.md) avant de soumettre une pull request.

### Construire avec JoCode

Si vous travaillez sur un projet lié à JoCode et que vous utilisez "jocode" dans le nom du projet (par exemple, "jocode-dashboard" ou "jocode-mobile"), ajoutez une note dans votre README pour préciser qu'il n'est pas construit par l'équipe JoCode et qu'il n'est pas affilié à nous.

---

**Rejoignez notre communauté** [Discord](https://discord.gg/opencode) | [X.com](https://x.com/opencode)
