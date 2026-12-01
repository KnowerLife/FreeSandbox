#!/usr/bin/env bash
# Extracts the skill's C# and runs the checks with .NET 8.
set -eu
DOTNET="${DOTNET:-$(command -v dotnet || echo /home/box/tools/dotnet/dotnet)}"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
python3 extract.py
"$DOTNET" build -c Release -o build/out -v quiet -nologo BtCheck.csproj 2>&1 | grep -E "error|warn CS" || true
"$DOTNET" build/out/BtCheck.dll
