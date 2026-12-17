#!/bin/sh
set -eu

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN_DIR="$REPO_DIR/plugin"
SYMLINK="$HOME/.config/opencode/plugins/opencode-annotate-repo"
CONFIG="$HOME/.config/opencode/opencode.jsonc"
ENTRY="./plugins/opencode-annotate-repo"
PORT_START=39240
PORT_END=39260

[ -f "$PLUGIN_DIR/server.js" ] || { echo "error: $PLUGIN_DIR/server.js not found"; exit 1; }
[ -f "$CONFIG" ] || { echo "error: $CONFIG not found"; exit 1; }

changed=0

if [ -L "$SYMLINK" ] && [ "$(readlink "$SYMLINK")" = "$PLUGIN_DIR" ]; then
  echo "ok: symlink already points at $PLUGIN_DIR"
else
  ln -sfn "$PLUGIN_DIR" "$SYMLINK"
  changed=1
  echo "fixed: symlink -> $PLUGIN_DIR"
fi

node_output=$(node - "$CONFIG" "$ENTRY" <<'EOF' || true
const fs = require("fs");
const [config, entry] = process.argv.slice(2);
let text = fs.readFileSync(config, "utf8");
if (text.includes(`"${entry}"`)) {
  console.log("ok: config already lists " + entry);
} else if (text.includes(`"./plugin"`)) {
  text = text.replace(`"./plugin"`, `"${entry}"`);
  fs.writeFileSync(config, text);
  console.log("fixed: config entry ./plugin -> " + entry);
} else if (/"plugins"\s*:\s*\[/.test(text)) {
  const match = text.match(/(^|\n)([ \t]*)"plugins"\s*:\s*\[/);
  const indent = match[2] + "  ";
  text = text.replace(
    /"plugins"\s*:\s*\[/,
    `"plugins": [\n${indent}"${entry}",`
  );
  fs.writeFileSync(config, text);
  console.log("fixed: inserted " + entry + " into the plugins array");
} else {
  console.log("error: no plugins array in " + config);
  console.log('add "' + entry + '" to it by hand, then rerun this script');
  process.exit(1);
}
EOF
)
echo "$node_output"
case "$node_output" in fixed*) changed=1 ;; error*) exit 1 ;; esac

listening=""
for port in $(seq "$PORT_START" "$PORT_END"); do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    listening="$port"
    break
  fi
done

if [ -n "$listening" ]; then
  echo "ok: annotation server listening on port $listening"
else
  echo "note: nothing listening on ports $PORT_START-$PORT_END"
fi

if [ "$changed" -eq 1 ] && [ -z "$listening" ]; then
  echo "restart OpenCode, then press Try again in the extension"
fi
