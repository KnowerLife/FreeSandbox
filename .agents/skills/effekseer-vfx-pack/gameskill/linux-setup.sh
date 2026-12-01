#!/bin/sh
# GameSkill: full mode (EffekseerCore build + Godot review) for effekseer-vfx on Linux x64. Tested by GameSkill on
# Debian 12 x64 with Godot 4.7.2. The author's setup.sh supports full mode on macOS ARM64 and Windows only; on Linux
# it installs authoring mode. This script runs that, then adds the same two pieces the author's setup uses on macOS,
# swapping the .NET runtime for Microsoft's Linux x64 build:
#   - Effekseer 1.80.7 (official release; only its managed Core assemblies are loaded), SHA-256 pinned by the author
#   - .NET 9.0.20 runtime for linux-x64 (official Microsoft archive), SHA-512 from Microsoft's releases.json
# Nothing is installed outside EFFEKSEER_VFX_HOME (default ~/.cache/effekseer-vfx). About 130 MB. Safe to re-run.
# usage: sh linux-setup.sh [path/to/effekseer-vfx skill folder]
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SKILL=${1:-}
if [ -z "$SKILL" ]; then
  for c in "$HERE/../../effekseer-vfx" "$HERE/../upstream/effekseer-vfx"; do
    [ -f "$c/SKILL.md" ] && SKILL=$(CDPATH= cd -- "$c" && pwd) && break
  done
fi
[ -n "$SKILL" ] && [ -f "$SKILL/scripts/setup.sh" ] || { echo "effekseer-vfx skill folder not found; pass it as the first argument" >&2; exit 2; }
[ "$(uname -s)" = Linux ] && [ "$(uname -m)" = x86_64 ] || { echo "This script is for Linux x64; use the skill's own setup elsewhere" >&2; exit 3; }
TOOLCHAIN=${EFFEKSEER_VFX_HOME:-$HOME/.cache/effekseer-vfx}
export EFFEKSEER_VFX_HOME="$TOOLCHAIN"
sh "$SKILL/scripts/setup.sh" --authoring-only >&2
CORE_URL=https://github.com/effekseer/Effekseer/releases/download/1807/Effekseer1.80.7Win.zip
CORE_SHA256=6f059b9cce3a79c5bfe3df9c970cfe62fd72acf130083c7b81832d90f8d1335f
DOTNET_URL=https://builds.dotnet.microsoft.com/dotnet/Runtime/9.0.20/dotnet-runtime-9.0.20-linux-x64.tar.gz
DOTNET_SHA512=aaa63e9156fcc9d1c51e15fb38e3c5388a7721ef1b64065c8865b03133906e9de967ae33903c198c6acb9aa8bbae373e9001405074009c2ef2a0bb6e54b509a5
mkdir -p "$TOOLCHAIN/downloads"
WORK=$(mktemp -d "$TOOLCHAIN/downloads/.gs.XXXXXX")
trap 'rm -rf "$WORK"' EXIT INT TERM
if [ ! -f "$TOOLCHAIN/effekseer/Effekseer1.80.7Win/Tool/bin/EffekseerCore.dll" ]; then
  echo "== Effekseer 1.80.7 (official release)" >&2
  curl -sSL --fail -o "$WORK/core.zip" "$CORE_URL"
  [ "$(sha256sum "$WORK/core.zip" | cut -d' ' -f1)" = "$CORE_SHA256" ] || { echo "Checksum mismatch for $CORE_URL" >&2; exit 1; }
  mkdir "$WORK/effekseer" && unzip -q "$WORK/core.zip" -d "$WORK/effekseer"
  rm -rf "$TOOLCHAIN/effekseer" && mv "$WORK/effekseer" "$TOOLCHAIN/effekseer"
fi
if [ ! -x "$TOOLCHAIN/dotnet/dotnet" ]; then
  echo "== .NET 9.0.20 runtime, linux-x64 (official Microsoft archive)" >&2
  curl -sSL --fail -o "$WORK/dotnet.tgz" "$DOTNET_URL"
  [ "$(sha512sum "$WORK/dotnet.tgz" | cut -d' ' -f1)" = "$DOTNET_SHA512" ] || { echo "Checksum mismatch for $DOTNET_URL" >&2; exit 1; }
  mkdir "$WORK/dotnet" && tar -xzf "$WORK/dotnet.tgz" -C "$WORK/dotnet"
  rm -rf "$TOOLCHAIN/dotnet" && mv "$WORK/dotnet" "$TOOLCHAIN/dotnet"
fi
sh "$SKILL/scripts/vfx" doctor
