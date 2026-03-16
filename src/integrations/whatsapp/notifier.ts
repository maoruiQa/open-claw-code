import type { NotificationEvent } from "../../shared/types.js"
import { WhatsAppPolicy } from "./policy.js"
import type { WhatsAppWebBridge } from "./web-bridge.js"

export class WhatsAppNotifier {
  constructor(
    private readonly bridge: WhatsAppWebBridge,
    private readonly policy: WhatsAppPolicy,
  ) {}

  preview(event: NotificationEvent): string {
    return this.policy.formatNotification(event)
  }

  async send(params: { chatId: string; accountId?: string; event: NotificationEvent }): Promise<string> {
    const text = this.preview(params.event)
    await this.bridge.sendMessage(params.chatId, text, params.accountId)
    return text
  }
}
