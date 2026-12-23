<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">พื้นที่ทำงานแบบโอเพนซอร์สที่เป็นอิสระ สำหรับเอเจนต์การเขียนโค้ดด้วย AI</p>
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

### การติดตั้งและการบิลด์จากซอร์สโค้ด

ติดตั้งแพ็กเกจที่จำเป็นจากไดเรกทอรีรากของรีโพซิทอรี:

```bash
bun install
```

#### อินเทอร์เฟซเทอร์มินัล

เริ่มอินเทอร์เฟซเทอร์มินัล ระบุไดเรกทอรีเพื่อเปิดโปรเจกต์อื่น หรือระบุ `.` เพื่อเปิดรีโพซิทอรีนี้:

```bash
bun dev [directory]
```

#### เว็บแอปพลิเคชัน

เว็บแอปพลิเคชันต้องใช้เซิร์ฟเวอร์ JoCode ภายในเครื่องที่ทำงานบนพอร์ต 4096 ให้เริ่มเซิร์ฟเวอร์ก่อน:

```bash
bun dev serve --port 4096
```

จากนั้นเริ่มเว็บแอปพลิเคชันในเทอร์มินัลแยกต่างหาก:

```bash
bun --cwd packages/app dev
```

บิลด์เว็บแอปพลิเคชัน:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

บิลด์ไฟล์ปฏิบัติการ CLI แบบสแตนด์อโลนสำหรับ Windows x64 และไฟล์ ZIP แบบพกพา (ดูรายละเอียดการติดตั้ง ข้อกำหนดเบื้องต้น และการตรวจสอบได้ที่ [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) และ [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md)):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

การติดตั้งสำหรับผู้ใช้บน Windows จากไดเรกทอรีบิลด์ที่สร้างขึ้นภายในรีโพซิทอรีหลังจากบิลด์สำหรับ Windows เสร็จแล้ว (`%LOCALAPPDATA%\Programs\JoCode` ไม่ต้องใช้สิทธิ์ผู้ดูแลระบบหรือ Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### การตรวจสอบ

```bash
bun run check
```

### เอเจนต์

JoCode รวมเอเจนต์ในตัวสองตัวที่คุณสามารถสลับได้ด้วย `Shift+Tab` ในเทอร์มินัล หรือ `Mod+.` ในเว็บแอปพลิเคชัน

- **build** - เอเจนต์เริ่มต้น มีสิทธิ์เข้าถึงแบบเต็มสำหรับงานพัฒนา
- **plan** - เอเจนต์อ่านอย่างเดียวสำหรับการวิเคราะห์และการสำรวจโค้ด
  - ปฏิเสธการแก้ไขไฟล์โดยค่าเริ่มต้น
  - เหมาะสำหรับสำรวจโค้ดเบสที่ไม่คุ้นเคยหรือวางแผนการเปลี่ยนแปลง

นอกจากนี้ยังมีเอเจนต์ย่อย **general** สำหรับการค้นหาที่ซับซ้อนและงานหลายขั้นตอน
ใช้ภายในและสามารถเรียกใช้ได้โดยใช้ `@general` ในข้อความ

เรียนรู้เพิ่มเติมเกี่ยวกับ [เอเจนต์](./README.md#agents--architecture)

### เอกสารประกอบ

สำหรับข้อมูลทั่วไปเกี่ยวกับโปรเจกต์ [**ดู README หลักของ JoCode**](./README.md)

### การมีส่วนร่วม

หากคุณสนใจที่จะมีส่วนร่วมใน JoCode โปรดอ่าน [เอกสารการมีส่วนร่วม](./CONTRIBUTING.md) ก่อนส่ง Pull Request

### การสร้างบน JoCode

หากคุณทำงานในโปรเจกต์ที่เกี่ยวข้องกับ JoCode และใช้ "jocode" เป็นส่วนหนึ่งของชื่อ เช่น "jocode-dashboard" หรือ "jocode-mobile" โปรดเพิ่มหมายเหตุใน README ของคุณเพื่อชี้แจงว่าไม่ได้สร้างโดยทีม JoCode และไม่ได้เกี่ยวข้องกับเราในทางใด

---
