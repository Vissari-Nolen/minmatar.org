#!/usr/bin/env bash
# One-time setup of the minmatar.org site in WSL Ubuntu, for trying the
# #3557 complete-fit branch locally. Safe to run again: it skips what's done.
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/Vissari-Nolen/minmatar.org/tools/pc-dev/pc/setup.sh)
#
# What it installs, all inside Ubuntu (nothing on the Windows side):
#   - system packages: git, curl, build tools (asks for your Ubuntu password once)
#   - uv (Python manager) and Python 3.10 for the site's backend
#   - Node.js 22 for the site's website
#   - the site's own packages, and Playwright's Chromium for the screenshots
# The code goes to ~/minmatar.org (your fork, branch feat/3557-fit-import),
# these tools to ~/minmatar-pc.
set -euo pipefail

FORK=https://github.com/Vissari-Nolen/minmatar.org
BRANCH=feat/3557-fit-import
TOOLS_BRANCH=tools/pc-dev
REPO="$HOME/minmatar.org"
TOOLS="$HOME/minmatar-pc"
NODE_DIR="$HOME/.local/node22"

step() { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }
started=$(date +%s)

step "1/7 System packages (enter your Ubuntu password if asked)"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    git curl ca-certificates build-essential pkg-config xz-utils unzip >/dev/null

step "2/7 uv and Python 3.10"
mkdir -p "$HOME/.local/bin"
export PATH="$HOME/.local/bin:$PATH"
if ! command -v uv >/dev/null 2>&1; then
    curl -LsSf https://astral.sh/uv/install.sh | env UV_NO_MODIFY_PATH=1 sh
fi
uv python install 3.10

step "3/7 Node.js 22"
if [ ! -x "$NODE_DIR/bin/node" ]; then
    tmp=$(mktemp -d)
    base=https://nodejs.org/dist/latest-v22.x
    curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
    file=$(grep -o 'node-v22[0-9.]*-linux-x64\.tar\.xz' "$tmp/SHASUMS256.txt" | head -1)
    curl -fsSL "$base/$file" -o "$tmp/$file"
    (cd "$tmp" && grep " $file\$" SHASUMS256.txt | sha256sum -c --quiet -)
    mkdir -p "$NODE_DIR"
    tar -xJf "$tmp/$file" -C "$NODE_DIR" --strip-components=1
    rm -rf "$tmp"
fi
export PATH="$NODE_DIR/bin:$PATH"
# Later terminals find node and uv too.
line='export PATH="$HOME/.local/node22/bin:$HOME/.local/bin:$PATH"'
grep -qxF "$line" "$HOME/.bashrc" || echo "$line" >> "$HOME/.bashrc"
node --version

step "4/7 Your fork, branch $BRANCH"
if [ ! -d "$REPO/.git" ]; then
    git clone "$FORK" "$REPO"
fi
cd "$REPO"
# If you ever commit from here, it's as Vissari-Nolen with the GitHub
# noreply address, never a personal email.
git config user.name "Vissari-Nolen"
git config user.email "285274296+Vissari-Nolen@users.noreply.github.com"
git fetch -q origin "$BRANCH" "$TOOLS_BRANCH"
git checkout -q -B "$BRANCH" "origin/$BRANCH"
rm -rf "$TOOLS" && mkdir -p "$TOOLS"
git archive "origin/$TOOLS_BRANCH" pc | tar -x -C "$TOOLS" --strip-components=1
chmod +x "$TOOLS"/*.sh

step "5/7 Backend packages (Python)"
cd "$REPO/backend"
[ -x .venv/bin/python ] || uv venv -q --python 3.10 .venv
# Everything in the Pipfile but mysqlclient: the local site runs on SQLite.
PIPENV_VERBOSITY=-1 uvx -q pipenv requirements --dev | grep -vi '^mysqlclient' > /tmp/minmatar-requirements.txt
uv pip install -q --python .venv/bin/python -r /tmp/minmatar-requirements.txt

step "6/7 Website packages (npm)"
cd "$REPO/frontend/app"
npm ci --no-audit --no-fund --loglevel=error

step "7/7 Chromium for the screenshots (may ask for your password again)"
npx playwright install --with-deps chromium

minutes=$(( ($(date +%s) - started + 59) / 60 ))
step "Setup finished in about $minutes min. Next: bash ~/minmatar-pc/run_3557.sh"
