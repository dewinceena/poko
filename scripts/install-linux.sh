#!/usr/bin/env bash
set -euo pipefail

# Universal minimal Linux installer for Pokopuff (NO sudo required!)
# Works on Omarchy (Hyprland), Arch, Ubuntu, Debian, Fedora, Mint, Pop!_OS, openSUSE, Void, etc.

REPO="${POKOPUFF_GITHUB_REPO:-dewinceena/pokopuff}"
LOCAL_APPIMAGE=""
NO_DESKTOP=0

usage() {
  cat <<'EOF'
Pokopuff — Zero-Sudo Linux Installer

Usage:
  ./scripts/install-linux.sh [options]

Options:
  --repo <owner/repo>     Download the latest Linux AppImage from GitHub Releases
  --appimage <path>       Install from a specific local .AppImage file
  --no-desktop            Skip installing the .desktop menu entry and icon
  -h, --help              Show this help message

Examples:
  ./scripts/install-linux.sh --repo your-name/pokopuff
  ./scripts/install-linux.sh --appimage ./release/Pokopuff-0.1.0-linux-x86_64.AppImage
  ./scripts/install-linux.sh   # Auto-uses ./release/*.AppImage if present
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo)
      REPO="${2:-}"
      shift 2
      ;;
    --appimage)
      LOCAL_APPIMAGE="${2:-}"
      shift 2
      ;;
    --no-desktop)
      NO_DESKTOP=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) APPIMAGE_ARCH="x86_64" ;;
  aarch64|arm64) APPIMAGE_ARCH="arm64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
BIN_DIR="$HOME/.local/bin"
APP_DIR="$DATA_HOME/pokopuff"
ICON_DIR="$DATA_HOME/icons/hicolor/512x512/apps"
APPS_DIR="$DATA_HOME/applications"
LAUNCHER="$BIN_DIR/pokopuff"
DESKTOP_FILE="$APPS_DIR/pokopuff.desktop"
ICON_FILE="$ICON_DIR/pokopuff.png"

PROJECT_ROOT=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]:-}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
fi

mkdir -p "$BIN_DIR" "$APP_DIR"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

SOURCE_APPIMAGE=""

# 1. Explicit --appimage flag
if [[ -n "$LOCAL_APPIMAGE" ]]; then
  if [[ ! -f "$LOCAL_APPIMAGE" ]]; then
    echo "AppImage not found: $LOCAL_APPIMAGE" >&2
    exit 1
  fi
  SOURCE_APPIMAGE="$LOCAL_APPIMAGE"
fi

# 2. Auto-detect a locally built release/*.AppImage
if [[ -z "$SOURCE_APPIMAGE" && -n "$PROJECT_ROOT" && -d "$PROJECT_ROOT/release" ]]; then
  FOUND="$(find "$PROJECT_ROOT/release" -maxdepth 1 -type f -name "*.AppImage" | head -n 1 || true)"
  if [[ -n "$FOUND" ]]; then
    SOURCE_APPIMAGE="$FOUND"
    echo "Found local AppImage: $SOURCE_APPIMAGE"
  fi
fi

# 3. Download latest release from GitHub when --repo is provided
if [[ -z "$SOURCE_APPIMAGE" && -n "$REPO" ]]; then
  if ! command -v curl >/dev/null 2>&1; then
    echo "curl is required to download Pokopuff from GitHub Releases." >&2
    exit 1
  fi
  echo "Fetching latest release metadata from https://github.com/$REPO ..."
  RELEASE_JSON="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest")"
  DOWNLOAD_URL="$(printf '%s' "$RELEASE_JSON" | grep -oE '"browser_download_url":[[:space:]]*"[^"]*linux[^"]*\.AppImage"' | grep -i "$APPIMAGE_ARCH" | head -n 1 | sed -E 's/.*"([^"]+)"$/\1/' || true)"
  if [[ -z "$DOWNLOAD_URL" ]]; then
    DOWNLOAD_URL="$(printf '%s' "$RELEASE_JSON" | grep -oE '"browser_download_url":[[:space:]]*"[^"]*\.AppImage"' | head -n 1 | sed -E 's/.*"([^"]+)"$/\1/' || true)"
  fi
  if [[ -z "$DOWNLOAD_URL" ]]; then
    echo "Could not find a Linux .AppImage in the latest release of $REPO." >&2
    exit 1
  fi
  SOURCE_APPIMAGE="$TMP_DIR/Pokopuff.AppImage"
  echo "Downloading $DOWNLOAD_URL ..."
  curl -fL --progress-bar "$DOWNLOAD_URL" -o "$SOURCE_APPIMAGE"
fi

# 4. If running inside the Pokopuff source checkout with no AppImage yet, offer to build it
if [[ -z "$SOURCE_APPIMAGE" && -n "$PROJECT_ROOT" && -f "$PROJECT_ROOT/package.json" && -f "$PROJECT_ROOT/electron-builder.yml" ]]; then
  echo "No prebuilt AppImage found in ./release."
  if command -v npm >/dev/null 2>&1; then
    read -r -p "Build a local AppImage now with 'npm run dist:linux:appimage'? [Y/n] " REPLY
    REPLY="${REPLY:-Y}"
    if [[ "$REPLY" =~ ^[Yy]$ ]]; then
      (cd "$PROJECT_ROOT" && npm run dist:linux:appimage)
      SOURCE_APPIMAGE="$(find "$PROJECT_ROOT/release" -maxdepth 1 -type f -name "*.AppImage" | head -n 1 || true)"
    fi
  fi
fi

if [[ -z "$SOURCE_APPIMAGE" || ! -f "$SOURCE_APPIMAGE" ]]; then
  echo "No AppImage provided or found." >&2
  echo "Pass --repo <owner/repo> or --appimage <path/to/Pokopuff.AppImage>." >&2
  exit 1
fi

chmod +x "$SOURCE_APPIMAGE"

has_fuse2() {
  if command -v ldconfig >/dev/null 2>&1 && ldconfig -p 2>/dev/null | grep -q 'libfuse\.so\.2'; then
    return 0
  fi
  if [[ -f /usr/lib/libfuse.so.2 || -f /usr/lib64/libfuse.so.2 || -f /lib/x86_64-linux-gnu/libfuse.so.2 || -f /lib/aarch64-linux-gnu/libfuse.so.2 ]]; then
    return 0
  fi
  return 1
}

rm -rf "$APP_DIR/squashfs-root" "$APP_DIR/Pokopuff.AppImage"

if has_fuse2; then
  echo "Installing Pokopuff AppImage to $APP_DIR/Pokopuff.AppImage ..."
  cp "$SOURCE_APPIMAGE" "$APP_DIR/Pokopuff.AppImage"
  chmod +x "$APP_DIR/Pokopuff.AppImage"
  EXEC_TARGET="$APP_DIR/Pokopuff.AppImage"
else
  echo "FUSE2 (libfuse.so.2) not detected — extracting AppImage for instant FUSE-free launch..."
  cp "$SOURCE_APPIMAGE" "$TMP_DIR/extract.AppImage"
  chmod +x "$TMP_DIR/extract.AppImage"
  (cd "$TMP_DIR" && ./extract.AppImage --appimage-extract >/dev/null)
  mv "$TMP_DIR/squashfs-root" "$APP_DIR/squashfs-root"
  EXEC_TARGET="$APP_DIR/squashfs-root/AppRun"
fi

# Create clean CLI launcher in ~/.local/bin/pokopuff
cat > "$LAUNCHER" <<EOF
#!/usr/bin/env bash
exec "$EXEC_TARGET" "\$@"
EOF
chmod +x "$LAUNCHER"

# Install icon and .desktop entry for Walker (Omarchy), GNOME, KDE, Wofi, Rofi, Fuzzel
if [[ "$NO_DESKTOP" -eq 0 ]]; then
  mkdir -p "$ICON_DIR" "$APPS_DIR"
  if [[ -n "$PROJECT_ROOT" && -f "$PROJECT_ROOT/build/icon.png" ]]; then
    cp "$PROJECT_ROOT/build/icon.png" "$ICON_FILE"
  elif [[ -f "$APP_DIR/squashfs-root/pokopuff.png" ]]; then
    cp "$APP_DIR/squashfs-root/pokopuff.png" "$ICON_FILE"
  elif [[ -f "$APP_DIR/squashfs-root/.DirIcon" ]]; then
    cp "$APP_DIR/squashfs-root/.DirIcon" "$ICON_FILE"
  fi

  cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=Pokopuff
GenericName=Desktop Companion
Comment=Cozy live desktop companion studio & screen overlay
Exec=$LAUNCHER %U
Icon=pokopuff
Terminal=false
StartupWMClass=pokopuff
Categories=Utility;Graphics;
Keywords=pet;companion;overlay;mascot;desktop;
EOF

  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$APPS_DIR" 2>/dev/null || true
  fi
fi

echo ""
echo "✨ Pokopuff installed cleanly with zero sudo!"
echo "   Launcher: $LAUNCHER"
if [[ "$NO_DESKTOP" -eq 0 ]]; then
  echo "   Menu Entry: $DESKTOP_FILE"
fi
echo ""
case ":${PATH}:" in
  *":$BIN_DIR:"*) ;;
  *)
    echo "Note: Add $BIN_DIR to your PATH to run 'pokopuff' directly from any terminal:"
    echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
    echo ""
    ;;
esac

if [[ -n "${HYPRLAND_INSTANCE_SIGNATURE:-}" ]]; then
  echo "Hyprland/Omarchy detected! Pokopuff automatically applies window rules at runtime —"
  echo "just launch 'pokopuff' (or pick Pokopuff from Walker / your app launcher)."
else
  echo "Launch Pokopuff from your app launcher or run: pokopuff"
fi
echo "Tip: Run 'pokopuff --background' for quiet tray-only mode, or 'pokopuff --ozone-platform=x11' if your desktop prefers X11."
