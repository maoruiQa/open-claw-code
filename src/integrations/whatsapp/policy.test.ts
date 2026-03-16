import { describe, expect, test } from "vitest"

import { createDefaultConfig } from "../../shared/default-config.js"
import { WhatsAppPolicy } from "./policy.js"

describe("whatsapp policy", () => {
  test("redacts secrets and keeps updates concise", () => {
    const config = createDefaultConfig()
    const policy = new WhatsAppPolicy(config.whatsapp)

    expect(
      policy.formatNotification({
        type: "blocked",
        summary: "Need token sk-secretsecretsecretsecret to continue.",
      }),
    ).toContain("[redacted]")
  })

  test("enforces allowed senders when configured", () => {
    const config = createDefaultConfig()
    config.whatsapp.allowedSenders = ["trusted@c.us"]
    const policy = new WhatsAppPolicy(config.whatsapp)

    expect(() => policy.assertAllowedSender("unknown@c.us")).toThrow(
      "Unauthorized WhatsApp sender: unknown@c.us",
    )
  })

  test("accepts normalized e164 and jid variants", () => {
    const config = createDefaultConfig()
    config.whatsapp.allowedSenders = ["+15551234567"]
    const policy = new WhatsAppPolicy(config.whatsapp)

    expect(() => policy.assertAllowedSender("15551234567@s.whatsapp.net")).not.toThrow()
  })
})
