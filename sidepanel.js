const state = createPanelState();
let activityMonitor = null;

const app = document.body;
const panelRuntime = createPanelRuntime({ chromeApi: chrome, fetchImpl: (...args) => fetch(...args) });
const linkedHeaderView = createLinkedHeaderView({
  state,
  h,
  icon,
  splitSessionTitleParts,
  brainPlaybackRate,
  documentApi: document,
  reloadPage: () => reloadPage(),
  disconnectTab: () => disconnectTab()
});
const { syncActivityTitle, updateActivityClock, panelHeaderNode, linkedChatNode } = linkedHeaderView;
const permissionPresenter = createPanelPermissionPresenter({
  state,
  isHidden: () => document.hidden,
  sendToBackground: (payload) => panelRuntime.sendToBackground(payload),
  render: () => render(),
  toast: (kind, text) => toast(kind, text)
});
const selectionActions = createPanelSelectionActions({
  state,
  sendMessage: sendPanelMessage,
  sendToBackground: (payload) => panelRuntime.sendToBackground(payload),
  ensureOriginAccess,
  currentTab,
  render: () => render(),
  toast: (kind, text) => toast(kind, text)
});
const { startAnnotationOnTab, startAnnotation, cancelSelection, reselectElement } = selectionActions;
const donePresenter = createDonePresenter({
  state,
  sendMessage: sendPanelMessage,
  render: () => render(),
  toast: (kind, text) => toast(kind, text),
  refreshState: () => refreshState()
});
const promptView = createPromptView({ h, documentApi: document, nodeApi: Node });
const queuePresenter = createQueuePresenter({
  state,
  sendUpdate: (payload) => panelRuntime.sendToBackground(payload),
  render: () => render(),
  toast: (kind, text) => toast(kind, text),
  documentApi: document,
  windowApi: window,
  setTimeoutApi: setTimeout,
  clearTimeoutApi: clearTimeout
});
const sentPreviews = new Map();
const queueActions = createQueueActions({
  state,
  sendMessage: sendPanelMessage,
  queuePresenter,
  loadQueueShots: () => loadQueueShots(),
  refreshState: () => refreshState(),
  render: () => render(),
  toast: (kind, text) => toast(kind, text),
  todoEntries,
  flySendPlane,
  formatUnsentMarkdown,
  sentPreviews,
  clearTimeoutApi: clearTimeout,
  documentApi: document,
  navigatorApi: navigator
});
const sessionPicker = createSessionPicker({
  state,
  h,
  icon,
  panelRuntime,
  panelHeaderNode,
  sessionIcon,
  formatRelative,
  sendPanelMessage,
  render: () => render(),
  toast: (kind, text) => toast(kind, text),
  ensureOriginAccess,
  currentTab,
  startAnnotationOnTab,
  refreshState: () => refreshState(),
  documentApi: document,
  groupSessionsByProject: groupSessionsByDirectory,
  setTimeoutApi: setTimeout,
  clearTimeoutApi: clearTimeout
});
const queueView = createQueueView({
  h,
  icon,
  state,
  todoEntries,
  sectionToggleNode,
  motionCardAttrs,
  promptDisplayNodes: promptView.promptDisplayNodes,
  actions: {
    clearQueue: () => queueActions.clearQueue(),
    copyUnsent: () => queueActions.copyUnsent(),
    removeQueued: (id) => queueActions.removeQueued(id),
    startQueueEdit: (entry) => queuePresenter.startEdit(entry),
    cancelQueueEdit: () => queuePresenter.cancelEdit(),
    saveQueueEdit: () => queuePresenter.saveNow(),
    inputQueueEdit: (event) => queuePresenter.input(event),
    blurQueueEdit: (event) => queuePresenter.blur(event),
    preview: (image) => showQueuePreview(image)
  }
});
const selectionView = createPanelSelectionView({ h, formatRect });
const historyView = createHistoryView({
  h,
  icon,
  state,
  promptView,
  queueView,
  sectionToggleNode,
  motionCardAttrs,
  formatRelative,
  todoEntries,
  donePresenter,
  actions: {
    clearHistory: (doneOnly = false) => clearHistory(doneOnly),
    clearHistoryAttempt: (attempt) => clearHistoryAttempt(attempt),
    retry: () => queueActions.sendQueue(),
    removeQueued: (id) => queueActions.removeQueued(id),
    preview: (image) => { state.lightbox = image; render(); },
    getSentPreview: (id) => sentPreviews.get(id),
    toggleAttempt: (id, expanded) => {
      state.openAttemptId = expanded ? null : id;
      render();
    }
  }
});

function h(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  if (props.text !== undefined)
    node.textContent = props.text;
  if (props.className)
    node.className = props.className;
  if (props.disabled)
    node.disabled = true;
  if (props.checked !== undefined)
    node.checked = Boolean(props.checked);
  if (props.attrs) {
    for (const [key, value] of Object.entries(props.attrs)) {
      if (value === false || value === null || value === undefined) {
        node.removeAttribute(key);
        continue;
      }
      node.setAttribute(key, value === true ? "" : String(value));
    }
  }
  if (props.on) {
    for (const [event, handler] of Object.entries(props.on))
      node.addEventListener(event, handler);
  }
  for (const child of children) {
    if (child)
      node.appendChild(child);
  }
  return node;
}


const ICON_PATHS = {
  refresh: '<path d="M10 6a4 4 0 1 1-1.17-2.83M10 1.5V3.5H8"/>',
  crosshair: '<circle cx="6" cy="6" r="3.2"/><path d="M6 .8v2.4M6 8.8v2.4M.8 6h2.4M8.8 6h2.4"/>',
  send: '<path d="M11 1L1 5.5l3.5 2L6 11l5-10z"/><path d="M4.5 7.5L11 1"/>',
  check: '<path d="M2 6.4l2.6 2.6L10 3.4"/>',
  trash: '<path d="M1.8 3.2h8.4M4.4 3.2V2.2h3.2v1M2.8 3.2l.5 6.8h5.4l.5-6.8M4.9 5.4v2.8M7.1 5.4v2.8"/>',
  plug: '<path d="M4.2 1.2v2.6M7.8 1.2v2.6M2.6 3.8h6.8v1.8a3.4 3.4 0 0 1-6.8 0V3.8zM6 9v1.8"/>',
  sun: '<circle cx="6" cy="6" r="2.4"/><path d="M6 .6v1.6M6 9.8v1.6M.6 6h1.6M9.8 6h1.6M2.2 2.2l1.1 1.1M8.7 8.7l1.1 1.1M9.8 2.2L8.7 3.3M3.3 8.7L2.2 9.8"/>',
  moon: '<path d="M9.6 7.4A4.2 4.2 0 0 1 4.6 2.4a4.6 4.6 0 1 0 5 5z"/>',
  auto: '<circle cx="6" cy="6" r="4.6"/><path d="M6 1.4v9.2" /><path d="M6 1.4a4.6 4.6 0 0 1 0 9.2z" fill="currentColor" stroke="none"/>',
  spinner: '<circle cx="6" cy="6" r="4.4" stroke-dasharray="18 8" stroke-linecap="round"/>',
  alert: '<path d="M6 1.4L11 10.6H1z"/><path d="M6 4.6v2.6M6 8.6v.1"/>',
  dash: '<path d="M2.4 6h7.2"/>',
  chevron: '<path d="M3 4.5L6 7.5L9 4.5"/>',
  clock: '<circle cx="6" cy="6" r="4.6"/><path d="M6 3.4V6l1.8 1.2"/>',
  dot: '<circle cx="6" cy="6" r="2"/>',
  back: '<path d="M10 6H2M5.2 2.8L2 6l3.2 3.2"/>',
  more: '<circle cx="2.6" cy="6" r=".9"/><circle cx="6" cy="6" r=".9"/><circle cx="9.4" cy="6" r=".9"/>',
  copy: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><path d="M8.5 3.5v-1a1 1 0 0 0-1-1h-5a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h1"/>',
  pencil: '<path d="m2 8.7-.5 2 2-.5 6.7-6.7-1.5-1.5L2 8.7z"/><path d="m7.8 2.9 1.5 1.5"/>'
};

function icon(name, size = 14) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ic");
  svg.innerHTML = ICON_PATHS[name] || "";
  return svg;
}



const ANIMALS = [
  "🦊","🐼","🦉","🐙","🦁","🐨","🐸","🦄","🐝","🦕",
  "🐳","🦔","🐧","🦩","🐢","🦋","🐺","🦖","🐬","🦥",
  "🐘","🦒","🐇","🐿️","🦌","🐑","🐎","🦜","🐠","🦀"
];

function sessionIcon(id) {
  const text = typeof id === "string" ? id : "";
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return ANIMALS[hash % ANIMALS.length];
}

const AGENTS = {
  opencode: { label: "OpenCode", icon: "opencode", closable: true }
};

function agentOf(agent) {
  return AGENTS[agent] || AGENTS.opencode;
}

function agentLabel(agent) {
  return agentOf(agent).label;
}


function toast(kind, text, ttl = 4500) {
  state.toast = { kind, text };
  render();
  if (state.toastTimer)
    clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    state.toast = null;
    render();
  }, ttl);
}

async function currentTab() {
  return await panelRuntime.currentTab();
}

async function sendPanelMessage(payload) {
  return await panelRuntime.sendForCurrentTab(payload);
}

async function ensureOriginAccess() {
  const requested = await panelRuntime.requestAllSiteAccess();
  if (!requested)
    throw new Error("Site access was denied. The extension needs access to pages to select elements and capture screenshots.");
}

async function loadQueueShots() {
  const wanted = state.queue.filter((entry) => entry?.hasScreenshot && entry.id && !state.queueShots[entry.id]);
  if (!wanted.length)
    return;
  try {
    const response = await sendPanelMessage({ type: "queue_shots" });
    if (!response?.ok || !response.shots)
      return;
    let changed = false;
    for (const entry of wanted) {
      const shot = response.shots[entry.id];
      if (shot && state.queueShots[entry.id] !== shot) {
        state.queueShots[entry.id] = shot;
        changed = true;
      }
    }
    if (changed)
      render();
  } catch {}
}

async function refreshState() {
  try {
    const tab = await currentTab();
    if (tab?.id) {
      const response = await panelRuntime.sendToBackground({
        type: "panel_get_state",
        tabId: tab.id,
        editingQueued: state.queue.some((entry) => entry.id === state.editingQueueId && entry.waitingToSend)
      });
      if (response?.ok) {
        const hadClaim = Boolean(state.claim);
        const previousActivityState = state.activity?.state || null;
        state.tab = response.tab;
        state.claim = response.claim;
        state.activity = response.activity || null;
        state.queue = Array.isArray(response.queue) ? response.queue : [];
        state.history = Array.isArray(response.history) ? response.history : [];
        state.done = Array.isArray(response.done) ? response.done : [];
        if (!state.queue.length) {
          state.sendFailed = null;
          state.queueShots = {};
        }
        state.selection = response.selection;
        if (permissionPresenter.scopeChanged())
          void permissionPresenter.refreshPermissions();
        if (hadClaim && !response.claim && !state.fetchingSessions)
          void sessionPicker.fetchSessions();
        applyActivityChange(previousActivityState);
        void loadQueueShots();
      }
    }
  } catch {}
  state.loading = false;
  activityMonitor?.syncActivityStream();
  syncActivityTitle();
  const signature = stateSignature();
  if (signature === state.lastSignature) {
    updateActivityClock();
  } else {
    state.lastSignature = signature;
    render();
  }
}

function stateSignature() {
  const claim = state.claim;
  return JSON.stringify({
    tab: state.tab?.id ?? null,
    claim: claim ? [claim.sessionId, claim.sessionLabel, claim.agent, claim.projectDirectory] : null,
    activity: state.activity
      ? [state.activity.state, state.activity.since, state.activity.detail]
      : null,
    queue: state.queue,
    history: state.history,
    done: state.done,
    selection: state.selection,
    sendFailed: state.sendFailed
  });
}

function applyActivityChange(previousState) {
  const nextState = state.activity?.state || null;
  const claimKey = state.claim?.sessionId || null;
  const firstRead = claimKey !== state.activityClaim;
  state.activityClaim = claimKey;
  if (firstRead || nextState === previousState)
    return;
  const noteworthy = nextState === "done" || nextState === "failed";
  if (!noteworthy)
    return;
  if (state.activityFreshTimer)
    clearTimeout(state.activityFreshTimer);
  state.activityFresh = true;
  state.activityFreshTimer = setTimeout(() => {
    state.activityFresh = false;
  }, 400);

}

async function disconnectTab() {
  try {
    const response = await sendPanelMessage({ type: "disconnect_tab" });
    if (!response?.ok) {
      toast("error", response?.error || "Failed to disconnect");
      return;
    }
    render();
  } catch (error) {
    toast("error", error?.message || String(error));
  }
}

function showQueuePreview(image) {
  state.lightbox = image;
  render();
}

function toastNode() {
  return h("div", {
    className: `inline-notice ${state.toast.kind}`,
    text: state.toast.text,
    attrs: { role: state.toast.kind === "error" ? "alert" : "status" }
  });
}

function permissionNode() {
  const { request, busy } = permissionPresenter.snapshot();
  if (!request)
    return null;
  return h("section", { className: "card permission-card", attrs: { "aria-label": "OpenCode permission request" } }, [
    h("div", { className: "title", text: "Allow access?" }),
    h("div", { className: "permission-detail", text: [request.action, ...(request.resources || []), request.message].filter(Boolean).join("\n") }),
    h("div", { className: "row" }, [
      h("button", { className: "btn", text: "Deny", disabled: busy,
        on: { click: () => permissionPresenter.replyToPermission(request.id, "reject") } }),
      h("button", { className: "btn primary", text: "Allow once", disabled: busy,
        on: { click: () => permissionPresenter.replyToPermission(request.id, "once") } })
    ])
  ]);
}

function actionNode() {
  const selection = state.selection;
  if (selection?.phase === "hover") {
    return h("div", { className: "picking capture-action" }, [
      h("button", {
        className: "btn picking-done",
        text: "Done",
        attrs: { type: "button", "aria-label": "Done picking", title: "Done" },
        on: { click: cancelSelection }
      })
    ]);
  }
  if (selection)
    return null;
  return h("div", { className: "row" }, [
    h("button", {
      className: "btn grow capture-action primary",
      attrs: { type: "button" },
      on: { click: startAnnotation }
    }, [icon("crosshair"), h("span", { text: "Pick" })])
  ]);
}

let panelVersion = "";

function versionNode() {
  return panelVersion ? h("small", {
    className: "panel-version",
    text: `v${panelVersion}`,
    attrs: { "aria-label": `Anno Pro Max version ${panelVersion}` }
  }) : null;
}

function sendBarNode() {
  const count = todoEntries().length;
  const label = state.pending ? "Sending…" : "Send";
  return h("div", { className: "send-bar" }, [
    h("button", {
      className: "btn full send",
      attrs: { type: "button", title: `Send ${count} ${count === 1 ? "annotation" : "annotations"}` },
      disabled: !count || state.pending,
      on: { click: queueActions.sendQueue }
    }, [h("span", { text: label })]),
    versionNode()
  ]);
}

function selectionNode() {
  const selection = state.selection;
  return selectionView.selectionNode({
    selection,
    pending: state.pending,
    detailsOpen: app.querySelector(".selection-details")?.open === true,
    onCopyPath: async (path) => {
      try {
        await copyTextToClipboard(path);
      } catch (error) {
        toast("error", error?.message ? `Copy failed: ${error.message}` : "Copy failed");
      }
    },
    onDiscard: () => reselectElement(),
    onPreview: (image) => { state.lightbox = image; render(); }
  });
}

function todoEntries() {
  return state.queue.filter((entry) => !entry.waitingToSend);
}

function connectedNode() {
  const root = h("div", { className: "chat-contents" });
  root.appendChild(linkedChatNode());
  if (state.toast)
    root.appendChild(toastNode());
  const permission = permissionNode();
  if (permission)
    root.appendChild(permission);
  const action = actionNode();
  if (action)
    root.appendChild(action);
  const selection = selectionNode();
  if (selection)
    root.appendChild(selection);
  const queue = queueView.queueNode();
  if (queue)
    root.appendChild(queue);
  const history = historyView.historyNode();
  if (history)
    root.appendChild(history);
  root.appendChild(historyView.doneNode());
  return root;
}

async function clearHistoryAttempt(attempt) {
  const attemptId = attempt?.attemptId;
  if (!attemptId)
    return;
  try {
    const response = await sendPanelMessage({ type: "clear_history", attemptId });
    if (!response?.ok)
      throw new Error(response?.error || "Could not clear sent record");
    await refreshState();
  } catch (error) {
    toast("error", error instanceof Error ? error.message : "Could not clear sent record");
  }
}

async function clearHistory(doneOnly = false) {
  try {
    const response = await sendPanelMessage({ type: "clear_history", doneOnly: doneOnly === true });
    if (!response?.ok)
      throw new Error(response?.error || "Could not clear history");
    donePresenter.cancelEdit();
    toast("success", doneOnly ? "Done cleared" : "History cleared");
    await refreshState();
  } catch (error) {
    toast("error", error instanceof Error ? error.message : "Could not clear history");
  }
}

async function reloadPage() {
  const tabId = state.tab?.id;
  if (!tabId) {
    toast("error", "No tab to reload");
    return;
  }
  try {
    await panelRuntime.reloadTab(tabId);
  } catch (error) {
    toast("error", error instanceof Error ? error.message : "Reload failed");
  }
}

function lightboxNode() {
  return h("div", {
    className: "lightbox",
    attrs: { role: "dialog", "aria-modal": "true", "aria-label": "Screenshot preview" },
    on: { click: () => { state.lightbox = null; render(); } }
  }, [
    h("button", {
      className: "lightbox-close",
      text: "×",
      attrs: { type: "button", "aria-label": "Close screenshot preview" }
    }),
    h("img", { className: "lightbox-img", attrs: { src: state.lightbox, alt: "Annotation screenshot" } })
  ]);
}

function buildUI() {
  const root = h("div", { className: state.claim ? "root connected-root" : "root" });
  if (state.loading) {
    root.appendChild(h("div", { className: "hint", text: "Loading…", attrs: { role: "status" } }));
    return root;
  }
  if (state.claim) {
    root.appendChild(connectedNode());
    root.appendChild(sendBarNode());
  } else {
    root.appendChild(sessionPicker.sessionsNode());
    const version = versionNode();
    if (version)
      root.appendChild(version);
  }
  if (state.lightbox)
    root.appendChild(lightboxNode());
  if (!state.claim && state.toast)
    root.prepend(toastNode());
  return root;
}

const FOCUSABLE = "button, input, textarea, select, .done-prompt, [data-task-scroll]";

function motionCardAttrs(section, ids = []) {
  return { "data-motion-section": section, "data-motion-ids": JSON.stringify(ids) };
}

function visibleMotionCards(root) {
  return Array.from(root.querySelectorAll("[data-motion-section]"))
    .filter((node) => node.getClientRects().length);
}

function taskPositions() {
  const positions = new Map();
  for (const card of visibleMotionCards(app)) {
    const rect = card.getBoundingClientRect();
    for (const id of JSON.parse(card.dataset.motionIds))
      positions.set(id, { section: card.dataset.motionSection, rect });
  }
  return positions;
}

function animateTaskMoves(ui, previous) {
  for (const card of visibleMotionCards(ui)) {
    const section = card.dataset.motionSection;
    const source = JSON.parse(card.dataset.motionIds).map((id) => previous.get(id)).find((position) =>
      position && ((section === "progress" && position.section === "todo") ||
        (section === "done" && position.section === "progress"))
    );
    if (!source)
      continue;
    const { top, left } = card.getBoundingClientRect();
    const x = source.rect.left - left;
    const y = source.rect.top - top;
    card.animate([
      { transform: `translate(${x}px, ${y}px)`, opacity: 0.65 },
      { transform: "translateY(4px)", opacity: 1, offset: 0.84 },
      { transform: "translateY(0)", opacity: 1 }
    ], { duration: 380, easing: "cubic-bezier(.2,.65,.35,1)" });
  }
}

function flySendPlane() {
  const button = app.querySelector(".send-bar .send");
  if (!button || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const rect = button.getBoundingClientRect();
  const plane = h("div", { className: "send-flight", attrs: { "aria-hidden": "true" } }, [icon("send", 24)]);
  plane.style.left = `${rect.left + rect.width / 2}px`;
  plane.style.top = `${rect.top + rect.height / 2}px`;
  app.appendChild(plane);
  const flight = plane.animate([
    { transform: "translate(-50%, -50%) scale(.65)", opacity: 0 },
    { transform: "translate(12px, -40px) scale(1.1)", opacity: 1, offset: 0.22 },
    { transform: "translate(160px, -200px) rotate(-18deg) scale(.7)", opacity: 0 }
  ], { duration: 620, easing: "cubic-bezier(.25,.55,.4,1)" });
  flight.finished.then(() => plane.remove(), () => plane.remove());
}

const taskScrollPositions = new Map();
const CHAT_SCROLL_REGIONS = ".chat-contents, [data-task-scroll]:not(.collapsed)";
let taskScrollSessionId = null;

function render() {
  const sessionId = state.claim?.sessionId ?? null;
  if (sessionId === taskScrollSessionId) {
    for (const list of app.querySelectorAll(CHAT_SCROLL_REGIONS))
      taskScrollPositions.set(list.dataset.taskScroll || "chat", list.scrollTop);
  } else {
    taskScrollPositions.clear();
    taskScrollSessionId = sessionId;
  }
  const active = document.activeElement;
  let focusIndex = -1;
  let selStart = null;
  let selEnd = null;
  if (active && active !== document.body && app.contains(active)) {
    focusIndex = Array.from(app.querySelectorAll(FOCUSABLE)).indexOf(active);
    if (active.tagName === "TEXTAREA" || active.tagName === "INPUT") {
      selStart = active.selectionStart;
      selEnd = active.selectionEnd;
    }
  }
  const activeTag = active?.tagName;
  const scrollTop = document.scrollingElement?.scrollTop || 0;
  const previousLightbox = app.querySelector(".lightbox");
  if (state.lightbox && !previousLightbox)
    state.previewReturnLabel = active?.getAttribute("aria-label");
  const view = state.claim ? "chat" : "picker";
  const viewChanged = state.lastView != null && state.lastView !== view;
  state.lastView = view;
  const previousTasks = !viewChanged && view === "chat" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? taskPositions() : null;
  const ui = buildUI();
  if (viewChanged) {
    const direction = view === "chat" ? "view-chat" : "view-picker";
    ui.classList.add("view-anim", direction);
    setTimeout(() => {
      if (ui.isConnected)
        ui.classList.remove("view-anim", direction);
    }, 260);
  }
  if (app.querySelector(".send-flight"))
    app.firstElementChild.replaceWith(ui);
  else
    app.replaceChildren(ui);
  if (document.scrollingElement)
    document.scrollingElement.scrollTop = scrollTop;
  for (const list of ui.querySelectorAll(CHAT_SCROLL_REGIONS))
    list.scrollTop = taskScrollPositions.get(list.dataset.taskScroll || "chat") || 0;
  if (previousTasks?.size)
    animateTaskMoves(ui, previousTasks);
  const focusDoneEdit = state.focusDoneEdit;
  if (focusDoneEdit) {
    state.focusDoneEdit = false;
    const donePrompt = ui.querySelector(".done-prompt");
    donePrompt?.focus({ preventScroll: true });
    if (donePrompt)
      window.getSelection()?.collapse(donePrompt, donePrompt.childNodes.length);
  }
  const queueEdit = ui.querySelector(".queue-edit");
  if (queueEdit) {
    queueEdit.value = state.editComment;
    if (state.focusEdit) {
      state.focusEdit = false;
      queueEdit.focus({ preventScroll: true });
      queueEdit.setSelectionRange(queueEdit.value.length, queueEdit.value.length);
    }
  }
  if (!focusDoneEdit && focusIndex >= 0) {
    const next = ui.querySelectorAll(FOCUSABLE)[focusIndex];
    if (next && next.tagName === activeTag && !next.disabled) {
      next.focus({ preventScroll: true });
      if (selStart !== null && next.setSelectionRange)
        next.setSelectionRange(selStart, selEnd);
    }
  }
  if (state.lightbox) {
    for (const child of ui.children)
      child.inert = !child.classList.contains("lightbox");
    ui.querySelector(".lightbox-close").focus({ preventScroll: true });
  } else if (previousLightbox && state.previewReturnLabel) {
    Array.from(ui.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label") === state.previewReturnLabel)?.focus({ preventScroll: true });
  }
  updateActivityClock();
}

panelRuntime.onMessage((message) => {
  if (message?.type === "panel_state_changed")
    refreshState();
});

panelRuntime.onTabActivated(() => {
  refreshState();
});

let resizeFrame = 0;
window.addEventListener("resize", () => {
  if (resizeFrame)
    return;
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0;
    render();
  });
});

document.addEventListener("keydown", (event) => {
  if (state.lightbox && event.key === "Tab") {
    event.preventDefault();
    document.querySelector(".lightbox-close")?.focus();
    return;
  }
  if (event.code === "Space" && state.claim && !state.selection && !state.pending && !state.lightbox &&
    !event.repeat && !event.defaultPrevented && !event.isComposing &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    !event.target.closest?.("button, input, textarea, select, summary, a[href], [contenteditable]")) {
    event.preventDefault();
    void startAnnotation();
    return;
  }
  if (event.key !== "Escape")
    return;
  if (state.lightbox) {
    event.preventDefault();
    state.lightbox = null;
    render();
    return;
  }
  if (!state.selection)
    return;
  event.preventDefault();
  cancelSelection();
});

async function readSectionPrefs() {
  try {
    const stored = await panelRuntime.getSectionPreferences();
    const open = stored?.sectionsOpen || {};
    state.queueOpen = open.queue !== false;
    state.historyOpen = open.sent !== false;
  } catch {}
}

async function writeSectionPrefs() {
  try {
    await panelRuntime.setSectionPreferences({ queue: state.queueOpen, sent: state.historyOpen });
  } catch {}
}

function toggleSection(section) {
  if (section === "queue")
    state.queueOpen = !state.queueOpen;
  else if (section === "done")
    state.doneOpen = !state.doneOpen;
  else
    state.historyOpen = !state.historyOpen;
  void writeSectionPrefs();
  render();
}

function sectionToggleNode(section, open) {
  return h("button", {
    className: `icon-btn section-toggle${open ? "" : " closed"}`,
    attrs: {
      type: "button",
      "aria-expanded": String(open),
      "aria-label": open ? "Collapse" : "Expand",
      title: open ? "Collapse" : "Expand"
    },
    on: { click: () => toggleSection(section) }
  }, [icon("chevron")]);
}

async function reportVisibility() {
  try {
    await sendPanelMessage({ type: "panel_visibility", visible: !document.hidden });
  } catch {}
}
activityMonitor = createPanelActivityMonitor({
  documentApi: document,
  windowApi: window,
  locationApi: location,
  EventSourceConstructor: EventSource,
  getState: () => state,
  refreshState,
  refreshPermissions: permissionPresenter.refreshPermissions,
  reportVisibility,
  updateActivityClock,
  refreshSessions: (options) => sessionPicker.fetchSessions(options)
});
activityMonitor.start();

(async () => {
  if (!panelVersion) {
    try {
      panelVersion = await panelRuntime.getVersion();
    } catch {}
  }
  await readSectionPrefs();
  await refreshState();
  sessionPicker.fetchSessions();
})();
