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

PLUGIN_DIR="$HOME/Library/Application Support/Adobe/Common/Plug-ins/7.0/MediaCore"
for PLUGIN in "$PLUGIN_DIR/ZKExtrude.plugin" "$PLUGIN_DIR/ZwissKnifeExtrude.plugin" "$PLUGIN_DIR/ExtrudeMatch.plugin"; do
    if [ -d "$PLUGIN" ]; then
        rm -rf "$PLUGIN"
        echo "Removed $(basename "$PLUGIN")."
    fi
done

echo
echo "(PlayerDebugMode was left enabled.)"
echo

if [ -t 0 ]; then
    echo "Press Return to close..."
    read -r _ || true
fi
