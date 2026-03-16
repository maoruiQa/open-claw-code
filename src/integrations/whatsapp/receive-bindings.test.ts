import { describe, expect, test } from "vitest"

import { WhatsAppReceiveBindings } from "./receive-bindings.js"

describe("whatsapp receive bindings", () => {
  test("prevents the same account from being bound to two sessions", () => {
    const bindings = new WhatsAppReceiveBindings()

    bindings.bind("session-a", "default")

    expect(() => bindings.bind("session-b", "default")).toThrow(
      'WhatsApp account "default" is already bound to session "session-a".',
    )
  })

  test("allows multiple accounts on one session and unbinds selectively", () => {
    const bindings = new WhatsAppReceiveBindings()

    bindings.bind("session-a", "default")
    bindings.bind("session-a", "ops")

    expect(bindings.listBindingsForSession("session-a")).toHaveLength(2)

    const removed = bindings.unbind({ sessionId: "session-a", accountId: "ops" })

    expect(removed).toHaveLength(1)
    expect(bindings.listBindingsForSession("session-a")).toEqual([
      expect.objectContaining({ accountId: "default", sessionId: "session-a" }),
    ])
  })
})
