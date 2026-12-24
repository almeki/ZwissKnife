#!/bin/bash
# ZwissKnife — macOS uninstaller

set -e

EXT_ID="com.zwissknife"
DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/$EXT_ID"

echo "Removing ZwissKnife link: $DEST"
if [ -L "$DEST" ]; then
    rm "$DEST"
    echo "Removed symlink."
elif [ -d "$DEST" ]; then
    rm -rf "$DEST"
    echo "Removed folder."
else
    echo "Nothing to remove."
fi

echo
echo "(PlayerDebugMode was left enabled.)"
echo

if [ -t 0 ]; then
    echo "Press Return to close..."
    read -r _ || true
fi
