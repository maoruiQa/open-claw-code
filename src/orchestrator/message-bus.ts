import { createId } from "../shared/id.js"
import type { AgentName, PeerMessageEnvelope } from "../shared/types.js"
import { ExecutionPolicy } from "./execution-policy.js"

export interface CreatePeerMessageInput {
  fromAgent: AgentName
  toAgent: AgentName
  type: PeerMessageEnvelope["type"]
  summary: string
  payload: string
  threadId: string
  correlationId?: string
  taskId?: string
  artifactRefs?: string[]
  priority?: PeerMessageEnvelope["priority"]
}

export class PeerMessageBus {
  private readonly messages = new Map<string, PeerMessageEnvelope>()

  constructor(private readonly policy: ExecutionPolicy) {}

  send(input: CreatePeerMessageInput): PeerMessageEnvelope {
    this.policy.assertPeerMessage({
      fromAgent: input.fromAgent,
      toAgent: input.toAgent,
      type: input.type,
    })

    const message: PeerMessageEnvelope = {
      messageId: createId("msg"),
      threadId: input.threadId,
      taskId: input.taskId,
      correlationId: input.correlationId ?? createId("corr"),
      fromAgent: input.fromAgent,
      toAgent: input.toAgent,
      type: input.type,
      priority: input.priority ?? "normal",
      summary: input.summary,
      payload: input.payload,
      artifactRefs: input.artifactRefs ?? [],
      createdAt: new Date().toISOString(),
      status: "pending",
    }
    this.messages.set(message.messageId, message)
    return message
  }

  readInbox(agentName: AgentName): PeerMessageEnvelope[] {
    return Array.from(this.messages.values()).filter(
      (message) => message.toAgent === agentName && message.status === "pending",
    )
  }

  acknowledge(messageId: string): PeerMessageEnvelope {
    const current = this.messages.get(messageId)
    if (!current) {
      throw new Error(`Unknown message: ${messageId}`)
    }
    const next: PeerMessageEnvelope = {
      ...current,
      status: "acknowledged",
    }
    this.messages.set(messageId, next)
    return next
  }
}
