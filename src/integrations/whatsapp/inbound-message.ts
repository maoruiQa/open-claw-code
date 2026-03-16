export interface WhatsAppInboundMessage {
  accountId: string
  messageId: string
  sender: string
  chatId: string
  body: string
  receivedAt: string
  pushName?: string
}

function readTextContent(message: Record<string, any> | undefined): string {
  if (!message) {
    return ""
  }

  return (
    message.conversation ??
    message.extendedTextMessage?.text ??
    message.imageMessage?.caption ??
    message.videoMessage?.caption ??
    message.documentMessage?.caption ??
    message.ephemeralMessage?.message?.conversation ??
    message.ephemeralMessage?.message?.extendedTextMessage?.text ??
    ""
  )
}

export function toInboundMessage(raw: any, accountId: string): WhatsAppInboundMessage | null {
  const key = raw?.key
  if (!key || key.fromMe) {
    return null
  }

  const chatId = typeof key.remoteJid === "string" ? key.remoteJid : ""
  const sender = typeof key.participant === "string" ? key.participant : chatId
  const body = readTextContent(raw?.message).trim()
  if (!chatId || !sender || !body) {
    return null
  }

  const timestampSeconds =
    typeof raw?.messageTimestamp === "number"
      ? raw.messageTimestamp
      : Number(raw?.messageTimestamp?.low ?? 0)

  return {
    accountId,
    messageId: typeof key.id === "string" ? key.id : "",
    sender,
    chatId,
    body,
    receivedAt: new Date((timestampSeconds || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    pushName: typeof raw?.pushName === "string" ? raw.pushName : undefined,
  }
}
