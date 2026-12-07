# Picker project grouping — 2026-12-07

## Understanding

- The picker's flat session list becomes collapsible project sections keyed by
  each session's exact directory.
- Motivated by plugin session discovery: chats from every project now appear,
  and one flat list is hard to scan.
- Panel width is 340 px with a one-line header; row DOM is unchanged.

## Behavior

- `GET /sessions` keeps its flat shape. The picker presenter transforms it with
  a pure `groupSessionsByDirectory(sessions, collapsedMap)`.
- Each section: `{ directory, label, sessions }` where `label` is the last
  path segment of the directory and rows sort running-first, then recency.
- Sections order by the newest `updatedAt` among their members.
- Sessions without a directory land in a neutral catch-all section, ordered
  last, keyed under the literal `"_"` and excluded from persistence.
- Section headers show label, member count, and a chevron. Empty sections
  never render.
- Collapse state is `{ [directory]: true }` owned by the presenter, loaded
  from `chrome.storage.local` key `picker_section_state` at init and saved on
  every toggle. New directories default open. Toggles re-render locally and
  never re-fetch.
- Refresh replaces the grouped model; collapse state survives because it is
  keyed by directory. A session moving directories migrates on next refresh.
- Connect, close, and the running chip are unchanged; grouping alters
  ordering only.

## Assumptions

- Grouping is presentation only: no plugin, storage schema, or permission
  changes.
- Scale is bounded by the plugin's 200-session cache; grouping cost is
  negligible.

## Decision log

1. Collapsible project sections over grouped order only or filter chips —
   clearest at 340 px (user choice).
2. Exact directory over normalized project root — no heuristic mis-grouping.
3. Running-first inside sections over a separate Working section — one mental
   model, preserves today's running-first rule.
4. Persist collapse state per directory in chrome.storage — matches the
   Queue/Sent chevron pattern.
5. Presenter-level grouping over plugin-side or CSS-only — keeps the plugin
   HTTP contract stable and view read-only over supplied state.
6. Neutral catch-all section over hiding sessions without a directory — no
   silent data loss.

## Testing strategy

- Pure grouping: direct contracts for ordering, running-first within section,
  label extraction, catch-all handling, and refresh preserving collapse state.
- Presenter: toggle and persistence round-trip through the injected runtime.
- View: headers, counts, and chevrons render from supplied state only.
- Gate: `bash scripts/check.sh`.

## Corrections (post-implementation)

Implementation refined three details recorded above; the delivered behavior
in `panel/runtime.js`, `sidepanel-picker.js`, and `docs/plans/` is
authoritative:

- Collapse-state storage key is `pickerSectionsOpen` (not
  `picker_section_state`).
- The catch-all section participates in persistence under the literal `"_"`
  key; it is not excluded.
- Stored entries are explicit booleans (`{ [directory]: true|false }`), not
  only `true` for collapsed.
