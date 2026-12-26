#!/bin/sh
# Installs Chatdeck into Herdr on a Mac or Linux (Windows: install.ps1, which does the same).
#   sh install.sh            never overwrites: anything already there is skipped and reported
#   sh install.sh --update   replaces Chatdeck's own files (its two mods, its skills and the team command) with this copy, after moving the
#                            old ones to chatdeck-data/backups/<time>. Your teams, history, settings, layout and keys are left as they are.
set -eu
update=
case "${1:-}" in
  '') ;;
  --update) update=1 ;;
  *) echo "usage: sh install.sh [--update]" >&2; exit 2 ;;
esac
case "$(uname -s)" in
  Darwin) mac=1 ;;
  MINGW* | MSYS* | CYGWIN*) echo "On Windows, run this in PowerShell instead: powershell -ExecutionPolicy Bypass -File install.ps1" >&2; exit 1 ;;
  *) mac= ;;
esac
src=$(cd "$(dirname "$0")" && pwd)
app=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
bin=$HOME/.local/bin
backup=$app/chatdeck-data/backups/$(date +%Y%m%d-%H%M%S)

copy_new() { # from, to
  if [ -e "$2" ] || [ -L "$2" ]; then echo "skipped (already there): $2"; return; fi
  mkdir -p "$(dirname "$2")"; cp -R "$1" "$2"; echo "added: $2"
}
copy_own() { # from, to, name in the backup
  if [ -z "$update" ]; then copy_new "$1" "$2"; return; fi
  if [ -e "$2" ] || [ -L "$2" ]; then mkdir -p "$backup"; mv "$2" "$backup/$3"; fi
  mkdir -p "$(dirname "$2")"; cp -R "$1" "$2"; echo "updated: $2"
}
copy_new "$src/layouts/chatdeck.json" "$app/layouts/chatdeck.json"
copy_new "$src/layouts/chatdeck.svg" "$app/layouts/chatdeck.svg"
copy_own "$src/mods/chatdeck" "$app/mods/chatdeck" chatdeck
copy_own "$src/mods/chatdeck-toast" "$app/mods/chatdeck-toast" chatdeck-toast
for s in chatdeck-team team-digest design-board improvement-round; do copy_own "$src/claude/skills/$s" "$HOME/.claude/skills/$s" "skill-$s"; done
copy_own "$src/bin/team" "$bin/team" team
[ ! -f "$bin/team" ] || chmod +x "$bin/team" 2>/dev/null || true

echo
if [ -n "$update" ]; then
  echo "Chatdeck $(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$src/mods/chatdeck/mod.json" | head -n 1) installed. Herdr reloads it by itself."
  [ ! -d "$backup" ] || echo "The previous files are in $backup"
  exit 0
fi

# Only said, never fixed: what is missing is yours to install.
for c in node claude herdr-app; do command -v "$c" >/dev/null 2>&1 || echo "Not found yet: $c. The guide says how to install it: docs/GETTING-STARTED.md"; done
if command -v node >/dev/null 2>&1; then
  v=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
  [ "$v" -ge 18 ] || echo "Your Node.js is too old ($(node --version)). Chatdeck needs 18 or newer: https://nodejs.org"
fi
case ":$PATH:" in *":$bin:"*) ;; *) echo "$bin isn't on your PATH. Only Coordination teams need it; the guide says how to add it." ;; esac

# Matt Pocock's agent skills: someone else's plugin, which updates itself, so only when you say yes, and only where someone can answer.
if command -v claude >/dev/null 2>&1 && [ -t 0 ] && [ -t 1 ]; then
  echo "Optional: Matt Pocock's skills for Claude Code (https://github.com/mattpocock/skills). They are made by a third party and update themselves."
  printf 'Install them? [y/N] '; read -r yes || yes=
  case "$yes" in
    [yY] | [yY][eE][sS]) claude plugin install mattpocock-skills@claude-plugins-official || echo "The skills were not installed. Chatdeck is fine; to try again: claude plugin install mattpocock-skills@claude-plugins-official" ;;
  esac
fi
if [ -n "$mac" ]; then k='Cmd+Shift+L'; else k='Ctrl+Shift+L'; fi
echo "Now open Herdr and press $k until you see Chatdeck. Its setup does the rest."
