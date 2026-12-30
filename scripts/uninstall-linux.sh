#!/usr/bin/env bash
set -euo pipefail

# Clean uninstaller for Pokopuff on Linux (no sudo required).
# Keeps your saved companions in ~/.config/pokopuff unless you pass --purge.

PURGE=0
if [[ "${1:-}" == "--purge" ]]; then
  PURGE=1
fi

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"

rm -f "$HOME/.local/bin/pokopuff"
rm -rf "$DATA_HOME/pokopuff"
rm -f "$DATA_HOME/applications/pokopuff.desktop"
rm -f "$DATA_HOME/icons/hicolor/512x512/apps/pokopuff.png"
rm -f "$CONFIG_HOME/autostart/pokopuff.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DATA_HOME/applications" 2>/dev/null || true
fi

if [[ "$PURGE" -eq 1 ]]; then
  rm -rf "$CONFIG_HOME/pokopuff"
  echo "Removed Pokopuff and all user companions/settings ($CONFIG_HOME/pokopuff)."
else
  echo "Removed Pokopuff. Your saved companions are preserved in $CONFIG_HOME/pokopuff."
  echo "Run './scripts/uninstall-linux.sh --purge' if you also want to delete saved companions."
fi
