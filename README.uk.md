<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Незалежний робочий простір з відкритим кодом для AI-агентів програмування.</p>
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

### Встановлення та збірка з вихідного коду

Встановіть залежності з кореня репозиторію:

```bash
bun install
```

#### Термінальний інтерфейс

Запустіть термінальний інтерфейс. Вкажіть каталог, щоб відкрити інший проєкт, або `.`, щоб відкрити цей репозиторій:

```bash
bun dev [directory]
```

#### Вебзастосунок

Вебзастосунку потрібен локальний сервер JoCode, запущений на порту 4096. Спочатку запустіть сервер:

```bash
bun dev serve --port 4096
```

Потім в окремому терміналі запустіть вебзастосунок:

```bash
bun --cwd packages/app dev
```

Зберіть вебзастосунок:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Зберіть автономний виконуваний файл CLI для Windows x64 та портативний ZIP-архів (інструкції зі встановлення, вимоги та перевірку див. у [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) і [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md)):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Встановлення для користувача на Windows із каталогу збірки, який створюється локально в репозиторії після завершення збірки для Windows (`%LOCALAPPDATA%\Programs\JoCode`, без прав адміністратора й без Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Перевірки

```bash
bun run check
```

### Агенти

JoCode містить два вбудовані агенти, між якими можна перемикатися комбінацією `Shift+Tab` у терміналі або `Mod+.` у вебзастосунку.

- **build** - Агент за замовчуванням із повним доступом для завдань розробки
- **plan** - Агент лише для читання для аналізу та дослідження коду
  - За замовчуванням забороняє редагування файлів
  - Ідеально підходить для дослідження незнайомих кодових баз або планування змін

Також доступний допоміжний агент **general** для складного пошуку та багатокрокових завдань.
Він використовується всередині системи й може бути викликаний у повідомленнях через `@general`.

Дізнайтеся більше про [agents](./README.md#agents--architecture).

### Документація

Загальну інформацію про проєкт дивіться в [**основному README JoCode**](./README.md).

### Внесок

Якщо ви хочете зробити внесок в JoCode, будь ласка, прочитайте нашу [документацію для контриб'юторів](./CONTRIBUTING.md) перед надсиланням pull request.

### Проєкти на базі JoCode

Якщо ви працюєте над проєктом, пов'язаним з JoCode, і використовуєте "jocode" у назві, наприклад "jocode-dashboard" або "jocode-mobile", додайте примітку до свого README.
Уточніть, що цей проєкт не створений командою JoCode і жодним чином не афілійований із нами.

---
