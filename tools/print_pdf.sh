#!/usr/bin/env bash
# Print HTML pages to PDF beside themselves with a headless Edge or Chrome (Git Bash on Windows): tools/print_pdf.sh page.html ...
set -euo pipefail
for b in "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" "/c/Program Files/Google/Chrome/Application/chrome.exe"; do [ -x "$b" ] && browser="$b" && break; done
stamp="$(mktemp)"
for f in "$@"; do
  p="$(cygpath -m "$(realpath "$f")")"
  w="$(cygpath -w "$(realpath "$f")")"
  "$browser" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="${w%.html}.pdf" "file:///${p// /%20}" 2>/dev/null
  # Edge can return before the file is written, and an old PDF may already be there: wait for one newer than this run's start.
  for _ in $(seq 40); do [ "${p%.html}.pdf" -nt "$stamp" ] && break; sleep 0.25; done
  if [ "${p%.html}.pdf" -nt "$stamp" ]; then echo "${p%.html}.pdf"; else echo "NOT PRINTED: $f"; exit 1; fi
done
