import type { PluginInput } from "@opencode-ai/plugin"
import type { Part } from "@opencode-ai/sdk"

import type { WhatsAppOriginMetadata } from "../../shared/types.js"
import type { WhatsAppInboundMessage } from "./inbound-message.js"
import { WhatsAppNotifier } from "./notifier.js"
import { WhatsAppPairingService } from "./pairing-service.js"
import { WhatsAppPolicy } from "./policy.js"
import { WhatsAppReceiveBindings } from "./receive-bindings.js"
import { WhatsAppInjectedRequestStore } from "./request-store.js"

const WHATSAPP_METADATA_KEY = "openCodingClaw"
const SESSION_MESSAGES_POLL_LIMIT = 40
const SESSION_MESSAGES_POLL_ATTEMPTS = 12
const SESSION_MESSAGES_POLL_DELAY_MS = 250

type PluginClient = PluginInput["client"]

type WhatsAppPartMetadata = {
  channel: "whatsapp"
  requestId: string
  origin: WhatsAppOriginMetadata
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function readMetadata(part: Part): WhatsAppPartMetadata | undefined {
  if (part.type !== "text" || !isRecord(part.metadata)) {
    return undefined
  }

  const payload = part.metadata[WHATSAPP_METADATA_KEY]
  if (!isRecord(payload)) {
    return undefined
  }

  const channel = payload.channel
  const requestId = payload.requestId
  const origin = payload.origin
  if (channel !== "whatsapp" || typeof requestId !== "string" || !isRecord(origin)) {
    return undefined
  }

  return {
    channel: "whatsapp",
    requestId,
    origin: origin as unknown as WhatsAppOriginMetadata,
  }
}

export function extractWhatsAppOriginMetadata(parts: Part[]): WhatsAppOriginMetadata | undefined {
  for (const part of parts) {
    const metadata = readMetadata(part)
    if (metadata?.origin) {
      return metadata.origin
    }
  }
  return undefined
}

function buildVisibleTag(origin: WhatsAppOriginMetadata): string {
  return `[source:whatsapp account:${origin.accountId} chat:${origin.chatId}]`
}

export class WhatsAppSessionInjector {
  constructor(
    private readonly client: PluginClient,
    private readonly policy: WhatsAppPolicy,
    private readonly notifier: WhatsAppNotifier,
    private readonly pairingService: WhatsAppPairingService,
    private readonly bindings: WhatsAppReceiveBindings,
    private readonly requestStore: WhatsAppInjectedRequestStore,
  ) {}

  async handleInboundMessage(message: WhatsAppInboundMessage): Promise<{
    accepted: boolean
    reason?: "unbound" | "paired"
  }> {
    const pairing = await this.pairingService.tryConsumeInboundPairing(message)
    if (pairing) {
      return { accepted: false, reason: "paired" }
    }

    this.policy.assertAllowedSender(message.sender, message.accountId)

    const binding = this.bindings.getBindingForAccount(message.accountId)
    if (!binding) {
      return { accepted: false, reason: "unbound" }
    }

    const origin: WhatsAppOriginMetadata = {
      tag: "source:whatsapp",
      channel: "whatsapp",
      accountId: message.accountId,
      chatId: message.chatId,
      sender: message.sender,
      messageId: message.messageId,
      pushName: message.pushName,
      receivedAt: message.receivedAt,
      requiresWhatsappAck: true,
    }

    const request = this.requestStore.create({
      sessionId: binding.sessionId,
      accountId: message.accountId,
      chatId: message.chatId,
      originMessageId: message.messageId,
      receivedAt: message.receivedAt,
    })

    try {
      await this.client.session.promptAsync({
        path: { id: binding.sessionId },
        body: {
          parts: [
            {
              type: "text",
              text: `${buildVisibleTag(origin)}\n${message.body}`,
              metadata: {
                [WHATSAPP_METADATA_KEY]: {
                  channel: "whatsapp",
                  requestId: request.requestId,
                  origin,
                },
              },
            },
          ],
        },
        responseStyle: "data",
        throwOnError: true,
      })

      this.requestStore.markStarted(request.requestId)
      await this.notifier.send({
        chatId: message.chatId,
        accountId: message.accountId,
        event: {
          type: "acknowledged",
          summary: "",
        },
      })

      const userMessageId = await this.findInjectedUserMessageId(binding.sessionId, request.requestId)
      if (userMessageId) {
        this.requestStore.attachUserMessageId(request.requestId, userMessageId)
      }
      return { accepted: true }
    } catch (error) {
      this.requestStore.failByRequestId(request.requestId)
      await this.notifier.send({
        chatId: message.chatId,
        accountId: message.accountId,
        event: {
          type: "blocked",
          summary: error instanceof Error ? error.message : String(error),
        },
      })
      throw error
    }
  }

  async notifyCompletedByUserMessageId(userMessageId: string): Promise<boolean> {
    const request = this.requestStore.completeByUserMessageId(userMessageId)
    if (!request) {
      return false
    }

    await this.notifier.send({
      chatId: request.chatId,
      accountId: request.accountId,
      event: {
        type: "completed",
        summary: "",
      },
    })
    return true
  }

  async notifyCompletedForSessionIdle(sessionId: string): Promise<boolean> {
    const request = this.requestStore.completeOldestPendingForSession(sessionId)
    if (!request) {
      return false
    }

    await this.notifier.send({
      chatId: request.chatId,
      accountId: request.accountId,
      event: {
        type: "completed",
        summary: "",
      },
    })
    return true
  }

  clearSession(sessionId: string): void {
    this.requestStore.clearSession(sessionId)
    this.bindings.clearSession(sessionId)
  }

  private async findInjectedUserMessageId(
    sessionId: string,
    requestId: string,
  ): Promise<string | undefined> {
    for (let attempt = 0; attempt < SESSION_MESSAGES_POLL_ATTEMPTS; attempt += 1) {
      const response = await this.client.session.messages({
        path: { id: sessionId },
        query: { limit: SESSION_MESSAGES_POLL_LIMIT },
        throwOnError: true,
      })
      const messages = response.data ?? []

      for (const entry of [...messages].reverse()) {
        if (entry.info.role !== "user") {
          continue
        }

        const matched = entry.parts.some((part: Part) => readMetadata(part)?.requestId === requestId)
        if (matched) {
          return entry.info.id
        }
      }

      await sleep(SESSION_MESSAGES_POLL_DELAY_MS)
    }

    return undefined
  }
}
