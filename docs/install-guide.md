# Install Anno Pro Max

## Load OpenCode and Chrome

From the checkout root, link the plugin directory:

```sh
mkdir -p ~/.config/opencode/plugins
ln -sfn "$PWD/plugin" ~/.config/opencode/plugins/opencode-annotate-repo
```

Add the directory to the existing `plugins` array in
`~/.config/opencode/opencode.jsonc`. OpenCode 2.3.2 loads its `server.js` entry.

```jsonc
{
  "plugins": ["./plugins/opencode-annotate-repo"]
}
```

Restart OpenCode and open a chat. In `chrome://extensions`, enable
**Developer mode**, choose **Load unpacked**, and select the checkout containing
`manifest.json`. Pin **Anno Pro Max**. Use **Reload** there after extension changes.

## Set up Chrome DevTools MCP

Anno Pro Max requires the
[Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
server: your coding agent uses it to open and inspect the live tab, read console
output and network requests, and verify its changes. Set it up before first use.
You need Node.js LTS, npm, and current stable Chrome.

Add a local server named `chrome-devtools` to OpenCode with the CLI:

```sh
opencode mcp add chrome-devtools --global -- npx -y chrome-devtools-mcp@latest
```

Verify with `opencode mcp list`; the server should report connected. The
command writes this into your OpenCode config (`~/.config/opencode/opencode.jsonc`):

```jsonc
{
  "mcp": {
    "chrome-devtools": {
      "type": "local",
      "command": ["npx", "-y", "chrome-devtools-mcp@latest"]
    }
  }
}
```

Other agents use the equivalent entry from the project's
[client configurations guide](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/client-configurations.md).
The server starts Chrome automatically the first time the agent uses a tool that
needs a running browser. Pass `--no-usage-statistics` to opt out of Google's
usage statistics, and see the
[configuration guide](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md)
for options such as `--headless` or attaching to an already-running Chrome.

## Pick and send

| Action | Control |
|---|---|
| Open the panel | Extension icon or Alt+Shift+A |
| Connect | Click a chat. Sections group chats by project; running chats appear first |
| Start Pick | Space in the connected panel or Alt+Shift+S |
| Select a target | Click an element, drag a rectangle with **Free form**, or choose **Full screen** |
| Keyboard selection | Tab to a page control and press Enter |
| Navigate a pick | Up selects the parent. Down returns to the prior child or selects the first child |
| Mention an element | Type `@` for descendants or `@@` for the page. Use arrows and Enter in the hierarchy |
| Inspect | **CSS** shows computed styles. **Selection details** shows DOM and viewport metadata |
| Add a note | Choose **Main** or **Sub**, then **Add** or Enter. Shift+Enter inserts a newline |
| Exit Pick | **Done**. Escape or **×** discards the open draft |

Use Alt+Up/Down to change the pick while a mention is active. Hover a mention
to highlight its element. Hover the target name for the full selector or click
its chip in the panel to copy it. You can paste up to three PNG, JPEG, or WebP
images of up to 2 MB each. Remove an image with its **×**.

Click a **To do** or locally queued prompt to edit. Edits autosave. Blur or
Cmd/Ctrl+Enter saves and closes the editor. Escape discards unsaved changes.
**Send** starts one annotation per target. More wait locally and dispatch as
OpenCode finishes each run while the panel is open. Use **Retry** or
**Copy unsent** if delivery fails.

**Done** lists the ten newest completions. Edit with the pencil and **Resend**
with the original screenshot and images. **Clear** removes completed history.
**Back to chats** disconnects the tab while preserving the chat queue. If OpenCode
asks permission, review it in the panel and choose **Allow once** or **Deny**.

## Verify and troubleshoot

The plugin uses the first free port in `39240–39260` on `127.0.0.1`. Use
`chrome_status` or this loop to verify the instance and last delivery:

```sh
for port in $(seq 39240 39260); do
  curl -fsS --max-time 1 "http://127.0.0.1:$port/status" 2>/dev/null && printf '
'
done
```

| Symptom | Check |
|---|---|
| No chats | Check the plugin directory, restart OpenCode, and open a chat |
| Claim expired | Reconnect. Claims expire after five minutes without refresh |
| Capture fails | Use an HTTP(S) tab and grant site access when Chrome asks |
| Send fails | Confirm the chat is open and the loopback plugin responds. Retry the note |
| Activity missing | Check `/activity` and restart OpenCode to load plugin changes |
| Page still shows old content | Use **Reload page** after agent completion |

OpenCode receives the note, page URL and title, target details, viewport, and
images. See the [privacy policy](privacy.html). The
[Chrome DevTools MCP](#set-up-chrome-devtools-mcp) server set up above gives
your agent live browser inspection.
