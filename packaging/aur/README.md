# Publishing `pokopuff-bin` to the AUR

> **Status:** `pokopuff-bin` is not yet published on the AUR (coming soon). Arch/Omarchy users can use `scripts/install-linux.sh`, the AppImage, or build locally with `makepkg -si` below.

This folder contains the Arch User Repository (AUR) packaging template for **Pokopuff** (`pokopuff-bin`), allowing Arch Linux and Omarchy users to install with:

```bash
yay -S pokopuff-bin
# or
paru -S pokopuff-bin
```

## Prerequisites

- An AUR account and SSH key configured on `aur.archlinux.org`.
- `pacman-contrib` (for `updpkgsums`) and `base-devel` (for `makepkg`).
- A published GitHub release tag (e.g. `v0.2.0`) containing `Pokopuff-linux-x64.tar.gz`.

## Update & Publish Steps

1. Update `pkgver` (and reset `pkgrel=1`) in `PKGBUILD` if releasing a new version.
2. Generate real SHA-256 checksums:
   ```bash
   cd packaging/aur
   updpkgsums
   ```
3. Generate `.SRCINFO`:
   ```bash
   makepkg --printsrcinfo > .SRCINFO
   ```
4. Test the package build and installation locally:
   ```bash
   makepkg -si
   ```
5. Push to the AUR repository:
   ```bash
   git clone ssh://aur@aur.archlinux.org/pokopuff-bin.git /tmp/aur-pokopuff-bin
   cp PKGBUILD .SRCINFO /tmp/aur-pokopuff-bin/
   cd /tmp/aur-pokopuff-bin
   git add PKGBUILD .SRCINFO
   git commit -m "pokopuff-bin 0.2.0-1"
   git push
   ```
