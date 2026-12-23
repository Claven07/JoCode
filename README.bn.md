<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">এআই কোডিং এজেন্টদের জন্য একটি স্বাধীন ওপেন সোর্স ওয়ার্কস্পেস।</p>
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

### ইনস্টলেশন ও সোর্স থেকে বিল্ড

রিপোজিটরির রুট থেকে ডিপেন্ডেন্সিগুলো ইনস্টল করুন:

```bash
bun install
```

#### টার্মিনাল ইন্টারফেস

টার্মিনাল ইন্টারফেস চালু করুন। অন্য কোনো প্রজেক্ট খুলতে একটি ডিরেক্টরি দিন, অথবা এই রিপোজিটরি খুলতে `.` দিন:

```bash
bun dev [directory]
```

#### ওয়েব অ্যাপ্লিকেশন

ওয়েব অ্যাপ্লিকেশনের জন্য পোর্ট 4096-এ একটি লোকাল JoCode সার্ভার চালু থাকতে হবে। প্রথমে সার্ভার চালু করুন:

```bash
bun dev serve --port 4096
```

তারপর আলাদা একটি টার্মিনালে ওয়েব অ্যাপ্লিকেশন চালু করুন:

```bash
bun --cwd packages/app dev
```

ওয়েব অ্যাপ্লিকেশন বিল্ড করুন:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

স্ট্যান্ডঅ্যালোন Windows x64 CLI এক্সিকিউটেবল এবং পোর্টেবল ZIP আর্কাইভ বিল্ড করুন (ইনস্টলেশন, পূর্বশর্ত ও যাচাইকরণের জন্য দেখুন [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) এবং [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md)):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Windows বিল্ড সম্পন্ন হওয়ার পর রিপোজিটরিতে লোকালি তৈরি হওয়া বিল্ড ডিরেক্টরি থেকে Windows ব্যবহারকারীর ইনস্টলেশন (`%LOCALAPPDATA%\Programs\JoCode`, অ্যাডমিন অধিকার বা Bun প্রয়োজন নেই):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### যাচাইকরণ (Checks)

```bash
bun run check
```

### এজেন্টস (Agents)

JoCode এ দুটি বিল্ট-ইন এজেন্ট রয়েছে যা আপনি টার্মিনালে `Shift+Tab` এবং ওয়েব অ্যাপ্লিকেশনে `Mod+.` দিয়ে পরিবর্তন করতে পারবেন।

- **build** - ডিফল্ট, ডেভেলপমেন্টের কাজের জন্য সম্পূর্ণ অ্যাক্সেসযুক্ত এজেন্ট
- **plan** - বিশ্লেষণ এবং কোড এক্সপ্লোরেশনের জন্য রিড-ওনলি এজেন্ট
  - ডিফল্টভাবে ফাইল এডিট করতে দেয় না
  - অপরিচিত কোডবেস এক্সপ্লোর করা বা পরিবর্তনের পরিকল্পনা করার জন্য আদর্শ

এছাড়াও জটিল অনুসন্ধান এবং মাল্টিস্টেপ টাস্কের জন্য একটি **general** সাবএজেন্ট অন্তর্ভুক্ত রয়েছে।
এটি অভ্যন্তরীণভাবে ব্যবহৃত হয় এবং মেসেজে `@general` লিখে ব্যবহার করা যেতে পারে।

এজেন্টদের সম্পর্কে আরও জানুন: [docs](./README.md#agents--architecture)।

### ডকুমেন্টেশন (Documentation)

প্রজেক্ট সম্পর্কে সাধারণ তথ্যের জন্য, [**JoCode-এর মূল README দেখুন**](./README.md)।

### অবদান (Contributing)

আপনি যদি JoCode এ অবদান রাখতে চান, অনুগ্রহ করে একটি পুল রিকোয়েস্ট সাবমিট করার আগে আমাদের [কন্ট্রিবিউটিং ডকস](./CONTRIBUTING.md) পড়ে নিন।

### JoCode এর উপর বিল্ডিং (Building on JoCode)

আপনি যদি এমন প্রজেক্টে কাজ করেন যা JoCode এর সাথে সম্পর্কিত এবং প্রজেক্টের নামের অংশ হিসেবে "jocode" ব্যবহার করেন, উদাহরণস্বরূপ "jocode-dashboard" বা "jocode-mobile", তবে দয়া করে আপনার README তে একটি নোট যোগ করে স্পষ্ট করুন যে এই প্রজেক্টটি JoCode দল দ্বারা তৈরি হয়নি এবং আমাদের সাথে এর কোনো সরাসরি সম্পর্ক নেই।

---
