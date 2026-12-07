import assert from "node:assert/strict";
import { createSessionService } from "../plugin/v2/session-service.js";

const calls = [];
let stored = [
  { id: "root", title: "Root", updatedAt: 10 },
  { id: "v2-plugin:old", title: "Internal", updatedAt: 20 },
  { title: "Malformed" }
];
let activeSessionId = "missing";
const claims = new Map([[1, { sessionId: "missing" }], [2, { sessionId: "root" }]]);
const activities = new Map([["missing", { state: "working" }]]);
const parent = { id: "root", title: "Root title", location: { directory: "/project" } };
const sessionApi = {
  async get({ sessionID }) {
    calls.push(["get", sessionID]);
    if (sessionID === "missing") throw new Error("Session not found");
    if (sessionID === "root") return parent;
    if (sessionID === "forked") return { id: "forked", title: "Fork", location: { directory: "/project" } };
    if (sessionID === "child") return { id: "child", parentID: "root" };
    throw new Error(`Unexpected session ${sessionID}`);
  },
  async create(input) {
    calls.push(["create", input]);
    return { data: { sessionID: "child" } };
  },
  async fork(input) {
    calls.push(["fork", input]);
    return { id: "forked" };
  }
};
const service = createSessionService({
  storage: {
    async get(key) { assert.equal(key, "sessions"); return stored; },
    async set(key, value) { calls.push(["set", key, value]); stored = value; }
  },
  sessionApi,
  directory: "/default",
  claims,
  activities,
  maxSessions: 2,
  isSessionNotFound: (error) => /session not found/i.test(error.message),
  httpError: (status, message) => Object.assign(new Error(message), { status }),
  log: async () => {},
  getActiveSessionId: () => activeSessionId,
  clearActiveSession: () => { activeSessionId = undefined; }
});

await service.initialize();
assert.deepEqual([...service.sessions.keys()], ["root"]);
assert.equal(await service.refreshSession("missing"), null);
assert.equal(service.sessions.has("missing"), false);
assert.equal(claims.has(1), false);
assert.equal(activeSessionId, undefined);
assert.equal(activities.has("missing"), true);

service.remember({ id: "nested", parentID: "root", title: "Nested" });
assert.equal(service.sessions.has("nested"), false);
const childId = await service.ensureTargetSession("root", "subagent");
assert.equal(childId, "child");
assert.equal(service.sessions.has("child"), false);
const createCall = calls.find(([type]) => type === "create");
assert.equal(createCall[1].parentID, "root");
assert.equal(createCall[1].directory, "/project");

assert.equal(await service.ensureTargetSession("root", "fork"), "forked");
assert.equal(service.sessions.get("forked").title, "Fork");
assert.equal(calls.filter(([type]) => type === "set").length, 1);

service.remember({ id: "newer", title: "Newer", time: { updated: 2_000_000_000_000 } });
service.remember({ id: "oldest", title: "Oldest", time: { updated: 1 } });
await service.persistSessions();
assert.equal(service.sessions.size, 2);
assert.equal(service.sessions.has("newer"), true);
assert.equal(service.sessions.has("oldest"), false);
await service.waitForWrites();
assert.deepEqual(new Set(stored.map((session) => session.id)), new Set(service.sessions.keys()));

const discoveredList = [
  { id: "main", title: "main", directory: "/leather-nesting", time: { updated: 100 } },
  { id: "main-child", parentID: "main", title: "hidden sub", directory: "/leather-nesting" },
  { id: null, title: "malformed" }
];
let discoveryCalls = 0;
let discoveryError = null;
let discoveryPayload = { data: discoveredList };
const discoveryStorage = { get: null, set: null };
let discoveryStored = [];
const discoveryService = createSessionService({
  storage: {
    async get() { return null; },
    async set(key, value) { discoveryCalls += 0; discoveryStored = value; }
  },
  sessionApi: {
    async get({ sessionID }) {
      const item = discoveredList.find((entry) => entry.id === sessionID);
      if (!item) throw new Error("Session not found");
      return item;
    }
  },
  directory: "/default",
  claims: new Map(),
  activities: new Map(),
  isSessionNotFound: (error) => /session not found/i.test(error.message),
  httpError: (status, message) => Object.assign(new Error(message), { status }),
  log: async (message) => { discoveryError = message; },
  getActiveSessionId: () => undefined,
  clearActiveSession: () => {},
  discoverSessions: async () => {
    discoveryCalls += 1;
    if (discoveryError) throw discoveryError;
    const payload = discoveryPayload;
    discoveryPayload = discoveredList;
    return payload;
  }
});

await discoveryService.initialize();
assert.equal(discoveryCalls, 1);
assert.equal(discoveryService.sessions.has("main"), true);
assert.equal(discoveryService.sessions.get("main").directory, "/leather-nesting");
assert.equal(discoveryService.sessions.has("main-child"), false);

discoveredList.push({ id: "later", title: "later", directory: "/other", time: { updated: 200 } });
await discoveryService.revalidateSessions();
assert.equal(discoveryService.sessions.has("later"), true);
await discoveryService.waitForWrites();
assert.deepEqual(new Set(discoveryStored.map((session) => session.id)), new Set(discoveryService.sessions.keys()));

let failingServiceError = null;
const failingService = createSessionService({
  storage: { async get() { return null; }, async set() {} },
  sessionApi: { async get() { throw new Error("Session not found"); } },
  directory: "/default",
  claims: new Map(),
  activities: new Map(),
  isSessionNotFound: (error) => /session not found/i.test(error.message),
  httpError: (status, message) => Object.assign(new Error(message), { status }),
  log: async (message) => { failingServiceError = message; },
  getActiveSessionId: () => undefined,
  clearActiveSession: () => {},
  discoverSessions: async () => { throw new Error("list exploded"); }
});
await failingService.initialize();
assert.equal(failingService.sessions.size, 0);
assert.match(failingServiceError, /list exploded/);
await failingService.revalidateSessions();
assert.equal(failingService.sessions.size, 0);

process.stdout.write("Plugin session service contracts passed\n");
