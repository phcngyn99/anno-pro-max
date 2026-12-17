# MEMORY.md — append-only decision log

Newest last. Do not edit or delete entries; correct mistakes with a new entry.

## 2026-11-20 — fork baseline

- Forked upstream `1.6.1` into this repo. GPL-3.0 kept, attribution kept.
- Extension loads unpacked from the repo root; no build step, no React, no
  bundler. MV3 blocks remote scripts and fonts, so every asset is local.

## 2026-11-20 — plugin fork

- Plugin vendored under `plugin/` and symlinked as
  `~/.config/opencode/plugins/opencode-annotate-repo`.
- Absolute paths in `opencode.jsonc` are ignored silently; only the relative
  symlink form loads.
- Added `/activity` (per-session state) and `running` on `/sessions`, both fed by
  `session.execution.*` events.

## 2026-11-20 — Astryx tokens

- Adopted `@astryxdesign/theme-neutral@0.4.1` CSS tokens, vendored verbatim.
- Deliberately did not adopt Astryx React components: no bundler, and CDN
  imports are blocked by the extension CSP.
- One palette via `light-dark()`; the hand-written dark block was deleted.

## 2026-11-20 — theme

- Theme is two-state, `Light ⇄ Dark`, persisted in `chrome.storage.local`.
- `system`/Auto was removed on request; first run seeds from
  `prefers-color-scheme`, afterwards the user's choice wins.

## 2026-11-20 — simplification

- Verbs: `Add`, `Send`. Removed `Add to queue`, `Add & finish`,
  `Send N to OpenCode`, and the composer hint line.
- `Switch` became a back-arrow icon.
- Queue header actions moved into `…`; per-row copy/remove reveal on hover.
- Agent filter tabs and the `All` project chip were removed: only OpenCode
  sessions exist in this fork.

## 2026-11-20 — queue

- Queue rows show the cropped screenshot, fetched lazily via `queue_shots` and
  cached in `state.queueShots`.
- Editing is inline with autosave: 700 ms debounce, blur saves, `Esc` discards,
  `Cmd+Enter` saves immediately. No Save/Cancel buttons.
## 2026-11-20 — picker

- Sessions sort running first, then by recency.
- `…` menu holds `Close N inactive` (confirm once) and `Select chats to close`.
- Close-inactive stays hidden when the plugin does not report `running`, so an
  older plugin cannot offer to close everything.
- Each chat shows a deterministic animal emoji hashed from its session id.

## 2026-11-20 — preview capture

- `selection_pick` captures the visible tab once, crops to the element, stores it
  as `session.previewUrl`. Submit reuses it instead of capturing again.
- `captureVisibleTab` is rate-limited to ~2 calls/sec per window.

## 2026-11-20 — convention

- Comments were stripped from the panel code on request. New code stays
  comment-free unless a line is genuinely non-obvious.
- Docs to keep in sync on behaviour changes: `README.md`, `CUSTOM.md`,
  `docs/install-guide.md`.
- Finalize script lives outside the repo, in `$TMPDIR/finalize-opcant.sh`.

## 2026-11-20 — alignment pass

- Reload moved from a text button into the header icon row (refresh icon), so
  the header is one line: avatar + title, reload, theme, back.
- Header grid is `minmax(0,1fr) auto auto auto`; adding any header control means
  bumping the track count or it wraps.
- Queue thumbnails use `object-fit: contain` at 52x34: whole element visible,
  no crop, no layout shift.

## 2026-11-20 — lightbox + button scale

- Clicking a queue thumbnail opens a modal lightbox; click or Esc closes it.
  Image caps at 420px so small crops do not blur into a wall.
- Text buttons share one height (34px) so rows align: Reselect, Add, Cancel,
  history Clear. Icon buttons stay 28px by design.

## 2026-11-20 — boolean-attr bug

- `h()` stringified attributes, so `disabled: false` became
  `disabled="false"`, which is present and disables the element.
- `Clear queue` and `Copy all` were both dead controls; the menu opened but
  clicks did nothing.
- Root cause found by probe: handler never fired, `disabled: true`,
  `state.pending: false`.
- Fix: `h()` removes `false`/`null`/`undefined` attrs, sets `true` to empty
  string. Verified `clear` handler hits once, queue drains, menu closes.

## 2026-11-20 — bolder + polish pass

- `Send` is a full-width button with the `--color-background-blue` fill, the
  one primary action in the composer.
- Header title `--font-size-2xl`, `-0.02em` tracking, `text-wrap: balance`;
  avatar 18px; section labels uppercase micro-caps at 0.08em tracking.
- Composer at `--shadow-med`; queue rows lift 1px to `--shadow-med` on hover.
- Caret uses `--color-accent`; extra space above section headings.
- Picker logo removed; manifest `icons` and `action.default_icon` removed. The
  unused `icons/` directory remains on disk but ships nothing.

## 2026-11-20 — close-inactive single click

- `Close N inactive` no longer shows a confirm step. One click closes the
  inactive chats.

## 2026-11-20 — queue edit layout

- `.queue-edit` matches the row's `line-height: 1.5`, so editing adds no jump.
- The row's captured height is kept as a min-height while editing, and the
  selector chip stays visible during the edit.

## 2026-11-20 — block-scope ReferenceErrors in submitPanelAnnotation

- `submitPanelAnnotation` had two same-class bugs: `cropped` and `tab` were
  both `const`-declared inside `if (!dataUrl)` but read outside it, so every
  panel submit threw `cropped is not defined` (log line) or, with a preview
  captured, `tab is not defined` (queue payload). Fix: hoist both above the
  `if`. Both bugs surfaced only in a full live run, not by `node --check`;
  the verify-send-loss-proof harness does not cover the panel submit path.
- Live-test setup that worked: install the extension in the chrome-devtools
  MCP profile with `<all_urls>` added to `host_permissions` (CDP-synthesized
  clicks never grant `activeTab`, and `captureVisibleTab` errors otherwise);
  open `sidepanel.html` as a normal tab and send the panel messages with an
  explicit `tabId` from that page; the visible tab must be the content page,
  not the panel tab, or capture captures the wrong surface.

## 2026-11-20 — picker `…` menu removed

- The picker's session list is live from OpenCode: panel `fetchSessions` →
  background `refresh_sessions` → `GET <plugin>/sessions` (ports 39240+).
  User decision: with a live list, the `…` Chat actions menu (Close N inactive
  + select-to-close mode) is redundant. Removed `closeInactiveNode`,
  `selectToggleNode`, `bulkBarNode`, `closeInactiveSessions`,
  `postCloseSession`, the select-mode machinery and its CSS
  (`.session-select`, `.bulk-bar`, `.session-row.selected/.unselectable`).
  Picker header now has only Theme + Refresh. Per-row connect unchanged.
- Background `close_session` message type stays (still in MESSAGE_TYPE).

## 2026-11-20 — Send button silently dead: `const label` reassigned in sendBarNode

- `sendBarNode` did `const label = "Send"; if (state.pending) label = "Sending…"`.
  Assigning to a `const` throws. First Send/Add click set `state.pending = true`,
  the following `render()` threw inside `sendBarNode`, and the throw escaped
  before `state.pending = false` — so `pending` stayed true forever and every
  later render threw, freezing the whole panel DOM. Send, Add, even the theme
  toggle went silently dead; `node --check` and the send-loss harness never
  cover it because it is a runtime TypeError. Fix: `let label`.
- Debugging trail that found it: CDP logpoint at the guard printed
  `guard pending= true` and the console carried
  `Uncaught (in promise) TypeError: Assignment to constant variable` with the
  `sendBarNode` stack. Event-level instrumentation alone looked like "handler
  not attached" — the stuck `pending` guard was the real early-return.

## 2026-11-21 — CUSTOM.md removed; picker refreshes on return

- CUSTOM.md removed at the user's request; the fork-change list now lives only
  in README.md ("Features beyond upstream"). References updated in AGENTS.md
  and README.md (layout table, update-flow step, licence note).
- Picker session refresh on return: "Back to chats" only disconnected and
  re-rendered, so the picker showed a stale list. `refreshState` now calls
  `fetchSessions()` whenever a claim transitions to none (and
  `fetchingSessions` is not already in flight).
- The picker's gray-out of `running === false` rows was removed at the user's
  request: the plugin's `running` flag comes from the activity map and can be
  stale or wrong; dimming a live chat is worse than uniform rows.
  Running-first sort stays.

## 2026-11-21 — per-session close in the picker

- Each picker row carries an × (hover-revealed, same pattern as queue rows)
  that closes that OpenCode session: close_session → POST /session/close on
  the owning plugin instance, list re-fetched after. Rows without baseUrl
  (preview stubs) render no button. Background already disconnects tabs
  claimed by a closed session, so no extra handling was needed.
- The user's plugin server port moves between OpenCode launches (39241 →
  39240); discovery handles it, but a hardcoded baseUrl in test scripts goes
  stale between days.

## 2026-11-21 — bullseye icon; session × polish

- manifest now declares icons/ + action.default_icon with a generated bullseye
  (red/white rings, pure-Python PNG renderer, 8x supersample, 16/32/48/128).
  This overrides the earlier "no icons shipped" rule — the toolbar shows the
  bullseye instead of Chrome's default tile. The old speech-bubble PNGs that
  were still on disk were overwritten.
- Session rows: × carries an 8px right inset and turns red on hover
  (--red-ink on transparent). Icon files must be copied into the test copy's
  icons/ subdirectory, not its root — a root-level cp is why loadUnpacked
  briefly failed on icon32.

## 2026-11-21 — Codex Annotate rebrand + restyle

- Product renamed to "Codex Annotate" (manifest name/short_name/description,
  README, install guide). Plugin server APP_ID stays
  "opencode-chrome-annotation" — discovery depends on it, do not rename.
- Panel restyled Codex-style: primary buttons are ink-on-paper monochrome
  (Add/Send), Cancel is a hairline ghost, cards and session rows are flat
  with inset hairline rings instead of drop shadows, focus rings are ink.
  The page selection overlay lost lavender/green for neutral dark outlines.
  Older one-off color tweaks (green Add, red-pink Cancel, blue Send) were
  replaced by this system.
- The test browser is shared with the user: panel state flips mid-verification
  (their picks/cancels reset selection sessions). Verify with explicit tabIds
  and re-check state right before asserting.

## 2026-11-21 — in-page annotation workflow

- The side panel starts annotation mode. A click selects an element, and a drag
  selects a viewport rectangle represented by an element payload with
  `tag: "region"` and a rectangle. The editor sits beside the selection in
  a shadow root to isolate it from page styles.
- Add persists through the connected session's queue and keeps annotation mode
  active. The worker waits for the preview capture and reuses it on submit.

## 2026-11-21 — annotation editor polish

- The selected target stays fixed until the draft is saved or discarded.
- The page editor uses the bundled Astryx theme through shadow-root stylesheets
  and repositions as the comment grows. The toolbar confirms successful adds.

## 2026-11-21 — keyboard review and documentation

- In annotation mode, Tab can focus a page control and Enter selects it.
  Pointer picks inside a button or link select the interactive element.
- The panel can enlarge the current crop, and its Discard action makes the
  effect on the draft explicit. First-party source comments were removed.
- The install guide documents the unpacked build and bundled v2 plugin. The
  privacy page distinguishes browser storage, plugin files, and model delivery.

## 2026-11-23 — review and continuous editing

- Queue rows share one list and show readable target names or area dimensions.
  The connected header gives more width to the title at 340px.
- Autosave keeps the queue editor open. Explicit save or blur ends editing.
  Escape discards changes since the last successful save and keeps page
  annotation mode active.

## 2026-11-23 — send ordering and preview focus

- Queue edit saves run in order. Send waits for the current edit and outstanding
  saves before delivering the batch.
- Screenshot preview includes a close button, keeps keyboard focus inside the
  modal, and returns focus to its trigger when dismissed.

## 2026-11-23 — permissions and full-screen capture

- OpenCode permission prompts are scoped to the linked tab and chat. The panel
  polls while visible and supports explicit Allow once and Deny replies.
- The Full screen action queues the entire visible Chrome tab through the
  existing annotation editor and clean screenshot path.

## 2026-11-23 — crop and sent details

- Pick is the primary panel action. Free form draws and moves a rectangle;
  the surrounding page dims and the overlay is hidden during capture.
- Full screen places the composer at bottom center. Send stays visible when
  the linked chat has an empty queue.
- Sent rows expand to show annotation details. The panel keeps up to 12 recent
  sent screenshots in memory. Send history in browser storage holds metadata.

## 2026-11-23 — header title parts + working emoji

- Connected session titles stay one line. Long labels split on path/sep tokens
  into part chips with middot separators; overflow ellipsizes, no wrap.
- Working activity glyph cycles random emoji each second instead of SVG icons.

## 2026-11-23 — sent detail no prompt duplicate

- Collapsed sent row summary is count only (`N annotations`), never the prompt.
- Expanded detail shows capture image + full prompt only. Target/page/meta
  dropped from the detail body to avoid repeating collapsed data.
- History item UI split into small nodes: mark, summary, meta, error, retry,
  dismiss, preview, prompt, details list.

## 2026-11-23 — hover blackout energy + tag-only labels

- Element hover uses full-page blackout via the highlight box-shadow ring, with
  a pulsing orange energy glow. Locked keeps blackout without the pulse.
- Composer/panel target labels show the tag only (`h1`), not aria/text/selector.
  Copy still uses the CSS selector when available.

## 2026-11-23 — always bump version

- Every shippable panel/selection change must bump `manifest.json` `version`
  and `version_name` before merge. Chrome treats same version as no update.
- 1.6.1 → 1.6.2 covers header/sent/emoji + hover energy + tag labels.
- 1.6.2 → 1.6.3 covers Send button energy hover glow.
- 1.6.3 → 1.6.4 covers injected selection surviving extension reload
  (Extension context invalidated).
- 1.6.4 → 1.6.5 covers bare `pick.then` rejection on free-form drag after reload.
- 1.6.5 → 1.6.6 adds window unhandledrejection/error swallow for invalidated
  contexts (chrome-extensions guidance).

## 2026-11-23 — Send button energy hover

- Bottom Send uses the same orange energy pulse language as selection hover:
  outer glow box-shadow animation on `:hover` / `:focus-visible`, static dim
  glow when reduced-motion is on.

## 2026-11-23 — Extension context invalidated

- After Chrome reloads the extension, old `injected/selection.js` in open tabs
  keeps running but `chrome.runtime` is dead. Calls then throw
  "Extension context invalidated".
- Guard with `chrome.runtime.id`, wrap sendMessage, and tear down the overlay
  when the context is gone. User still needs a page refresh for a fresh inject.
- Free-form drag used `pick.then(...)` without a catch; that still threw
  uncaught at pointerup after reload. All pick chains go through `trackPick`.
- Last line of defense: window `unhandledrejection` + capture `error` listeners
  call preventDefault and tear down the overlay when the message matches
  Extension context invalidated. Orphan scripts after reload no longer spam the
  page console once this version is the one still running; older injects on an
  unreloaded tab can only die after a hard page refresh.

## 2026-11-23 — product name OPCANT

- User-facing product name is **OPCANT** (manifest name/short_name, panel
  title, document title, install/privacy docs, README). Version 1.6.7.
- Historical MEMORY entries that mention "Codex Annotate" stay as past notes.

## 2026-11-23 — queue row layout like sent

- Queue items use the same split-node idea as history: shot | content | dismiss.
- Content is its own grid: comment/edit on top, tag meta under it.
- CSS is a 3-column grid (`52px 1fr 28px`) so columns align across rows.
- Version 1.6.8.
- 1.6.9: queue × always visible, vertically centered with shot/content; no
  row hover wash; dismiss buttons have transparent background and only the
  × glyph turns red on hover (queue + sent).
- 1.7.0: Queue and Sent always expanded (no collapse chevron). Sent collapsed
  row shows the prompt with ellipsis instead of "1 annotation".
- 1.7.1: Queue and Sent sections always render even when empty ("No items in
  queue" / "No sent items").
- 1.7.2: Always-on section chevrons again. Headers stay visible; body/list can
  collapse. Open state remembered in chrome.storage.
- 1.7.3: Queue/Sent counts have no badge fill. Both sections use a Clear text
  button (Queue menu ⋯ removed). Page pick toolbar Done is text-only, centered.
- 1.7.4: Every Pick re-injects selection.js (no opc_selection_reenter shortcut),
  so toolbar markup updates after extension reload without a page refresh.
- 1.7.5: While picking, panel shows a centered Done text button only (no
  "Pick on page" label/crosshair).
- 1.7.6: Product renamed OPCANT → **Annotate**. Extension icons regenerated from
  the pick crosshair glyph (16/32/48/128).
- 1.7.7: Drop success toast "Reloaded" after header reload button.
- 1.7.8: Icons are black filled circle + white pick crosshair (16/32/48/128).
- 1.7.9: Remove black circle background. Icons are transparent with dark
  crosshair only (readable without a filled badge).
- 1.7.10: Transparent icons with white crosshair only (user preference).
- 1.7.11: Stop putting ✓/●/! badges on the toolbar action icon. Title tooltip
  still reflects activity; logo stays clean.

## 2026-11-23 — docs synced to Annotate 1.7.x

- README, install guide, and AGENTS describe product name **Annotate**, version
  1.7.11, white transparent icons, always-on Queue/Sent, Done-while-picking,
  no toolbar badge.
- Docs spell out: click a picker session row to connect/open that chat
  (`connect_tab_to_session`). Extension does not launch OpenCode itself.

## 2026-11-23 — closed sessions must disappear

- Plugin `/sessions` used a persistent cache and only refreshed the active
  session, so closed chats kept showing. Claim accepted cache hits without a
  live `session.get`.
- 1.7.12: revalidate every cached session on `GET /sessions`; forget + persist
  on not-found. Claim always live-refreshes and returns 404 if closed. Picker
  refreshes list after a failed connect.

## 2026-11-23 — Add target mode Main/Fork/Subagent (1.8.0)

- Spec: `docs/superpowers/specs/2026-11-23-add-target-mode-design.md`
- Plan: `docs/superpowers/plans/2026-11-23-add-target-mode.md`
- On-page Add dropdown stores `targetMode` on queue rows. Send creates one
  shared fork and one shared subagent via `POST /session/ensure-target`.
- Failed ensure does not post that partition to Main. Subagents stay hidden
  from the picker (`parentID` filter).

## 2026-11-23 — To do / In progress + sub track claim (1.8.8)

- Queue → **To do**, Sent → **In progress**.
- Add mode is a corner notidot-style pill on the Add label (hidden for Main).
- Root cause of lost sub activity: `/claim` heartbeat dropped `trackedSessionIds`.
  Heartbeat now preserves/merges tracked ids; extension sends them on claim.
- Activity chip prefixes `Sub ·` when the live session is not the main claim.

## 2026-11-23 — Add badge / Send / mode empty / responsive (1.8.9–1.8.12)

- 1.8.9–1.8.11: Add max-width fixed 3.5rem; mode pill always shows Main/Sub;
  badge anchored on second *d* of Add (no text overlap).
- 1.8.10: Send button is plain text (no plane SVG).
- 1.8.12: Mode chevron works with empty note; only Add waits for note text.
  Composer/target/toolbar/menu responsive clamps + menu flip in viewport.
- Docs (README, install guide, AGENTS) drop Fork from user-facing copy; state
  current path/selector display rules.

## 2026-11-23 — v1.8.12 docs sync + worktree cleanup script

- Documentation aligned to 1.8.12.
- One-shot cleanup: `/tmp/opcant-cleanup-done.sh` removes finished linked
  worktrees and merged local feature branches. Run by hand from any cwd.

## 2026-11-23 — live-test loop edits the fixture, not the repo

- Annotations on the "Annotation live test" page target
  `/private/tmp/opcant-live/model.cjs` (serves the fixture site + fake model on
  4198). Varying item info there means editing that file: keep `units[]`,
  `data-unit` and the detail text in sync or totals desync.
- Restart the server after editing (`node model.cjs` from that cwd); the page
  HTML is in memory, not read per request.

## 2026-11-23 — Done batches and prompt replay (1.8.13)

- Each successful send stores target session IDs, plugin-instance IDs, and
  execution counters. A batch moves to **Done** only after each target reports
  a newer execution as `done`.
- Original screenshot Data URLs live in extension IndexedDB for selected prompt
  replay. Resend creates a new batch and leaves unrelated queue entries alone.
- The `/activity` response adds backward-compatible execution IDs. The plugin
  instance ID handles counter resets after a restart; the execution counter
  lets the extension recognize fast runs between polls.
- Activity remains session-level with no prompt IDs. Overlapping batches in
  one session cannot be correlated exactly without prompt-level IDs. The
  extension serializes sends per target until prior execution state resolves.
- Add badge begins at the second *d*. Composer action controls align and stay
  within the viewport.

## 2026-11-25 — durable annotation storage (1.12.0)

- Plan: `docs/plans/2026-11-25-durable-annotation-storage.md`.
- Layout: annotation metadata (queue, in-progress, done history) lives in
  `chrome.storage.local`; queued screenshot bytes live in IndexedDB
  `opcant-done-replay` under the reserved attempt id `"queued"` and hydrate on
  load. Same store already used for Done replay keeps one storage mechanism.
- Why this split: autosave rewrites queue rows on every keystroke debounce and
  must not re-serialize image bytes each time; the plugin can be unreachable at
  startup, so availability checks must never purge history by accident.
- Dead-session purge is lazy: a `/activity` 404 marks the scope gone and
  purges its data then, not on a startup sweep that could hit a temporarily
  unavailable plugin. Startup only orphans screenshots whose metadata is gone.
- Manifest adds `unlimitedStorage` so history + bytes fit without quota errors.

## 2026-11-25 — hierarchy selection for picked elements (1.13.0)

- Plan: `docs/plans/2026-11-25-hierarchy-selection.md`.
- While a pick target is locked, `Alt+↑` grows the selection to the parent
  element and `Alt+↓` shrinks back down the visited chain. Stack semantics:
  grow pushes, shrink pops; the clicked element is the floor and
  `document.documentElement` is the ceiling. Plain `↑`/`↓` work when focus is
  outside the comment field. Selection details adds Grow and Shrink buttons
  with the same effect.
- Re-locked re-picks reuse the existing `selection_pick` reposition path: the
  guard was extended from region-only to also accept locked selections.
- `elementStack` is persisted on queue entries, so a queued element annotation
  can be re-cropped to a parent or an earlier element from the queue row.
  Re-crop re-locates with `document.querySelector(selector)` with an origin
  guard before AND after capture; if the page has changed, the entry is left
  untouched.
- Capture writes are bytes-first: screenshot bytes are written before the
  entry metadata is committed.
- `describeGrownParentElement` is a third serialized copy of the describe
  logic; structural parity tests keep it in sync with the originals.


## 2026-11-25 — Resend lives in the Done section (1.13.1)

- The main Send button no longer turns into Resend while a done prompt is
  being edited. `sendBarNode` always renders the queue Send bar.
- Resend is a small `btn small done-resend` button in the Done detail,
  grid column 1 under the prompt textarea, with Cancel (the pencil toggle)
  staying in column 2. Disabled while busy, on an empty prompt, or when the
  original screenshot is unavailable.

## 2026-11-25 — movable toolbar + simplified controls (1.14.x)

- Pick toolbar gained a grip and is draggable; the descendant-tree chevron on
  element picks was restored in the same change (1c32d05).
- Pick and Done controls were simplified (81d688c, 6317bde): fewer one-off
  buttons, Done edit is pencil + Resend only.
- Failed send history markers render as DOM nodes, not text markup (eb2556b).
- Panel footer shows the extension version from the manifest (f451437).

## 2026-11-25 — busy target deferral

- Send delivers available Main/Sub targets and defers notes whose target chat
  is busy or already running a batch; deferred notes stay in the queue and
  retry automatically while the connected panel is open (9f048c9).

## 2026-11-25 — working chats in the picker

- The picker marks sessions with recent activity **Working** and sorts them
  first (4fb88a1). Sourced from the plugin `/activity` map.

## 2026-11-25 — page-wide mentions and Space to Pick (1.15.0)

- Space in the connected panel starts Pick. In a note, `@` mentions an element
  inside the current pick; the composer gained parent/child buttons; the note
  stays anchored while navigating elements (0f15805, 03c7d34, 7b87235).
- `@@` plus a click anywhere on the page mentions an element outside the
  original selection; pills send the full selector with the note.

## 2026-11-26 — multiple pasted images (1.16.x)

- Up to three images (2 MB each) per Pick note, each a numbered pill at the
  cursor. Stored as an `attachment` array of `{number, dataUrl}`; the single
  data-url shape stays accepted for backward compatibility.
- Plugin writes each image to the annotation dir and names numbered ones
  `IMG #<n>.<ext>` for the chat; `BODY_LIMIT` raised 10 MB → 18 MB.
- Resend keeps each pasted image and its original number; the done-replay
  store accepts an array dataUrl and `entryId:attachment` keys.

## 2026-11-26 — mention keyboard navigation (1.16.5, uncommitted)

- While a note mentions with `@`, Up/Down highlight same-tag sibling
  candidates and Enter inserts the highlighted one; the preview highlights on
  the page. Outside a mention, Up/Down keep the grow/shrink selection
  hierarchy (verified in verify-selection-hierarchy.mjs).

## 2026-11-26 — Astryx theme gaps found in the preview fixture

- `theme.css` scopes all tokens inside
  `@scope ([data-astryx-theme="neutral"])`; a standalone test page must set
  `data-astryx-theme="neutral"` on a page element or every `var(--color-*)`
  reference resolves to nothing.
- `--font-weight-normal/medium/semibold/bold` are referenced throughout
  `theme.css` but never defined anywhere in `vendor/astryx/`; every weight
  declaration silently falls back to inherited weight. Standalone pages should
  define the four tokens at `:root`; upstream vendor should define them.
- `--spacing-*` tokens live in `sidepanel.html`, not in `theme.css`; standalone
  pages need their own scale or `var()` fallbacks.
- Preview fixture `/private/tmp/opcant-add-preview/` (served on 4182) exercises
  the in-page selection overlay; it is throwaway, not repo code.

## 2026-11-26 — controls simplified again; docs realigned (1.16.5)

- The panel's Selection details Grow/Shrink buttons and the queue-row re-crop
  controls were removed in the 1.14.x control simplification. Hierarchy lives
  in the in-page composer: ↑/↓ step buttons ("Select parent element" /
  "Select child element") plus keyboard.
- Shrink semantics extended: ↓ returns to the child the selection came from,
  or the first child when the stack is empty (`nextChild()` in relock).
  Plain ↑/↓ navigate while locked; during an active mention they move the
  mention candidates and Alt+↑/↓ keep controlling the selection.
- Done Resend is a full-width button under the prompt field (was small).
- `update_queue_element` and `selection_navigate` message handlers remain in
  the background without panel UI.

## 2026-11-26 — Anno Pro Max rebrand

- Product name is **Anno Pro Max**. Repository, plugin install paths, package IDs, and protocol identifiers stay compatible.

## 2026-12-17 — plugin provisioning wipe repair script

- The Ashley plugin provisioning wiped the `opencode-annotate-repo` symlink and
  swapped the `opencode.jsonc` entry to `"./plugin"` a third time (Dec 4, Dec 10,
  Dec 17). Symptom is the extension's "No annotation server found" empty state.
- `scripts/fix-plugin-link.sh` is idempotent self-repair: recreate the symlink,
  replace a wrong `"./plugin"` entry or insert the entry into an existing plugins
  array (Node text edit, JSONC comments preserved), then report whether a
  39240–39260 listener is up and whether a restart is needed. Exits 1 when the
  config has no plugins array.
- The extension already auto-checks by scanning the port range at start; the
  failure it reports is always the OpenCode side, which a Chrome extension
  cannot repair. The script is the manual/auto repair path.

## Maintenance layout

- The extension entry points stay in place. Background persistence loads through `background/persistence.js`, and the panel links `sidepanel.css`. Run `bash scripts/check.sh` for the complete suite.
- The worker uses classic script loading for `importScripts()` and keeps strict mode in both worker files. The VM test loader reads the worker declaration from the manifest.

## 2026-11-28 — architecture refactor

- Created `background/domain.js` for immutable message contracts, supported
  message validation, target-mode normalization, and area-tag classification.
- Worker test loader loads domain rules before the service worker, matching its
  production classic-script boundary. `scripts/verify-domain.mjs` covers rules.
- The pending-execution policy is a pure domain rule with injected time and is
  tested for active and settled runs. Activity HTTP parsing lives in
  `background/activity-service.js` and receives the OpenCode client adapter.
- `background/delivery-policy.js` owns target grouping and reusable Sub target
  selection. Delivery effects and persistence remain in the worker pending a
  separately tested application-service extraction.
- `background/annotation-delivery.js` sends entries sequentially and removes
  them only after successful delivery. HTTP, claim body, session tracking, and
  queue removal are injected. Failure stops the batch and retains unsent items.
- `background/session-service.js` owns claim request shapes, target creation,
  and tracked Main/Sub session IDs. It receives the claim repository, HTTP
  adapter, and extension-version provider.
- Queue and history operations are registered by
  `background/queue-message-handlers.js`. Keep message validation and response
  envelopes covered by its direct handler tests and the existing worker suite.
- Panel selection commands and injected page pick lifecycle now route through
  `background/selection-message-handlers.js`, with capture, state, cleanup, and
  runtime capabilities passed at composition.
- Session connect, disconnect, refresh, and close messages route through
  `background/session-message-handlers.js`; claims, lifecycle actions, and HTTP
  are explicit factory dependencies.
- Permission list/reply handlers retain side-panel URL and session-claim checks.
  Panel queue/activity/history assembly and queue wake-up live in
  `background/panel-state-service.js` with explicit dependencies.
- `background/message-dispatcher.js` combines feature-owned handlers, rejects
  duplicate registrations, and keeps the existing default annotation-start path.
- `panel/runtime.js` isolates Chrome tab, message, permission, storage, reload,
  and manifest access behind an injected panel runtime adapter.
- Current architecture, dependency direction, pattern decisions, risks, and
  phase checklist live in `docs/architecture.md` and `docs/refactor-plan.md`.

## 2026-11-28 — history and panel formatting extraction

- `background/history-reconciliation-service.js` selects incomplete sent
  targets, reuses known activity, fetches missing activity, and passes it to
  queue persistence. Completed and terminal targets are not polled again.
- `panel/formatters.js` holds pure annotation text, project, relative-time,
  title-splitting, geometry, and activity-rate formatting shared by both views.
- Direct service tests cover known and missing activity, clipboard output,
  project labels, title splitting, and time-dependent brain-rate behavior.

## 2026-11-28 — send workflow service

- `background/annotation-send-service.js` owns per-claim send locking, queue
  hydration, Main/Sub target selection, waiting flags, replay handoff, and send
  attempt recording. Inject repository, activity, session, delivery, clock, and
  UI-effect dependencies.
- The worker remains the composition root. It keeps message contracts and
  runtime listener ownership while delegating send decisions to the service.
- One-task-per-target ordering remains covered by the worker regression suite;
  the service contract asserts in-flight metadata, first-item delivery, waiting
  remainder, attempt baseline, and lock cleanup.

## 2026-11-28 — Done replay service

- `background/done-replay-service.js` owns completed-record lookup, screenshot
  and attachment restoration, active-claim identity validation, and fresh queue
  insertion. It preserves target mode and marks replayed work as waiting.
- Replaying fails closed when the completed snapshot, screenshot, attachment,
  active claim, or queue insertion is unavailable.

## 2026-11-28 — screenshot adapter

- `background/screenshot-service.js` owns tab capture timeout, crop injection,
  and temporary selection-highlight hiding. It receives Chrome tabs/scripting,
  selection messaging/state, and timer functions through its factory.
- Keep rate limiting, queue recrop policy, and selection lifecycle in the
  application/runtime coordinator until each gets its own contract tests.

## 2026-11-28 — queue recrop service

- `background/queue-recrops-service.js` owns recrop validation, grow/shrink
  stack transitions, origin checks, replacement capture, and bytes-first queue
  metadata replacement. Browser element lookup, screenshot operations, and
  persistence are injected.
- Boundary growth is a successful no-op. Region/viewport tasks and cross-origin
  or missing targets fail before changing queue state.

## 2026-11-28 — annotation composer service

- `background/annotation-composer-service.js` owns selection lock/scope checks,
  pasted-image validation, captured-preview reuse, queue insertion, and continue
  or finish transitions. Queue storage keeps byte persistence behavior.
- It receives selection/session stores, capture, queue, time, logging, and
  lifecycle actions through factory dependencies.

## 2026-11-28 — capture scheduling

- `background/screenshot-service.js` serializes captures per Chrome window and
  waits at least 500 ms between capture starts. Different windows stay
  independent. The focused service contract verifies both behaviors.

## 2026-11-28 — Done presenter

- `panel/done-presenter.js` owns Done edit state, replay screenshot loading,
  cancel, and resend workflows. It receives the panel model, message gateway,
  renderer, toast, and refresh function explicitly. The view reports actions to
  this presenter; direct contracts cover success and failure paths.

## 2026-11-28 — session picker boundary

- `sidepanel-picker.js` now exposes `createSessionPicker()` with explicit panel
  state, runtime, DOM, formatting, timer, and action dependencies. Discovery,
  connection, empty state, and picker rendering stay in that feature module.
- `sidepanel.js` composes the picker and calls only its public operations.
  Picker contracts cover refresh success, failure, quiet refresh, and duplicate
  request suppression.

## 2026-11-28 — injected selection boundaries

- `injected/dom.js` owns shared selector construction, element metadata, and
  hierarchy stack operations. Background injection loads it before selection,
  legacy picker, and queue recrop code uses it.
- `injected/selection/view.js` owns Pick shadow-root markup and scoped CSS.
  `injected/selection.js` consumes the view factory while retaining lifecycle
  and interaction ownership. Preserve file injection order in the worker.

## 2026-11-28 — plugin contract module

- `plugin/v2/contracts.js` owns HTTP JSON responses and parsing, extension
  origin validation, request size errors, image type checks, filename
  normalization, session-not-found checks, tab id validation, and serialized
  annotation prompts. `plugin/package.json` allowlists the module for runtime
  packaging. Direct tests cover these compatibility and security contracts.
- `plugin/v2/http-handler.js` owns loopback endpoint routing and HTTP error
  conversion. It receives session, claim, activity, permission, annotation,
  and persistence operations through explicit capabilities. Plugin `index.js`
  composes the handler while retaining server and event lifecycle ownership.


## 2026-11-28 — queue presenter and view

- `panel/queue-presenter.js` owns queue edit state, the 700 ms debounce, blur
  save, Escape cancel, Cmd/Ctrl+Enter save, ordered persistence, and failures.
- `panel/queue-view.js` renders To do cards and receives actions through an
  explicit interface. Keep state updates in presenters as the panel is split.
- The plugin activity baseline is an HTTP route contract in
  `plugin/v2/http-handler.js`; the index retains instance identity and run IDs.
  Direct route tests protect the zero-execution baseline.

## 2026-11-28 — panel state and history view

- `panel/state.js` creates fresh mutable state containers for each panel
  instance; avoid shared arrays or maps across panel instances.
- `panel/history-view.js` owns In progress and Done rendering, but sends all
  mutations through injected actions and presenters. Keep rendering contracts
  tested by loading the module directly, not by slicing functions from
  `sidepanel.js`.

## 2026-11-28 — plugin session service

- `plugin/v2/session-service.js` owns cached root sessions, validation, target
  creation, and serialized writes. Inject storage, session APIs, claims,
  activity state, and active-session callbacks. Include every imported runtime
  module in the plugin package allowlist.

## 2026-11-28 — plugin activity service

- `plugin/v2/activity-service.js` owns OpenCode execution event normalization,
  per-session activity and execution IDs, retention bounds, and claim-scoped
  SSE notifications. Keep runtime stream and claim references injected.

## 2026-11-28 — plugin annotation service

- `plugin/v2/annotation-service.js` owns target validation, prompt formatting,
  queued session handoff, and activity/status effects. Keep image file writes in
  the runtime adapter and pass ready-to-send files into the service.

## 2026-11-28 — architecture guard

- `scripts/verify-architecture.mjs` checks local module resolution, runtime
  boundaries, cycles, plugin package imports, and panel classic-script order.
  Keep fixture tests separate from the project scan so the rules can prove both
  rejection and current compliance.

## 2026-11-28 — injected attachment controller

- `injected/selection/attachments.js` exports its factory through the isolated
  world global. Load it before `injected/selection.js`. It owns numbered image
  tokens and pasted-image previews; keep editor state and callbacks injected.

## 2026-11-28 — injected mention tokens

- `injected/selection/mention-tokens.js` owns mention identity, prompt-token
  discovery, and selector serialization. It shares attachment state through an
  injected map and loads before the selection runtime.

## 2026-11-28 — injected composer workflow

- `injected/selection/composer-service.js` waits for a valid Pick result,
  serializes mention tokens, packages numbered image attachments, and submits
  the existing `panel_submit_annotation` message. Keep DOM state and feedback
  in `selection.js`; cover the workflow with direct contracts.

## 2026-11-28 — worker tab lifecycle and fallback UI

- `background/tab-lifecycle.js` owns tab removal/update/activation subscriptions
  and restoration of claims and queues. Keep origin checks and monitor startup
  in this adapter boundary; runtime message, command, and action listeners stay
  at the worker composition root.
- `injected/legacy-picker.js` and `injected/legacy-overlay.js` own isolated-world
  fallback UI. The worker injects these files and calls their global API with
  serializable arguments. Keep DOM construction out of `background.js`.
- `scripts/verify-tab-lifecycle.mjs` covers tab removal, cross-origin disconnect,
  fallback overlay recovery, and storage restoration. The legacy UI contract
  exercises empty-session refresh and queued remove/send actions.
- Optional Chrome globals must not be read eagerly by modules that tests load
  in isolation. Compose production adapters through explicit factory arguments.
- `background/legacy-annotation-service.js` owns fallback annotation capture
  and queue handoff. Preserve best-effort claim refresh, sequential picker
  behavior, screenshot crop fallback, and durable add-before-overlay ordering.
- `injected/selection/pointer-controller.js` owns pointer capture, region drag
  and move, target click, mention hover/click, wheel blocking, and listener
  teardown. Inject it before `selection.js`; keep mutable selection data and
  consequences owned by `selection.js` through explicit callbacks.

## 2026-11-28 — persistence boundaries and worker bootstrap

- Keep claims, queue metadata, send history, in-flight attempts, and replay bytes
  in separate repositories. `background/persistence.js` only composes queue,
  history, and in-flight snapshots under the existing storage keys.
- Load classic worker dependencies before the first service construction.
  `scripts/lib/load-background.mjs` must execute production `importScripts`
  order; manual test preloads mask real Chrome startup errors.
- Keep `manifest.json` background type omitted while `background.js` uses
  `importScripts()`. Test worker mode and dependency order directly.

## 2026-11-28 — panel selection actions

- `panel/selection-actions.js` owns Pick start, cancel, and reselect actions.
  Inject panel state, runtime calls, permission access, and UI feedback.
- Keep action responses and state transitions covered by
  `scripts/verify-panel-selection-actions.mjs`; load the factory before
  `sidepanel.js` in the classic panel script list.

## 2026-12-02 — architecture review and worker error investigation

- Replay bytes must be durable before delivery. If IndexedDB archival fails,
  skip that task's delivery, remove partial attempt rows, and keep the queued
  source bytes available for retry.
- Validate the expected active tab after the per-window screenshot throttle.
  Legacy picker capture passes both window and tab IDs to prevent a later
  focused tab from supplying the screenshot.
- The panel activity monitor requires `windowApi`; composition tests now run in
  `scripts/check.sh`. Keep its script order in architecture verification.
- Session picker no longer contains disabled project-chip code. Its missing
  server instructions must match the plugin directory and config documented in
  `docs/install-guide.md`.
- Keep the locked selection card in `panel/selection-view.js`. Pass state and
  copy, discard, and preview effects from `sidepanel.js` through explicit args.
- Keep completed-task rendering and edit/resend controls in `panel/done-view.js`;
  `panel/history-view.js` owns in-progress execution and queued-task cards.
- Keep permission scope and polling state in `panel/permission-presenter.js`;
  reject stale responses after tab or session changes.
- Chrome showed installed Anno Pro Max 1.17.35 with two error entries, but the
  details pane was blank and worker console empty. Both checked-out manifests
  omit `background.type`; no current source reproduces the module-worker error.
  Keep unpacked path and extension reload unverified until Chrome confirms them.
- Follow-up source check: primary checkout remains v1.17.35, and its
  `importScripts()` call is at line 1669, near the reported line 1667. The
  refactor worktree is v1.17.40. Both manifests omit `background.type`, so a
  stale worker error or a different loaded copy remains possible. The Chrome
  extension path and reload were not directly verified.
- An isolated OpenCode v2.3.2 `serve` started with temporary config and data,
  but `opencode plugin list --standalone` exited before readiness. Stop the
  temporary server; do not claim live plugin initialization or delivery.
- Queue send/clear/remove/retry/copy workflows now belong to
  `panel/queue-actions.js`; connected title, activity glyph, and stable action
  slots belong to `panel/linked-header-view.js`. Both receive runtime effects
  through factories and have focused behavior tests.
- Pick scroll suppression and exact style restoration now belong to
  `injected/selection/page-scroll-lock.js`; load it before `selection.js` in
  every isolated injection. Extension version advanced to 1.17.41.

## 2026-12-04 — architecture refactor integration

- The user authorized pushing `feature/anno-architecture-final` and merging it
  into `main` after full checks and code review. Do not publish the npm package.
- The user reloaded primary extension v1.17.36 and reported no remaining error;
  do not treat that as live verification of refactor version v1.17.41.

## 2026-12-07 — plugin session discovery from session.list

- The picker only showed sessions the plugin had seen an event for
  (`session.created`, `prompt` hook) or had cached; `revalidateSessions` only
  re-fetched ids already in the cache, so root sessions that predated the
  plugin instance (e.g. `main` in leather-nesting) never appeared.
- The installed OpenCode build exposes `ctx.session.list` on the V2 plugin
  context (verified in the binary: mapped alongside create/get/remove, backed
  by `GET /api/session`, returning `{ data: [...] }`), despite docs and issue
  #56230 saying plugins have no list.
- `session-service.js` gained an optional `discoverSessions` factory
  dependency: initialize and `GET /sessions` revalidation seed the cache from
  it, filtering parent sessions, tolerating an array or `{ data }` envelope,
  and logging instead of throwing on failure. `remember` now honors a bare
  `directory` field. Without the capability behavior is unchanged.
- The plugin symlink had been wiped on Dec 4 by the Ashley plugin
  provisioning; recreated
  `~/.config/opencode/plugins/opencode-annotate-repo -> <repo>/plugin` and
  added `"./plugins/opencode-annotate-repo"` to `opencode.jsonc` plugins.
- TDD in a worktree on `feature/session-discovery` (based on main; develop was
  3 commits behind), merged fast-forward into local main as 3beacf0 after the
  full check.sh suite passed. Not pushed. OpenCode restart loads the new
  plugin code; extension stays 1.17.41 (plugin-side change only).

## 2026-12-07 — picker project grouping

- The chat picker renders collapsible sections keyed by each session's exact
  project directory. Running chats come first within a section, sections sort
  by newest activity, and sessions without a directory land in a catch-all
  "Unknown project" section last. Search keeps the flat results list.
- Pure `groupSessionsByDirectory` lives in `panel/formatters.js` and is
  injected into the picker presenter. Collapse state persists through
  `getPickerSectionState`/`setPickerSectionState` in `panel/runtime.js` under
  the `pickerSectionsOpen` storage key; the view consumes
  `groupedPickerSections()` and `togglePickerSection` only.
- Review caught a double storage-wrap bug: the toggle originally persisted
  `{ pickerSectionsOpen: ... }` into a runtime method that already wraps the
  value, so collapse state never survived a reload. The fix stores the bare
  map, and `verify-panel-composition.mjs` now round-trips the reload.
- Review also caught a `sidepanel.js` wiring ReferenceError from shorthand
  referencing a nonexistent global. A new VM evaluation contract in
  `verify-panel-composition.mjs` asserts the wiring evaluates to the same
  reference as `groupSessionsByDirectory`.
- Documented exception: `sidepanel-picker.js` is roughly 330 lines, above the
  300-line review threshold. Grouping, toggle, and rendering stay cohesive on
  purpose; splitting them would weaken ownership of one behavior.
- Per-section entrance stagger restarts at `--i` 0 within each section and
  caps at 12 so long sections do not wait out the delay ramp.

## 2026-12-07 — stagger correction

- Correction to the picker grouping entry above: the per-section `--i` index
  restart and 12 cap are set as an attribute, but no CSS consumes `var(--i)`
  for picker rows, so there is no entrance stagger animation today. The
  attribute is inert bookkeeping, not behavior.

## 2026-12-07 — unique picker avatars

- Picker avatars stay deterministic (hash of the session id over the 30-animal
  pool) but collisions inside the rendered list are displaced to the next free
  animal, so no two visible chats share an avatar while the list is at most 30
  sessions. Beyond the pool size duplicates are unavoidable.
- `sessionAvatars(ids)` in `panel/formatters.js` returns one emoji per input
  id, assigned greedily in list order: earlier rows keep their avatars when the
  list grows, and repeated calls with the same order are identical.
- The picker builds the avatar map over ALL sessions in the grouped sections
  (not just open ones) so expanding a collapsed section does not reshuffle
  other sections' avatars; the search path assigns over matched rows only.
- `sessionIcon` and `ANIMALS` moved from `sidepanel.js` into
  `panel/formatters.js`; the picker receives `sessionAvatars` by injection,
  and the composition contract asserts reference equality with the formatters
  global (same guard as `groupSessionsByProject`).
- Extension version 1.17.43 (panel-side change).
