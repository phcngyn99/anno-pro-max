import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const panel = fs.readFileSync(new URL("../sidepanel.js", import.meta.url), "utf8");
const headerView = fs.readFileSync(new URL("../panel/linked-header-view.js", import.meta.url), "utf8");
for (const name of [
  "clearHistory",
  "clearHistoryAttempt",
  "reloadPage",
  "showQueuePreview"
]) {
  assert.match(panel, new RegExp(`function\\s+${name}\\s*\\(`), `panel defines ${name} before wiring consumers`);
}
for (const name of ["panelHeaderNode", "linkedChatNode", "activityNode", "activityStale", "syncActivityTitle", "updateActivityClock"])
  assert.match(headerView, new RegExp(`function\\s+${name}\\s*\\(`), `header view defines ${name}`);
assert.match(panel, /createLinkedHeaderView\(\{[\s\S]*?brainPlaybackRate,[\s\S]*?documentApi:[\s\S]*?reloadPage:[\s\S]*?disconnectTab:/,
  "header view receives explicit rendering and action dependencies");
assert.ok(/createPanelActivityMonitor\(\{[\s\S]*?windowApi:\s*window/.test(panel),
  "activity monitor receives the window event target");
assert.ok(/createPanelSelectionView\(\{\s*h,\s*formatRect\s*\}\)/.test(panel),
  "selection view receives rendering and formatting dependencies");
assert.ok(/createPanelPermissionPresenter\(\{[\s\S]*?isHidden:[\s\S]*?sendToBackground:[\s\S]*?render:[\s\S]*?toast:/.test(panel),
  "permission workflow receives runtime and UI effects explicitly");
assert.ok(/refreshPermissions:\s*permissionPresenter\.refreshPermissions/.test(panel),
  "activity monitor uses the permission presenter");
assert.ok(/selectionView\.selectionNode\(\{[\s\S]*?onCopyPath:[\s\S]*?onDiscard:[\s\S]*?onPreview:/.test(panel),
  "selection view receives actions through explicit callbacks");
assert.doesNotMatch(panel, /queueEditSave/);
assert.doesNotMatch(panel, /await\s+saveQueueEdit\s*\(/);

const scope = {};
vm.createContext(scope);
const formattersSource = fs.readFileSync(new URL("../panel/formatters.js", import.meta.url), "utf8");
vm.runInContext(formattersSource, scope);

function fakeNode() {
  return {
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, appendChild() {},
    prepend() {}, remove() {}, replaceChildren() {}, replaceWith() {}, focus() {},
    classList: { add() {}, remove() {}, contains: () => false },
    querySelector: () => null, querySelectorAll: () => [],
    style: {}, dataset: {}, children: [], childNodes: [],
    getClientRects: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    animate: () => ({ finished: Promise.resolve() })
  };
}
const body = fakeNode();
const runtimeStub = {
  sendToBackground: async () => ({}), sendForCurrentTab: async () => ({}),
  onMessage() {}, onTabActivated() {}, getVersion: async () => "",
  getSectionPreferences: async () => null, setSectionPreferences: async () => {},
  currentTab: async () => null, requestAllSiteAccess: async () => true, reloadTab: async () => {}
};
let pickerArgs = null;
Object.assign(scope, {
  document: {
    body, hidden: false, activeElement: null, scrollingElement: null,
    createElement: () => fakeNode(), createElementNS: () => fakeNode(),
    addEventListener() {}, querySelector: () => null, querySelectorAll: () => []
  },
  window: { addEventListener() {}, matchMedia: () => ({ matches: false }), getSelection: () => null },
  navigator: {}, location: { href: "" }, chrome: {}, Node: class Node {}, EventSource: class EventSource {},
  fetch: async () => ({ ok: false }),
  setTimeout: () => 0, clearTimeout() {}, requestAnimationFrame: () => 0,
  createPanelState: () => ({ loading: true, queue: [], history: [], done: [], toast: null }),
  createPanelRuntime: () => runtimeStub,
  createLinkedHeaderView: () => ({
    syncActivityTitle() {}, updateActivityClock() {}, panelHeaderNode: () => fakeNode(), linkedChatNode: () => fakeNode()
  }),
  createPanelPermissionPresenter: () => ({ scopeChanged: () => false, refreshPermissions() {}, snapshot: () => ({}) }),
  createPanelSelectionActions: () => ({ startAnnotationOnTab() {}, startAnnotation() {}, cancelSelection() {}, reselectElement() {} }),
  createDonePresenter: () => ({ cancelEdit() {} }),
  createPromptView: () => ({ promptDisplayNodes: () => [] }),
  createQueuePresenter: () => ({}),
  createQueueActions: () => ({ sendQueue() {} }),
  createSessionPicker: (args) => {
    pickerArgs = args;
    return { fetchSessions() {}, sessionsNode: () => fakeNode() };
  },
  createQueueView: () => ({ queueNode: () => null }),
  createPanelSelectionView: () => ({ selectionNode: () => null }),
  createHistoryView: () => ({ historyNode: () => null, doneNode: () => fakeNode() }),
  createPanelActivityMonitor: () => ({ start() {}, syncActivityStream() {} })
});

const sidepanelSource = fs.readFileSync(new URL("../sidepanel.js", import.meta.url), "utf8");
try {
  vm.runInContext(sidepanelSource, scope);
} catch (error) {
  assert.fail(`sidepanel.js must evaluate against panel/formatters.js globals: ${error}`);
}
await new Promise((resolve) => setTimeout(resolve, 0));
assert.ok(pickerArgs, "sidepanel.js constructs the session picker");
assert.equal(typeof pickerArgs.groupSessionsByProject, "function",
  "createSessionPicker receives a callable groupSessionsByProject");
assert.equal(pickerArgs.groupSessionsByProject, scope.groupSessionsByDirectory,
  "groupSessionsByProject is wired to the panel formatters global");
assert.equal(typeof pickerArgs.sessionAvatars, "function",
  "createSessionPicker receives a callable sessionAvatars");
assert.equal(pickerArgs.sessionAvatars, scope.sessionAvatars,
  "sessionAvatars is wired to the panel formatters global");

process.stdout.write("Panel composition contracts passed\n");
