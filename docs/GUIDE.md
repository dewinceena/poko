<div align="center">
  <img src="../assets/brand/pokopuff-logo.png" alt="Pokopuff" width="88" />
  <h1>Pokopuff User Manual &amp; Platform Handbook</h1>
  <p>Everything you need to install, customize, optimize, and create adorable desktop companions on <b>every Linux distro (including Omarchy)</b> and <b>Windows 10/11</b>.</p>
  <p><a href="../README.md">← Back to README</a></p>
</div>

<img src="../assets/media/pokopuff-divider.svg" alt="" width="100%" />

## Table of Contents

1. [Installation Guide (All Platforms)](#1-installation-guide-all-platforms)
   - [Omarchy & Hyprland (Wayland)](#omarchy--hyprland-wayland)
   - [Ubuntu, Debian & Linux Mint](#ubuntu-debian--linux-mint)
   - [Fedora & RHEL-based](#fedora--rhel-based)
   - [Arch, Manjaro & EndeavourOS](#arch-manjaro--endeavouros)
   - [GNOME, KDE Plasma, Sway & X11](#gnome-kde-plasma-sway--x11)
   - [Windows 10 & Windows 11](#windows-10--windows-11)
   - [Running From Source](#running-from-source)
2. [Tour of Pokopuff Studio](#2-tour-of-pokopuff-studio)
   - [Top Bar & Background Mode](#top-bar--background-mode)
   - [Stage View & Blueprint Dragging](#stage-view--blueprint-dragging)
   - [Stage Inspector (Where / How / When)](#stage-inspector-where--how--when)
   - [Create Workbench](#create-workbench)
   - [Cast Library & Remixing](#cast-library--remixing)
3. [Creating Amazing Companions (Recipes)](#3-creating-amazing-companions-recipes)
   - [Best Photos for Cutouts & 3D](#best-photos-for-cutouts--3d)
   - [AI Motion Loop Prompt Recipes](#ai-motion-loop-prompt-recipes)
   - [3D Model Presets, Pre-3D Isolation & GLB Optimization](#3d-model-presets-pre-3d-isolation--glb-optimization)
   - [Video Overlay Modes (Alpha, Key Bg, Sticker)](#video-overlay-modes-alpha-key-bg-sticker)
4. [Presence Rules & Break Buddy Recipes](#4-presence-rules--break-buddy-recipes)
5. [Performance, Eco Mode & CLI Flags](#5-performance-eco-mode--cli-flags)
6. [Data Storage, Privacy & Uninstalling](#6-data-storage-privacy--uninstalling)
7. [Troubleshooting & FAQ](#7-troubleshooting--faq)

---

## 1. Installation Guide (All Platforms)

Pokopuff is designed for **minimal, zero-hassle installation**. Pick the option that matches your system.

### Omarchy & Hyprland (Wayland)

Pokopuff runs natively on **Omarchy** and any **Hyprland** setup with **zero manual configuration**:

1. Run the zero-sudo installer from your Pokopuff folder or pointing to your GitHub repo:
   ```bash
   bash scripts/install-linux.sh --repo dewinceena/pokopuff
   ```
   *(If you already downloaded an `.AppImage`, run `bash scripts/install-linux.sh --appimage ./Pokopuff-*.AppImage`.)*
2. Launch **Pokopuff** via **Walker** (`Super + Space` → type `Pokopuff`) or from your terminal (`pokopuff`).
3. **What happens automatically:**
   - Pokopuff enables transparent visuals and `--ozone-platform-hint=auto`.
   - Pokopuff checks your Hyprland version with `hyprctl version -j`.
   - On Hyprland **0.53+**, Pokopuff applies unified `windowrule` rules at runtime via `hyprctl --batch` for both `Pokopuff Overlay` (click-through, pinned, borderless, no focus, no shadow/blur/anim) and `Pokopuff Overlay (Drag)` (temporarily draggable).
   - On Hyprland **< 0.53**, Pokopuff automatically falls back to legacy `windowrulev2` rules.
   - Pokopuff **never modifies** `~/.config/hypr/hyprland.conf`.

If you prefer persistent rules in your Hyprland config, copy this snippet (also available in **Settings → Desktop Overlay Environment**):

```ini
# Hyprland 0.53+
windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, no_focus true, no_initial_focus true, no_follow_mouse true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay)$
windowrule = float true, pin true, border_size 0, no_shadow true, no_blur true, no_anim true, no_dim true, move 0 0, size 100% 100%, match:title ^(Pokopuff Overlay \(Drag\))$
```

Optional quick-move keybinds for Hyprland (`~/.config/hypr/hyprland.conf`):

```ini
bind = SUPER SHIFT, M, exec, pokopuff --move
bind = SUPER SHIFT, H, exec, pokopuff --hop
```

> **Tip:** Want Pokopuff to start quietly in the tray when you log in? Toggle **Settings → Background & Performance → Launch on login (background)**. Pokopuff automatically detects when it's running from an AppImage and writes the real AppImage path into `~/.config/autostart/pokopuff.desktop` so autostart survives reboots!

---

### Ubuntu, Debian & Linux Mint

- **Easiest (`.deb`)**: Download `Pokopuff-<version>-linux-amd64.deb` from Releases and install with:
  ```bash
  sudo apt install ./Pokopuff-*-linux-*.deb
  ```
- **Zero-sudo (`AppImage` or `install-linux.sh`)**:
  ```bash
  bash scripts/install-linux.sh --appimage ./Pokopuff-*-linux-*.AppImage
  ```
  > On Ubuntu 24.04+, `libfuse2` isn't pre-installed by default. `install-linux.sh` automatically detects missing FUSE2 and extracts the AppImage cleanly into `~/.local/share/pokopuff/` — no extra `apt install` needed!

---

### Fedora & RHEL-based

```bash
bash scripts/install-linux.sh --appimage ./Pokopuff-*-linux-*.AppImage
```
Or simply run the AppImage directly (`chmod +x` then double-click or `./Pokopuff-*.AppImage`). If your system lacks FUSE2, `install-linux.sh` handles extraction automatically.

---

### Arch, Manjaro & EndeavourOS

```bash
bash scripts/install-linux.sh --appimage ./Pokopuff-*-linux-*.AppImage
```
Works cleanly on both Wayland and X11, with or without `fuse2` installed.

> **AUR status:** `pokopuff-bin` on the AUR is **coming soon**. In the meantime, use the 1-command installer or AppImage above — or build a local Arch package with `makepkg -si` using the template in [`packaging/aur/`](../packaging/aur/).

---

### GNOME, KDE Plasma, Sway & X11

- **Wayland vs X11**: Pokopuff automatically passes `--ozone-platform-hint=auto` on Linux, so it follows your desktop session automatically.
- **Transparency looks solid black?** Try launching with X11 mode:
  ```bash
  pokopuff --ozone-platform=x11
  ```
  On X11 desktops (XFCE, Cinnamon, MATE, i3, bspwm), make sure a compositor (like `picom`, KDE KWin, or Mutter) is enabled so transparent windows blend smoothly over your apps.
- **Sway / wlroots compositors**: Add floating/sticky rules matching `title="Pokopuff Overlay"` if your compositor tiles new windows by default. Example for Sway:
  ```ini
  for_window [title="^Pokopuff Overlay$"] floating enable, sticky enable, border none
  for_window [title="^Pokopuff Overlay \\(Drag\\)$"] floating enable, sticky enable, border none
  ```
- **GNOME Tray Icon**: If you don't see Pokopuff's fluffy tray icon in GNOME's top bar, install the **AppIndicator and KStatusNotifierItem Support** GNOME extension. You can always reopen Pokopuff Studio anytime by launching **Pokopuff** again — Pokopuff uses a single-instance lock so it simply brings Studio right back!

---

### Windows 10 & Windows 11

- **Portable `.exe` (Zero Install!)**: Download `Pokopuff-<version>-windows-portable.exe` and double-click. Nothing is installed to Program Files or the registry.
- **Standard Installer**: Download `Pokopuff-<version>-windows-setup.exe` for Start Menu & Desktop shortcuts and customizable install directory.
- **Zero-Admin PowerShell Installer**:
  ```powershell
  .\scripts\install-windows.ps1 -ExePath ".\Pokopuff-0.1.0-windows-portable.exe" -DesktopShortcut
  ```
  Installs to `%LOCALAPPDATA%\Pokopuff\Pokopuff.exe` and creates Start Menu (+ optional Desktop) shortcuts with no admin prompt.
- **Windows SmartScreen note**: Because Pokopuff is an independent open-source app without a paid EV code-signing certificate yet, Windows SmartScreen may show *"Windows protected your PC"* on first launch. Click **More info → Run anyway** (or build it yourself from source!).
- **Tray icon**: Look in the bottom-right system tray (click the `^` chevron if hidden). Single-click or double-click the fluffy Pokopuff icon to reopen Studio, or right-click to toggle **Live Desktop Overlay**, **Drag on Screen Mode**, **Eco Mode**, or **Quit Pokopuff**.

---

### Running From Source

Requires **Node.js 20+** and **npm**:

```bash
git clone https://github.com/dewinceena/pokopuff.git
cd pokopuff
npm install
npm run build
npm start
```

Available npm scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Live-reload Vite + Electron development mode |
| `npm run start` | Start built Pokopuff (auto-detects Wayland/X11 on Linux) |
| `npm run start:bg` | Start quietly in the tray + overlay without opening Studio |
| `npm run start:x11` | Force X11 backend on Linux |
| `npm run typecheck` | Type-check renderer & Electron main process |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Build production bundles (`dist/` and `dist-electron/`) |
| `npm run dist:linux` | Package `AppImage`, `tar.gz`, and `.deb` |
| `npm run dist:linux:appimage` | Package `AppImage` only |
| `npm run dist:win` | Package Windows portable `.exe` and NSIS setup |
| `npm run dist:win:portable` | Package Windows portable `.exe` only |

---

## 2. Tour of Pokopuff Studio

### Top Bar & Background Mode

- **Stage / Create / Cast** — Switch between placing pets on screen, creating new ones from photos, and managing your collection.
- **Drag on Screen** — Unlocks the transparent overlay so you can drag companions right on top of your live apps. Click **Lock & Play** in the top pill banner to restore click-through mode.
- **Live ON / OFF** — Completely enables or destroys the overlay window (turning it OFF frees 100% of overlay RAM & WebGL context).
- **Background** — Closes Pokopuff Studio to free its memory while keeping your desktop companion and tray icon running quietly.
- **Settings (Gear Icon)** — Configure your optional `fal.ai` key, default models, Warm Paper / Warm Charcoal theme, Eco Mode, autostart, and view platform/Hyprland diagnostics.

### Stage View & Blueprint Dragging

The proportional **Monitor Blueprint** mirrors your primary display resolution and aspect ratio:
- **Drag** any companion directly inside the blueprint (it gently snaps to the center axis).
- Use the **Add Companion** menu to put multiple pets on screen at once!
- Click a companion pill along the bottom strip to select it quickly and see live presence countdowns (e.g. `in 12m 4s`).

### Stage Inspector (Where / How / When)

- **Where**: Snap presets (`Top-Left`, `Top-Right`, `Center`, `Left Edge`, `Right Edge`, `Bottom-Left`, `Bottom-Right`), fine `X`/`Y` sliders, `Size / Scale`, `Opacity`, and `Flip Horizontally`.
- **How**:
  - **Behavior**: `Desk Perch`, `Screen Patrol`, `Edge Peeker`, `Free Roam`, or `Cursor Buddy` (watches your mouse!).
  - **Mood / Life Motion**: `Idle`, `Happy`, `Curious`, `Sleepy`, `Spin`, `Excited`, `Dance`, `Float`, `Shy`, `Vibing`.
  - **Lighting Presets & 3D Framing**: Choose from `Warm`, `Studio`, `Sunset`, `Neon`, and `Soft` lighting, plus persistent yaw/pitch/roll/zoom/offset orientation sliders and live GLB quality presets (`Auto`, `Eco`, `Balanced`, `Original`).
  - **Cursor Dodge / Ghost Mode**: Make companions dodge or fade when your mouse approaches (also works alongside the global `Ctrl+Alt+M` / `Ctrl+Alt+H` shortcuts).
  - **3D Animation Clip**: Appears automatically when a `.GLB` model includes embedded animation clips.
  - **Video Overlay Mode**: Switch between `Alpha`, `Key Bg` (chroma key + tolerance slider), and `Sticker` (clean framed clip).
  - **Entrance & Exit**: `Pop`, `Slide Edge`, `Peek Tilt`, `Drop Bounce`, or `Fade`.
  - **Energy / Speed**: Tune movement liveliness from `0.3×` calm to `1.8×` hyper!
- **When**: Configure `Always Here`, `Peek-a-Boo`, `Active Hours`, or `Break Buddy` — and press **Summon Now (Test Entrance)** to preview instantly.

### Create Workbench

1. Choose one of 4 modes: **Live Puppet**, **AI Motion Loop**, **3D Sculpt & Toy**, or **Import File**.
2. Drop or browse for a photo (or click **Try sample pup photo** to test immediately).
3. Watch the **Live Preview** on the checkerboard backdrop (drag to orbit 3D models!).
4. Click **Save to Cast** or **Save & Put on Stage**.

### Cast Library & Remixing

Filter your companions by `All`, `3D`, `Video`, or `Puppet`. For any companion created from a photo (or any 2D puppet), click **AI Loop** or **Make 3D** to jump straight back into **Create** pre-loaded with its source photo!

---

## 3. Creating Amazing Companions (Recipes)

### Best Photos for Cutouts & 3D

- **Full body in frame** — Don't crop ears, paws, or tail.
- **Simple, contrasting background** — Even **Instant Local Cutout** (zero API key!) produces razor-sharp stickers when your subject pops against a plain wall, bedsheet, or outdoor bokeh.
- **Even soft lighting** — Avoid harsh shadows under the chin or paws for the cleanest 3D textures.
- **Front-3/4 angle** — Works wonders for **Live Puppet** and single-photo 3D models like **Tripo H3.5**.

### AI Motion Loop Prompt Recipes

Lock the camera and ask for a uniform background so `BiRefNet` video matting removes the backdrop cleanly:

- **Idle Breathing & Blink**:
  > *"Cute subtle idle animation, gentle breathing, slow happy tail wag, blinking eyes, tiny ear twitch, static locked camera, clean uniform studio background"*
- **Playful Hop**:
  > *"Cheerful little bounce hop in place, soft landing with squash and stretch, centered full body, static locked camera, clean solid background"*
- **Cozy Stretch & Yawn**:
  > *"Cozy sleepy stretch forward then adorable small yawn and settle back down, smooth gentle motion, static locked camera, clean uniform background"*

**Tip:** Start with **Seedance Pro Fast** for smooth character motion, or **Wan 2.2** for lightweight quick loops.

### 3D Model Presets, Pre-3D Isolation & GLB Optimization

| Option | Best For | Photos Needed |
| --- | --- | --- |
| **Tripo H3.5** *(Recommended)* | Top-tier geometry & PBR textures with crisp silhouettes | 1 photo |
| **Tripo H3.1** | Reliable high-speed 3D reconstruction with clean shading | 1 photo |
| **Meshy v7.5 / Meshy 6** | Clean polygon flow and stylized figurines / plush companions | 1 photo |
| **Hunyuan 3D v3.1 Pro** | High-detail sculptural geometry from multiple angles | 1–4 photos (front + side/back) |
| **Hyper3D Rodin v2** | Studio-quality 3D sculpt with PBR textures | 1–4 photos |
| **Trellis 2** | Legacy single-photo PBR mesh generator | 1 photo |
| **Pre-3D Edge Isolation** | Automatic cutout before 3D generation via **BiRefNet v2 Heavy** or **Bria RMBG 2.0** | Automatic (toggleable) |
| **Meshy Auto-Rig (optional)** | Humanoid / biped characters that walk or wave | Optional checkbox |

> **Live 3D GLB Optimizer & Framing:** Imported or generated `.GLB` files can be tuned in real time with `Auto`, `Eco`, `Balanced`, and `Original` triangle decimation and texture downscaling presets (with live mesh/FPS stats), plus persistent yaw/pitch/roll/zoom/offset framing. Even **unrigged** 3D `.GLB` pets come alive automatically through Pokopuff's **Three.js Procedural 3D Life Engine** (gentle breathing, waddle patrol, blinks, hops, and cursor gaze)!

### Video Overlay Modes (Alpha, Key Bg, Sticker)

- **Alpha** — Best for transparent `.webm` clips or videos processed with `fal-ai/birefnet/v2/video`.
- **Key Bg** — Real-time chroma key remover for solid green/colored backgrounds (tune the **Key Tolerance** slider right in Stage → How).
- **Sticker** — Keeps the full rectangular video styled cleanly with no keying needed.

---

## 4. Presence Rules & Break Buddy Recipes

| Recipe | Mode | Settings |
| --- | --- | --- |
| **Quiet Desk Friend** | `Always Here` | `Desk Perch` + `Calm` mood + `0.6×` energy |
| **Pomodoro Stretch Buddy** | `Break Buddy` | Every `45` min · `"Time for a quick stretch & sip of water!"` |
| **Playful Peek-a-Boo** | `Peek-a-Boo` | Every `5` min · stay for `10` s · `Edge Peeker` + `Peek Tilt` |
| **Night-Owl Companion** | `Active Hours` | Start `22:00` → End `06:00` *(overnight ranges supported!)* |
| **Workday Only** | `Active Hours` | Start `09:00` → End `18:00` |

---

## 5. Performance, Eco Mode & CLI Flags

Pokopuff is tuned to sip battery and RAM:

- **Eco Mode (`ON` by default)** — Caps rendering at **24 FPS**, **1× device pixel ratio**, on the low-power GPU.
- **Closing Studio frees WebGL contexts** — Only the tiny overlay window remains running in the background.
- **Zero idle timer wakeups** — When all staged companions use `Always Here` and aren't being summoned, the presence scheduler doesn't wake up at all.

Supported CLI flags:

```bash
pokopuff                          # Normal launch (opens Studio + live overlay)
pokopuff --background             # Start quietly in tray + overlay (skips Studio window)
pokopuff --tray                   # Alias for --background
pokopuff --move                   # Toggle Drag/Move mode over live apps (Esc or click outside to lock)
pokopuff --hop                    # Hop pets immediately to the opposite side of the screen
pokopuff --toggle                 # Toggle live overlay on/off
pokopuff --ozone-platform=x11     # Force X11 backend on Linux
pokopuff --ozone-platform=wayland # Force Wayland backend on Linux
```

---

## 6. Data Storage, Privacy & Uninstalling

Pokopuff has **no servers, no accounts, no analytics, and no telemetry**. Your companions, local library assets, and optional `fal.ai` key are stored strictly on your device:

| Platform | Settings & Companions Folder |
| --- | --- |
| **Linux** | `~/.config/pokopuff/` (`pokopuff-state.json` + `library/`) |
| **Windows** | `%APPDATA%\pokopuff\` (`pokopuff-state.json` + `library/`) |

**Uninstall cleanly:**
- **Linux**: `bash scripts/uninstall-linux.sh` *(add `--purge` to also delete saved companions)*
- **Windows**: `.\scripts\install-windows.ps1 -Uninstall` *(add `-Purge` to also delete saved companions)* — or uninstall via Windows *Installed apps* if you used the NSIS setup `.exe`.

---

## 7. Troubleshooting & FAQ

| Symptom | Fix |
| --- | --- |
| **Linux AppImage won't run (`dlopen(): error loading libfuse.so.2`)** | Run `bash scripts/install-linux.sh --appimage <file>` — it automatically extracts for FUSE-free launch without installing `fuse2`! |
| **Overlay captures mouse clicks on Linux/Hyprland** | Make sure **Drag on Screen** is turned OFF (click **Lock & Play**). Verify `hyprctl rules` shows Pokopuff's rules (relaunch Pokopuff or paste the snippet from **Settings** into `hyprland.conf`). |
| **Black box behind companion on Linux** | Try `pokopuff --ozone-platform=x11` and ensure a desktop compositor (KWin, Mutter, picom, etc.) is enabled. |
| **Overlay is invisible or behind windows on Omarchy/Hyprland** | Verify you're using the modern `windowrule = ...` syntax for Hyprland 0.53+ (Pokopuff auto-applies this at runtime). Check **Settings → Desktop Overlay Environment** to confirm `Auto-applied` is green. |
| **No tray icon on GNOME** | Install the *AppIndicator and KStatusNotifierItem Support* extension, or simply relaunch **Pokopuff** to reopen Studio. |
| **Windows shows "Windows protected your PC"** | Click **More info → Run anyway** (standard for unsigned open-source `.exe` builds). |
| **Local Cutout removes part of my pet** | Lower the **Edge Tolerance** slider slightly (e.g., `20–30`), or use a photo with stronger contrast between your pet and the background. |
| **Do I need to pay for `fal.ai`?** | No! All 16 starter companions, **Instant Local Cutout**, and **Direct Import** (`.glb`, `.webm`, `.mp4`, `.gif`, `.png`) are 100% free and offline. You only pay `fal.ai` directly if you choose to run cloud AI video/3D/BiRefNet jobs with your own key. |
| **How do I reset everything?** | Quit Pokopuff, delete `pokopuff-state.json` inside `~/.config/pokopuff/` (Linux) or `%APPDATA%\pokopuff\` (Windows), and relaunch — Pokopuff cleanly reseeds all 16 starter companions. |

<img src="../assets/media/pokopuff-divider.svg" alt="" width="100%" />

<p align="center"><sub>Found a bug or made something cute with Pokopuff? Open an issue or check out <a href="../CONTRIBUTING.md">CONTRIBUTING.md</a>!</sub></p>
