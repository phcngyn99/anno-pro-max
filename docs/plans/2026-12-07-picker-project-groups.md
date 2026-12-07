# Picker Project Groups Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Group the picker's chat list into collapsible sections keyed by each session's exact project directory.

**Architecture:** Pure grouping/formatting in `panel/formatters.js`, consumed by the picker presenter (`sidepanel-picker.js`) through injected dependencies; the view stays read-only over supplied state. Collapse state persists via two new `panel/runtime.js` storage methods (key `pickerSectionsOpen`). The plugin HTTP contract is untouched.

**Tech Stack:** Vanilla JS (no bundler), `node:assert/strict` VM contract tests under `scripts/`, `bash scripts/check.sh` as the gate.

**Spec:** `docs/superpowers/specs/2026-12-07-picker-project-groups.md`

---

### Task 1: Pure grouping in panel/formatters.js

**Files:**
- Modify: `panel/formatters.js`
- Test: `scripts/verify-panel-formatters.mjs`

**Step 1: Write the failing tests** (append to `verify-panel-formatters.mjs`, following its existing style)

```js
// --- project grouping contracts ---
const groupSessions = formatters.groupSessionsByDirectory;
const sessions = [
  { id: "a", directory: "/work/leather-nesting", updatedAt: 10, running: false },
  { id: "b", directory: "/work/opcant", updatedAt: 50, running: true },
  { id: "c", directory: "/work/leather-nesting", updatedAt: 40, running: true },
  { id: "d", updatedAt: 99 },
  { id: "e", directory: "/work/opcant", updatedAt: 20, running: false }
];
const sections = groupSessions(sessions);
assert.deepEqual(sections.map((s) => s.label), ["opcant", "leather-nesting", ""]);
assert.equal(sections[0].directory, "/work/opcant");
assert.deepEqual(sections[0].sessions.map((s) => s.id), ["b", "e"]);
assert.deepEqual(sections[1].sessions.map((s) => s.id), ["c", "a"]);
assert.equal(sections[2].directory, null);
assert.deepEqual(sections[2].sessions.map((s) => s.id), ["d"]);
assert.equal(groupSessions([]).length, 0);
assert.equal(groupSessions(null).length, 0);
const collapsed = groupSessions(sessions, (key) => key === "/work/opcant");
assert.equal(collapsed[0].collapsed, true);
assert.equal(collapsed[1].collapsed, false);
const catchAll = groupSessions(sessions, (key) => key === "_");
assert.equal(catchAll[2].collapsed, true);
assert.equal(formatters.projectNameFor("/work/leather-nesting/"), "leather-nesting");
```

Run: `node scripts/verify-panel-formatters.mjs`
Expected: FAIL — `groupSessionsByDirectory is not a function`

**Step 2: Implement** (append to `panel/formatters.js`)

```js
function groupSessionsByDirectory(sessions, isCollapsed = () => false) {
  const list = Array.isArray(sessions) ? sessions.filter(Boolean) : [];
  const order = [];
  const sections = new Map();
  for (const item of list) {
    const key = item.directory || "_";
    const isCatchAll = !item.directory;
    if (!sections.has(key)) {
      sections.set(key, {
        directory: isCatchAll ? null : item.directory,
        label: isCatchAll ? "" : projectNameFor(item.directory),
        sessions: []
      });
      order.push(key);
    }
    sections.get(key).sessions.push(item);
  }
  const result = order.map((key) => {
    const section = sections.get(key);
    section.sessions.sort((a, b) => Number(b.running === true) - Number(a.running === true)
      || (b.updatedAt || 0) - (a.updatedAt || 0));
    section.updatedAt = section.sessions.reduce((max, s) => Math.max(max, s.updatedAt || 0), 0);
    section.collapsed = Boolean(isCollapsed(key));
    return section;
  });
  result.sort((a, b) => (a.directory === null) - (b.directory === null) || b.updatedAt - a.updatedAt);
  return result;
}
```

Export `groupSessionsByDirectory` as a top-level function declaration (it reuses the existing `projectNameFor` for section labels).

**Step 3:** Run `node scripts/verify-panel-formatters.mjs` — PASS
**Step 4: Commit** `feat(panel): pure session grouping by directory`

---

### Task 2: Runtime persistence for picker collapse state

**Files:**
- Modify: `panel/runtime.js`
- Test: `scripts/verify-panel-runtime.mjs`

**Step 1: Failing tests** — with a `chromeApi` stub whose `storage.local` records get/set:

```js
const stored = {};
const chromeApi = { storage: { local: {
  get: async (key) => ({ [key]: stored[key] }),
  set: async (patch) => Object.assign(stored, patch)
} } };
// factory created with { chromeApi, fetchImpl }
await runtime.setPickerSectionState({ "/work/opcant": true });
assert.deepEqual(await runtime.getPickerSectionState(), { "/work/opcant": true });
assert.ok("pickerSectionsOpen" in stored);
```

Run: expect FAIL — `runtime.getPickerSectionState is not a function`

**Step 2: Implement** in `panel/runtime.js` (mirror `getSectionPreferences`):

```js
async function getPickerSectionState() {
  const stored = await chromeApi.storage?.local?.get?.("pickerSectionsOpen");
  return stored?.pickerSectionsOpen || null;
}
async function setPickerSectionState(value) {
  await chromeApi.storage?.local?.set?.({ pickerSectionsOpen: value });
}
```

Add both to the frozen return object.

**Step 3:** Run test — PASS. **Step 4: Commit** `feat(panel): picker section state persistence`

Deviation note: `getPickerSectionState` unwraps to the bare map or null, while the
older `getSectionPreferences` returns the raw `{ sectionsOpen: ... }` envelope —
do not "align" them later without checking callers.

---

### Task 3: Picker presenter grouping, toggle, hydration

**Files:**
- Modify: `sidepanel-picker.js`, `sidepanel.html` (script order: formatters already loads before picker — verify), `sidepanel.js` (pass new dependency)
- Test: `scripts/verify-session-picker.mjs`

**Step 1: Failing tests** (extend `verify-session-picker.mjs`; supply a stub `groupSessionsByProject` that wraps a simple local copy, and a `panelRuntime` stub recording storage calls)

```js
const pickerState = { fetchingSessions: false, fetchingSessionsStarted: false,
  sessions: [
    { id: "a", directory: "/p/one", updatedAt: 5 },
    { id: "b", directory: "/p/two", updatedAt: 9, running: true }
  ], sessionsContext: null, searchQuery: "", claim: null };
const storageCalls = [];
const picker2 = scope.createSessionPicker({
  state: pickerState,
  sendPanelMessage: async () => ({ ok: true, sessions: pickerState.sessions, context: null }),
  render: () => events.push("render"),
  toast: () => {}, documentApi: {},
  panelRuntime: {
    getPickerSectionState: async () => { storageCalls.push("get"); return { "/p/one": true }; },
    setPickerSectionState: async (value) => { storageCalls.push(["set", value]); }
  },
  groupSessionsByProject: (sessions, isCollapsed) => [
    { directory: "/p/one", label: "one", collapsed: isCollapsed("/p/one"), sessions: [pickerState.sessions[0]] },
    { directory: "/p/two", label: "two", collapsed: isCollapsed("/p/two"), sessions: [pickerState.sessions[1]] }
  ],
  setTimeoutApi: () => 1, clearTimeoutApi: () => {}
});
await picker2.fetchSessions();
assert.deepEqual(picker2.groupedPickerSections().map((s) => s.label), ["one", "two"]);
assert.equal(picker2.groupedPickerSections()[0].collapsed, true);
picker2.togglePickerSection("/p/one");
assert.equal(picker2.groupedPickerSections()[0].collapsed, false);
assert.deepEqual(storageCalls[0], "get");
assert.equal(storageCalls[1][0], "set");
assert.deepEqual(storageCalls[1][1], { pickerSectionsOpen: { "/p/one": false } });
```

Run: expect FAIL — `picker2.groupedPickerSections is not a function`

**Step 2: Implement** in `sidepanel-picker.js`:

- Add `panelRuntime` and `groupSessionsByProject` factory parameters (note: `panelRuntime` is already a declared parameter — reuse it; only add `groupSessionsByProject`).
- In `fetchSessions`, before the message send: `await hydratePickerSections();` where:

```js
let pickerSectionsHydrated = false;
async function hydratePickerSections() {
  if (pickerSectionsHydated) return; // fix typo: pickerSectionsHydrated
  pickerSectionsHydrated = true;
  try {
    const stored = await panelRuntime.getPickerSectionState?.();
    if (stored && typeof stored === "object")
      state.pickerSectionsOpen = { ...stored };
  } catch {}
  if (!state.pickerSectionsOpen) state.pickerSectionsOpen = {};
}

function togglePickerSection(directory) {
  const key = directory || "_";
  const current = { ...(state.pickerSectionsOpen || {}) };
  current[key] = !current[key];
  state.pickerSectionsOpen = current;
  render();
  void Promise.resolve(panelRuntime.setPickerSectionState?.({ pickerSectionsOpen: current }))
    .catch(() => {});
}

function groupedPickerSections() {
  return groupSessionsByProject(state.sessions || [], (key) => Boolean(state.pickerSectionsOpen?.[key]));
}
```

- Add `groupedPickerSections, togglePickerSection` to the frozen return.

**Step 3:** Run test — PASS. **Step 4: Commit** `feat(panel): picker groups and collapse state`

---

### Task 4: View renders collapsible sections

**Files:**
- Modify: `sidepanel-picker.js` (`sessionsNode`), `sidepanel.css`
- Test: `scripts/verify-session-picker.mjs`

**Step 1: Failing test** — render `sessionsNode()` with a minimal `h` stub implementing the documented attribute semantics (false/null/undefined removes, true adds empty attribute) plus `panelHeaderNode` and `icon` stubs; assert for the two-section state:

- Two `.picker-section-head` buttons exist with `aria-expanded` "false"/"true" matching collapse flags
- Labels are "one"/"two"; counts are "1"/"1"
- A collapsed section renders no `.session-row` children; an open one renders its row
- With `state.searchQuery = "x"`, rendering stays the flat results list (no `.picker-section-head`)

Run: expect FAIL.

**Step 2: Implement** in `sessionsNode`: when not searching, iterate `groupedPickerSections()`; per section append a header button (class `picker-section-head`, `type="button"`, `aria-expanded`, click → `togglePickerSection(section.directory)`) containing the label span (`title` = full directory), a count span, and a chevron span; then rows only when not collapsed. Keep the existing flat-rows path for `searching`. Mirror the Queue/Sent section header markup and CSS (see `panel/queue-view.js` and its `.section-*` classes) for tokens, focus rings, and one-line behavior at 340 px.

**Step 3:** Run test — PASS. **Step 4:** `node --check sidepanel-picker.js`. **Step 5: Commit** `feat(panel): render grouped picker sections`

---

### Task 5: Docs, version, decision log, full gate

**Files:**
- Modify: `manifest.json` (bump `version` and `version_name` to `1.17.42`), `README.md` (picker grouping feature line), `docs/install-guide.md` (if it describes the picker list), `MEMORY.md` (append decision entry)

**Steps:** bump both manifest fields; update docs; append a MEMORY.md entry describing the feature and decisions; run `bash scripts/check.sh` (expect exit 0), `git diff --check` (expect clean); commit `docs: picker project groups + 1.17.42`.

---

**Execution notes for the implementer**

- First-party code stays comment-free; follow `h()` boolean-attribute semantics exactly.
- Keep new CSS within Astryx tokens; reuse existing section/chevron styles before adding new ones.
- The search path must remain a flat list; grouping is the default view only.
- Run `bash scripts/check.sh` after Tasks 3 and 4 (script-order and architecture guards cover panel changes).
