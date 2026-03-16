const WHATSAPP_USER_JID_RE = /^(\d+)(?::\d+)?@s\.whatsapp\.net$/i
const WHATSAPP_GROUP_JID_RE = /^\d[\d-]*@g\.us$/i

export function isWhatsAppGroupJid(value: string): boolean {
  return WHATSAPP_GROUP_JID_RE.test(value.trim())
}

export function normalizeWhatsAppTarget(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  const withoutPrefix = trimmed.replace(/^whatsapp:/i, "").trim()
  if (WHATSAPP_GROUP_JID_RE.test(withoutPrefix)) {
    return withoutPrefix
  }

  const userMatch = withoutPrefix.match(WHATSAPP_USER_JID_RE)
  if (userMatch) {
    return `${userMatch[1]}@s.whatsapp.net`
  }

  const digits = withoutPrefix.replace(/[^\d+]/g, "")
  if (!digits) {
    return null
  }

  const normalizedDigits = digits.startsWith("+") ? digits.slice(1) : digits
  if (!/^\d+$/.test(normalizedDigits)) {
    return null
  }
  return `${normalizedDigits}@s.whatsapp.net`
}

export function jidToE164(value: string): string | null {
  const normalized = normalizeWhatsAppTarget(value)
  if (!normalized || isWhatsAppGroupJid(normalized)) {
    return null
  }
  return `+${normalized.replace(/@s\.whatsapp\.net$/i, "")}`
}
