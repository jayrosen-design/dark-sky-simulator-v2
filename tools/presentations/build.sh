#!/usr/bin/env bash
# One command: record the app clips a deck asks for, then build the PowerPoint file and its speaker script.
#   bash tools/presentations/build.sh                         (the sample)
#   bash tools/presentations/build.sh path/to/deck.yaml
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
py="$here/.venv/Scripts/python"
[ -x "$py" ] || { python -m venv "$here/.venv"; "$py" -m pip install -q -r "$here/requirements.txt"; }
"$py" "$here/build.py" "${1:-$here/sample.yaml}"
