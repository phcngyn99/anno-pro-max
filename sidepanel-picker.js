
function createSessionPicker({
  state,
  h,
  icon,
  panelRuntime,
  panelHeaderNode,
  sessionAvatars,
  formatRelative,
  sendPanelMessage,
  render,
  toast,
  ensureOriginAccess,
  currentTab,
  startAnnotationOnTab,
  refreshState,
  documentApi,
  groupSessionsByProject,
  setTimeoutApi,
  clearTimeoutApi
}) {
let sessionRefreshPending = false;
let pickerSectionsHydrated = false;

async function fetchSessions({ quiet = false } = {}) {
  if (sessionRefreshPending)
    return;
  sessionRefreshPending = true;
  await hydratePickerSections();
  if (!quiet) {
    state.fetchingSessions = true;
    state.fetchingSessionsStarted = true;
    render();
  }
  let changed = false;
  try {
    const response = await sendPanelMessage({ type: "refresh_sessions" });
    if (response?.ok) {
      const sessions = Array.isArray(response.sessions) ? response.sessions : [];
      const context = response.context || null;
      changed = JSON.stringify([sessions, context]) !== JSON.stringify([state.sessions, state.sessionsContext]);
      state.sessions = sessions;
      state.sessionsContext = context;
    } else if (!quiet) {
      toast("error", response?.error || "Failed to fetch sessions");
    }
  } catch (error) {
    if (!quiet)
      toast("error", error?.message || String(error));
  } finally {
    sessionRefreshPending = false;
    state.fetchingSessions = false;
  }
  if (quiet) {
    if (changed && !state.claim && !state.connectingId)
      render();
  } else {
    animateListOnce();
  }
}

async function hydratePickerSections() {
  if (pickerSectionsHydrated) return;
  pickerSectionsHydrated = true;
  let stored = null;
  try {
    stored = await panelRuntime.getPickerSectionState?.();
  } catch {}
  state.pickerSectionsOpen = stored && typeof stored === "object" ? { ...stored } : {};
}

function togglePickerSection(directory) {
  const key = directory || "_";
  const current = { ...(state.pickerSectionsOpen || {}) };
  current[key] = !current[key];
  state.pickerSectionsOpen = current;
  render();
  void Promise.resolve(panelRuntime.setPickerSectionState?.(current))
    .catch(() => {});
}

function groupedPickerSections() {
  return groupSessionsByProject(state.sessions || [], (key) => Boolean(state.pickerSectionsOpen?.[key]));
}

async function connectSession(session) {
  if (state.connectingId)
    return;
  state.connectingId = session.id;
  render();
  let connected = false;
  try {
    const access = ensureOriginAccess().then(() => null, (error) => error);
    const tab = await currentTab();
    const response = await panelRuntime.sendToBackground({ type: "connect_tab_to_session", session, tabId: tab?.id });
    if (!response?.ok)
      throw new Error(response?.error || "Failed to connect");
    connected = true;
    const accessError = await access;
    if (accessError)
      throw accessError;
    await startAnnotationOnTab(tab?.id);
  } catch (error) {
    toast("error", error?.message || String(error));
  } finally {
    state.connectingId = null;
    if (connected)
      await refreshState();
    else
      await fetchSessions();
  }
}

function animateListOnce() {
  state.animateList = true;
  render();
  if (state.animateListTimer)
    clearTimeoutApi(state.animateListTimer);
  state.animateListTimer = setTimeoutApi(() => {
    state.animateList = false;
  }, 400);
}

function sessionRowClass(item) {
  let className = "session-row";
  if (state.animateList)
    className += " anim";
  return className;
}

function sessionRowNode(item, index, linkedId, avatars) {
  const isLinked = Boolean(linkedId) && item.id === linkedId;
  return h("div", {
    className: sessionRowClass(item),
    attrs: { style: `--i:${Math.min(index, 12)}` }
  }, [
    h("button", {
      className: "session-item",
      attrs: { type: "button", title: "Connect and start picking" },
      disabled: Boolean(state.connectingId),
      on: { click: () => connectSession(item) }
    }, [
      h("div", { className: "row" }, [
        h("span", { className: "session-icon", text: avatars.get(item.id), attrs: { "aria-hidden": "true" } }),
        h("div", { className: "session-name grow", text: item.title || item.id }),
        isLinked ? h("span", { className: "linked-chip", text: "Linked" }) : null,
        state.connectingId === item.id ? h("span", { className: "session-date", text: "Connecting…" }) : null,
        item.running === true
          ? h("span", { className: "session-working" }, [
            h("span", { className: "spinner", attrs: { "aria-hidden": "true" } }, [icon("spinner", 12)]),
            h("span", { text: "Working" })
          ])
          : h("span", { className: "session-date", text: formatRelative(item.updatedAt) })
      ])
    ]),
    item.baseUrl ? h("button", {
      className: "icon-btn session-close",
      text: "×",
      attrs: { type: "button", "aria-label": `Close session ${item.title || item.id}`, title: "Close" },
      disabled: Boolean(state.connectingId),
      on: { click: () => closeSession(item) }
    }) : null
  ]);
}

async function closeSession(session) {
  if (!session?.baseUrl || !session.id)
    return;
  try {
    const response = await sendPanelMessage({
      type: "close_session",
      sessionId: session.id,
      baseUrl: session.baseUrl
    });
    if (!response?.ok)
      toast("error", response?.error || "Failed to close session");
  } catch (error) {
    toast("error", error?.message || String(error));
  }
  await fetchSessions();
}

function sessionsNode() {
  const root = h("div", { className: "picker-contents" });
  root.appendChild(panelHeaderNode({
    titleChildren: [
      h("div", { className: "title", text: "Connect to a chat" })
    ],
    endAction: h("button", {
      className: "icon-btn",
      attrs: { type: "button", "aria-label": "Refresh chat list", title: "Refresh chat list" },
      on: { click: fetchSessions }
    }, [icon("refresh")])
  }));
  const body = h("div", { className: "section section-body" });
  root.appendChild(body);
  if (!state.fetchingSessionsStarted || state.fetchingSessions) {
    body.appendChild(h("div", { className: "hint", text: "Looking for chats…", attrs: { role: "status" } }));
    return root;
  }
  if (!Array.isArray(state.sessions) || !state.sessions.length) {
    body.appendChild(emptyStateNode());
    return root;
  }
  const sessions = state.sessions || [];
  const query = state.searchQuery.trim().toLowerCase();
  const searching = query.length > 0;
  const matches = (item) => !query
    || `${item.title || ""} ${item.directory || ""}`.toLowerCase().includes(query);
  const rows = sessions
    .filter(matches)
    .sort((a, b) => Number(b.running === true) - Number(a.running === true) || (b.updatedAt || 0) - (a.updatedAt || 0));

  const searchRow = h("div", { className: "row" }, [
    (() => {
      const searchInput = h("input", {
        className: "search grow",
        attrs: { type: "text", placeholder: "Search chats…", "aria-label": "Search chats", spellcheck: "false", autocomplete: "off" }
      });
      searchInput.value = state.searchQuery;
      searchInput.addEventListener("input", () => {
        state.searchQuery = searchInput.value;
        render();
      });
      return searchInput;
    })()
  ]);
  body.appendChild(searchRow);
  const linkedId = state.claim?.sessionId || null;
  const listContainer = h("div", { className: "list" });
  if (searching) {
    body.appendChild(h("div", { className: "results-row" }, [
      h("span", { className: "results-label", text: "Results" }),
      h("span", { className: "results-count" }, [
        h("span", { text: rows.length ? `${rows.length} of ${sessions.length}` : "No matches" }),
        h("button", {
          className: "icon-btn search-clear",
          text: "×",
          attrs: { type: "button", "aria-label": "Clear search" },
          on: {
            click: () => {
              state.searchQuery = "";
              render();
              documentApi.querySelector(".search")?.focus();
            }
          }
        })
      ])
    ]));
    const avatars = avatarMapFor(rows);
    rows.forEach((item, index) => listContainer.appendChild(sessionRowNode(item, index, linkedId, avatars)));
  } else {
    const sections = groupedPickerSections();
    const visible = sections.flatMap((section) => section.sessions);
    const avatars = avatarMapFor(visible);
    for (const section of sections) {
      listContainer.appendChild(pickerSectionHeadNode(section));
      if (section.collapsed)
        continue;
      section.sessions.forEach((item, index) => listContainer.appendChild(sessionRowNode(item, index, linkedId, avatars)));
    }
  }
  body.appendChild(listContainer);
  return root;
}

function avatarMapFor(sessions) {
  const avatars = sessionAvatars(sessions.map((item) => item.id));
  const map = new Map();
  sessions.forEach((item, index) => map.set(item.id, avatars[index]));
  return map;
}

function pickerSectionHeadNode(section) {
  return h("button", {
    className: "picker-section-head",
    attrs: { type: "button", "aria-expanded": String(!section.collapsed) },
    on: { click: () => togglePickerSection(section.directory) }
  }, [
    h("span", {
      className: "picker-section-label grow",
      text: section.label || "Unknown project",
      attrs: { title: section.directory || null }
    }),
    h("span", { className: "picker-section-count", text: String(section.sessions.length) }),
    h("span", {
      className: "picker-section-chev",
      text: section.collapsed ? "▸" : "▾",
      attrs: { "aria-hidden": "true" }
    })
  ]);
}

function emptyStateNode() {
  const reason = state.sessionsContext?.reason;
  const content = reason === "no-sessions"
    ? {
      title: "No open chats",
      text: "An annotation server is running, but it has no open chat to connect to.",
      steps: [
        "Open OpenCode or AshleyCode in the project you want to edit",
        "Check the annotation plugin is enabled in that config",
        "Come back here and press Try again"
      ]
    }
    : {
      title: "No annotation server found",
      text: "Nothing is answering on ports 39240–39260. OpenCode starts a server through the opencode-annotate plugin.",
      steps: [
        "Add \"./plugins/opencode-annotate-repo\" to the \"plugins\" array",
        "Restart OpenCode",
        "Come back here and press Try again"
      ]
    };
  return h("div", {}, [
    h("div", { className: "empty-icon" }, [icon("plug", 16)]),
    h("div", { className: "empty-title", text: content.title }),
    h("p", { className: "empty-text", text: content.text }),
    h("ol", { className: "empty-list" }, content.steps.map((step) => h("li", { text: step }))),
    h("div", { className: "row end" }, [
      h("button", {
        className: "btn",
        text: "Try again",
        attrs: { type: "button" },
        on: { click: fetchSessions }
      })
    ])
  ]);
}

return Object.freeze({ fetchSessions, sessionsNode, groupedPickerSections, togglePickerSection });
}
