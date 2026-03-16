import { createId } from "../../shared/id.js"

export class WhatsAppStateStore {
  private readonly sessionByChatId = new Map<string, string>()

  getOrCreateSessionId(chatId: string): string {
    const existing = this.sessionByChatId.get(chatId)
    if (existing) {
      return existing
    }
    const sessionId = createId("wa")
    this.sessionByChatId.set(chatId, sessionId)
    return sessionId
  }
}
