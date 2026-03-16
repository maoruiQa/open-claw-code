import { describe, expect, test } from "vitest"

import { WhatsAppPolicy } from "./policy.js"

describe("whatsapp policy", () => {
  test("redacts secrets and keeps updates concise", () => {
    const policy = new WhatsAppPolicy({
      enabled: true,
      allowedSenders: [],
      suppressExecutionTrace: true,
      authDir: ".opencode/whatsapp-session",
      printQrInTerminal: false,
      defaultTarget: undefined,
      browserLabel: ["Open Coding Claw", "plugin", "0.1.0"],
      defaultAccount: "default",
      accounts: {},
    })

    expect(
      policy.formatNotification({
        type: "blocked",
        summary: "Need token sk-secretsecretsecretsecret to continue.",
      }),
    ).toContain("[redacted]")
  })

  test("enforces allowed senders when configured", () => {
    const policy = new WhatsAppPolicy({
      enabled: true,
      allowedSenders: ["trusted@c.us"],
      suppressExecutionTrace: true,
      authDir: ".opencode/whatsapp-session",
      printQrInTerminal: false,
      defaultTarget: undefined,
      browserLabel: ["Open Coding Claw", "plugin", "0.1.0"],
      defaultAccount: "default",
      accounts: {},
    })

    expect(() => policy.assertAllowedSender("unknown@c.us")).toThrow(
      "Unauthorized WhatsApp sender: unknown@c.us",
    )
  })

  test("accepts normalized e164 and jid variants", () => {
    const policy = new WhatsAppPolicy({
      enabled: true,
      allowedSenders: ["+15551234567"],
      suppressExecutionTrace: true,
      authDir: ".opencode/whatsapp-session",
      printQrInTerminal: false,
      defaultTarget: undefined,
      browserLabel: ["Open Coding Claw", "plugin", "0.1.0"],
      defaultAccount: "default",
      accounts: {},
    })

    expect(() => policy.assertAllowedSender("15551234567@s.whatsapp.net")).not.toThrow()
  })
})
