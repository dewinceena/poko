# Contributing to Pokopuff

Thanks for helping make **Pokopuff** even cozier! Every bug report, Linux compositor tip, starter companion, prompt preset, or code PR is warmly welcomed.

## Local Development Setup

```bash
git clone https://github.com/dewinceena/pokopuff.git
cd pokopuff
npm install
npm run dev
```

You do **not** need a `fal.ai` API key to contribute or test Pokopuff — the 3 built-in starter companions (**Mochi**, **Pipo**, **Biscuit**) and **Instant Local Cutout** work 100% offline.

## Useful Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts Vite renderer + Electron Studio with live reload |
| `npm run typecheck` | Runs TypeScript checks for both renderer and Electron main process |
| `npm test` | Runs Vitest unit tests |
| `npm run build` | Builds production renderer (`dist/`) and Electron (`dist-electron/`) |
| `npm run dist:linux` | Packages `AppImage`, `tar.gz`, and `.deb` into `release/` |
| `npm run dist:win` | Packages portable `.exe` and NSIS setup into `release/` |

## Before Opening a Pull Request

1. Run `npm run typecheck && npm test && npm run build`.
2. Keep changes focused and friendly to both **Linux (Wayland/Hyprland & X11)** and **Windows 10/11**.
3. If you touch overlay behavior or window rules, note your OS, desktop environment / compositor, and session type (`wayland` or `x11`) in the PR description.
4. For Linux installer script edits, verify syntax with `bash -n scripts/install-linux.sh scripts/uninstall-linux.sh`.

## Ideas for First Contributions

- Additional starter procedural 3D toys (tiny fox, duckling, bunny, axolotl)
- New entrance/exit transitions or cozy Break Buddy bubble styles
- Window-rule presets for Sway, Niri, River, or KDE Plasma
- Translation / localization support
- Motion prompt presets for AI video loops
