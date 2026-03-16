import { describe, expect, test } from "vitest"

import { WhatsAppInjectedRequestStore } from "./request-store.js"

describe("whatsapp injected request store", () => {
  test("completes a tracked request only once", () => {
    const store = new WhatsAppInjectedRequestStore()
    const request = store.create({
      sessionId: "session-a",
      accountId: "default",
      chatId: "chat-a",
      originMessageId: "wa-1",
      receivedAt: "2026-03-16T10:00:00.000Z",
    })

    store.attachUserMessageId(request.requestId, "user-1")

    expect(store.completeByUserMessageId("user-1")?.status).toBe("completed")
    expect(store.completeByUserMessageId("user-1")).toBeUndefined()
  })

  test("uses session-idle fallback for the oldest pending request", () => {
    const store = new WhatsAppInjectedRequestStore()

    store.create({
      sessionId: "session-a",
      accountId: "default",
      chatId: "chat-a",
      originMessageId: "wa-1",
      receivedAt: "2026-03-16T10:00:00.000Z",
    })
    store.create({
      sessionId: "session-a",
      accountId: "default",
      chatId: "chat-a",
      originMessageId: "wa-2",
      receivedAt: "2026-03-16T10:01:00.000Z",
    })

    expect(store.completeOldestPendingForSession("session-a")?.originMessageId).toBe("wa-1")
    expect(store.completeOldestPendingForSession("session-a")?.originMessageId).toBe("wa-2")
    expect(store.completeOldestPendingForSession("session-a")).toBeUndefined()
  })
})
