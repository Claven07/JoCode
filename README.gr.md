<p align="center">
  <a href="https://github.com/Claven07/JoCode">
    <picture>
      <source srcset=".github/assets/jocode-logo-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/jocode-logo-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/jocode-logo-light.svg" alt="JoCode logo">
    </picture>
  </a>
</p>
<p align="center">Ένας ανεξάρτητος χώρος εργασίας ανοικτού κώδικα για πράκτορες προγραμματισμού με τεχνητή νοημοσύνη.</p>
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

### Εγκατάσταση και μεταγλώττιση από τον πηγαίο κώδικα

Εγκατάστησε τις εξαρτήσεις από τον ριζικό κατάλογο του αποθετηρίου:

```bash
bun install
```

#### Διεπαφή τερματικού

Ξεκίνησε τη διεπαφή τερματικού. Δώσε έναν κατάλογο για να ανοίξεις άλλο έργο ή `.` για να ανοίξεις αυτό το αποθετήριο:

```bash
bun dev [directory]
```

#### Εφαρμογή Web

Η εφαρμογή web χρειάζεται έναν τοπικό διακομιστή JoCode που εκτελείται στη θύρα 4096. Ξεκίνησε πρώτα τον διακομιστή:

```bash
bun dev serve --port 4096
```

Στη συνέχεια, ξεκίνησε την εφαρμογή web σε ξεχωριστό τερματικό:

```bash
bun --cwd packages/app dev
```

Μεταγλώττισε την εφαρμογή web:

```bash
bun --cwd packages/app build
```

#### Windows x64 CLI

Δημιούργησε το αυτόνομο εκτελέσιμο CLI για Windows x64 και το φορητό αρχείο ZIP (δες [docs/release/WINDOWS_INSTALLATION_GUIDE.md](./docs/release/WINDOWS_INSTALLATION_GUIDE.md) και [docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md](./docs/release/WINDOWS_STANDALONE_DISTRIBUTION.md) για εγκατάσταση, προαπαιτούμενα και επαλήθευση):

```powershell
$env:NODE_OPTIONS = "--max-old-space-size=4096"
bun --cwd packages/cli run build:windows
bun --cwd packages/cli run package:windows
```

Εγκατάσταση χρήστη στα Windows από τον κατάλογο build που δημιουργείται τοπικά στο αποθετήριο, αφού ολοκληρωθεί το build για Windows (`%LOCALAPPDATA%\Programs\JoCode`, χωρίς δικαιώματα διαχειριστή ή Bun):

```powershell
powershell -ExecutionPolicy Bypass -File .\packages\cli\script\install.ps1 -SourceDir .\packages\cli\dist\windows-x64 -AddToPath
```

#### Έλεγχοι

```bash
bun run check
```

### Πράκτορες

Το JoCode περιλαμβάνει δύο ενσωματωμένους πράκτορες μεταξύ των οποίων μπορείτε να εναλλάσσεστε με `Shift+Tab` στο τερματικό ή με `Mod+.` στην εφαρμογή Web.

- **build** - Προεπιλεγμένος πράκτορας με πλήρη πρόσβαση για εργασία πάνω σε κώδικα
- **plan** - Πράκτορας μόνο ανάγνωσης για ανάλυση και εξερεύνηση κώδικα
  - Αρνείται την επεξεργασία αρχείων από προεπιλογή
  - Ιδανικός για εξερεύνηση άγνωστων αρχείων πηγαίου κώδικα ή σχεδιασμό αλλαγών

Περιλαμβάνεται επίσης ένας **general** υποπράκτορας για σύνθετες αναζητήσεις και πολυβηματικές διεργασίες.
Χρησιμοποιείται εσωτερικά και μπορεί να κληθεί χρησιμοποιώντας `@general` στα μηνύματα.

Μάθετε περισσότερα για τους [πράκτορες](./README.md#agents--architecture).

### Οδηγός Χρήσης

Για γενικές πληροφορίες σχετικά με το έργο, [**δες το κύριο README του JoCode**](./README.md).

### Συνεισφορά

Εάν ενδιαφέρεσαι να συνεισφέρεις στο JoCode, διαβάστε τα [οδηγό χρήσης συνεισφοράς](./CONTRIBUTING.md) πριν υποβάλεις ένα pull request.

### Δημιουργία πάνω στο JoCode

Εάν εργάζεσαι σε ένα έργο σχετικό με το JoCode και χρησιμοποιείτε το "jocode" ως μέρος του ονόματός του, για παράδειγμα "jocode-dashboard" ή "jocode-mobile", πρόσθεσε μια σημείωση στο README σας για να διευκρινίσεις ότι δεν είναι κατασκευασμένο από την ομάδα του JoCode και δεν έχει καμία σχέση με εμάς.

---
