import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const path = new URL("../panel/formatters.js", import.meta.url);
const fixedNow = Date.parse("2026-01-02T00:00:00.000Z");
class FixedDate extends Date {
  static now() {
    return fixedNow;
  }
}
const scope = { Date: FixedDate, Math, Number, String, Array };
vm.createContext(scope);
vm.runInContext(fs.existsSync(path) ? fs.readFileSync(path, "utf8") : "", scope);

for (const name of [
  "asText", "formatRect", "formatAnnotationBlock", "formatUnsentMarkdown",
  "projectNameFor", "projectHue", "formatRelative", "brainPlaybackRate", "splitSessionTitleParts"
])
  assert.equal(typeof scope[name], "function", `${name} is available to both panel views`);

assert.equal(scope.asText(null, "fallback"), "fallback");
assert.equal(scope.asText(12), "12");
assert.equal(scope.formatRect({ left: 1, top: 2, width: 3, height: 4 }), "x=1, y=2, width=3, height=4");
assert.equal(scope.formatRect({}), "");
assert.equal(scope.formatAnnotationBlock({
  comment: "Fix it",
  page: { title: "Home", url: "https://example.test" },
  element: { selector: "#hero", tag: "h1", role: "heading", text: "Hello", rect: { x: 1, y: 2, width: 3, height: 4 } },
  hasScreenshot: true
}, 0, 1), [
  "## Annotation 1/1", "", "Comment: Fix it", "Page: Home", "URL: https://example.test",
  "Selector: #hero", "Tag: h1", "Role: heading", "Text: Hello", "Aria-label: ", "Id: ",
  "Rect: x=1, y=2, width=3, height=4", "Class: ",
  "Screenshot: retained in queue for retry (not embedded in clipboard)"
].join("\n"));
assert.match(scope.formatUnsentMarkdown([{ comment: "Fix it", hasScreenshot: false }]), /^# Unsent annotations \(1\), paste into your chat\n/);
assert.equal(scope.projectNameFor("/Users/fin/project/"), "project");
assert.equal(scope.projectNameFor(""), "Unknown project");
assert.equal(scope.projectHue("/Users/fin/project"), scope.projectHue("/Users/fin/project"));
assert.equal(scope.formatRelative(0), "");
assert.equal(scope.formatRelative(fixedNow - 60_000), "1m");

const started = Date.parse("2026-01-01T00:00:00.000Z");
assert.equal(scope.brainPlaybackRate({ state: "working", updatedAt: new Date(started).toISOString() }, started), 1);
assert.equal(scope.brainPlaybackRate({ state: "working", updatedAt: new Date(started).toISOString() }, started + 60_000), 2);
assert.equal(scope.brainPlaybackRate({ state: "working", updatedAt: new Date(started).toISOString() }, started + 80_000), 3);
assert.equal(scope.brainPlaybackRate({ state: "working", updatedAt: new Date(started).toISOString() }, started + 120_000), 5);
assert.equal(scope.brainPlaybackRate({ state: "done", updatedAt: new Date(started).toISOString() }, started + 120_000), 1);
assert.deepEqual(JSON.parse(JSON.stringify(scope.splitSessionTitleParts("Rewrite / landing · hero copy"))), [
  { text: "Rewrite", sep: "/" }, { text: "landing", sep: "·" },
  { text: "hero", sep: " " }, { text: "copy", sep: "" }
]);

// --- project grouping contracts ---
const groupSessions = scope.groupSessionsByDirectory;
const sessions = [
  { id: "a", directory: "/work/leather-nesting", updatedAt: 10, running: false },
  { id: "b", directory: "/work/opcant", updatedAt: 50, running: true },
  { id: "c", directory: "/work/leather-nesting", updatedAt: 40, running: true },
  { id: "d", updatedAt: 99 },
  { id: "e", directory: "/work/opcant", updatedAt: 20, running: false }
];
const sections = JSON.parse(JSON.stringify(groupSessions(sessions)));
assert.deepEqual(sections.map((s) => s.label), ["opcant", "leather-nesting", ""]);
assert.equal(sections[0].directory, "/work/opcant");
assert.deepEqual(sections[0].sessions.map((s) => s.id), ["b", "e"]);
assert.deepEqual(sections[1].sessions.map((s) => s.id), ["c", "a"]);
assert.equal(sections[2].directory, null);
assert.deepEqual(sections[2].sessions.map((s) => s.id), ["d"]);
assert.equal(groupSessions([]).length, 0);
assert.equal(groupSessions(null).length, 0);
const collapsed = JSON.parse(JSON.stringify(groupSessions(sessions, (key) => key === "/work/opcant")));
assert.equal(collapsed[0].collapsed, true);
assert.equal(collapsed[1].collapsed, false);
const catchAll = JSON.parse(JSON.stringify(groupSessions(sessions, (key) => key === "_")));
assert.equal(catchAll[2].collapsed, true);
const snapshot = sessions.map((item) => item.id);
groupSessions(sessions);
assert.deepEqual(sessions.map((item) => item.id), snapshot);
assert.equal(scope.projectNameFor("/work/leather-nesting/"), "leather-nesting");
assert.equal(scope.projectNameFor(""), "Unknown project");

const avatarIds = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l",
  "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
  "aa", "ab", "ac", "ad"];
const avatars = scope.sessionAvatars(avatarIds);
assert.equal(avatars.length, avatarIds.length);
assert.equal(new Set(avatars).size, avatars.length, "no duplicate avatars within the list");
const again = scope.sessionAvatars(avatarIds);
assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(avatars)), "deterministic for the same order");
const grown = scope.sessionAvatars(avatarIds.concat(["ae"]));
assert.equal(grown.length, avatarIds.length + 1);
assert.deepEqual(JSON.parse(JSON.stringify(grown.slice(0, avatarIds.length))), JSON.parse(JSON.stringify(avatars)), "earlier rows keep their avatars when the list grows");
assert.equal(new Set(grown.slice(0, avatarIds.length)).size, avatarIds.length, "uniqueness holds within the pool as the list grows");
assert.deepEqual(JSON.parse(JSON.stringify(scope.sessionAvatars([]))), []);
assert.deepEqual(JSON.parse(JSON.stringify(scope.sessionAvatars(null))), []);
assert.deepEqual(JSON.parse(JSON.stringify(scope.sessionAvatars(["solo"]))).length, 1);

process.stdout.write("Panel formatter contracts passed\n");
