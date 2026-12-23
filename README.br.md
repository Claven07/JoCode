<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="Logo do JoCode">
    </picture>
  </a>
</p>
<p align="center">Um espaço de trabalho independente e de código aberto para agentes de programação com IA.</p>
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

### Instalação e compilação a partir do código-fonte

Instale as dependências a partir da raiz do repositório:

```bash
bun install
```

#### Interface de terminal

Inicie a interface de terminal. Informe um diretório para abrir outro projeto, ou `.` para abrir este repositório:

```bash
bun dev [directory]
```

#### Aplicação web

A aplicação web precisa de um servidor local do JoCode em execução na porta 4096. Inicie o servidor primeiro:

```bash
bun dev serve --port 4096
```

Depois, inicie a aplicação web em um terminal separado:

```bash
bun --cwd packages/app dev
```

Compile a aplicação web:

```bash
bun --cwd packages/app build
```

#### CLI para Windows x64

Compile o executável CLI independente para Windows x64 e o arquivo ZIP portátil (consulte [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) e [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) para instalação, pré-requisitos e verificação):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Instalação de usuário no Windows a partir do diretório de saída gerado localmente no repositório, depois que a compilação para Windows terminar (`%LOCALAPPDATA%\Programs\JoCode`, sem privilégios de administrador nem Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Verificações

```bash
bun run check
```

### Agents

O JoCode inclui dois agents integrados, que você pode alternar com `Shift+Tab` no terminal ou com `Mod+.` na aplicação web.

- **build** - Padrão, agent com acesso total para trabalho de desenvolvimento
- **plan** - Agent somente leitura para análise e exploração de código
  - Nega edições de arquivos por padrão
  - Ideal para explorar codebases desconhecidas ou planejar mudanças

Também há um subagent **general** para buscas complexas e tarefas em várias etapas.
Ele é usado internamente e pode ser invocado com `@general` nas mensagens.

Saiba mais sobre [agents](./README.md#agents--architecture).

### Documentação

Para informações gerais sobre o projeto, [**veja o README principal do JoCode**](./README.md).

### Contribuir

Se você tem interesse em contribuir com o JoCode, leia os [contributing docs](./CONTRIBUTING.md) antes de enviar um pull request.

### Construindo com JoCode

Se você estiver trabalhando em um projeto relacionado ao JoCode e estiver usando "jocode" como parte do nome (por exemplo, "jocode-dashboard" ou "jocode-mobile"), adicione uma nota no README para deixar claro que não foi construído pela equipe do JoCode e não é afiliado a nós de nenhuma forma.

---
