import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const scope = {};
vm.createContext(scope);
const pickerSource = fs.readFileSync(new URL("../sidepanel-picker.js", import.meta.url), "utf8");
vm.runInContext(pickerSource, scope);
assert.equal(typeof scope.createSessionPicker, "function");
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

process.stdout.write("Session picker contracts passed\n");
