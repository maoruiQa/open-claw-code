import { describe, expect, test } from "vitest"

import { WhatsAppCommandInbox } from "./command-inbox.js"

describe("whatsapp command inbox", () => {
  test("queues and acknowledges commands", () => {
    const inbox = new WhatsAppCommandInbox()
    const queued = inbox.enqueue({
      sender: "15551234567@s.whatsapp.net",
      chatId: "15551234567@s.whatsapp.net",
      body: "status",
      sessionId: "session_1",
    })

    expect(inbox.listPending()).toHaveLength(1)
    expect(inbox.acknowledge(queued.inboxId).status).toBe("acknowledged")
    expect(inbox.listPending()).toHaveLength(0)
  })
})
