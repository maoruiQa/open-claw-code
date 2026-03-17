import { describe, expect, test } from "vitest"

import { createOpenCodingClawCommands } from "./index.js"

describe("open coding claw commands", () => {
  test("registers whatsapp account management commands", () => {
    const commands = createOpenCodingClawCommands()

    expect(commands["claw-whatsapp-add-account"]?.template).toContain("claw_whatsapp_account_add")
    expect(commands["claw-whatsapp-bind-account"]?.template).toContain("claw_whatsapp_receive_on")
    expect(commands["claw-whatsapp-accounts"]?.description).toContain("WhatsApp accounts")
  })
})
