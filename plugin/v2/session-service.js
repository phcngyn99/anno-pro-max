export function createSessionService({
  storage,
  sessionApi,
  directory,
  claims,
  activities,
  maxSessions = 200,
  isSessionNotFound,
  httpError,
  log,
  getActiveSessionId,
  clearActiveSession,
  discoverSessions
}) {
  const sessions = new Map();
  let sessionWrite = Promise.resolve();

  function trimSessions() {
    if (sessions.size <= maxSessions) return;
    const keep = new Set([...sessions.values()]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, maxSessions)
      .map((item) => item.id));
    for (const id of sessions.keys()) if (!keep.has(id)) sessions.delete(id);
  }

  function persistSessions() {
    trimSessions();
    const snapshot = [...sessions.values()];
    sessionWrite = sessionWrite
      .then(() => storage.set("sessions", snapshot))
      .catch((error) => log(`session cache write failed: ${String(error)}`));
    return sessionWrite;
  }

  async function discover() {
    if (typeof discoverSessions !== "function") return false;
    try {
      const payload = await discoverSessions();
      const list = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
      let found = false;
      for (const item of Array.isArray(list) ? list : []) {
        if (item && typeof item.id === "string" && !item.parentID && !sessions.has(item.id)) {
          remember(item);
          found = true;
        }
      }
      if (found) await persistSessions();
      return found;
    } catch (error) {
      await log(`session discovery failed: ${String(error)}`);
      return false;
    }
  }

  async function initialize() {
    const cachedSessions = await storage.get("sessions");
    if (Array.isArray(cachedSessions)) {
      for (const item of cachedSessions) {
        if (item && typeof item.id === "string" && !item.id.startsWith("v2-plugin:"))
          sessions.set(item.id, item);
      }
      trimSessions();
    }
    await discover();
  }

  function remember(info) {
    if (!info?.id || info.parentID) return;
    sessions.set(info.id, {
      id: info.id,
      title: info.title || `Session ${String(info.id).slice(0, 8)}`,
      directory: info.location?.directory || info.directory || directory,
      status: "open",
      updatedAt: info.time?.updated || info.time?.created || Date.now()
    });
  }

  function forget(sessionID) {
    const existed = sessions.delete(sessionID);
    for (const [tabId, claim] of claims)
      if (claim.sessionId === sessionID) claims.delete(tabId);
    if (getActiveSessionId() === sessionID) clearActiveSession();
    return existed;
  }

  async function refreshSession(sessionID) {
    try {
      const info = await sessionApi.get({ sessionID });
      remember(info);
      return info;
    } catch (error) {
      if (isSessionNotFound(error) && forget(sessionID)) await persistSessions();
      return null;
    }
  }

  async function revalidateSessions() {
    await discover();
    const ids = [...sessions.keys()];
    if (!ids.length) return;
    let changed = false;
    await Promise.all(ids.map(async (sessionID) => {
      try {
        const info = await sessionApi.get({ sessionID });
        if (!info || info.parentID) {
          if (forget(sessionID)) changed = true;
          activities.delete(sessionID);
          return;
        }
        remember(info);
      } catch (error) {
        if (isSessionNotFound(error)) {
          if (forget(sessionID)) changed = true;
          activities.delete(sessionID);
        }
      }
    }));
    if (changed) await persistSessions();
  }

  function sessionIdOf(value) {
    if (!value) return null;
    if (typeof value === "string") return value;
    if (typeof value.id === "string") return value.id;
    if (typeof value.sessionID === "string") return value.sessionID;
    if (typeof value.sessionId === "string") return value.sessionId;
    if (value.data) return sessionIdOf(value.data);
    return null;
  }

  async function ensureTargetSession(parentSessionId, mode) {
    if (mode !== "fork" && mode !== "subagent") throw httpError(400, "mode must be fork or subagent");
    const parent = await refreshSession(parentSessionId);
    if (!parent || parent.parentID) throw httpError(404, "Parent session is closed or not available");
    const parentTitle = parent.title || parentSessionId.slice(0, 8);
    const title = mode === "fork"
      ? `Anno Pro Max fork · ${parentTitle}`.slice(0, 120)
      : `Anno Pro Max sub · ${parentTitle}`.slice(0, 120);
    const targetDirectory = parent.location?.directory || parent.directory || directory;
    let created = null;
    if (mode === "fork") {
      if (typeof sessionApi.fork === "function") {
        created = await sessionApi.fork({ sessionID: parentSessionId, title });
      } else if (typeof sessionApi.create === "function") {
        created = await sessionApi.create({ title, directory: targetDirectory, location: { directory: targetDirectory } });
      } else {
        throw httpError(501, "This OpenCode version cannot create fork sessions from the plugin");
      }
    } else if (typeof sessionApi.create === "function") {
      created = await sessionApi.create({
        title,
        directory: targetDirectory,
        location: { directory: targetDirectory },
        parentID: parentSessionId,
        parentId: parentSessionId
      });
    } else if (typeof sessionApi.spawn === "function") {
      created = await sessionApi.spawn({ sessionID: parentSessionId, title });
    } else if (typeof sessionApi.child === "function") {
      created = await sessionApi.child({ sessionID: parentSessionId, title });
    } else {
      throw httpError(501, "This OpenCode version cannot create subagent sessions from the plugin");
    }
    const sessionID = sessionIdOf(created);
    if (!sessionID) throw httpError(500, "OpenCode did not return a session id");
    try {
      const info = await sessionApi.get({ sessionID });
      if (mode === "fork") remember(info || { id: sessionID, title, location: { directory: targetDirectory } });
      else if (info && !info.parentID) sessions.delete(sessionID);
    } catch {
      if (mode === "fork") remember({ id: sessionID, title, location: { directory: targetDirectory }, time: { created: Date.now() } });
    }
    if (mode === "fork") await persistSessions();
    return sessionID;
  }

  return {
    sessions,
    initialize,
    remember,
    forget,
    refreshSession,
    revalidateSessions,
    ensureTargetSession,
    persistSessions,
    waitForWrites: () => sessionWrite
  };
}
