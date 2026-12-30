<div align="center">

<img src="assets/media/pokopuff-mascot-bounce.gif" alt="Pokopuff — Fluffy Desktop Companion Mascot" width="144" />

# Pokopuff

**Give your desktop a cozy, fluffy little roommate.**  
Turn any photo of your pet, favorite character, or doodle into a **living 2D puppet**, **AI motion loop**, or **real-time 3D toy** that lives right on top of your screen — click-through, ultra-light, and 100% open source.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-3D8B68?style=flat-square" alt="GPL-3.0-or-later License" /></a>
  <img src="https://img.shields.io/badge/Platforms-Linux%20%26%20Windows-2E66B8?style=flat-square" alt="Linux and Windows" />
  <img src="https://img.shields.io/badge/Offline%20Ready-No%20API%20Key%20Needed-5B544B?style=flat-square" alt="Offline Ready" />
  <img src="https://img.shields.io/badge/Eco%20Mode-24%20FPS%20%C2%B7%20Low%20Power-4EA980?style=flat-square" alt="Eco Mode 24 FPS" />
</p>

<h3>⬇️ Download Pokopuff</h3>

<p>
  <a href="https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-x86_64.AppImage"><img src="https://img.shields.io/badge/Download%20for%20Linux-AppImage-E85D3F?style=for-the-badge&logo=linux&logoColor=white" alt="Download Pokopuff for Linux (AppImage)" /></a>
  <a href="https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-windows-portable.exe"><img src="https://img.shields.io/badge/Download%20for%20Windows-Portable%20.exe-2E66B8?style=for-the-badge&logo=windows&logoColor=white" alt="Download Pokopuff for Windows (Portable .exe)" /></a>
  <a href="https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-amd64.deb"><img src="https://img.shields.io/badge/Ubuntu%20%2F%20Debian-.deb-D8941A?style=for-the-badge&logo=ubuntu&logoColor=white" alt="Download Pokopuff for Ubuntu and Debian (.deb)" /></a>
</p>

<p>
  <a href="https://dewinceena.github.io/pokopuff"><b>🌐 Homepage</b></a> ·
  <a href="https://github.com/dewinceena/pokopuff/releases/latest"><b>All Releases</b></a> ·
  <a href="#-minimal-install-windows--every-linux-distro"><b>Install Guide</b></a> ·
  <a href="#-see-pokopuff-in-action"><b>Live Demo</b></a> ·
  <a href="docs/GUIDE.md"><b>Full Manual</b></a> ·
  <a href="CONTRIBUTING.md"><b>Contribute</b></a> ·
  <a href="https://ko-fi.com/dewinceena"><b>☕ Ko-fi</b></a>
</p>

<p><sub><em>Zero install · Zero account · Zero telemetry · macOS? <a href="https://github.com/dewinceena/pokopuff/issues">Vote / track support in Issues</a>.</em></sub></p>

<br />

<img src="assets/brand/pokopuff-hero-banner.png" alt="Pokopuff living happily on top of a minimalist code workspace with Mochi the Shiba, Pipo the frog, and Biscuit the tabby cat" width="100%" />

</div>

<p align="center">
  <img src="assets/media/pokopuff-divider.svg" alt="" width="100%" />
</p>

## Why You'll Love Pokopuff

Most desktop pets are either locked to a tiny set of premade sprites, eat way too much GPU, or break completely on Wayland. **Pokopuff** is built from the ground up to be:

- **Uniquely yours** — Drop *any* photo (your dog, cat, plushie, frog, or sketch) and turn it into a bouncing desktop companion in seconds.
- **Zero-install & minimal footprint** — Portable `.exe` on Windows, zero-sudo AppImage (with automatic FUSE-free fallback!) on every Linux distro, and closing the Studio window destroys its WebGL context to free RAM while the lightweight overlay keeps living quietly in your tray.
- **100% click-through & distraction-free** — Never steals keyboard focus, never blocks clicks, floats smoothly across every workspace.
- **Actually offline-capable** — Ships with **16 animated starter companions** (12 procedural 3D toys + 4 illustrated 2D puppets) and an **Instant Local Cutout** mode. No account, no login, no telemetry, no API key required to enjoy Pokopuff.
- **Optional AI superpowers** — Plug in your own local `fal.ai` key whenever you want HD fur cutouts, AI-generated looping videos, or sculpted 3D `.GLB` toys.

---

## ✨ See Pokopuff in Action

<div align="center">
  <img src="assets/media/pokopuff-behaviors-demo.gif" alt="Animated demo showing Desk Perch, Screen Patrol, Edge Peeker, and Break Buddy speech bubble modes on a desktop" width="84%" />
  <br />
  <sub><em>Click-through live overlay cycling through Desk Perch, Screen Patrol, Edge Peeker, and Break Buddy — zero focus stealing, 24 FPS Eco Mode.</em></sub>
</div>

<p align="center">
  <img src="assets/media/pokopuff-divider.svg" alt="" width="100%" />
</p>

## 🎨 Turn One Photo Into Three Kinds of Life

<div align="center">
  <img src="assets/brand/pokopuff-pipeline.png" alt="Creation pipeline turning a photo into a Live 2D Puppet, AI Motion Loop, or 3D Sculpted Toy" width="100%" />
</div>

<br />

| Mode | What You Get | Powered By | API Key? |
| :--- | :--- | :--- | :---: |
| **Live 2D Puppet** | Instant edge-cutout sticker brought to life with GPU-composited breathing, hops, tilts & spins | Built-in local cutout *(or optional BiRefNet v2 Heavy / Bria RMBG 2.0 HD fur matte)* | **No (Free & Offline!)** |
| **AI Motion Loop** | Smooth looping video of your pet wagging, hopping, stretching, or dancing | Seedance Pro Fast, Wan 2.2, or Kling 2.1 + optional `fal-ai/birefnet/v2/video` | Optional `fal.ai` |
| **3D Sculpted Toy** | Real-time rotatable `.GLB` 3D figurine animated by Pokopuff's Three.js Life Engine (breathing, hops, waddle & cursor gaze) | Tripo H3.5, Tripo H3.1, Meshy v7.5 / 6, multi-view Hunyuan 3D v3.1 Pro, Hyper3D Rodin v2, or Trellis 2 (+ pre-3D edge isolation & optional Meshy auto-rig) | Optional `fal.ai` |
| **Direct Import** | Bring your own `.glb`, `.gltf`, `.webm`, `.mp4`, `.mov`, `.gif`, `.png`, or `.webp` | Copied safely into Pokopuff's local library | **No (Free & Offline!)** |

### 🐾 Meet the Built-in Starter Cast

All **16 animated starters** are ready the very second you open Pokopuff — zero setup needed, with **10 moods** and **5 lighting presets**:

- **12 Procedural 3D Vinyl Toys:** **Mochi** (Shiba Inu), **Pipo** (Frog), **Yuzu** (Capybara), **Kumo** (Cloud), **Boba** (Axolotl), **BEEP-0** (Retro Pixel Bot), **Matcha** (Boba Slime), **Nyx** (Night Owl), **Ember** (Mythic Dragon), **Tako** (Octopus), **Pebble** (Penguin), and **Boo-Berry** (Sprout Ghost).
- **4 Illustrated 2D Puppets:** **Biscuit** (Tabby Cat), **Narutomaki** (Ramen Bowl), **Kinoko** (Mushroom Sprite), and **Toast** (Corgi Loaf with melting butter).

<p align="center">
  <img src="assets/media/pokopuff-divider.svg" alt="" width="100%" />
</p>

## 🚀 Minimal Install (Windows & Every Linux Distro)

> **Zero bloat. Zero admin/sudo needed. Zero accounts.**  
> Visit the **[Pokopuff Homepage](https://dewinceena.github.io/pokopuff)** for auto-detected downloads, click a button below, or run the 1-line installer for your OS.

| Platform | Download | Notes |
| :--- | :--- | :--- |
| **Linux (All Distros)** | **[Download `Pokopuff-linux-x86_64.AppImage`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-x86_64.AppImage)** | Zero-install universal AppImage (Arch, Omarchy, Fedora, openSUSE…) |
| **Ubuntu / Debian / Mint** | **[Download `Pokopuff-linux-amd64.deb`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-amd64.deb)** | Native `.deb` package with launcher entry |
| **Linux (Archive)** | **[Download `Pokopuff-linux-x64.tar.gz`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-x64.tar.gz)** | Plain portable archive |
| **Windows 10 / 11 (Portable)** | **[Download `Pokopuff-windows-portable.exe`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-windows-portable.exe)** | Double-click & run — zero install, zero admin |
| **Windows 10 / 11 (Installer)** | **[Download `Pokopuff-windows-setup.exe`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-windows-setup.exe)** | Standard setup with Start Menu & Desktop shortcuts |

*(Or browse every release on the **[GitHub Releases](https://github.com/dewinceena/pokopuff/releases/latest)** page.)*

### 🐧 Every Linux Distro *(Ubuntu, Debian, Fedora, Arch, Omarchy, Mint, Pop!\_OS, openSUSE, Void…)*

**Option A — Zero-Install AppImage (fastest)**
1. Download **[`Pokopuff-linux-x86_64.AppImage`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-x86_64.AppImage)**.
2. Make it executable and run:
   ```bash
   chmod +x Pokopuff-linux-x86_64.AppImage
   ./Pokopuff-linux-x86_64.AppImage
   ```
   *(Or grab the [`.deb`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-amd64.deb) on Ubuntu/Debian/Mint, or the [`.tar.gz`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-linux-x64.tar.gz) anywhere.)*

**Option B — 1-Command Zero-Sudo Installer (recommended — adds app launcher icon & fixes missing FUSE2 automatically!)**
```bash
curl -fsSL https://raw.githubusercontent.com/dewinceena/pokopuff/main/scripts/install-linux.sh | bash
```
What `install-linux.sh` does cleanly inside your home folder (no `sudo`!):
- Detects if `libfuse.so.2` is missing (common on fresh Ubuntu 24.04 & minimal Arch/Omarchy) and automatically extracts for **instant FUSE-free launch**.
- Installs the fluffy Pokopuff icon + `.desktop` entry so Pokopuff appears right inside **Omarchy Walker, GNOME, KDE, Wofi, Rofi, and Fuzzel**.
- Adds `~/.local/bin/pokopuff` (so `pokopuff`, `pokopuff --background`, and `pokopuff --ozone-platform=x11` work from anywhere).
- Uninstall anytime with `bash scripts/uninstall-linux.sh` *(keeps your saved pets unless you pass `--purge`)*.

**Option C — Arch Linux / Omarchy (AUR — Coming Soon)**
- `pokopuff-bin` on the AUR is **coming soon**! For now, use the 1-command zero-sudo installer (`Option B`) or the AppImage (`Option A`) — both work out of the box on Arch & Omarchy.
- *(Want to build a local Arch package today? The `PKGBUILD` template lives in [`packaging/aur/`](packaging/aur/).)*

---

### 🌿 Omarchy & Hyprland *(First-Class, Zero Config!)*

Pokopuff was built and tested natively on **Omarchy (Hyprland Wayland)** — it just works out of the box:

- **Native Wayland layer-shell helper**: Ships a lightweight C `wlr-layer-shell` + `viewporter` overlay helper (`native/wayland/pokopuff-layer-overlay.c`) using a compact offscreen atlas, tight multi-rect SHM uploads, and per-pet input hit rects.
- **Auto-applied window rules**: On Hyprland 0.53+ (and legacy `< 0.53`), Pokopuff automatically detects your version and applies the floating, pinned, borderless, shadow-free, blur-free, click-through `windowrule` rules at runtime via `hyprctl --batch`. **Pokopuff never edits your config files.**
- **Walker Launcher**: After running the 1-command installer (`install-linux.sh`), just press `Super + Space` and type **`Pokopuff`**.
- **Wayland / X11 auto-detection**: Pokopuff automatically applies `--ozone-platform-hint=auto` on Linux, so double-clicking or launching from a menu always picks the best display backend.

<details>
<summary><b>Optional: Persistent snippet for <code>~/.config/hypr/hyprland.conf</code></b></summary>

If you'd like the rules permanently in your config (also one-click copyable inside **Settings → Desktop Overlay Environment**):

```ini
# Hyprland 0.53+ (Omarchy default)
windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_focus true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay)$
windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay \(Drag\))$
```

</details>

---

### 🪟 Windows 10 & Windows 11

**Option A — Zero-Install Portable `.exe` (literally double-click & play!)**
1. Download **[`Pokopuff-windows-portable.exe`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-windows-portable.exe)**.
2. Double-click it. Done! No installer, no admin prompt, no registry clutter.

**Option B — Standard Setup Installer**
- Download and run **[`Pokopuff-windows-setup.exe`](https://github.com/dewinceena/pokopuff/releases/latest/download/Pokopuff-windows-setup.exe)** for Start Menu & Desktop shortcuts and your choice of install folder.

**Option C — Zero-Admin PowerShell One-Liner**
```powershell
irm https://raw.githubusercontent.com/dewinceena/pokopuff/main/scripts/install-windows.ps1 | iex
```
*(Places Pokopuff neatly in `%LOCALAPPDATA%\Pokopuff\Pokopuff.exe` with no admin prompt. Remove anytime with `.\scripts\install-windows.ps1 -Uninstall`.)*

> **Windows SmartScreen note:** Because Pokopuff is a free, open-source app without a paid EV code-signing certificate yet, Windows may show a *"Windows protected your PC"* prompt on first launch. Click **More info → Run anyway** — or inspect every line of the source and automated build in [`.github/workflows/release.yml`](.github/workflows/release.yml).

---

### 🍎 macOS Status

macOS prebuilt binaries aren't available yet — **Linux (Wayland/X11)** and **Windows 10/11** are the supported targets today. Want macOS support? Open or upvote the request in **[GitHub Issues](https://github.com/dewinceena/pokopuff/issues)** so we can prioritize it!

---

### 🛠️ Build & Run From Source

Requires **Node.js 20+** and **npm**:

```bash
git clone https://github.com/dewinceena/pokopuff.git
cd pokopuff
npm install
npm run build
npm start
```

Other handy commands:

```bash
npm run dev               # Live-reload Studio + Electron
npm run start:bg          # Launch quietly in the system tray + overlay
npm run start:x11         # Force X11 backend on Linux if preferred
npm run dist:linux        # Build AppImage + tar.gz + .deb into release/
npm run dist:win          # Build portable .exe + NSIS installer into release/
npm run site:build        # Stage static homepage into dist-site/
```

<p align="center">
  <img src="assets/media/pokopuff-divider.svg" alt="" width="100%" />
</p>

## 🧭 First 2 Minutes With Pokopuff

1. **Launch Pokopuff** — **Mochi** (3D Shiba) immediately hops onto your screen corner!
2. **Drag on Screen** — Click **Drag on Screen** in the top bar (or from the tray icon), drag Mochi right onto your favorite corner or window edge, then click **Lock & Play** to restore click-through mode.
3. **Make Your Own Pet** — Switch to the **Create** tab, drop a photo of your pet (or click **Try sample pup photo**!), choose **Live Puppet → Instant Local Cutout**, and hit **Save & Put on Stage**.
4. **Go Ultra-Light** — Click **Background** (or simply close the Studio window!). Studio frees 100% of its renderer RAM and WebGL context while your companion keeps vibing softly in the tray at 24 FPS **Eco Mode**.

---

## 📚 Deep-Dive Cheat Sheets

<details>
<summary><b>🎮 Behaviors, Moods & Entrance Transitions</b></summary>

**Behaviors**
- **Desk Perch** — Stays gently perched in your chosen spot and breathes.
- **Screen Patrol** — Waddles cheerfully back and forth with automatic horizontal flip.
- **Edge Peeker** — Curiously leans in from the screen border.
- **Free Roam** — Drifts playfully around its home anchor.
- **Cursor Buddy** — Watches and tracks your mouse pointer live across the screen!

**Moods**: `Idle` · `Happy` · `Curious` · `Sleepy` · `Spin` · `Excited` · `Dance` · `Float` · `Shy` · `Vibing`  
**Lighting Presets**: `Warm` · `Studio` · `Sunset` · `Neon` · `Soft`  
**Transitions**: `Pop` · `Slide Edge` · `Peek Tilt` · `Drop Bounce` · `Fade`  
**Cursor Dodge & Shortcuts**: Dodge or ghost pets when your mouse gets close so they never block a button, plus global `Ctrl+Alt+M` (toggle move) and `Ctrl+Alt+H` (hop pets out of the way).

</details>

<details>
<summary><b>⏰ Smart Presence & Break Buddy Schedules</b></summary>

- **Always Here** — Lives continuously on your screen (0 timer wakeups!).
- **Peek-a-Boo** — Pops in every `X` minutes for `Y` seconds, then tucks away.
- **Active Hours** — Appears only during your chosen window *(overnight windows like `22:00 → 06:00` work too!)*.
- **Break Buddy** — Pops up periodically with a custom tactile speech bubble *(e.g. "Time for a quick stretch & sip of water!")*.
- Hit **Summon Now** inside the Stage Inspector anytime to test your pet's entrance immediately!

</details>

<details>
<summary><b>✨ Optional fal.ai API Setup (HD Cutout, AI Video & 3D GLB)</b></summary>

Open **Settings** (gear icon) inside Pokopuff Studio to paste your `fal.ai` API key (stored **strictly locally** on your machine), or export it before launch:

```bash
# Linux
export FAL_KEY="your_fal_api_key"
pokopuff
```

```powershell
# Windows (PowerShell)
$env:FAL_KEY="your_fal_api_key"
.\Pokopuff.exe
```

Included model presets:
- **Cutout & Pre-3D Edge Isolation**: `BiRefNet v2 Heavy` (`fal-ai/birefnet/v2`) · `Bria RMBG 2.0` (`fal-ai/bria/background/remove`)
- **Image-to-Video**: Seedance Pro Fast · Wan 2.2 · Kling 2.1 Standard (+ optional `fal-ai/birefnet/v2/video`)
- **Image-to-3D**: Tripo H3.5 · Tripo H3.1 · Meshy v7.5 · Meshy 6 · Hunyuan 3D v3.1 Pro (multi-view) · Hyper3D Rodin v2 (multi-view) · Trellis 2 + optional `fal-ai/meshy/rigging`

</details>

<details>
<summary><b>🔋 Performance, Eco Mode & Privacy</b></summary>

- **Eco Mode (ON by default)**: Caps rendering at **24 FPS**, `1×` DPR, on the low-power GPU.
- **Live 3D GLB Optimizer**: Tune imported/generated 3D models in real time with `Auto`, `Eco`, `Balanced`, and `Original` triangle decimation & texture downscaling presets, live mesh/FPS stats, and persistent yaw/pitch/roll/zoom orientation framing.
- **Zero-RAM Studio Close**: Closing Pokopuff Studio destroys the Studio window and its WebGL contexts completely while keeping the overlay and tray alive.
- **Smart Overlay Clock**: Sleeps with **zero** timer wakeups when all companions are set to *Always Here*.
- **100% Local & Private**: No accounts, no cloud sync, no analytics, no telemetry. Everything stays inside `~/.config/pokopuff` (Linux) or `%APPDATA%\pokopuff` (Windows).

</details>

---

## 📖 Want Everything?

Read the complete **[Pokopuff User Manual & Platform Handbook → `docs/GUIDE.md`](docs/GUIDE.md)** for:
- Distro-by-distro Linux guides (**Omarchy / Hyprland, Ubuntu, Debian, Mint, Fedora, Arch, GNOME, KDE, Sway, X11**) and **Windows 10/11** tips
- Photo framing & AI motion prompt recipes for adorable looping pets
- 3D `.GLB` tips & video matte guide (`Alpha` vs `Key Bg` vs `Sticker`)
- All CLI flags, autostart details, data paths & troubleshooting FAQ

---

## 💬 Community, Contributing & License

- **Show & Tell**: Created a cute companion? Share screenshots or GIFs in **[GitHub Discussions](https://github.com/dewinceena/pokopuff/discussions)**!
- **Contribute**: New starter 3D toys, compositor window rules, and bug reports are super welcome — check out **[CONTRIBUTING.md](CONTRIBUTING.md)** to get started.
- **Support**: If Pokopuff makes your desktop a little cozier, you can buy a coffee on **[Ko-fi](https://ko-fi.com/dewinceena)** ☕

Released under the **[GNU General Public License v3.0 or later](LICENSE)** — free & open source forever.

<div align="center">
  <br />
  <img src="assets/brand/pokopuff-logo.png" alt="Pokopuff app icon" width="76" />
  <p><sub>Made with warmth, tactile pixels, and way too much fluff.</sub></p>
</div>
