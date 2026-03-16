import { redactSecrets } from "../../shared/redaction.js"
import type { NotificationEvent, OpenCodingClawConfig } from "../../shared/types.js"
import { resolveWhatsAppAccount } from "./accounts.js"
import { jidToE164, normalizeWhatsAppTarget } from "./normalize.js"

export class WhatsAppPolicy {
  constructor(
    private readonly config: OpenCodingClawConfig["whatsapp"],
    private readonly extraAllowedSenders?: (accountId?: string) => string[],
  ) {}

  assertAllowedSender(sender: string, accountId?: string): void {
    const allowedSenders = [
      ...resolveWhatsAppAccount(this.config, accountId).allowedSenders,
      ...(this.extraAllowedSenders?.(accountId) ?? []),
    ]
    if (allowedSenders.length === 0) {
      return
    }

    const normalizedSender = normalizeWhatsAppTarget(sender) ?? sender.trim()
    const normalizedSenderE164 = jidToE164(normalizedSender)
    const allowed = allowedSenders.some((entry) => {
      const normalizedEntry = normalizeWhatsAppTarget(entry) ?? entry.trim()
      return (
        normalizedEntry === normalizedSender ||
        (normalizedSenderE164 !== null && jidToE164(normalizedEntry) === normalizedSenderE164) ||
        normalizedEntry === "*"
      )
    })

    if (!allowed) {
      throw new Error(`Unauthorized WhatsApp sender: ${sender}`)
    }
  }

  formatNotification(event: NotificationEvent): string {
    const summary = redactSecrets(event.summary.trim())
    switch (event.type) {
      case "acknowledged":
        return summary || "好的，我开始处理了。"
      case "blocked":
        return summary ? `遇到一点问题，需要你补充：${summary}` : "遇到一点问题，需要你补充。"
      case "completed":
        return summary || "已经处理完了，等你回来验收。"
      case "milestone":
      default:
        return summary
    }
  }
}
