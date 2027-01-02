<p align="center">
  <img src="docs/images/banner.png" alt="Neural Series: eleven cyberpunk desktop apps for Windows" width="100%">
</p>

<p align="center">
  <a href="https://github.com/yigitcakmakci/neural-series/releases/latest"><img src="https://img.shields.io/badge/release-v1.10.0-fcee0a?style=for-the-badge&labelColor=0c0d15" alt="Release v1.10.0"></a>
  <img src="https://img.shields.io/badge/codename-Balat-00f0ff?style=for-the-badge&labelColor=0c0d15" alt="Codename: Balat">
  <a href="https://github.com/yigitcakmakci/neural-series/actions/workflows/build.yml"><img src="https://img.shields.io/github/actions/workflow/status/yigitcakmakci/neural-series/build.yml?branch=main&style=for-the-badge&labelColor=0c0d15&label=build" alt="Build status"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-00f0ff?style=for-the-badge&labelColor=0c0d15" alt="Windows 10 and 11, 64-bit">
  <img src="https://img.shields.io/badge/Electron-44.5.1-00f0ff?style=for-the-badge&labelColor=0c0d15" alt="Electron 44.5.1">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-ff2a4f?style=for-the-badge&labelColor=0c0d15" alt="License: GPL-3.0"></a>
</p>

<p align="center">
  <b>NeuralCalc KX-9 &nbsp;·&nbsp; NeuralPad NP-7 &nbsp;·&nbsp; NeuralNav NV-4 &nbsp;·&nbsp; NeuralTerm NT-5 &nbsp;·&nbsp; NeuralWeb NW-1 &nbsp;·&nbsp; NeuralView VW-3 &nbsp;·&nbsp; NeuralDeck DK-0 &nbsp;·&nbsp; NeuralPulse PL-2 &nbsp;·&nbsp; NeuralSnap SN-8 &nbsp;·&nbsp; NeuralHub HB-4 &nbsp;·&nbsp; NeuralKarf KF-1</b><br>
  <a href="https://github.com/yigitcakmakci/neural-series/releases/latest"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="#install">Install</a> &nbsp;·&nbsp;
  <a href="#user-guide">User guide</a> &nbsp;·&nbsp;
  <a href="#build-from-source">Build from source</a> &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
</p>

> [!IMPORTANT]
> **Neural Series is a personal fantasy, not a product.** I love the cyberpunk genre: rain-soaked neon streets, chrome,
> humming terminals, interfaces that look like they were bolted onto a machine. One day I wondered what my everyday desktop
> tools would look like if they came from that world, and this project is the answer. There is no company behind it,
> no roadmap and no promises. "Neural Systems" and the city of Neo-Istanbul exist only inside these apps. The code is open
> so that anyone who shares the same fantasy can use it, learn from it or build their own version.

---

<a id="overview"></a>

## `// 01` What is Neural Series?

Neural Series is a family of eleven desktop apps for Windows that share one design language: chamfered device frames,
a yellow model band with hazard stripes, scanlines, a soft CRT glow and a beam that slowly sweeps the screen. Each app
carries a model code like a piece of hardware from a fictional maker, Neural Systems.

They are not mock-ups. They are the tools I use every day:

- **Real apps, real work.** NeuralWeb is my daily browser, NeuralNav can take over from File Explorer, NeuralTerm runs
  PowerShell, Command Prompt, Git Bash and WSL, NeuralPad opens and saves real text files in several encodings, and
  NeuralView pages through the pictures of a folder, NeuralPulse watches the machine, NeuralSnap captures and marks up
  the screen, NeuralHub keeps my projects in one place, NeuralKarf lets me talk to Claude by calling a
  name, and NeuralDeck starts any of them from a keystroke.
- **At home in Windows.** Every app has its own executable, icon and taskbar identity, its own Start menu entry, and
  optional hooks into Windows: *Open with*, folder context menus, `nt` in the Run box, a registered web browser.
- **They work together.** A picture you double-click in NeuralNav opens in NeuralView, a path in NeuralTerm's output
  opens in NeuralNav with `Ctrl`+click, and a finished download opens in the Neural app that fits it.
- **One installer, fully reversible.** A single setup installs any combination of the apps for the current user only,
  with no administrator rights, and its uninstaller puts every Windows setting back the way it was.
- **No telemetry.** Nothing is collected or sent anywhere (see [Privacy and network](#privacy)).

<p align="center">
  <img src="docs/images/showcase.png" alt="The Neural apps side by side, with the NeuralDeck palette on top" width="100%">
</p>

<a id="lineup"></a>

## `// 02` The lineup

| | Unit | Model | Version | What it is |
|:-:|---|:-:|:-:|---|
| <img src="apps/neuralcalc/icon.png" width="44" alt=""> | **NeuralCalc** | `KX-9` | 1.10.0 | Scientific calculator with a readout screen, memory and keyboard input |
| <img src="apps/neuralpad/icon.png" width="44" alt=""> | **NeuralPad** | `NP-7` | 1.10.0 | Tabbed notepad with find and replace, encodings, sessions and themes |
| <img src="apps/neuralnav/icon.png" width="44" alt=""> | **NeuralNav** | `NV-4` | 1.10.0 | Tabbed file explorer that can stand in for Windows File Explorer |
| <img src="apps/neuralterm/icon.png" width="44" alt=""> | **NeuralTerm** | `NT-5` | 1.10.0 | Terminal for PowerShell, PowerShell 7, Command Prompt, Git Bash and WSL |
| <img src="apps/neuralweb/icon.png" width="44" alt=""> | **NeuralWeb** | `NW-1` | 1.10.0 | Chromium-based web browser with an ad and tracker shield and a password manager |
| <img src="apps/neuralview/icon.png" width="44" alt=""> | **NeuralView** | `VW-3` | 1.10.0 | Image viewer with folder browsing, zoom, lossless JPEG rotation and EXIF details |
| <img src="apps/neuraldeck/icon.png" width="44" alt=""> | **NeuralDeck** | `DK-0` | 1.10.0 | Launcher and command palette on a global shortcut: apps, folders, files, sums, searches |
| <img src="apps/neuralpulse/icon.png" width="44" alt=""> | **NeuralPulse** | `PL-2` | 1.10.0 | System monitor: CPU, memory, disk, network and GPU graphs, and the processes |
| <img src="apps/neuralsnap/icon.png" width="44" alt=""> | **NeuralSnap** | `SN-8` | 1.10.0 | Screenshot tool on a global shortcut: a region, a window or the screen; arrows, text, pixelate, pin |
| <img src="apps/neuralhub/icon.png" width="44" alt=""> | **NeuralHub** | `HB-4` | 1.10.0 | Project hub for the Claude desktop app: every project in large type, the ones waiting for your answer first, and a box to answer without opening Claude |
| <img src="apps/neuralkarf/icon.png" width="44" alt=""> | **NeuralKarf** | `KF-1` | 1.10.0 | Wake word for the Claude desktop app: say "Karf" and its voice mode opens, with the speech waves at the top of the screen |

The series itself is versioned as a whole: **Neural Series 1.10.0, codename "Balat"**, built on Electron 44.5.1.
See [Versions](#versions) and the [changelog](CHANGELOG.md).

> [!NOTE]
> The apps speak **Turkish or English**, one language for the whole series (see [Language](#language)); only NeuralKarf
> speaks Turkish alone for now. On a Turkish
> Windows they start in Turkish, on any other in English. The screenshots show the Turkish interface; where this guide
> names a label it gives the Turkish one and its English meaning.

<a id="install"></a>

## `// 03` Install

**Requirements:** Windows 10 or 11 (64-bit), about 1.7 GB of disk space. The apps carry their own typefaces and work
offline; NeuralWeb needs a connection to browse, of course, and to refresh its blocking lists.

1. Download **`Neural-Setup-1.10.0.exe`** from the [latest release](https://github.com/yigitcakmakci/neural-series/releases/latest).
2. Run it. The setup is not code-signed, so Windows SmartScreen may say *"Windows protected your PC"*. Choose
   **More info → Run anyway**. You can compare the file's SHA-256 with the one in the release notes first:
   ```powershell
   Get-FileHash .\Neural-Setup-1.10.0.exe -Algorithm SHA256
   ```
3. Follow the wizard: pick the apps and the folder (default `%USERPROFILE%\Neural`), choose how far the apps may hook
   into Windows, then which apps start with Windows and whether to check for new versions (*Seçenekler*, Options).
   Every option can be changed later by running the setup again.

<p align="center">
  <img src="docs/images/screenshots/setup-welcome.png" alt="Setup: welcome page" width="49%">
  <img src="docs/images/screenshots/setup-windows.png" alt="Setup: Windows integration options" width="49%">
</p>

| Windows option (in the wizard) | Default | What it does |
|---|:-:|---|
| Start menu shortcuts (*Başlat menüsü kısayolları*) | on | The apps appear in Start and in Windows search |
| Register NeuralWeb as a browser (*NeuralWeb'i tarayıcı olarak tanıt*) | on | NeuralWeb is offered in **Settings → Apps → Default apps**; choosing it stays with you |
| NeuralPad in *Open with* for `.txt` | on | Your default text editor does not change |
| NeuralView in *Open with* for images | on | JPEG, PNG, GIF, WebP, BMP, ICO, SVG and AVIF; NeuralView also appears in **Settings → Apps → Default apps**, where you can make it your default picture app |
| NeuralTerm `nt` command and context menu | on | `Win+R` → `nt`; *"Open in NeuralTerm"* on folders and drives |
| *"Open with NeuralNav"* context menu | on | Adds NeuralNav to the right-click menu of folders and drives |
| NeuralNav as the default folder opener | off | Double-clicking a folder opens NeuralNav instead of File Explorer |
| Catch File Explorer windows (*Gezgin pencerelerini yakala*) | off | A small watcher hands Explorer windows (including `Win+E`) to NeuralNav |
| Change Windows icons (*Windows simgelerini değiştir*) | off | This PC, Recycle Bin, Network and the user folder get Neural icons |
| Start NeuralDeck with Windows (*NeuralDeck: açılışta başlat*, on the options page) | off | The palette waits in the background from sign-in, ready on `Alt+Space` |
| Start NeuralSnap with Windows (*NeuralSnap: açılışta başlat*, on the options page) | on | NeuralSnap waits in the background from sign-in, ready on `Ctrl+Alt+S` |
| Start NeuralHub with Windows (*NeuralHub: açılışta başlat*, on the options page) | off | NeuralHub waits in the background from sign-in, ready on `Ctrl+Alt+P` |
| Start NeuralKarf with Windows (*NeuralKarf: açılışta başlat*, on the options page) | off | NeuralKarf listens for its name from sign-in |
| Check for new versions (*Yeni sürümleri denetle*, on the options page) | on | Once a day the apps ask GitHub for the latest release and tell you when a new one is out (see [New versions](#updates)) |

**Updating.** Run a newer setup; it finds the existing installation, keeps your options and never touches your
settings or personal data. Apps added to the series since your last install (like NeuralView in 1.1.0) are offered
as checked; an app you leave out stays out at later updates.

**Uninstalling.** Use **Settings → Apps → Installed apps → Neural serisi**. The uninstaller removes the apps,
shortcuts and every Windows registration it made, so folders open in File Explorer again. Your settings, bookmarks,
passwords and notes are kept unless you tick *"Ayarlarımı ve kişisel verilerimi de sil"* (also delete my settings
and personal data).

<details>
<summary><b>Where things live</b></summary>

| What | Where |
|---|---|
| Programs | `%USERPROFILE%\Neural\<App>\Program` (shared runtime in `Neural\Ortak\Electron`) |
| Settings and personal data | `%APPDATA%\NeuralCalc KX-9`, `%APPDATA%\NeuralPad`, `%APPDATA%\NeuralNav`, `%APPDATA%\NeuralTerm`, `%APPDATA%\NeuralWeb`, `%APPDATA%\NeuralView`, `%APPDATA%\NeuralDeck`, `%APPDATA%\NeuralPulse`, `%APPDATA%\NeuralSnap`, `%APPDATA%\NeuralHub`, `%APPDATA%\NeuralKarf`, and the series' theme, language and update files in `%APPDATA%\NeuralSeries` |
| Screenshots | `Pictures\NeuralSnap` (NeuralSnap saves every capture there unless you switch it off) |
| Shortcuts to those data folders | `%USERPROFILE%\Neural\Veriler` |
| Uninstaller | `%USERPROFILE%\Neural\Ortak\NeuralKaldir.exe` |
| Setup log | `%TEMP%\neural-kurulum.log` |

</details>

<details>
<summary><b>Unattended install (switches)</b></summary>

The switches are Turkish, whatever the interface language.

```powershell
# install everything silently with the default options
.\Neural-Setup-1.10.0.exe /sessiz

# pick apps, options and folder; write a log
.\Neural-Setup-1.10.0.exe /sessiz /uygulamalar:NeuralWeb,NeuralTerm /secenekler:baslat,web,nt /hedef:D:\Apps\Neural /gunluk:C:\Temp\neural.log

# install in English, whatever Windows' language (/dil:tr for Turkish)
.\Neural-Setup-1.10.0.exe /sessiz /dil:en

# uninstall silently (add /veriler to delete settings and personal data too)
& "$env:USERPROFILE\Neural\Ortak\NeuralKaldir.exe" /kaldir /sessiz
```

Options for `/secenekler`: `baslat` (Start menu), `web` (register NeuralWeb), `pad` (NeuralPad in *Open with*),
`view` (NeuralView in *Open with*), `nt` (NeuralTerm command and menu), `navmenu` (NeuralNav menu), `navvarsayilan` (NeuralNav as default folder opener),
`izleyici` (Explorer watcher), `deck` (start NeuralDeck with Windows), `snap` (start NeuralSnap with Windows), `hub` (start NeuralHub with Windows), `karf` (start NeuralKarf with Windows), `simge` (Windows icons), `guncelleme` (check for new
versions). Exit code `0` means success.

</details>

<a id="user-guide"></a>

## `// 04` User guide

Nearly every app is a frameless window (NeuralKarf lives in the notification area): drag it by the yellow band, resize it from any edge, and use the small black-and-yellow
buttons on the right of the band to minimize, maximize or close. Each app remembers its window position. NeuralPad,
NeuralNav, NeuralTerm, NeuralWeb, NeuralView, NeuralPulse, NeuralSnap and NeuralHub come with four color themes (NeuralDeck and NeuralKarf follow them): **Neon**, **Buz** (Ice), **Alarm** and **Gündüz** (Daylight).

**One theme for the series.** Pick a theme in any of these apps and the others switch to it within a moment;
apps that are closed start with it next time. Each app has a *"Temayı seriyle eşitle"* (follow the series theme)
switch at the end of its theme menu, on by default (NeuralWeb also has it under *Ayarlar → Görünüm*). Switch it off
and that app keeps its own theme: it neither follows the others nor changes them.

<a id="language"></a>

**Turkish or English.** The whole series speaks one language. Pick it on the setup's first page (*Türkçe* /
*English*), or later in any app under **Dil · Language** (in the theme menu; NeuralWeb has it under
*Ayarlar → Görünüm* / *Settings → Appearance*, NeuralDeck in its settings, NeuralCalc on its `TR | EN` switch). The
change shows the next time each app starts; nothing that is open is interrupted. Without a choice the apps follow
Windows' display language: Turkish on a Turkish Windows, English on any other. The choice lives in
`%APPDATA%\NeuralSeries\language.json`; Start menu names, context menu entries and the uninstaller take the
language the setup ran in.

<a id="updates"></a>

**New versions.** Once a day, the first Neural app you open asks GitHub for the series' latest release; the others use
its answer. When a newer version is out, a Windows notification says so once, and clicking it opens the release page
(in NeuralWeb when it is installed). Until you update, the theme menu of each app (NeuralWeb: *Settings → Appearance*,
NeuralDeck: its settings) shows *"New version: v…"*. Nothing is downloaded or installed by itself: you run the new setup
when you want. Switch the check off with **Check for new versions** (*Yeni sürümleri denetle*) in any app or in the
setup; it is one switch for the whole series, kept in `%APPDATA%\NeuralSeries\update.json`.

**Apps that hand off to each other.** When the right Neural app is installed, the others pass work to it:

| From | What | Opens in |
|---|---|---|
| NeuralNav | Double-click or `Enter` on a picture / on a `.txt`, `.md` or `.log` file | NeuralView / NeuralPad |
| NeuralTerm | `Ctrl`+click a folder or file path in the output / a web address | NeuralNav (with the file selected) / NeuralWeb |
| NeuralWeb | A finished download: *Aç* (open) / *Klasörde göster* (show in folder) | NeuralView or NeuralPad / NeuralNav |
| NeuralView | *Show in NeuralNav* (`Ctrl+E`) | NeuralNav |
| NeuralHub | *Klasör* (Folder) / *Terminal* / *Plan* | NeuralNav / NeuralTerm / NeuralPad |
| NeuralDeck | `nav`, `term`, `pad`, `view`, `web` and the app names | the app of that command |

Other files still open with their Windows program. When the app a hand-off needs is not installed, Windows takes
over: File Explorer, the default browser, or the file's default app.

### <img src="apps/neuralcalc/icon.png" width="28" alt=""> NeuralCalc `KX-9`

<img src="docs/images/screenshots/neuralcalc.png" alt="NeuralCalc KX-9" width="300" align="right">

A calculator built like a handheld device. The readout shows the whole expression above the result.

- **BİLİMSEL** (scientific) shows the function keys: `sin`, `cos`, `tan`, `log`, `ln`, powers, roots, `π`, `e`, factorial, `1/x`.
- **DEG / RAD** switches the angle unit; **SES** turns the key clicks on or off (*KAPALI* = off).
- **MC / MR / M+ / M−** work with one memory slot, and **ANS** brings back the last result.
- Percent works the natural way: `200 + 15%` means *200 plus 15 percent of 200*.

**Keyboard:** digits and `.` or `,` · `+ - * / ^` · `( )` · `%` · `!` · `Enter` or `=` to evaluate ·
`Backspace` to delete · `Esc` to clear · `s` sin · `c` cos · `t` tan · `g` log · `l` ln · `r` √ · `p` π · `e` e · `a` ANS

<br clear="right">

### <img src="apps/neuralpad/icon.png" width="28" alt=""> NeuralPad `NP-7`

<p align="center"><img src="docs/images/screenshots/neuralpad.png" alt="NeuralPad NP-7" width="85%"></p>

A notepad with tabs. The menus are *Dosya* (File), *Düzenle* (Edit), *Biçim* (Format), *Görünüm* (View) and *Yardım* (Help).

- Several files in tabs and several windows; the main window restores its tabs, including unsaved ones, next time.
- Find, replace and *go to line*; word wrap, zoom, print, font choice and the four themes.
- Reads and writes UTF-8, UTF-16 and Turkish ANSI (Windows-1254), keeps Windows (CRLF), Unix (LF) or classic Mac (CR)
  line endings, and shows both in the status bar.

<details>
<summary><b>NeuralPad shortcuts</b></summary>

| Action | Keys |
|---|---|
| New tab / new window | `Ctrl+N` / `Ctrl+Shift+N` |
| Open / save / save as / save all | `Ctrl+O` / `Ctrl+S` / `Ctrl+Shift+S` / `Ctrl+Alt+S` |
| Print | `Ctrl+P` |
| Close tab / close window | `Ctrl+W` / `Ctrl+Shift+W` or `Alt+F4` |
| Next / previous tab | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Y` |
| Find / find next / find previous | `Ctrl+F` / `F3` / `Shift+F3` |
| Replace / replace all (in the replace box) | `Ctrl+H` / `Ctrl+Alt+Enter` |
| Go to line | `Ctrl+G` |
| Zoom in / out / reset | `Ctrl++` / `Ctrl+-` / `Ctrl+0`, or `Ctrl` + mouse wheel |

</details>

### <img src="apps/neuralnav/icon.png" width="28" alt=""> NeuralNav `NV-4`

<p align="center"><img src="docs/images/screenshots/neuralnav.png" alt="NeuralNav NV-4" width="85%"></p>

A file explorer with tabs. The sidebar holds quick access (*Hızlı erişim*), drives (*Sürücüler*), This PC
(*Bu Bilgisayar*) and the Recycle Bin (*Geri Dönüşüm Kutusu*).

- Breadcrumb address bar that turns into a text box, search inside the current folder, sorting (*Sırala*), details or
  tiles view (*Görünüm*) and a preview pane (*Önizleme*) for images and text.
- Copy and move run as background jobs and ask what to do when names clash; deleting goes to the Recycle Bin, and the
  last operation can be undone.
- Double-click or `Enter` opens pictures in NeuralView and `.txt`, `.md` and `.log` files in NeuralPad (several notes
  open together in one NeuralPad window); other files open with their Windows program.
- Right-click offers *Open with*, *Open in NeuralPad* for text files, *Open in NeuralView* (*NeuralView ile aç*) for
  images, *copy path* and properties. The terminal button opens
  NeuralTerm in the current folder.
- Optionally the default folder opener of Windows (see [Install](#install)).

<details>
<summary><b>NeuralNav shortcuts</b></summary>

| Action | Keys |
|---|---|
| Open | `Enter` or double-click |
| Back / forward / up | `Alt+←` / `Alt+→` / `Alt+↑` |
| Address bar / search | `Ctrl+L`, `Alt+D` or `F4` / `Ctrl+F` or `Ctrl+E` |
| Refresh | `F5` |
| New tab / close tab / next tab | `Ctrl+T` / `Ctrl+W` / `Ctrl+Tab` |
| New window / new folder | `Ctrl+N` / `Ctrl+Shift+N` |
| Rename | `F2` |
| Cut / copy / paste | `Ctrl+X` / `Ctrl+C` / `Ctrl+V` |
| Move to Recycle Bin / delete permanently (asks first) | `Del` or `Ctrl+D` / `Shift+Del` |
| Undo | `Ctrl+Z` |
| Copy path / properties / preview pane | `Ctrl+Shift+C` / `Alt+Enter` / `Alt+P` |

</details>

### <img src="apps/neuralterm/icon.png" width="28" alt=""> NeuralTerm `NT-5`

<p align="center"><img src="docs/images/screenshots/neuralterm.png" alt="NeuralTerm NT-5" width="85%"></p>

A terminal with tabs, built on xterm.js and a small bridge to the Windows pseudo console (ConPTY), the same console
interface Windows Terminal uses.

- Shells it finds on your PC: Windows PowerShell, PowerShell 7, Command Prompt (*Komut İstemi*), Git Bash and WSL.
  The `⌄` button next to `+` opens a tab with any of them; the default is set under *Varsayılan kabuk* in the `⋯` menu.
- Start it from anywhere: `Win+R` → `nt`, or right-click a folder → *"NeuralTerm'de aç"* (open in NeuralTerm).
- Right-click copies when text is selected and pastes otherwise. When a shell exits, `Enter` restarts it.
- **`Ctrl`+click a path** in the output to open it in NeuralNav (a file opens with it selected), or **a web address**
  to open it in NeuralWeb. A path is underlined when the pointer is over it; a relative one (`.\src`, or a name in a
  `dir` listing) is read from the folder of the prompt or listing above it. Only paths that exist become links.

<details>
<summary><b>NeuralTerm shortcuts</b></summary>

| Action | Keys |
|---|---|
| New tab (default shell) / with a given shell | `Ctrl+Shift+T` / `Ctrl+Shift+1` … `5` |
| Close tab / next / previous tab | `Ctrl+Shift+W` / `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| New window | `Ctrl+Shift+N` |
| Copy | `Ctrl+C` with a selection, or `Ctrl+Shift+C` |
| Paste | `Ctrl+V` or `Ctrl+Shift+V` |
| Stop the running command | `Ctrl+C` without a selection |
| Font size | `Ctrl+=` / `Ctrl+-` / `Ctrl+0`, or `Ctrl` + mouse wheel |
| Open a path in NeuralNav / an address in NeuralWeb | `Ctrl`+click |

</details>

### <img src="apps/neuralweb/icon.png" width="28" alt=""> NeuralWeb `NW-1`

<p align="center"><img src="docs/images/screenshots/neuralweb.png" alt="NeuralWeb NW-1: new tab page" width="85%"></p>

A Chromium-based browser (through Electron) dressed as a field terminal. The new tab page shows a clock, the search box
and your most visited sites. Searches and suggestions come from Google.

- **Shield (*Kalkan*):** blocks ads, trackers and known malicious addresses before the page loads, using the Ghostery
  ad-blocker engine with the EasyList, EasyPrivacy, uBlock Origin and Peter Lowe lists. The shield icon in the address bar
  turns it off for a single site.
- **Passwords (*Şifreler*):** offers to save sign-ins, fills them in, and keeps them encrypted with your Windows account.
  Showing a saved password asks for **Windows Hello** first.
- **Translation (*Çeviri*):** on a page in another language a bar offers *Türkçeye çevir* (Translate to English, when the
  series speaks English). Google Translate then shows the page in the same tab, links in it stay translated, and *ASLINI
  GÖSTER* in the address bar leads back. Right-click selected text to open just that in Google Translate. NeuralWeb works
  out the language on your PC; Google learns a page's address only when you choose to translate it. Google opens the page
  itself, so pages behind a sign-in cannot be translated, and now and then it first asks whether you are a person. The bar
  can be told not to ask for a language or a site, or switched off (*Ayarlar → Çeviri*).
- **Import from Edge (*Edge'den aktar*):** copies bookmarks, history and saved passwords from Microsoft Edge in one go;
  Edge keeps its own data.
- Tabs and private windows (*gizli pencere*), bookmarks bar and manager, history, downloads, find in page, zoom, print,
  developer tools, site permissions, and the four themes.
- **Downloads (*İndirilenler*):** *Aç* opens a picture in NeuralView and a `.txt`, `.md` or `.log` file in NeuralPad;
  *Klasörde göster* (show in folder) and the downloads folder open in NeuralNav.

<p align="center"><img src="docs/images/screenshots/neuralweb-settings.png" alt="NeuralWeb NW-1: settings" width="85%"></p>

<details>
<summary><b>NeuralWeb shortcuts</b></summary>

| Action | Keys |
|---|---|
| New tab / new window / new private window | `Ctrl+T` / `Ctrl+N` / `Ctrl+Shift+N` |
| Close tab / reopen closed tab | `Ctrl+W` or `Ctrl+F4` / `Ctrl+Shift+T` |
| Next / previous tab / go to the last tab | `Ctrl+Tab` or `Ctrl+PgDn` / `Ctrl+Shift+Tab` or `Ctrl+PgUp` / `Ctrl+9` |
| Address bar | `Ctrl+L`, `Alt+D`, `F6`, `Ctrl+K` or `Ctrl+E` |
| Back / forward / home | `Alt+←` / `Alt+→` / `Alt+Home` |
| Reload / reload without cache | `F5` or `Ctrl+R` / `Ctrl+F5`, `Shift+F5` or `Ctrl+Shift+R` |
| Bookmark this page / bookmarks bar / bookmark manager | `Ctrl+D` / `Ctrl+Shift+B` / `Ctrl+Shift+O` |
| History / downloads | `Ctrl+H` / `Ctrl+J` |
| Find in page | `Ctrl+F`, `F3` or `Ctrl+G` |
| Zoom in / out / reset | `Ctrl++` / `Ctrl+-` / `Ctrl+0` |
| Print / page source / developer tools | `Ctrl+P` / `Ctrl+U` / `F12` or `Ctrl+Shift+I` |
| Full screen | `F11` |
| Clear browsing data | `Ctrl+Shift+Del` |

</details>

### <img src="apps/neuralview/icon.png" width="28" alt=""> NeuralView `VW-3`

<p align="center"><img src="docs/images/screenshots/neuralview.png" alt="NeuralView VW-3 with the information panel open" width="85%"></p>

An image viewer. Open a picture (through *Open with*, by dragging it onto the window, or with *Dosya → Aç*) and the
whole folder comes with it: step through it with the arrow keys, the mouse wheel or the
thumbnail strip at the bottom, sorted by name, date or size (*Görünüm → Sırala*).

- **Formats:** JPEG, PNG, GIF (animated), WebP, BMP, ICO, SVG and AVIF. HEIC/HEIF photos are listed, but NeuralView
  says plainly that it cannot open them; export them as JPEG or PNG first.
- **Zoom:** the picture fits the window; `1` shows it at actual size, `Ctrl` + wheel zooms around the pointer, dragging
  pans, and a double-click switches between fit and 100 %. `F11` is full screen, `Space` starts a slideshow.
- **Rotate:** `R` / `Shift+R` turn the picture on screen; NeuralView asks before it saves. JPEG rotation is lossless
  (only the EXIF orientation changes), PNG and BMP are written again without loss, WebP at the highest quality.
- **Information panel** (`I`, *Bilgi*): dimensions, file size, dates and EXIF data: camera, lens, exposure, aperture,
  ISO and focal length. A picture that carries GPS coordinates is flagged with *"KONUM VERİSİ İÇERİR"* (contains
  location data), worth knowing before you share it.
- Copy the picture or its path, show the file in NeuralNav, rename it, or move it to the Recycle Bin (asks first).
- **Open pictures with a double-click:** inside the series (NeuralNav, NeuralWeb's downloads) pictures already open in
  NeuralView. For File Explorer and the desktop, make NeuralView your default picture app. Windows lets only you change a
  default, so the setup never does it on its own: use **"Varsayılan resim uygulaması yap…"** (make it the default
  picture app) on the setup's last page, or **Settings → Apps → Default apps → NeuralView**, and pick it for the
  picture types you want.

<details>
<summary><b>NeuralView shortcuts</b></summary>

| Action | Keys |
|---|---|
| Next / previous image | `→` / `←`, mouse wheel, or the mouse's back and forward buttons |
| First / last image | `Home` / `End` |
| Fit to window / actual size | `0` / `1` (also with `Ctrl`), or double-click |
| Zoom in / out | `+` / `-`, or `Ctrl` + mouse wheel |
| Rotate right / left / save the rotation | `R` / `Shift+R` / `Ctrl+S` |
| Information panel / thumbnail strip | `I` / `T` |
| Full screen / slideshow / leave either | `F11` / `Space` / `Esc` |
| Copy picture / copy path | `Ctrl+C` / `Ctrl+Shift+C` |
| Show in NeuralNav | `Ctrl+E` |
| Rename / move to Recycle Bin | `F2` / `Del` |
| Open / shortcut list | `Ctrl+O` / `?` or `F1` |

</details>

### <img src="apps/neuraldeck/icon.png" width="28" alt=""> NeuralDeck `DK-0`

<p align="center"><img src="docs/images/screenshots/neuraldeck.png" alt="NeuralDeck DK-0: the command palette" width="70%"></p>

A launcher and command palette that waits in the background. Press **`Alt+Space`** anywhere and a panel drops in at
the top of the screen; type, pick a line with the arrow keys, and press `Enter`. `Tab` completes the selected line
(a command word or a path), `Esc` or a click elsewhere puts the panel away. Its icon in the notification area opens the
panel and the settings, and quits it. The setup can start it with Windows (off by default).

| Type | What happens |
|---|---|
| A program's name, model code or description (`pad`, `NV-4`, `not defteri`) | Starts that app; letters in order are enough (`nrlvw`) |
| `= 12*7`, `calc 2^10`, `hesap 200+15%`, or just `12*7` | Calculates with NeuralCalc's own engine; `Enter` copies the result |
| `nav <folder>`, `gez <folder>` | Opens the folder in NeuralNav, with path completion (`~` and `%USERPROFILE%` work) |
| `term <folder>`, `nt <folder>` | Opens NeuralTerm in that folder |
| `pad <file>`, `view <picture>` | Opens a file in NeuralPad or NeuralView; on their own they list recently opened files |
| `web <address>`, or just `github.com` | Opens the address in NeuralWeb (only `http` and `https`) |
| `ara <words>`, `search <words>` | A Google search in NeuralWeb |
| `tema buz`, `theme daylight` | Switches every app to that theme |
| `cpu`, `işlemci` | The load and the three busiest processes, from NeuralPulse's helper; `Enter` opens NeuralPulse |
| `snap`, `ekran`, `yakala` | Takes a screenshot with NeuralSnap, as its shortcut does; the second line opens NeuralSnap |
| `ayarlar`, `settings` | The shortcut: press the button, then the new keys |

NeuralDeck only ever starts the Neural apps and web addresses, always with the path or address as one argument and
never through a command shell. Commands for apps that are not installed are greyed out. If another program already
uses `Alt+Space` (PowerToys Run, for instance), NeuralDeck says so and you pick another shortcut under *ayarlar*.

### <img src="apps/neuralpulse/icon.png" width="28" alt=""> NeuralPulse `PL-2`

<p align="center"><img src="docs/images/screenshots/neuralpulse.png" alt="NeuralPulse PL-2 with demo data" width="85%"></p>

A system monitor in the shape of a device readout. The top row draws the last 60 seconds of the processor (total and
each core), memory, every disk, the network and the graphics card; the process list below shows each process's CPU,
memory and file location.

- Click a column to sort, type in the search box (name, PID or location), and right-click a process to open its
  location in NeuralNav, copy its path or **end it** (*Süreci sonlandır*). Ending always asks first, and it works only
  on your own processes: NeuralPulse needs no administrator rights, so Windows refuses its own processes.
- Its numbers come from a small helper, `plsensor`, that reads Windows' performance counters about once a second and
  pauses while the window is minimized. Nothing leaves your PC.
- NeuralDeck's `cpu` command asks the same helper for a quick look without opening the window.

<details>
<summary><b>NeuralPulse shortcuts</b></summary>

| Action | Keys |
|---|---|
| Search processes / clear the search | `Ctrl+F` / `Esc` |
| Move through the list | `↑` `↓` `PgUp` `PgDn` `Home` `End` |
| Open file location / copy path | `Enter` / `Ctrl+C` |
| End process (asks first) | `Del` |
| Context menu | `Shift+F10`, the Menu key or right-click |
| Keyboard shortcuts | `F1` |

</details>

### <img src="apps/neuralsnap/icon.png" width="28" alt=""> NeuralSnap `SN-8`

<p align="center"><img src="docs/images/screenshots/neuralsnap.png" alt="NeuralSnap SN-8: the editor with a marked-up capture" width="85%"></p>

A screenshot tool that waits in the background (its icon sits in the notification area; the setup starts it with
Windows). Press **`Ctrl+Alt+S`** anywhere and the screen freezes:

- **Drag** a region, **click** a window, or press **`Enter`** for the whole display; `Esc` or a right-click cancels.
  A magnifier shows the pixels under the pointer and the selection shows its size in pixels.
- The picture goes to the **clipboard** at once and is **saved** in `Pictures\NeuralSnap` with the date and time as its
  name (switch that off in the settings).
- Then the **editor** opens: arrow, rectangle, pen, text, highlighter and **pixelate** (*Bulanıklaştır*), which turns an
  area into large blocks computed from the picture, so the saved file cannot be un-blurred. Every mark stays movable
  until you copy or save. `Ctrl+C` copies the marked-up picture, `Ctrl+S` saves it over the automatic file, and the
  toolbar opens it in NeuralView.
- **Pin** (*Sabitle*, `Ctrl+P`) keeps the picture on top of every window as a small frame: drag it anywhere, zoom it
  with the mouse wheel, close it with a double-click or `Esc`.

The shortcut can be changed in the settings, like NeuralDeck's; if another program already holds it, NeuralSnap says
so. On Windows 11 the `Print Screen` key belongs to Windows' own Snipping Tool, which is why NeuralSnap uses
`Ctrl+Alt+S`.

<details>
<summary><b>NeuralSnap shortcuts</b></summary>

| Action | Keys |
|---|---|
| New capture, from anywhere | `Ctrl+Alt+S` (or `Ctrl+N` in the editor) |
| While capturing: region / window / whole display / cancel | drag / click / `Enter` / `Esc` |
| Select, arrow, rectangle, pen, text, highlighter, pixelate | `V` `A` `R` `P` `T` `H` `B` |
| Colour | `1`–`5` |
| Straight line, square | drag with `Shift` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Y` |
| Delete the selected mark | `Del` |
| Copy / save / save as | `Ctrl+C` / `Ctrl+S` / `Ctrl+Shift+S` |
| Pin to the screen | `Ctrl+P` |
| Zoom / fit / actual size | `Ctrl`+wheel / `Ctrl+0` / `Ctrl+1` |
| Keyboard shortcuts | `F1` |

</details>

### <img src="apps/neuralhub/icon.png" width="28" alt=""> NeuralHub `HB-4`

<p align="center"><img src="docs/images/screenshots/neuralhub.png" alt="NeuralHub HB-4 with demo data: the projects on the left, the selected one on the right" width="85%"></p>

A project hub for people who run several projects with the [Claude](https://claude.com/download) desktop app. Press
**`Ctrl+Alt+P`** and it opens in the middle of the screen, in large type, with one line per project:

- **What waits for you comes first.** A project whose chat asked you something stands at the top with the question
  itself; below it come the projects Claude is working on, then the rest, each with how its last chat ended or the next
  item of its `PLAN.md`.
- **Write to Claude from here.** Pick a project or one of its chats, type your request and press `Enter`. Claude works
  in that folder in the background, the answer appears in the same window, and the Claude app stays where it is. When
  Claude wants to change a file or run a command it asks first, with the whole command or change in front of you:
  *İzin ver* (Allow) or *İzin verme* (Do not allow). New chats can also be allowed to change files without asking, or to
  decide by themselves what to ask (*Ayarlar › Yeni sohbetlerde izinler*).
- **Everything about the project at hand.** The question, the plan, its other chats and the files git has not committed
  yet; *Klasör*, *Terminal* and *Plan* open the project in NeuralNav, NeuralTerm and NeuralPad.
- **Made to be read.** No text is smaller than 16 pixels, and `A+` / `A−` scale everything from 80% to 200%.
- **Your list.** Projects appear by themselves from Claude's chats. You can rename them, hide them, add a folder, or
  move a chat to another project with a right-click; folders and chats themselves are never changed.

Requests are handed to [Claude Code](https://code.claude.com/docs), Anthropic's own program, which the Claude desktop
app brings along (a separate installation is used when there is one). It has a sign-in of its own: the first time,
NeuralHub opens Claude Code's sign-in window, and you sign in there. NeuralHub never sees, stores or passes on your
sign-in, and requests count towards your own Claude usage. A chat of the Claude app goes on in a copy, because two
programs writing one chat would lose messages: the original stays as it was, and the copy lives in NeuralHub. An
approval the Claude app itself is waiting for can only be given there.

For the list it reads the chat records the Claude app keeps on your PC (titles, folders, times, which ones are running
and the short summary of the last answer), and only while its window is open. Neither those records nor the way
permissions are asked is a documented interface: a Claude update may change them, and then NeuralHub shows or does less
until it is adapted. Closing the window leaves it in the notification area, where requests keep running; the setup can
start it with Windows (off by default). NeuralHub is not made or endorsed by Anthropic.

<details>
<summary><b>NeuralHub shortcuts</b></summary>

| Action | Keys |
|---|---|
| Show / put away, from anywhere | `Ctrl+Alt+P` (can be changed in the menu) |
| Move through the projects / pick one | `↑` `↓` / `1`–`9` |
| Write a request for the selected project | `Enter` |
| Send it / new line | `Enter` / `Shift+Enter` |
| Rename the project | `F2` |
| Add a folder | `Ctrl+O` |
| Larger / smaller / usual size | `Ctrl++` / `Ctrl+-` / `Ctrl+0` |
| Context menu | `Shift+F10`, the Menu key or right-click |
| Put the window away | `Esc` |
| Keyboard shortcuts | `F1` |

</details>

### <img src="apps/neuralkarf/icon.png" width="28" alt=""> NeuralKarf `KF-1`

<p align="center"><img src="docs/images/screenshots/neuralkarf.png" alt="NeuralKarf KF-1: the indicator while you speak, and while Claude speaks" width="70%"></p>

A wake word for the [Claude](https://claude.com/download) desktop app, which has a voice mode but no name to call. Say
**"Karf"** and voice mode opens in a new chat without Claude's window coming up; a small device at the top of the main
screen shows the speech waves, cyan while you speak and yellow while Claude does. The cross on it, or *Konuşmayı bitir* in
the tray menu, ends the conversation.

- **It learns your voice.** The first start asks you to say "Karf" five times, and only what sounds like those recordings
  opens anything. Quiet speech is raised first, and calls that led to a real conversation are learned too.
- **With your computer, if you want.** When the Claude app's Code tab has a session named "Karf", that session's voice call
  opens instead of a chat. It works in its own folder with the permissions you gave it; questions about permissions are
  answered on the screen, in Claude.
- **The tray menu:** *Dinle* (listen, on or off), *Sesimi tanıt…* (teach my voice again), *Duyarlılık* (sensitivity: stricter
  when it opens by mistake, looser when it does not hear you), *Bilgisayarıma erişsin* (use the "Karf" session),
  *Windows ile başlat* (start with Windows).

It needs the Claude desktop app and Windows' English (UK or US) speech recognition, which hears the sounds of the word; it
listens to Windows' default microphone. Its menus and messages are in Turkish only. There is no official way to open
voice mode from outside, so it sends Claude's own shortcut (`Alt+Shift+V`) while Claude's window is in front for a moment,
fully transparent, and then gives the front back to your program. A Claude update may change that, and then
NeuralKarf stops opening until it is adapted. NeuralKarf is not made or endorsed by Anthropic.

<a id="under-the-hood"></a>

## `// 05` Under the hood

- **One runtime, ten identities.** All apps but NeuralKarf, a small C# program of its own, run on one copy of Electron 44.5.1 in `Neural\Ortak\Electron`; each app
  folder holds NTFS hard links to it, so the runtime takes disk space once. Every app gets its own copy of
  `electron.exe` with its own icon, name and version written in through the Windows resource API, and its own
  AppUserModelID, so the taskbar groups and pins it as a separate program.
- **Windows helpers in C#.** Small helpers are compiled with the C# compiler that ships with Windows:
  `nvhelper` (shell operations) and `nvwatch` (Explorer watcher) for NeuralNav, `ntpty` (ConPTY bridge) for NeuralTerm,
  `nwdpapi` (Edge import) and `nwhello` (Windows Hello) for NeuralWeb, `plsensor` (performance counters and processes)
  for NeuralPulse and NeuralDeck's `cpu` command, `sngrab` (screen capture, window outlines) for NeuralSnap.
- **The setup** is a C# 5 WinForms program drawn in the same style. The payload is a zip appended to the executable;
  every file is checked against its CRC while it is written, so a damaged download stops the setup instead of
  installing broken files. A `/test` mode keeps every Windows change inside a separate registry key and folder.
- **Two languages, one file per app.** Every text an app shows sits in its `lang\tr.json` and `lang\en.json`;
  `apps\shared\language.js` picks the language when the app starts and `apps\shared\i18n.js` fills the pages
  (placeholders, English plural forms, dates in the interface language). The setup keeps its texts in
  `installer\src\Strings.cs`.
- **Hand-offs without a shell.** `apps\shared\handoff.js` decides which Neural app opens a file, a folder or an address
  and starts it as its own executable with the path as a single argument, as NeuralDeck does; nothing goes through a
  command shell.

```text
neural-series/
├─ .github/workflows/    the build on GitHub Actions (every push; draft releases for version tags)
├─ apps/                 the eleven apps (Electron main and renderer code, C# helpers, icons)
│  ├─ neuralcalc/        KX-9
│  ├─ neuralpad/         NP-7
│  ├─ neuralnav/         NV-4
│  ├─ neuralterm/        NT-5
│  ├─ neuralweb/         NW-1
│  ├─ neuralview/        VW-3
│  ├─ neuraldeck/        DK-0
│  ├─ neuralpulse/       PL-2
│  ├─ neuralsnap/        SN-8
│  ├─ neuralhub/         HB-4
│  ├─ neuralkarf/        KF-1 (C#, WPF)
│  └─ shared/            code the apps share (theme, language, hand-offs, update check, NeuralCalc's engine)
├─ installer/src/        setup and uninstaller (C#)
├─ assets/windows-icons/ optional icon set for This PC, Recycle Bin, Network, user folder
├─ tools/                icon generator and test helpers (DevTools client, screenshots, keystrokes)
├─ tests/                end-to-end and unit tests per app
├─ docs/                 README images and the pages they are rendered from
└─ build.ps1             clean clone → out\Neural-Setup-<version>.exe
```

<a id="build-from-source"></a>

## `// 06` Build from source

You need Windows 10 or 11 (64-bit) and [Node.js](https://nodejs.org/) 20 or newer with npm. PowerShell 5.1 and the
.NET Framework C# compiler are already part of Windows.

```powershell
git clone https://github.com/yigitcakmakci/neural-series.git
cd neural-series
powershell -ExecutionPolicy Bypass -File build.ps1
```

`build.ps1` restores the exact dependency versions from the lock files (Electron, xterm.js, the typefaces from
[Fontsource](https://fontsource.org/), the Ghostery ad blocker), stages every app as the setup installs it in
`out\stage` (with its `fonts\` folder), compiles the helpers and the setup, and writes
`out\Neural-Setup-1.10.0.exe` together with its SHA-256. Run it with `-SkipNpm` to reuse the existing `node_modules`.

**On GitHub.** The same build runs on [GitHub Actions](https://github.com/yigitcakmakci/neural-series/actions/workflows/build.yml)
for every push and pull request, followed by the unit tests; the setup and its release notes are kept with the run
for 14 days. A version tag also opens a draft release with the setup, its SHA-256 and the notes from the changelog
(`tools\release-notes.js`), which is published once the setup has been tried on a real Windows installation.

To try a build without touching your Windows settings, install it in test mode:

```powershell
.\out\Neural-Setup-1.10.0.exe /test /hedef:$env:TEMP\neural-test\Neural
```

Other tools: `tools\make-icons.ps1` redraws every icon, `node tools\make-fonts-css.js` rewrites the font style sheets
in `assets\fonts` (which weights and subsets are bundled), and `node_modules\electron\dist\electron.exe docs\src\render.js`
renders the README images. The tests in `tests\` drive the apps over the DevTools protocol with throwaway profiles:
`node tools\run-tests.js` runs them side by side, off screen where Windows allows it and otherwise on the second monitor,
and `node tools\verify-setup.js` tries a built setup in test mode.
Build first: the README images and some tests use `out\`.

<a id="versions"></a>

## `// 07` Versions

| Release | Codename | Date | Notes |
|---|---|---|---|
| **1.10.0** | **Balat** | 2027-01-02 | NeuralWeb translates pages and selected text with Google Translate, when you ask |
| 1.9.0 | Uskudar | 2027-01-01 | Two new units for the Claude desktop app: the NeuralHub HB-4 project hub and the NeuralKarf KF-1 wake word |
| 1.8.1 | Taksim | 2027-01-01 | Copying pictures works again in NeuralSnap and NeuralView; NeuralWeb clears a copied password from the clipboard |
| 1.8.0 | Taksim | 2026-11-11 | New unit: the NeuralSnap SN-8 screenshot tool, and NeuralDeck's `snap` command |
| 1.7.0 | Moda | 2026-11-11 | New unit: the NeuralPulse PL-2 system monitor, and NeuralDeck's `cpu` command |
| 1.6.0 | Ortakoy | 2026-11-10 | New versions: a once-a-day check and a notification, with a switch in every app and the setup |
| 1.5.0 | Beyoglu | 2026-11-06 | English interface: every app, the setup and the uninstaller speak Turkish or English |
| 1.4.0 | Kadikoy | 2026-10-23 | The apps hand off to each other: pictures to NeuralView, paths in NeuralTerm to NeuralNav, downloads to the app that fits |
| 1.3.0 | Levent | 2026-10-23 | New unit: the NeuralDeck DK-0 launcher and command palette |
| 1.2.1 | Galata | 2026-10-23 | NeuralWeb no longer shows an error box when closed while the pointer is over a link |
| 1.2.0 | Galata | 2026-10-22 | One theme for the series: a theme picked in one app reaches the others |
| 1.1.1 | Karakoy | 2026-10-22 | NeuralView in Windows' Default apps list, and a button in the setup to make it the default |
| 1.1.0 | Karakoy | 2026-10-22 | New unit: the NeuralView VW-3 image viewer, with *Open with NeuralView* in NeuralNav and the setup |
| 1.0.1 | Neo-Istanbul | 2026-10-22 | Bundled typefaces: the apps no longer load fonts from Google Fonts |
| 1.0.0 | Neo-Istanbul | 2026-10-22 | First public release: five apps, the setup and uninstaller |

| Unit | Model | 1.0.0 | 1.0.1 | 1.1.0 | 1.1.1 | 1.2.0 | 1.2.1 | 1.3.0 | 1.4.0 | 1.5.0 | 1.6.0 | 1.7.0 | 1.8.0 | 1.8.1 | 1.9.0 | 1.10.0 |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| NeuralCalc | `KX-9` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralPad | `NP-7` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralNav | `NV-4` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralTerm | `NT-5` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralWeb | `NW-1` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralView | `VW-3` | | | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralDeck | `DK-0` | | | | | | | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralPulse | `PL-2` | | | | | | | | | | | ✔ | ✔ | ✔ | ✔ | ✔ |
| NeuralSnap | `SN-8` | | | | | | | | | | | | ✔ | ✔ | ✔ | ✔ |
| NeuralHub | `HB-4` | | | | | | | | | | | | | | ✔ | ✔ |
| NeuralKarf | `KF-1` | | | | | | | | | | | | | | ✔ | ✔ |

Version numbers follow [Semantic Versioning](https://semver.org/). Every major and minor release gets a codename from
the map of Neo-Istanbul; patch releases (1.0.x, 1.1.x, 1.2.x, ...) keep the codename of their line. Details are in the
[changelog](CHANGELOG.md).

<a id="privacy"></a>

## `// 08` Privacy and network

- The apps collect nothing and have no analytics or crash reporting.
- **The update check** is the one request the apps make by themselves: at most once a day, one app asks
  `api.github.com` for the series' latest release, with a generic User-Agent and nothing about you or your PC. GitHub
  sees the request's IP address, as with any visit. Switch it off in the setup or in any app (*Check for new versions*);
  then NeuralCalc, NeuralPad, NeuralNav, NeuralTerm, NeuralView, NeuralDeck, NeuralPulse, NeuralSnap and NeuralKarf
  connect to nothing at all, and NeuralHub to nothing until you send a request. NeuralPulse reads the process list and the performance counters on your PC only.
- NeuralSnap's screenshots stay on your PC: they go to the clipboard and, unless you switch it off, to
  `Pictures\NeuralSnap`. The frozen screen it shows while you select is held in memory and never kept on disk.
- NeuralHub reads, on your PC only, the chat records of the Claude desktop app (title, folder, time, the summary of the
  last answer), the `PLAN.md` of your projects and what `git` says about their folders. It never writes to the Claude
  app's files. A request you send goes to Claude through Claude Code, under your own sign-in there, together with what
  Claude reads in that folder and, when you carry on a chat, that chat; nothing is sent before you press send. The
  requests and answers are kept in `%APPDATA%\NeuralHub` and, as with any Claude Code chat, in `%USERPROFILE%\.claude`.
- NeuralKarf listens to the microphone while it runs (Windows shows that in the taskbar), and recognizes on your PC only.
  No sound is stored or sent: `%APPDATA%\NeuralKarf` holds a numeric summary of how you say "Karf" and a log of when it
  was called and how well that matched. Once voice mode is open, the conversation is between you and Claude. To find a
  session named "Karf" it reads the titles in the Claude app's session records.
- The typefaces are bundled with the apps, so no font is ever fetched from the internet. NeuralView reads your pictures
  and their EXIF data on your PC only. The series' theme, language and update state are small local files in
  `%APPDATA%\NeuralSeries`.
- NeuralWeb sends a page's address, or the text you selected, to Google Translate only when you ask for a translation;
  Google then reads that page. The guess at a page's language is made on your PC.
- NeuralWeb sends what you type in the address bar to Google for suggestions and search, like most browsers. It
  refreshes its blocking lists from GitHub every few days and, like Chromium, downloads its Turkish and English
  spell-check dictionaries from Google's servers once. Everything else is traffic to the sites you visit.
- Saved passwords are encrypted with your Windows account (Electron `safeStorage`), so other users of the PC cannot read them.

<a id="license"></a>

## `// 09` License and credits

Neural Series is free software under the [GNU General Public License v3.0](LICENSE) or later: you may use, study,
share and change it, and versions you distribute must stay open under the same license.

It stands on the work of others; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md): Electron (Chromium and Node.js),
xterm.js, the Ghostery ad-blocker engine and the community filter lists, and the Chakra Petch, Rajdhani, Share Tech Mono,
IBM Plex Mono, JetBrains Mono, Space Mono and Oxanium typefaces.

*Neural Systems, its products and the city of Neo-Istanbul are fictional. This is a fan project inspired by the
cyberpunk genre and is not affiliated with, endorsed by or connected to any company, game or franchise. Windows,
Microsoft Edge and Google are trademarks of their respective owners.*

<p align="center"><sub><code>NS-1 // NEURAL SERIES // BUILT IN NEO-ISTANBUL, ONE NEON SIGN AT A TIME</code></sub></p>
