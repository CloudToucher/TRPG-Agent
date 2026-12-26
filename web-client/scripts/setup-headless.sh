#!/usr/bin/env bash
# One-time setup for headless screenshots inside the sandbox (no root needed).
# Installs Playwright's Chromium headless shell and fetches the one missing
# system library (libXdamage) into a user-writable dir that scripts/shot.mjs
# picks up automatically. Safe to re-run.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
LIBDIR="${ALABASTER_LIBDIR:-$HOME/.cache/alabaster-libs}"
mkdir -p "$LIBDIR"
cd "$HERE"
if [ ! -d "$HOME/.cache/ms-playwright" ] || ! ls "$HOME/.cache/ms-playwright" | grep -q chromium; then
  npx playwright install chromium
fi
if [ ! -f "$LIBDIR/usr/lib/x86_64-linux-gnu/libXdamage.so.1" ]; then
  cd "$LIBDIR"
  curl -sSfL -o libxdamage1.deb "http://archive.ubuntu.com/ubuntu/pool/main/libx/libxdamage/libxdamage1_1.1.5-2build2_amd64.deb"
  dpkg-deb -x libxdamage1.deb .
  rm -f libxdamage1.deb
fi
BIN="$(node -e "process.stdout.write(require('playwright').chromium.executablePath())" 2>/dev/null || true)"
if [ -n "$BIN" ] && [ -f "$BIN" ]; then
  MISSING="$(LD_LIBRARY_PATH="$LIBDIR/usr/lib/x86_64-linux-gnu" ldd "$BIN" | grep 'not found' || true)"
  if [ -n "$MISSING" ]; then echo "still missing:"; echo "$MISSING"; exit 1; fi
fi
echo "headless OK — libs in $LIBDIR"
