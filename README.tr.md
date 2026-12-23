<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Yapay zeka kodlama ajanları için bağımsız, açık kaynaklı bir çalışma alanı.</p>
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

### Kurulum ve Kaynaktan Derleme

Bağımlılıkları depo kök dizininden kurun:

```bash
bun install
```

#### Terminal Arayüzü

Terminal arayüzünü başlatın. Başka bir projeyi açmak için bir dizin, bu depoyu açmak için `.` belirtin:

```bash
bun dev [directory]
```

#### Web Uygulaması

Web uygulaması, 4096 numaralı portta çalışan yerel bir JoCode sunucusuna ihtiyaç duyar. Önce sunucuyu başlatın:

```bash
bun dev serve --port 4096
```

Ardından ayrı bir terminalde web uygulamasını başlatın:

```bash
bun --cwd packages/app dev
```

Web uygulamasını derleyin:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Bağımsız Windows x64 CLI çalıştırılabilir dosyasını ve taşınabilir ZIP arşivini derleyin (kurulum, ön koşullar ve doğrulama için [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) ve [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) dosyalarına bakın):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Windows derlemesi tamamlandıktan sonra depoda yerel olarak oluşturulan derleme dizininden Windows kullanıcı kurulumu (`%LOCALAPPDATA%\Programs\JoCode`, yönetici hakları veya Bun gerekmez):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Kontroller

```bash
bun run check
```

### Ajanlar

JoCode, terminalde `Shift+Tab`, web uygulamasında ise `Mod+.` ile aralarında geçiş yapabileceğiniz iki yerleşik (built-in) ajan içerir.

- **build** - Varsayılan, geliştirme çalışmaları için tam erişimli ajan
- **plan** - Analiz ve kod keşfi için salt okunur ajan
  - Varsayılan olarak dosya düzenlemelerini reddeder
  - Tanımadığınız kod tabanlarını keşfetmek veya değişiklikleri planlamak için ideal

Ayrıca, karmaşık aramalar ve çok adımlı görevler için bir **genel** alt ajan bulunmaktadır.
Bu dahili olarak kullanılır ve mesajlarda `@general` ile çağrılabilir.

[Ajanlar](./README.md#agents--architecture) hakkında daha fazla bilgi edinin.

### Dokümantasyon

Proje hakkında genel bilgi için [**JoCode'un ana README dosyasına göz atın**](./README.md).

### Katkıda Bulunma

JoCode'a katkıda bulunmak istiyorsanız, lütfen bir pull request göndermeden önce [katkıda bulunma dokümanlarımızı](./CONTRIBUTING.md) okuyun.

### JoCode Üzerine Geliştirme

JoCode ile ilgili bir proje üzerinde çalışıyorsanız ve projenizin adının bir parçası olarak "jocode" kullanıyorsanız (örneğin, "jocode-dashboard" veya "jocode-mobile"), lütfen README dosyanıza projenin JoCode ekibi tarafından geliştirilmediğini ve bizimle hiçbir şekilde bağlantılı olmadığını belirten bir not ekleyin.

---
