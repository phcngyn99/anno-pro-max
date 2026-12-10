# Anno Pro Max

Chrome side panel for OpenCode. Pick an element, area, or visible tab and send
its screenshot, context, and your note to a local chat.

## Install

Current extension version **1.17.43**. [Install and troubleshoot](docs/install-guide.md)
covers the bundled OpenCode plugin, loading the unpacked extension, and shortcuts.
The coding agent drives Chrome through the required
[Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
server. Set it up before first use —
[Set up Chrome DevTools MCP](docs/install-guide.md#set-up-chrome-devtools-mcp)
has the steps.

## Workflow

- The chat picker groups chats into collapsible sections by project directory.
  Running chats come first within each section, and sections sort by newest
  activity. Chats without a directory land in an **Unknown project** section at
  the end.
- Click a chat to connect and start Pick. Press **Space** to start Pick again.
  Choose an element, **Free form**, or **Full screen**. The page stays fixed while
  you pick, and the toolbar and note composer can be dragged.
- In a note, use `@` to mention descendants and `@@` to pick a reference elsewhere
  on the page. Arrow keys navigate mention results or step between parent and
  child outside mention mode. Mentions display compact pills and send full CSS
  selectors. Open **CSS** for computed styles. **Selection details** shows the
  selected element’s metadata and bounds.
- Paste up to three PNG, JPEG, or WebP images, up to 2 MB each. They appear as
  numbered pills and arrive as separate attachments alongside the capture.
- Choose **Main** or **Sub** beside **Add**. **Send** starts one task per target.
  A clock marks queued tasks and a spinner marks working tasks. Waiting tasks
  send in order when their target becomes free while the panel is open.
- Click a queued prompt to edit it. Failed deliveries keep the note for
  retry or **Copy unsent**. Queues and history survive browser restarts.
- **Done** shows the ten newest completed annotations. Use the pencil to edit
  and **Resend** with the original images. **Clear** removes completed history.

Task previews show two lines. Expand or edit a card to see the full prompt.
Sections scroll independently, and **Send** stays visible. The paper plane,
card transitions, and working brain respect reduced motion. The brain speeds
up every second while the run continues.

## Develop

Run `bash scripts/check.sh` for syntax and regression checks. Serve the checkout
with `python3 -m http.server 4180` and open `/sidepanel.html?activity=done`,
`?activity=working`, or `?activity=failed`. Omit the query for the chat picker.

See [AGENTS.md](AGENTS.md) for module ownership and [MEMORY.md](MEMORY.md) for
historical decisions. Reload Chrome after extension changes and restart
OpenCode after plugin changes.

## Credits and privacy

- GPL-3.0. See [LICENSE](LICENSE). Forked from the
  [Anno Pro Max extension](https://github.com/eagleeyejack/opencode-chrome-annotation-extension).
- The rotating brain uses frames rendered from the
  [Innerscene CC0 brain model](https://www.innerscene.com/tools/library/3d-parts/brain-10d8f88f).
- [Privacy policy](docs/privacy.html).
- Required [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp#getting-started)
  gives your coding agent live Chrome inspection: console logs, network requests, and performance traces.
