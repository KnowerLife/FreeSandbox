#!/bin/sh
# Build the bundled Pixel Snapper (Hugo-Dz/spritefusion-pixel-snapper, MIT) once. Needs Rust (cargo).
# Prints the path of the binary on the last line.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
target="${CARGO_TARGET_DIR:-$here/out/snapper-target}"
if ! command -v cargo >/dev/null 2>&1; then
  echo "cargo not found: install Rust from https://rustup.rs (any recent stable), then rerun" >&2
  exit 1
fi
cargo build --release --locked --quiet --manifest-path "$here/vendor/pixel-snapper/Cargo.toml" --target-dir "$target"
echo "$target/release/spritefusion-pixel-snapper"
