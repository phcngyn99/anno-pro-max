"use strict";

function asText(value, fallback = "") {
  if (typeof value === "string")
    return value;
  if (value === null || value === undefined)
    return fallback;
  return String(value);
}

function formatRect(rect) {
  if (!rect || typeof rect !== "object")
    return "";
  const x = rect.x ?? rect.left ?? "";
  const y = rect.y ?? rect.top ?? "";
  const width = rect.width ?? "";
  const height = rect.height ?? "";
  if (x === "" && y === "" && width === "" && height === "")
    return "";
  return `x=${x}, y=${y}, width=${width}, height=${height}`;
}

function formatAnnotationBlock(entry, index, total) {
  const element = entry?.element || {};
  const page = entry?.page || {};
  const comment = asText(entry?.comment, "");
  const lines = [];
  lines.push(`## Annotation ${index + 1}/${total}`);
  lines.push("");
  lines.push(`Comment: ${comment || "(no comment)"}`);
  lines.push(`Page: ${asText(page.title, "(untitled)")}`);
  lines.push(`URL: ${asText(page.url, "")}`);
  lines.push(`Selector: ${asText(element.selector, "")}`);
  if (element.domPath)
    lines.push(`DOM path: ${element.domPath}`);
  lines.push(`Tag: ${asText(element.tag, "")}`);
  lines.push(`Role: ${asText(element.role, "")}`);
  lines.push(`Text: ${asText(element.text, "")}`);
  lines.push(`Aria-label: ${element.ariaLabel ?? ""}`);
  lines.push(`Id: ${element.id ?? ""}`);
  const rect = formatRect(element.rect);
  if (rect)
    lines.push(`Rect: ${rect}`);
  lines.push(`Class: ${asText(element.className, "")}`);
  lines.push(`Screenshot: ${entry?.hasScreenshot ? "retained in queue for retry (not embedded in clipboard)" : "none"}`);
  return lines.join("\n");
}

function formatUnsentMarkdown(entries) {
  const list = Array.isArray(entries) ? entries : [];
  const screenshotsRetained = list.filter((entry) => entry?.hasScreenshot).length;
  const header = [
    `# Unsent annotations (${list.length}), paste into your chat`,
    screenshotsRetained
      ? `${screenshotsRetained} screenshot(s) retained in queue for retry (screenshots are not embedded in clipboard).`
      : "No screenshots retained for these annotations.",
    ""
  ].join("\n");
  const blocks = list.map((entry, index) => formatAnnotationBlock(entry, index, list.length));
  return `${header}\n${blocks.join("\n\n---\n\n")}\n`;
}

function projectNameFor(directory) {
  const segments = (directory || "").split("/").filter(Boolean);
  return segments.length ? segments[segments.length - 1] : directory || "Unknown project";
}

function projectHue(directory) {
  let hash = 2166136261;
  for (const ch of directory || "")
    hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return Math.round(((hash >>> 0) * 137.508) % 360);
}

function formatRelative(ts) {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0)
    return "";
  const diff = Date.now() - value;
  if (diff < 0)
    return "now";
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1)
    return "now";
  if (minutes < 60)
    return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)
    return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7)
    return `${days}d`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function brainPlaybackRate(activity, now = Date.now()) {
  const started = Date.parse(activity?.updatedAt || activity?.since || "");
  const elapsed = activity?.state === "working" && Number.isFinite(started)
    ? Math.max(0, now - started)
    : 0;
  const seconds = Math.floor(elapsed / 1000);
  if (seconds <= 60)
    return 1 + seconds / 60;
  return 2 + (seconds - 60) / 20;
}

function splitSessionTitleParts(label) {
  const text = String(label || "").trim() || "Connected";
  const raw = text.split(/([\/\\|_>:·•·]+|\s+-\s+|\s+)/).filter((part) => part !== "");
  const parts = [];
  for (const piece of raw) {
    if (/^[\/\\|_>:·•·]+$/.test(piece) || piece === " - ") {
      if (parts.length)
        parts[parts.length - 1].sep = piece.trim() || piece;
      continue;
    }
    if (/^\s+$/.test(piece)) {
      if (parts.length && !parts[parts.length - 1].sep)
        parts[parts.length - 1].sep = " ";
      continue;
    }
    parts.push({ text: piece, sep: "" });
  }
  if (!parts.length)
    parts.push({ text, sep: "" });
  return parts;
}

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

const ANIMALS = [
  "🦊","🐼","🦉","🐙","🦁","🐨","🐸","🦄","🐝","🦕",
  "🐳","🦔","🐧","🦩","🐢","🦋","🐺","🦖","🐬","🦥",
  "🐘","🦒","🐇","🐿️","🦌","🐑","🐎","🦜","🐠","🦀"
];

function sessionAvatarHash(id) {
  const text = typeof id === "string" ? id : "";
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

function sessionAvatars(ids) {
  const list = Array.isArray(ids) ? ids : [];
  const taken = new Set();
  return list.map((id) => {
    const base = sessionAvatarHash(id) % ANIMALS.length;
    let offset = 0;
    while (taken.has(ANIMALS[(base + offset) % ANIMALS.length]) && offset < ANIMALS.length)
      offset += 1;
    const emoji = ANIMALS[(base + offset) % ANIMALS.length];
    taken.add(emoji);
    return emoji;
  });
}
