#!/usr/bin/env bash
set -euo pipefail
APP="$(cd "$(dirname "$0")/../.." && pwd)"
ROOT="$APP"

if ! command -v trunk >/dev/null 2>&1; then
  echo "trunk not found. install:"
  echo "  rustup target add wasm32-unknown-unknown"
  echo "  cargo install --locked trunk"
  exit 1
fi

cd "$APP"
trunk build --release --public-url ""
cp "$ROOT/deploy/static/_headers" dist/_headers
echo "built -> $APP/dist"
