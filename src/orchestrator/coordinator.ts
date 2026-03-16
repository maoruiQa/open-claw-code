import { createId } from "../shared/id.js"
import type {
  AgentName,
  NotificationEvent,
  TaskClass,
  TaskContract,
  TaskEnvelope,
} from "../shared/types.js"
import { WhatsAppNotifier } from "../integrations/whatsapp/notifier.js"
import { PeerMessageBus } from "./message-bus.js"
import { ExecutionPolicy } from "./execution-policy.js"
import { SessionStore } from "./session-store.js"
import { TaskRouter } from "./task-router.js"

export interface DelegateTaskInput {
  sessionId: string
  taskClass: TaskClass
  contract: TaskContract
  requestedBy: AgentName
  preferredAgent?: AgentName
  runInBackground?: boolean
  parentTaskId?: string
}

export class ClawCoordinator {
  constructor(
    private readonly router: TaskRouter,
    private readonly policy: ExecutionPolicy,
    private readonly sessionStore: SessionStore,
    private readonly messageBus: PeerMessageBus,
    private readonly notifier: WhatsAppNotifier,
  ) {}

  delegateTask(input: DelegateTaskInput): TaskEnvelope {
    const assignedAgent = this.router.route(input.taskClass, input.preferredAgent)

    if (assignedAgent === "claw-master" && input.taskClass !== "review") {
      throw new Error("claw-master is coordination-only and cannot take implementation tasks.")
    }

    if (input.taskClass === "frontend" || input.taskClass === "backend") {
      this.policy.assertCapability(assignedAgent, "write-repo")
    }

    const task: TaskEnvelope = {
      id: createId("task"),
      sessionId: input.sessionId,
      taskClass: input.taskClass,
      assignedAgent,
      requestedBy: input.requestedBy,
      preferredAgent: input.preferredAgent,
      status: "queued",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      runInBackground: input.runInBackground ?? true,
      contract: input.contract,
      parentTaskId: input.parentTaskId,
    }

    this.sessionStore.addTask(task)
    return task
  }

  sendPeerMessage(input: Parameters<PeerMessageBus["send"]>[0]) {
    return this.messageBus.send(input)
  }

  requestReview(taskId: string, sessionId: string, requestedBy: AgentName, summary: string): TaskEnvelope {
    const parent = this.sessionStore.getTask(taskId)
    if (!parent) {
      throw new Error(`Cannot request review for unknown task: ${taskId}`)
    }

    return this.delegateTask({
      sessionId,
      taskClass: "review",
      requestedBy,
      preferredAgent: "review-agent",
      parentTaskId: taskId,
      runInBackground: false,
      contract: {
        goal: `Review task ${taskId}`,
        scope: [summary],
        constraints: ["Focus on risks, regressions, and verification gaps."],
        doneDefinition: ["Report findings or explicitly state no findings."],
        deliverables: ["Review summary"],
        verification: ["Cross-check task contract against produced artifacts."],
      },
    })
  }

  updateTaskStatus(taskId: string, status: TaskEnvelope["status"]): TaskEnvelope {
    return this.sessionStore.updateTask(taskId, { status })
  }

  previewNotification(event: NotificationEvent): string {
    return this.notifier.preview(event)
  }

  async sendNotification(
    params: { chatId: string; accountId?: string; event: NotificationEvent },
  ): Promise<string> {
    return this.notifier.send(params)
  }
}
