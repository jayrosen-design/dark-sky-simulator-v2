#!/usr/bin/env bash
# Reprint the one-page briefs and the one-pager. Run from any folder.
cd "$(dirname "$0")" && bash ../../../tools/print_pdf.sh *-brief.html ../one-pager.html
