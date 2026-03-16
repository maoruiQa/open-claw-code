import { describe, expect, test } from "vitest"

import { isWhatsAppGroupJid, jidToE164, normalizeWhatsAppTarget } from "./normalize.js"

describe("whatsapp normalize", () => {
  test("normalizes direct targets into user jids", () => {
    expect(normalizeWhatsAppTarget("+15551234567")).toBe("15551234567@s.whatsapp.net")
    expect(normalizeWhatsAppTarget("15551234567:0@s.whatsapp.net")).toBe("15551234567@s.whatsapp.net")
  })

  test("keeps group jids intact", () => {
    expect(normalizeWhatsAppTarget("120363401234567890@g.us")).toBe("120363401234567890@g.us")
    expect(isWhatsAppGroupJid("120363401234567890@g.us")).toBe(true)
  })

  test("converts a user jid back to e164", () => {
    expect(jidToE164("15551234567@s.whatsapp.net")).toBe("+15551234567")
  })
})
