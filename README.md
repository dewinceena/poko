<div align="center">

<img src="assets/media/poko-mascot-bounce.gif" alt="Poko — Fluffy Desktop Companion Mascot" width="144" />

# Poko

**Give your desktop a cozy, fluffy little roommate.**  
Turn any photo of your pet, favorite character, or doodle into a **living 2D puppet**, **AI motion loop**, or **real-time 3D toy** that lives right on top of your screen — click-through, ultra-light, and 100% open source.

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-3D8B68?style=for-the-badge" alt="GPL-3.0-or-later License" /></a>
  <img src="https://img.shields.io/badge/Linux-Omarchy%20%7C%20Wayland%20%7C%20X11-E85D3F?style=for-the-badge&logo=linux&logoColor=white" alt="Linux and Omarchy Ready" />
  <img src="https://img.shields.io/badge/Windows-10%20%26%2011-2E66B8?style=for-the-badge&logo=windows&logoColor=white" alt="Windows 10 and 11 Ready" />
  <img src="https://img.shields.io/badge/Install-Zero%20%2F%20Portable-D8941A?style=for-the-badge" alt="Zero-Install Portable" />
  <img src="https://img.shields.io/badge/Eco%20Mode-24%20FPS%20%C2%B7%201%C3%97%20DPR-4EA980?style=for-the-badge" alt="Eco Mode 24 FPS" />
  <img src="https://img.shields.io/badge/API%20Key-Optional%20(Offline%20Ready)-5B544B?style=for-the-badge" alt="Offline Ready" />
</p>

<p>
  <a href="https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-x86_64.AppImage"><img src="https://img.shields.io/badge/Download-Linux%20AppImage-E85D3F?style=for-the-badge&logo=linux&logoColor=white" alt="Download for Linux (AppImage)" /></a>
  <a href="https://github.com/dewinceena/poko/releases/latest/download/Poko-windows-portable.exe"><img src="https://img.shields.io/badge/Download-Windows%20(.exe)-2E66B8?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows (Portable .exe)" /></a>
  <a href="https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-amd64.deb"><img src="https://img.shields.io/badge/Download-Ubuntu%20%2F%20Debian%20(.deb)-D8941A?style=for-the-badge&logo=ubuntu&logoColor=white" alt="Download for Ubuntu and Debian (.deb)" /></a>
  <a href="https://github.com/dewinceena/poko/releases/latest"><img src="https://img.shields.io/badge/All-Releases-3D8B68?style=for-the-badge&logo=github&logoColor=white" alt="All GitHub Releases" /></a>
  <a href="https://ko-fi.com/dewinceena"><img src="https://img.shields.io/badge/Support%20on-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Support Poko on Ko-fi" /></a>
</p>

<p>
  <a href="#-minimal-install-windows--every-linux-distro"><b>Install</b></a> ·
  <a href="#-see-poko-in-action"><b>Live Demo</b></a> ·
  <a href="#-turn-one-photo-into-three-kinds-of-life"><b>Create Modes</b></a> ·
  <a href="#-omarchy--hyprland-ready-out-of-the-box"><b>Omarchy</b></a> ·
  <a href="docs/GUIDE.md"><b>Full Manual</b></a> ·
  <a href="CONTRIBUTING.md"><b>Contribute</b></a> ·
  <a href="https://ko-fi.com/dewinceena"><b>Support on Ko-fi</b></a>
</p>

<br />

<img src="assets/brand/poko-hero-banner.png" alt="Poko living happily on top of a minimalist code workspace with Mochi the Shiba, Pipo the frog, and Biscuit the tabby cat" width="100%" />

</div>

<p align="center">
  <img src="assets/media/poko-divider.svg" alt="" width="100%" />
</p>

## Why You'll Love Poko

Most desktop pets are either locked to a tiny set of premade sprites, eat way too much GPU, or break completely on Wayland. **Poko** is built from the ground up to be:

- **Uniquely yours** — Drop *any* photo (your dog, cat, plushie, frog, or sketch) and turn it into a bouncing desktop companion in seconds.
- **Zero-install & minimal footprint** — Portable `.exe` on Windows, zero-sudo AppImage (with automatic FUSE-free fallback!) on every Linux distro, and closing the Studio window destroys its WebGL context to free RAM while the lightweight overlay keeps living quietly in your tray.
- **100% click-through & distraction-free** — Never steals keyboard focus, never blocks clicks, floats smoothly across every workspace.
- **Actually offline-capable** — Ships with **3 animated starter companions** and an **Instant Local Cutout** mode. No account, no login, no telemetry, no API key required to enjoy Poko.
- **Optional AI superpowers** — Plug in your own local `fal.ai` key whenever you want HD fur cutouts, AI-generated looping videos, or sculpted 3D `.GLB` toys.

---

## ✨ See Poko in Action

<div align="center">
  <img src="assets/media/poko-behaviors-demo.gif" alt="Animated demo showing Desk Perch, Screen Patrol, Edge Peeker, and Break Buddy speech bubble modes on a desktop" width="84%" />
  <br />
  <sub><em>Click-through live overlay cycling through Desk Perch, Screen Patrol, Edge Peeker, and Break Buddy — zero focus stealing, 24 FPS Eco Mode.</em></sub>
</div>

<p align="center">
  <img src="assets/media/poko-divider.svg" alt="" width="100%" />
</p>

## 🎨 Turn One Photo Into Three Kinds of Life

<div align="center">
  <img src="assets/brand/poko-pipeline.png" alt="Creation pipeline turning a photo into a Live 2D Puppet, AI Motion Loop, or 3D Sculpted Toy" width="100%" />
</div>

<br />

| Mode | What You Get | Powered By | API Key? |
| :--- | :--- | :--- | :---: |
| **Live 2D Puppet** | Instant edge-cutout sticker brought to life with GPU-composited breathing, hops, tilts & spins | Built-in local cutout *(or optional `fal-ai/birefnet/v2` HD fur matte)* | **No (Free & Offline!)** |
| **AI Motion Loop** | Smooth looping video of your pet wagging, hopping, stretching, or dancing | Seedance Pro Fast, Wan 2.2, or Kling 2.1 + optional `fal-ai/birefnet/v2/video` | Optional `fal.ai` |
| **3D Sculpted Toy** | Real-time rotatable `.GLB` 3D figurine animated by Poko's Three.js Life Engine (breathing, hops, waddle & cursor gaze) | Trellis 2 or multi-view Hunyuan 3D v3.1 Pro + optional Meshy auto-rig | Optional `fal.ai` |
| **Direct Import** | Bring your own `.glb`, `.gltf`, `.webm`, `.mp4`, `.mov`, `.gif`, `.png`, or `.webp` | Copied safely into Poko's local library | **No (Free & Offline!)** |

### 🐾 Meet the Built-in Starter Cast

Ready the very second you open Poko — zero setup needed:

| **Mochi** · 3D Shiba Inu | **Pipo** · 3D Frog | **Biscuit** · 2D Tabby Cat |
| :---: | :---: | :---: |
| Procedural Three.js vinyl toy with happy tail bounce, hops & 5 moods. | Cozy green frog with a tiny leaf sprout, blinks & curious head tilts. | Crisp illustrated tabby cutout puppet with springy physics & charm. |

<p align="center">
  <img src="assets/media/poko-divider.svg" alt="" width="100%" />
</p>

## 🚀 Minimal Install (Windows & Every Linux Distro)

> **Zero bloat. Zero admin/sudo needed. Zero accounts.**  
> Click a button below to grab the latest build directly, or run the 1-line installer for your OS.

| Platform | Download | Notes |
| :--- | :--- | :--- |
| **Linux (All Distros)** | **[Download `Poko-linux-x86_64.AppImage`](https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-x86_64.AppImage)** | Zero-install universal AppImage (Arch, Omarchy, Fedora, openSUSE…) |
| **Ubuntu / Debian / Mint** | **[Download `Poko-linux-amd64.deb`](https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-amd64.deb)** | Native `.deb` package with launcher entry |
| **Linux (Archive)** | **[Download `Poko-linux-x64.tar.gz`](https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-x64.tar.gz)** | Plain portable archive |
| **Windows 10 / 11 (Portable)** | **[Download `Poko-windows-portable.exe`](https://github.com/dewinceena/poko/releases/latest/download/Poko-windows-portable.exe)** | Double-click & run — zero install, zero admin |
| **Windows 10 / 11 (Installer)** | **[Download `Poko-windows-setup.exe`](https://github.com/dewinceena/poko/releases/latest/download/Poko-windows-setup.exe)** | Standard setup with Start Menu & Desktop shortcuts |

*(Or browse every release on the **[GitHub Releases](https://github.com/dewinceena/poko/releases/latest)** page.)*

### 🐧 Every Linux Distro *(Ubuntu, Debian, Fedora, Arch, Omarchy, Mint, Pop!\_OS, openSUSE, Void…)*

**Option A — Zero-Install AppImage (fastest)**
1. Download **[`Poko-linux-x86_64.AppImage`](https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-x86_64.AppImage)**.
2. Make it executable and run:
   ```bash
   chmod +x Poko-linux-x86_64.AppImage
   ./Poko-linux-x86_64.AppImage
   ```
   *(Or grab the [`.deb`](https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-amd64.deb) on Ubuntu/Debian/Mint, or the [`.tar.gz`](https://github.com/dewinceena/poko/releases/latest/download/Poko-linux-x64.tar.gz) anywhere.)*

**Option B — 1-Command Zero-Sudo Installer (recommended — adds app launcher icon & fixes missing FUSE2 automatically!)**
```bash
curl -fsSL https://raw.githubusercontent.com/dewinceena/poko/main/scripts/install-linux.sh | bash
```
What `install-linux.sh` does cleanly inside your home folder (no `sudo`!):
- Detects if `libfuse.so.2` is missing (common on fresh Ubuntu 24.04 & minimal Arch/Omarchy) and automatically extracts for **instant FUSE-free launch**.
- Installs the fluffy Poko icon + `.desktop` entry so Poko appears right inside **Omarchy Walker, GNOME, KDE, Wofi, Rofi, and Fuzzel**.
- Adds `~/.local/bin/poko` (so `poko`, `poko --background`, and `poko --ozone-platform=x11` work from anywhere).
- Uninstall anytime with `bash scripts/uninstall-linux.sh` *(keeps your saved pets unless you pass `--purge`)*.

---

### 🌿 Omarchy & Hyprland *(First-Class, Zero Config!)*

Poko was built and tested natively on **Omarchy (Hyprland Wayland)** — it just works out of the box:

- **Auto-applied window rules**: On Hyprland 0.53+ (and legacy `< 0.53`), Poko automatically detects your version and applies the floating, pinned, borderless, shadow-free, blur-free, click-through `windowrule` rules at runtime via `hyprctl --batch`. **Poko never edits your config files.**
- **Walker Launcher**: After running `bash scripts/install-linux.sh`, just press `Super + Space` and type **`Poko`**.
- **Wayland / X11 auto-detection**: Poko automatically applies `--ozone-platform-hint=auto` on Linux, so double-clicking or launching from a menu always picks the best display backend.

<details>
<summary><b>Optional: Persistent snippet for <code>~/.config/hypr/hyprland.conf</code></b></summary>

If you'd like the rules permanently in your config (also one-click copyable inside **Settings → Desktop Overlay Environment**):

```ini
# Hyprland 0.53+ (Omarchy default)
windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_focus true, move 0 0, size 100% 100%, match:title ^(Poko Overlay)$
windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, move 0 0, size 100% 100%, match:title ^(Poko Overlay \(Drag\))$
```

</details>

---

### 🪟 Windows 10 & Windows 11

**Option A — Zero-Install Portable `.exe` (literally double-click & play!)**
1. Download **[`Poko-windows-portable.exe`](https://github.com/dewinceena/poko/releases/latest/download/Poko-windows-portable.exe)**.
2. Double-click it. Done! No installer, no admin prompt, no registry clutter.

**Option B — Standard Setup Installer**
- Download and run **[`Poko-windows-setup.exe`](https://github.com/dewinceena/poko/releases/latest/download/Poko-windows-setup.exe)** for Start Menu & Desktop shortcuts and your choice of install folder.

**Option C — Zero-Admin PowerShell One-Liner**
```powershell
irm https://raw.githubusercontent.com/dewinceena/poko/main/scripts/install-windows.ps1 | iex
```
*(Places Poko neatly in `%LOCALAPPDATA%\Poko\Poko.exe` with no admin prompt. Remove anytime with `.\scripts\install-windows.ps1 -Uninstall`.)*

---

### 🛠️ Build & Run From Source

Requires **Node.js 20+** and **npm**:

```bash
git clone https://github.com/dewinceena/poko.git
cd poko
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
```

<p align="center">
  <img src="assets/media/poko-divider.svg" alt="" width="100%" />
</p>

## 🧭 First 2 Minutes With Poko

1. **Launch Poko** — **Mochi** (3D Shiba) immediately hops onto your screen corner!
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

**Moods**: `Calm` · `Happy` · `Curious` · `Sleepy` · `Spin`  
**Transitions**: `Pop` · `Slide Edge` · `Peek Tilt` · `Drop Bounce` · `Fade`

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

Open **Settings** (gear icon) inside Poko Studio to paste your `fal.ai` API key (stored **strictly locally** on your machine), or export it before launch:

```bash
# Linux
export FAL_KEY="your_fal_api_key"
poko
```

```powershell
# Windows (PowerShell)
$env:FAL_KEY="your_fal_api_key"
.\Poko.exe
```

Included model presets:
- **Cutout**: `fal-ai/birefnet/v2`
- **Image-to-Video**: Seedance Pro Fast · Wan 2.2 · Kling 2.1 Standard (+ optional `fal-ai/birefnet/v2/video`)
- **Image-to-3D**: Trellis 2 (single photo PBR GLB) · Hunyuan 3D v3.1 Pro (multi-view high detail) + optional `fal-ai/meshy/rigging`

</details>

<details>
<summary><b>🔋 Performance, Eco Mode & Privacy</b></summary>

- **Eco Mode (ON by default)**: Caps rendering at **24 FPS**, `1×` DPR, on the low-power GPU.
- **Zero-RAM Studio Close**: Closing Poko Studio destroys the Studio window and its WebGL contexts completely while keeping the overlay and tray alive.
- **Smart Overlay Clock**: Sleeps with **zero** timer wakeups when all companions are set to *Always Here*.
- **100% Local & Private**: No accounts, no cloud sync, no analytics, no telemetry. Everything stays inside `~/.config/poko` (Linux) or `%APPDATA%\poko` (Windows).

</details>

---

## 📖 Want Everything?

Read the complete **[Poko User Manual & Platform Handbook → `docs/GUIDE.md`](docs/GUIDE.md)** for:
- Distro-by-distro Linux guides (**Omarchy / Hyprland, Ubuntu, Debian, Mint, Fedora, Arch, GNOME, KDE, Sway, X11**) and **Windows 10/11** tips
- Photo framing & AI motion prompt recipes for adorable looping pets
- 3D `.GLB` tips & video matte guide (`Alpha` vs `Key Bg` vs `Sticker`)
- All CLI flags, autostart details, data paths & troubleshooting FAQ

---

## 🤝 Contributing & License

Contributions, new starter 3D toys, compositor window rules, and bug reports are super welcome! Check out **[CONTRIBUTING.md](CONTRIBUTING.md)** to get started.

If Poko makes your desktop a little cozier, you can support development on **[Ko-fi](https://ko-fi.com/dewinceena)** ☕

Released under the **[GNU General Public License v3.0 or later](LICENSE)** — free & open source forever.

<div align="center">
  <br />
  <img src="assets/brand/poko-logo.png" alt="Poko app icon" width="76" />
  <p><sub>Made with warmth, tactile pixels, and way too much fluff.</sub></p>
</div>
