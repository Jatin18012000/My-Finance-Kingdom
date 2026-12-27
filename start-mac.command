#!/bin/bash
# Double-click this file to start My Finance Kingdom on a Mac or on Linux.
case "$0" in */*) cd "${0%/*}" || exit 1 ;; esac
if ! command -v node >/dev/null 2>&1; then
  printf '\n  Node.js is missing. Get the version marked "LTS" from https://nodejs.org and install it.\n  Then double-click this file again.\n\n  Press Enter to close. '
  read -r
  exit 1
fi
exec node start.js "$@"
