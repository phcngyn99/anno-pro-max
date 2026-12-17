#!/bin/sh
set -eu

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PLUGIN_DIR="$REPO_DIR/plugin"
PLUGINS_DIR="$HOME/.config/opencode/plugins"
SYMLINK="$PLUGINS_DIR/opencode-annotate-repo"
CONFIG="$HOME/.config/opencode/opencode.jsonc"
ENTRY="./plugins/opencode-annotate-repo"
PORT_START=39240
PORT_END=39260

[ -f "$PLUGIN_DIR/server.js" ] || { echo "error: $PLUGIN_DIR/server.js not found"; exit 1; }
[ -f "$CONFIG" ] || { echo "error: $CONFIG not found"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "error: node not found in PATH"; exit 1; }

changed=0
config_changed=0

if [ -L "$SYMLINK" ] && [ "$(readlink "$SYMLINK")" = "$PLUGIN_DIR" ]; then
  echo "ok: symlink already points at $PLUGIN_DIR"
else
  mkdir -p "$PLUGINS_DIR"
  ln -sfn "$PLUGIN_DIR" "$SYMLINK"
  changed=1
  echo "fixed: symlink -> $PLUGIN_DIR"
fi

node_output=$(node - "$CONFIG" "$ENTRY" <<'EOF' || true
const fs = require("fs");
const [config, entry] = process.argv.slice(2);
let text = fs.readFileSync(config, "utf8");
const openSearch = text.search(/"plugins"\s*:\s*\[/);
if (openSearch === -1) {
  console.log("error: no plugins array in " + config);
  console.log('add "' + entry + '" to it by hand, then rerun this script');
  process.exit(1);
}
const open = text.indexOf("[", openSearch);
let depth = 0;
let end = -1;
for (let i = open; i < text.length; i += 1) {
  if (text[i] === "[") depth += 1;
  else if (text[i] === "]") {
    depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
}
if (end === -1) {
  console.log("error: unterminated plugins array in " + config);
  process.exit(1);
}
const inner = text.slice(open + 1, end);
if (inner.includes(`"${entry}"`)) {
  console.log("ok: config already lists " + entry);
} else if (inner.includes(`"./plugin"`)) {
  const replaced = inner.split(`"./plugin"`).join(`"${entry}"`);
  fs.writeFileSync(config, text.slice(0, open + 1) + replaced + text.slice(end));
  console.log("fixed: config entry ./plugin -> " + entry);
} else if (inner.trim() === "") {
  fs.writeFileSync(config, text.slice(0, open + 1) + `"${entry}"` + text.slice(end));
  console.log("fixed: inserted " + entry + " into the empty plugins array");
} else {
  const lineStart = text.lastIndexOf("\n", openSearch) + 1;
  const indent = /^([ \t]*)/.exec(text.slice(lineStart))[1] + "  ";
  fs.writeFileSync(
    config,
    text.slice(0, open + 1) + `\n${indent}"${entry}",` + text.slice(open + 1)
  );
  console.log("fixed: inserted " + entry + " into the plugins array");
}
EOF
)
if [ -z "$node_output" ]; then
  echo "error: config check produced no output"
  exit 1
fi
echo "$node_output"
case "$node_output" in fixed*) changed=1; config_changed=1 ;; error*) exit 1 ;; esac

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

if [ "$config_changed" -eq 1 ] || { [ "$changed" -eq 1 ] && [ -z "$listening" ]; }; then
  echo "restart OpenCode, then press Try again in the extension"
fi
