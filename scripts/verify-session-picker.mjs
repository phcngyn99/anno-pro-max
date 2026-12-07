import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const scope = {};
vm.createContext(scope);
const pickerSource = fs.readFileSync(new URL("../sidepanel-picker.js", import.meta.url), "utf8");
vm.runInContext(pickerSource, scope);
vm.runInContext(fs.readFileSync(new URL("../panel/formatters.js", import.meta.url), "utf8"), scope);
assert.equal(typeof scope.createSessionPicker, "function");
assert.equal(typeof scope.groupSessionsByDirectory, "function");
assert.doesNotMatch(pickerSource, /plugins\/opencode-annotate-repo\/v2\/index\.js/);
assert.match(pickerSource, /plugins\/opencode-annotate-repo/);

const state = {
  fetchingSessions: false,
  fetchingSessionsStarted: false,
  sessions: null,
  sessionsContext: null,
  animateListTimer: null
};
const events = [];
let response = { ok: true, sessions: [{ id: "a" }], context: { port: 39240 } };
let timerId = 0;
const picker = scope.createSessionPicker({
  state,
  sendPanelMessage: async () => response,
  render: () => events.push("render"),
  toast: (...args) => events.push(["toast", ...args]),
  documentApi: {},
  getComputedStyleApi: () => ({ columnGap: "0" }),
  setTimeoutApi: (callback) => { timerId++; callback(); return timerId; },
  clearTimeoutApi: () => {}
});

await picker.fetchSessions();
assert.deepEqual(JSON.parse(JSON.stringify(state.sessions)), [{ id: "a" }]);
assert.deepEqual(JSON.parse(JSON.stringify(state.sessionsContext)), { port: 39240 });
assert.equal(state.fetchingSessions, false);
assert.ok(events.includes("render"));

response = { ok: false, error: "offline" };
await picker.fetchSessions();
assert.ok(events.some(([kind, ...args]) => kind === "toast" && args[1] === "offline"));

response = { ok: true, sessions: [{ id: "b" }], context: null };
state.claim = null;
await picker.fetchSessions({ quiet: true });
assert.deepEqual(JSON.parse(JSON.stringify(state.sessions)), [{ id: "b" }]);
assert.ok(events.includes("render"));

let release;
let calls = 0;
const pendingResponse = new Promise((resolve) => { release = resolve; });
const serializedPicker = scope.createSessionPicker({
  state: { ...state, fetchingSessions: false, fetchingSessionsStarted: false },
  sendPanelMessage: async () => { calls++; return pendingResponse; },
  render: () => {}, toast: () => {}, setTimeoutApi: () => 1, clearTimeoutApi: () => {}
});
const first = serializedPicker.fetchSessions();
await serializedPicker.fetchSessions();
assert.equal(calls, 1);
release({ ok: true, sessions: [], context: null });
await first;

const pickerState = {
  fetchingSessions: false,
  fetchingSessionsStarted: false,
  sessions: [
    { id: "a", directory: "/p/one", updatedAt: 5 },
    { id: "b", directory: "/p/two", updatedAt: 9, running: true }
  ],
  sessionsContext: null,
  searchQuery: "",
  claim: null
};
const storageCalls = [];
const picker2 = scope.createSessionPicker({
  state: pickerState,
  sendPanelMessage: async () => ({ ok: true, sessions: pickerState.sessions, context: null }),
  render: () => events.push("render"),
  toast: () => {},
  documentApi: {},
  panelRuntime: {
    getPickerSectionState: async () => { storageCalls.push("get"); return { "/p/one": true }; },
    setPickerSectionState: async (value) => { storageCalls.push(["set", value]); }
  },
  groupSessionsByProject: (sessions, isCollapsed) => [
    { directory: "/p/one", label: "one", collapsed: isCollapsed("/p/one"), sessions: [pickerState.sessions[0]] },
    { directory: "/p/two", label: "two", collapsed: isCollapsed("/p/two"), sessions: [pickerState.sessions[1]] }
  ],
  setTimeoutApi: () => 1,
  clearTimeoutApi: () => {}
});
await picker2.fetchSessions();
assert.deepEqual(picker2.groupedPickerSections().map((s) => s.label), ["one", "two"]);
assert.equal(picker2.groupedPickerSections()[0].collapsed, true);
picker2.togglePickerSection("/p/one");
assert.equal(picker2.groupedPickerSections()[0].collapsed, false);
assert.deepEqual(storageCalls[0], "get");
assert.equal(storageCalls[1][0], "set");
assert.deepEqual(JSON.parse(JSON.stringify(storageCalls[1][1])), { "/p/one": false });

let storageMap = null;
const roundTripRuntime = {
  getPickerSectionState: async () => storageMap?.pickerSectionsOpen ?? null,
  setPickerSectionState: async (value) => { storageMap = { pickerSectionsOpen: value }; }
};
function roundTripState() {
  return {
    fetchingSessions: false,
    fetchingSessionsStarted: false,
    sessions: [{ id: "a", directory: "/p/one", updatedAt: 5 }],
    sessionsContext: null,
    searchQuery: "",
    claim: null
  };
}
const roundTripGroups = (sessions, isCollapsed) => [
  { directory: "/p/one", label: "one", collapsed: isCollapsed("/p/one"), sessions }
];
const pickerA = scope.createSessionPicker({
  state: roundTripState(),
  sendPanelMessage: async () => ({ ok: true, sessions: [], context: null }),
  render: () => {}, toast: () => {}, documentApi: {},
  panelRuntime: roundTripRuntime,
  groupSessionsByProject: roundTripGroups,
  setTimeoutApi: () => 1, clearTimeoutApi: () => {}
});
await pickerA.fetchSessions();
assert.equal(pickerA.groupedPickerSections()[0].collapsed, false);
pickerA.togglePickerSection("/p/one");
const pickerB = scope.createSessionPicker({
  state: roundTripState(),
  sendPanelMessage: async () => ({ ok: true, sessions: [], context: null }),
  render: () => {}, toast: () => {}, documentApi: {},
  panelRuntime: roundTripRuntime,
  groupSessionsByProject: roundTripGroups,
  setTimeoutApi: () => 1, clearTimeoutApi: () => {}
});
await pickerB.fetchSessions();
assert.equal(pickerB.groupedPickerSections()[0].collapsed, true,
  "collapse state survives a fresh picker instance through storage");

function makeViewHarness() {
  class FakeNode {
    constructor(tag) {
      this.tag = tag;
      this.className = "";
      this.text = "";
      this.attributes = {};
      this.listeners = {};
      this.children = [];
      this.disabled = false;
    }
    setAttribute(key, value) { this.attributes[key] = value; }
    removeAttribute(key) { delete this.attributes[key]; }
    addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
    appendChild(child) { this.children.push(child); }
    click() {
      for (const handler of this.listeners.click || []) handler();
    }
  }
  const h = (tag, props = {}, children = []) => {
    const node = new FakeNode(tag);
    if (props.text !== undefined) node.text = props.text;
    if (props.className) node.className = props.className;
    if (props.disabled) node.disabled = true;
    if (props.attrs) {
      for (const [key, value] of Object.entries(props.attrs)) {
        if (value === false || value === null || value === undefined) continue;
        node.setAttribute(key, value === true ? "" : String(value));
      }
    }
    if (props.on) {
      for (const [type, handler] of Object.entries(props.on)) node.addEventListener(type, handler);
    }
    for (const child of children || []) if (child) node.appendChild(child);
    return node;
  };
  const findAll = (node, predicate, found = []) => {
    if (predicate(node)) found.push(node);
    for (const child of node.children || []) findAll(child, predicate, found);
    return found;
  };
  return { h, findAll };
}

function rowNames(root, findAll) {
  return findAll(root, (n) => n.className === "session-row").map((row) => {
    const item = row.children.find((c) => c.className === "session-item");
    const inner = item.children.find((c) => c.className === "row");
    return inner.children.find((c) => typeof c.className === "string"
      && c.className.split(" ").includes("session-name")).text;
  });
}

function rowIcons(root, findAll) {
  return findAll(root, (n) => n.className === "session-row").map((row) => {
    const item = row.children.find((c) => c.className === "session-item");
    const inner = item.children.find((c) => c.className === "row");
    return inner.children.find((c) => c.className === "session-icon").text;
  });
}

const viewState = {
  fetchingSessions: false,
  fetchingSessionsStarted: true,
  sessions: [
    { id: "a", directory: "/p/one", updatedAt: 5 },
    { id: "b", directory: "/p/two", updatedAt: 9, running: true },
    { id: "c", directory: null, updatedAt: 1 }
  ],
  sessionsContext: null,
  searchQuery: "",
  claim: null,
  pickerSectionsOpen: { "/p/one": true }
};
const { h, findAll } = makeViewHarness();
const viewPicker = scope.createSessionPicker({
  state: viewState,
  h,
  icon: (name) => ({ icon: name }),
  panelHeaderNode: () => h("div", { className: "panel-header" }),
  sessionAvatars: scope.sessionAvatars,
  formatRelative: () => "rel",
  sendPanelMessage: async () => ({ ok: true, sessions: viewState.sessions, context: null }),
  render: () => {},
  toast: () => {},
  documentApi: { querySelector: () => null },
  panelRuntime: {
    getPickerSectionState: async () => viewState.pickerSectionsOpen,
    setPickerSectionState: async () => {}
  },
  groupSessionsByProject: scope.groupSessionsByDirectory,
  setTimeoutApi: () => 1,
  clearTimeoutApi: () => {}
});

const root = viewPicker.sessionsNode();
const heads = findAll(root, (n) => n.tag === "button" && n.className === "picker-section-head");
assert.equal(heads.length, 3, "one section head per group when not searching");
const isSectionLabel = (node) => typeof node.className === "string"
  && node.className.split(" ").includes("picker-section-label");
const headFor = (label) => heads.find((head) => head.children
  .some((c) => isSectionLabel(c) && c.text === label));
const oneHead = headFor("one");
const twoHead = headFor("two");
const catchAllHead = heads[2];
assert.ok(oneHead && twoHead, "both named section heads render");
assert.equal(catchAllHead.children.find(isSectionLabel).text, "Unknown project",
  "catch-all head falls back to the shared empty-directory label");
assert.ok(!("title" in catchAllHead.attributes),
  "catch-all head carries no title attribute");
assert.equal(catchAllHead.attributes["aria-expanded"], "true",
  "catch-all section starts open");
assert.equal(catchAllHead.children.find((c) => c.className === "picker-section-chev").text, "▾");
assert.equal(catchAllHead.children.find((c) => c.className === "picker-section-count").text, "1");
assert.equal(oneHead.attributes["aria-expanded"], "false",
  "collapsed section reports aria-expanded=false");
assert.equal(twoHead.attributes["aria-expanded"], "true",
  "open section reports aria-expanded=true");
for (const [head, directory] of [[oneHead, "/p/one"], [twoHead, "/p/two"]]) {
  const label = head.children.find(isSectionLabel);
  assert.equal(label.text, directory.split("/").pop(), "label span shows the section label");
  assert.equal(label.attributes.title, directory, "label title carries the full directory");
  const count = head.children.find((c) => c.className === "picker-section-count");
  assert.equal(count.text, "1", "count span shows the member count");
  const chevron = head.children.find((c) => c.className === "picker-section-chev");
  assert.ok(chevron, "each head has a chevron element");
  assert.equal(chevron.attributes["aria-hidden"], "true");
}
assert.equal(oneHead.children.find((c) => c.className === "picker-section-chev").text, "▸");
assert.equal(twoHead.children.find((c) => c.className === "picker-section-chev").text, "▾");

assert.deepEqual(rowNames(root, findAll), ["b", "c"],
  "collapsed section contributes zero rows; open and catch-all sections render their rows");
const renderedIcons = rowIcons(root, findAll);
assert.equal(renderedIcons.length, 2);
assert.equal(new Set(renderedIcons).size, renderedIcons.length,
  "rendered avatars are unique across the grouped list");
assert.notEqual(renderedIcons[0], undefined);
const listNode = findAll(root, (n) => n.className === "list")[0];
assert.deepEqual(listNode.children.map((c) => c.className),
  ["picker-section-head", "session-row", "picker-section-head", "picker-section-head", "session-row"],
  "rows follow their own head, collapsed heads have none, catch-all last");

oneHead.click();
assert.equal(viewState.pickerSectionsOpen["/p/one"], false,
  "clicking a section head flips the collapsed flag through togglePickerSection");
const reopened = viewPicker.sessionsNode();
const reopenedOne = findAll(reopened, (n) => n.className === "picker-section-head")
  .find((head) => head.children.some((c) => isSectionLabel(c) && c.text === "one"));
assert.equal(reopenedOne.attributes["aria-expanded"], "true",
  "re-render reflects the flipped section");
assert.deepEqual(rowNames(reopened, findAll), ["b", "a", "c"],
  "all sections render rows once open, running and newest first");
const reopenedIcons = rowIcons(reopened, findAll);
assert.equal(new Set(reopenedIcons).size, reopenedIcons.length,
  "avatars stay unique when all sections are open");
const reopenedTwo = findAll(reopened, (n) => n.className === "picker-section-head")
  .find((head) => head.children.some((c) => isSectionLabel(c) && c.text === "two"));
reopenedTwo.click();
const recollapsed = viewPicker.sessionsNode();
assert.deepEqual(rowNames(recollapsed, findAll), ["a", "c"],
  "collapsing an open section removes its rows on re-render");

viewState.searchQuery = "one";
const searchRoot = viewPicker.sessionsNode();
assert.equal(findAll(searchRoot, (n) => n.className === "picker-section-head").length, 0,
  "no section heads while searching");
assert.deepEqual(rowNames(searchRoot, findAll), ["a"],
  "searching renders a flat results list");
viewState.searchQuery = "";

process.stdout.write("Session picker contracts passed\n");
