#!/bin/bash
# ZwissKnife — macOS installer
# Drop this file onto a Terminal window and press Return.
# Copies the panel into the Adobe extensions folder. For development, run with --link
# to link this folder instead, so edits are picked up without reinstalling.

set -e

MODE="copy"
if [ "$1" = "--link" ]; then
    MODE="link"
fi

SCRIPT="$0"
case "$SCRIPT" in
    /*) ;;
    *) SCRIPT="$(pwd)/$SCRIPT" ;;
esac
SRC="$(cd "$(dirname "$SCRIPT")" && pwd)"
cd "$SRC"

EXT_ID="com.zwissknife"
EXT_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions"
DEST="$EXT_DIR/$EXT_ID"

echo "ZwissKnife installer (macOS)"
echo "---------------------------------------------"
echo "Source : $SRC"
echo "Target : $DEST"
echo "Mode   : $MODE"
echo

if [ ! -f "$SRC/CSXS/manifest.xml" ]; then
    echo "ERROR: CSXS/manifest.xml not found next to install.sh."
    echo "Unzip the whole ZwissKnife folder first, then run install.sh from it."
    exit 1
fi

echo "Enabling CEP PlayerDebugMode (CSXS.6 - CSXS.17)..."
for V in 6 7 8 9 10 11 12 13 14 15 16 17; do
    defaults write "com.adobe.CSXS.$V" PlayerDebugMode 1
done

killall -u "$USER" cfprefsd 2>/dev/null || true

mkdir -p "$EXT_DIR"

if [ -L "$DEST" ]; then
    echo "Removing previous link..."
    rm "$DEST"
fi

BACKUP=""
if [ "$MODE" = "copy" ]; then
    if [ -e "$DEST" ]; then
        echo "Backing up the current version..."
        BACKUP="$EXT_DIR/$EXT_ID.backup-$(date +%Y%m%d%H%M%S)"
        mv "$DEST" "$BACKUP"
        echo "Backup: $BACKUP"
    fi
    echo "Copying panel files..."
    mkdir -p "$DEST"
    if ! rsync -a \
        --exclude "_research" --exclude "_re" --exclude "tests" --exclude ".git" --exclude ".DS_Store" \
        --exclude "install.sh" --exclude "uninstall.sh" \
        --exclude "install.bat" --exclude "uninstall.bat" \
        --exclude "INSTALL.txt" --exclude ".debug" \
        --exclude "build-compact-ffx.py" \
        "$SRC/" "$DEST/"; then
        echo "ERROR: copying failed. Restoring the previous version..."
        rm -rf "$DEST"
        if [ -n "$BACKUP" ]; then mv "$BACKUP" "$DEST"; echo "Previous version restored."; fi
        exit 1
    fi
    xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true
else
    if [ -e "$DEST" ]; then
        echo "Removing previous version..."
        rm -rf "$DEST"
    fi
    echo "Creating symbolic link..."
    ln -s "$SRC" "$DEST"
fi

if [ ! -f "$DEST/CSXS/manifest.xml" ]; then
    echo "ERROR: the panel was not installed correctly."
    rm -rf "$DEST"
    if [ -n "$BACKUP" ]; then mv "$BACKUP" "$DEST"; echo "Previous version restored."; fi
    exit 1
fi

if [ -n "$BACKUP" ]; then
    echo "Removing the backup..."
    rm -rf "$BACKUP"
fi

PLUGIN_SRC="$SRC/native/ZKExtrude.plugin"
if [ ! -d "$PLUGIN_SRC" ]; then
    PLUGIN_SRC="$SRC/../Extrude/ZKExtrude.plugin"
fi
PLUGIN_DIR="$HOME/Library/Application Support/Adobe/Common/Plug-ins/7.0/MediaCore"
echo "Removing old Extrude effect copies..."
rm -rf "$PLUGIN_DIR/ZwissKnifeExtrude.plugin" "$PLUGIN_DIR/ExtrudeMatch.plugin" "$PLUGIN_DIR/ZKExtrude.plugin"
if [ -d "$PLUGIN_SRC" ]; then
    echo "Installing ZK Extrude effect..."
    mkdir -p "$PLUGIN_DIR"
    cp -R "$PLUGIN_SRC" "$PLUGIN_DIR/ZKExtrude.plugin"
    xattr -dr com.apple.quarantine "$PLUGIN_DIR/ZKExtrude.plugin" 2>/dev/null || true
fi

echo
echo "Done. Restart After Effects, then open:"
echo "  Window > Extensions > ZwissKnife"
echo

if [ -t 0 ]; then
    echo "Press Return to close..."
    read -r _ || true
fi
