import { createId } from "../../shared/id.js"
import type { WhatsAppInjectedRequest } from "../../shared/types.js"

export class WhatsAppInjectedRequestStore {
  private readonly byRequestId = new Map<string, WhatsAppInjectedRequest>()
  private readonly byUserMessageId = new Map<string, string>()

  create(input: Omit<WhatsAppInjectedRequest, "requestId" | "startedAckSent" | "completedAckSent" | "status">) {
    const request: WhatsAppInjectedRequest = {
      ...input,
      requestId: createId("wa_req"),
      startedAckSent: false,
      completedAckSent: false,
      status: "accepted",
    }
    this.byRequestId.set(request.requestId, request)
    return request
  }

  markStarted(requestId: string): WhatsAppInjectedRequest {
    const request = this.require(requestId)
    if (request.startedAckSent) {
      return request
    }
    request.startedAckSent = true
    return request
  }

  attachUserMessageId(requestId: string, userMessageId: string): WhatsAppInjectedRequest {
    const request = this.require(requestId)
    request.userMessageId = userMessageId
    this.byUserMessageId.set(userMessageId, requestId)
    return request
  }

  completeByUserMessageId(userMessageId: string): WhatsAppInjectedRequest | undefined {
    const requestId = this.byUserMessageId.get(userMessageId)
    if (!requestId) {
      return undefined
    }
    return this.completeByRequestId(requestId)
  }

  completeOldestPendingForSession(sessionId: string): WhatsAppInjectedRequest | undefined {
    const candidates = Array.from(this.byRequestId.values())
      .filter((request) => request.sessionId === sessionId && !request.completedAckSent)
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
    const request = candidates[0]
    if (!request) {
      return undefined
    }
    return this.completeByRequestId(request.requestId)
  }

  failByRequestId(requestId: string): void {
    const request = this.require(requestId)
    request.status = "failed"
  }

  clearSession(sessionId: string): void {
    for (const request of Array.from(this.byRequestId.values())) {
      if (request.sessionId !== sessionId) {
        continue
      }
      if (request.userMessageId) {
        this.byUserMessageId.delete(request.userMessageId)
      }
      this.byRequestId.delete(request.requestId)
    }
  }

  private completeByRequestId(requestId: string): WhatsAppInjectedRequest | undefined {
    const request = this.require(requestId)
    if (request.completedAckSent || request.status === "failed") {
      return undefined
    }
    request.status = "completed"
    request.completedAckSent = true
    return request
  }

  private require(requestId: string): WhatsAppInjectedRequest {
    const request = this.byRequestId.get(requestId)
    if (!request) {
      throw new Error(`Unknown WhatsApp injected request: ${requestId}`)
    }
    return request
  }
}
