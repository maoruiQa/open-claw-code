import { createId } from "../shared/id.js"
import type { SessionRecord, TaskEnvelope } from "../shared/types.js"

export class SessionStore {
  private readonly sessions = new Map<string, SessionRecord>()
  private readonly sessionsByExternalThread = new Map<string, string>()
  private readonly tasks = new Map<string, TaskEnvelope>()

  ensureSession(
    sessionId: string,
    source: SessionRecord["source"],
    externalThreadId?: string,
  ): SessionRecord {
    const existing = this.sessions.get(sessionId)
    if (existing) {
      existing.updatedAt = new Date().toISOString()
      if (!existing.externalThreadId && externalThreadId) {
        existing.externalThreadId = externalThreadId
        this.sessionsByExternalThread.set(externalThreadId, existing.id)
      }
      return existing
    }

    const session: SessionRecord = {
      id: sessionId,
      source,
      externalThreadId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      taskIds: [],
    }
    this.sessions.set(session.id, session)
    if (externalThreadId) {
      this.sessionsByExternalThread.set(externalThreadId, session.id)
    }
    return session
  }

  openSession(source: SessionRecord["source"], externalThreadId?: string): SessionRecord {
    if (externalThreadId) {
      const existingId = this.sessionsByExternalThread.get(externalThreadId)
      if (existingId) {
        const existing = this.sessions.get(existingId)
        if (existing) {
          existing.updatedAt = new Date().toISOString()
          return existing
        }
      }
    }

    const session: SessionRecord = {
      id: createId("session"),
      source,
      externalThreadId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      taskIds: [],
    }
    this.sessions.set(session.id, session)
    if (externalThreadId) {
      this.sessionsByExternalThread.set(externalThreadId, session.id)
    }
    return session
  }

  deleteSession(sessionId: string): void {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return
    }
    this.sessions.delete(sessionId)
    if (session.externalThreadId) {
      this.sessionsByExternalThread.delete(session.externalThreadId)
    }
    for (const taskId of session.taskIds) {
      this.tasks.delete(taskId)
    }
  }

  addTask(task: TaskEnvelope): void {
    const session = this.sessions.get(task.sessionId)
    if (!session) {
      throw new Error(`Unknown session: ${task.sessionId}`)
    }
    session.taskIds.push(task.id)
    session.updatedAt = new Date().toISOString()
    this.tasks.set(task.id, task)
  }

  updateTask(taskId: string, update: Partial<TaskEnvelope>): TaskEnvelope {
    const current = this.tasks.get(taskId)
    if (!current) {
      throw new Error(`Unknown task: ${taskId}`)
    }
    const next: TaskEnvelope = {
      ...current,
      ...update,
      updatedAt: new Date().toISOString(),
    }
    this.tasks.set(taskId, next)
    return next
  }

  getTask(taskId: string): TaskEnvelope | undefined {
    return this.tasks.get(taskId)
  }

  getSession(sessionId: string): SessionRecord | undefined {
    return this.sessions.get(sessionId)
  }

  listSessionTasks(sessionId: string): TaskEnvelope[] {
    return Array.from(this.tasks.values()).filter((task) => task.sessionId === sessionId)
  }
}
