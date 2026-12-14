#!/usr/bin/env bash
# Start the site on test data with a complete-fit order (#3557), save
# screenshots to "3557 screenshots" on your Windows desktop, then keep the
# site running so you can click around it in Chrome. Ctrl+C stops it.
#
#   bash ~/minmatar-pc/run_3557.sh
set -euo pipefail

export PATH="$HOME/.local/node22/bin:$HOME/.local/bin:$PATH"
REPO="$HOME/minmatar.org"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -d "$REPO/frontend/app/node_modules" ]; then
    echo "The site isn't set up yet. Run the setup block first." >&2
    exit 1
fi

# Pick up any newer commits on the branch.
git -C "$REPO" pull -q --ff-only || echo "(Couldn't update the branch; using the copy you have.)"

# The Windows desktop, wherever Windows keeps it (OneDrive included).
desktop=""
if command -v powershell.exe >/dev/null 2>&1; then
    win=$(powershell.exe -NoProfile -Command "[Environment]::GetFolderPath('Desktop')" 2>/dev/null | tr -d '\r')
    [ -n "$win" ] && desktop=$(wslpath -u "$win" 2>/dev/null || true)
fi
if [ -z "$desktop" ] || [ ! -d "$desktop" ]; then
    for d in /mnt/c/Users/*/OneDrive/Desktop /mnt/c/Users/*/Desktop; do
        case "$d" in */Public/*|*/Default/*|*/"Default User"/*|*/"All Users"/*) continue ;; esac
        [ -d "$d" ] && { desktop="$d"; break; }
    done
fi
if [ -z "$desktop" ]; then
    desktop="$HOME"
    echo "(Couldn't find your Windows desktop; screenshots go to ~/3557 screenshots in Ubuntu.)"
fi
out="$desktop/3557 screenshots"
mkdir -p "$out"

echo "Starting the site. The first run takes a few minutes (it builds the test database)."
exec node "$HERE/shots_3557.mjs" --repo "$REPO" --out "$out" --keep-running
