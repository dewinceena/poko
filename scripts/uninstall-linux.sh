#!/usr/bin/env bash
set -euo pipefail

# Clean uninstaller for Pufflet on Linux (no sudo required).
# Keeps your saved companions in ~/.config/pufflet unless you pass --purge.

PURGE=0
if [[ "${1:-}" == "--purge" ]]; then
  PURGE=1
fi

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"

rm -f "$HOME/.local/bin/pufflet"
rm -rf "$DATA_HOME/pufflet"
rm -f "$DATA_HOME/applications/pufflet.desktop"
rm -f "$DATA_HOME/icons/hicolor/512x512/apps/pufflet.png"
rm -f "$CONFIG_HOME/autostart/pufflet.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DATA_HOME/applications" 2>/dev/null || true
fi

if [[ "$PURGE" -eq 1 ]]; then
  rm -rf "$CONFIG_HOME/pufflet"
  echo "Removed Pufflet and all user companions/settings ($CONFIG_HOME/pufflet)."
else
  echo "Removed Pufflet. Your saved companions are preserved in $CONFIG_HOME/pufflet."
  echo "Run './scripts/uninstall-linux.sh --purge' if you also want to delete saved companions."
fi
