import { randomUUID } from "node:crypto"
import { appendFile, chmod, lstat, mkdir, readdir, stat, unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"
import { pathToFileURL } from "node:url"
import { createServer } from "node:http"
import { IMAGE_TYPES, annotationPrompt, filenamePart, httpError, imageData, isSessionNotFound } from "./contracts.js"
import { createHttpHandler } from "./http-handler.js"
import { createSessionService } from "./session-service.js"
import { createActivityService } from "./activity-service.js"
import { createAnnotationService } from "./annotation-service.js"

const APP_ID = "opencode-chrome-annotation"
const PORT_START = 39240
const PORT_END = 39260
const HOST = "127.0.0.1"
const CLAIM_TTL_MS = 5 * 60 * 1000
const BODY_LIMIT = 18 * 1024 * 1024
const MAX_SESSIONS = 200
const SCREENSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const CLOSE_GRACE_MS = 2000
export default {
  id: "opencode.chrome-annotation-v2",
  async setup(ctx) {
    const uid = typeof process.getuid === "function" ? process.getuid() : "user"
    const runtimeDir = join(process.env.XDG_RUNTIME_DIR || tmpdir(), `opencode-chrome-annotation-v2-${uid}`)
    const annotationDir = join(runtimeDir, "annotations")
    const logPath = join(runtimeDir, "plugin.log")
    const claims = new Map()
    const activities = new Map()
    const activityStreams = new Map()
    const activityInstanceId = randomUUID()
    const controller = new AbortController()
    let activeSessionID
    let lastAnnotation
    let extensionVersion
    let port
    let server

    await mkdir(annotationDir, { recursive: true, mode: 0o700 })
    const runtimeStat = await lstat(runtimeDir)
    if (runtimeStat.isSymbolicLink() || !runtimeStat.isDirectory()) throw new Error(`Unsafe runtime directory: ${runtimeDir}`)
    if (typeof process.getuid === "function" && runtimeStat.uid !== process.getuid()) {
      throw new Error(`Runtime directory is not owned by the current user: ${runtimeDir}`)
    }
    await chmod(runtimeDir, 0o700)
    await chmod(annotationDir, 0o700).catch(() => {})
    const log = async (message) => appendFile(logPath, `[${new Date().toISOString()}] ${message}\n`).catch(() => {})
    const activityService = createActivityService({ activities, activityStreams, claims, instanceId: activityInstanceId })
    const { setActivity, activityFor, applyExecutionEvent } = activityService
    const sessionService = createSessionService({
      storage: ctx.storage,
      sessionApi: ctx.session,
      directory: ctx.location.directory,
      claims,
      activities,
      maxSessions: MAX_SESSIONS,
      isSessionNotFound,
      httpError,
      log,
      getActiveSessionId: () => activeSessionID,
      clearActiveSession: () => { activeSessionID = undefined },
      discoverSessions: typeof ctx.session?.list === "function"
        ? async () => ctx.session.list({ order: "desc", limit: MAX_SESSIONS })
        : undefined
    })
    const { sessions, remember, forget, refreshSession, revalidateSessions, ensureTargetSession, persistSessions } = sessionService
    await sessionService.initialize()
    const pruneScreenshots = async () => {
      const cutoff = Date.now() - SCREENSHOT_MAX_AGE_MS
      for (const name of await readdir(annotationDir)) {
        const filePath = join(annotationDir, name)
        const info = await stat(filePath)
        if (info.isFile() && info.mtimeMs < cutoff) await unlink(filePath)
      }
    }
    void pruneScreenshots().catch(() => {})
    const listClaims = () => {
      const cutoff = Date.now() - CLAIM_TTL_MS
      for (const [tabId, claim] of claims) {
        if (Date.parse(claim.lastSeenAt) < cutoff) claims.delete(tabId)
      }
      return [...claims.entries()].map(([tabId, claim]) => ({ tabId, ...claim })).sort((a, b) => a.tabId - b.tabId)
    }
    const status = () => ({
      app: APP_ID,
      version: `opencode-annotate-v2/${ctx.app.version}`,
      instanceId: `plugin:v2:${uid}:${port || "starting"}`,
      sessionId: `plugin:v2:${uid}:${port || "starting"}`,
      opencodeSessionId: activeSessionID || null,
      directory: ctx.location.directory,
      runtimeBaseDir: runtimeDir,
      annotationDir,
      logPath,
      server: { status: server ? "listening" : "starting", host: HOST, port: port || null },
      port: port || null,
      lastExtensionVersion: extensionVersion || null,
      claimTtlMs: CLAIM_TTL_MS,
      claims: listClaims(),
      activities: [...activities.values()].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 20),
      lastAnnotation: lastAnnotation || null,
    })
    const annotationService = createAnnotationService({
      sessionApi: ctx.session,
      refreshSession,
      promptText: annotationPrompt,
      buildFiles: async (annotation) => {
        const files = []
        const images = Array.isArray(annotation.attachment)
          ? annotation.attachment
          : [{ dataUrl: annotation.attachment }]
        for (const { dataUrl, number } of [{ dataUrl: annotation.screenshot?.dataUrl }, ...images]) {
          if (!dataUrl) continue
          const { mime, bytes } = imageData(dataUrl)
          const filename = `${Date.now()}-${randomUUID().slice(0, 8)}-${filenamePart(annotation.page?.title || annotation.element?.tag)}.${IMAGE_TYPES[mime]}`
          const filePath = join(annotationDir, filename)
          await writeFile(filePath, bytes, { mode: 0o600 })
          files.push({
            uri: pathToFileURL(filePath).href,
            name: Number.isSafeInteger(number) ? `IMG #${number}.${IMAGE_TYPES[mime]}` : filename
          })
        }
        return files
      },
      activityFor,
      setActivity,
      setLastAnnotation: (annotation) => { lastAnnotation = annotation; }
    })
    const { submitAnnotation } = annotationService

    const handle = createHttpHandler({
      host: HOST,
      getPort: () => port,
      bodyLimit: BODY_LIMIT,
      status,
      sessions,
      claims,
      activities,
      activityStreams,
      activityInstanceId,
      getActiveSessionID: () => activeSessionID,
      getExtensionVersion: () => extensionVersion,
      setExtensionVersion: (value) => { extensionVersion = value; },
      revalidateSessions,
      refreshSession,
      activityFor,
      listClaims,
      submitAnnotation,
      ensureTargetSession,
      permissionService: ctx.permission,
      removeSession: typeof ctx.session.remove === "function"
        ? (input) => ctx.session.remove(input)
        : undefined,
      forget,
      persistSessions,
      log
    });

    await ctx.session.hook("prompt", async (event) => {
      const sessionID = event.sessionID
      const previous = activeSessionID
      activeSessionID = sessionID
      refreshSession(sessionID)
        .then((info) => {
          if (info?.parentID && activeSessionID === sessionID) activeSessionID = previous
          return persistSessions()
        })
        .catch((error) => log(`prompt hook refresh failed: ${String(error)}`))
    })
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "chrome_status",
        description: "Report Anno Pro Max server, session, tab claims, and last annotation status.",
        input: { type: "object", properties: {}, additionalProperties: false },
        execute: async () => ({ content: JSON.stringify(status(), null, 2) }),
      })
    })

    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          if (event.type === "session.created") {
            const data = event.data
            if (data.location?.directory && data.location.directory !== ctx.location.directory) continue
            remember({ id: data.sessionID, parentID: data.parentID, title: data.title, location: data.location, time: { created: event.created } })
            await persistSessions()
          } else if (event.type === "session.renamed") {
            const session = sessions.get(event.data.sessionID)
            if (session) session.title = event.data.title
            await persistSessions()
          } else if (event.type === "session.deleted") {
            forget(event.data.sessionID)
            activities.delete(event.data.sessionID)
            await persistSessions()
          } else {
            applyExecutionEvent(event)
          }
        }
      } catch (error) {
        if (!controller.signal.aborted) await log(`event subscription failed: ${String(error)}`)
      }
    })()

    for (let candidate = PORT_START; candidate <= PORT_END; candidate++) {
      const candidateServer = createServer(handle)
      const listening = await new Promise((resolve) => {
        const onError = () => resolve(false)
        candidateServer.once("error", onError)
        candidateServer.listen(candidate, HOST, () => {
          candidateServer.off("error", onError)
          resolve(true)
        })
      })
      if (!listening) continue
      server = candidateServer
      port = candidate
      break
    }
    if (!server) throw new Error(`Could not bind Chrome annotation server on ${HOST}:${PORT_START}-${PORT_END}`)
    server.on("error", (error) => void log(`server error: ${String(error)}`))
    await log(`V2 annotation server listening on ${HOST}:${port}`)

    let closing
    return () => {
      closing ??= (async () => {
        controller.abort()
        for (const stream of activityStreams.keys()) stream.end()
        await new Promise((resolve) => {
          const timer = setTimeout(() => server.closeAllConnections(), CLOSE_GRACE_MS)
          server.close(() => {
            clearTimeout(timer)
            resolve()
          })
        })
        await sessionService.waitForWrites()
      })()
      return closing
    }
  },
}
