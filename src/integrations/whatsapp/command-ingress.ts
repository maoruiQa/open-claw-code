import type { WhatsAppCommand } from "../../shared/types.js"
import type { WhatsAppInboundMessage } from "./inbound-message.js"
import { SessionStore } from "../../orchestrator/session-store.js"
import { WhatsAppPolicy } from "./policy.js"
import { WhatsAppStateStore } from "./state-store.js"

export class WhatsAppCommandIngress {
  constructor(
    private readonly policy: WhatsAppPolicy,
    private readonly sessionStore: SessionStore,
    private readonly stateStore: WhatsAppStateStore,
  ) {}

  acceptMessage(sender: string, chatId: string, body: string, accountId?: string): WhatsAppCommand {
    this.policy.assertAllowedSender(sender, accountId)
    const externalThreadId = accountId ? `${accountId}:${chatId}` : chatId
    const session = this.sessionStore.openSession("whatsapp", this.stateStore.getOrCreateSessionId(externalThreadId))
    return {
      accountId,
      sender,
      chatId,
      body,
      sessionId: session.id,
    }
  }

  acceptInboundMessage(message: WhatsAppInboundMessage): WhatsAppCommand {
    const accepted = this.acceptMessage(
      message.sender,
      message.chatId,
      message.body,
      message.accountId,
    )
    return {
      ...accepted,
      accountId: message.accountId,
      messageId: message.messageId,
      receivedAt: message.receivedAt,
      pushName: message.pushName,
      origin: {
        tag: "source:whatsapp",
        channel: "whatsapp",
        accountId: message.accountId,
        chatId: message.chatId,
        sender: message.sender,
        messageId: message.messageId,
        pushName: message.pushName,
        receivedAt: message.receivedAt,
        requiresWhatsappAck: true,
      },
    }
  }
}
