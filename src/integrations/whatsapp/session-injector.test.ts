import { describe, expect, test, vi } from "vitest"
import type { PluginInput } from "@opencode-ai/plugin"

import { createDefaultConfig } from "../../shared/default-config.js"
import { InMemoryWhatsAppWebBridge } from "./web-bridge.js"
import { WhatsAppNotifier } from "./notifier.js"
import { WhatsAppPolicy } from "./policy.js"
import { WhatsAppReceiveBindings } from "./receive-bindings.js"
import { WhatsAppInjectedRequestStore } from "./request-store.js"
import { WhatsAppSessionInjector } from "./session-injector.js"

function createInjectorTestContext() {
  const config = createDefaultConfig()
  config.whatsapp.allowedSenders = ["self@c.us"]

  const bindings = new WhatsAppReceiveBindings()
  const requestStore = new WhatsAppInjectedRequestStore()
  const bridge = new InMemoryWhatsAppWebBridge(config.whatsapp)
  const notifier = new WhatsAppNotifier(bridge, new WhatsAppPolicy(config.whatsapp))

  let injectedPart: any
  const promptAsync = vi.fn(async (options: any) => {
    injectedPart = options.body.parts[0]
  })
  const messages = vi.fn(async () => ({
    data: [
      {
        info: { id: "user-1", role: "user" },
        parts: [injectedPart],
      },
    ],
  }))

  const client = {
    session: {
      promptAsync,
      messages,
    },
  } as unknown as PluginInput["client"]

  const injector = new WhatsAppSessionInjector(
    client,
    new WhatsAppPolicy(config.whatsapp),
    notifier,
    bindings,
    requestStore,
  )

  return { bindings, bridge, promptAsync, messages, injector }
}

describe("whatsapp session injector", () => {
  test("injects inbound whatsapp messages into the bound session and sends start and finish replies", async () => {
    const { bindings, bridge, promptAsync, injector } = createInjectorTestContext()
    bindings.bind("session-a", "default")

    const result = await injector.handleInboundMessage({
      accountId: "default",
      messageId: "wa-1",
      sender: "self@c.us",
      chatId: "self-chat",
      body: "build the feature",
      receivedAt: "2026-03-16T10:00:00.000Z",
      pushName: "Self",
    })

    expect(result).toEqual({ accepted: true })
    expect(promptAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: "session-a" },
      }),
    )
    expect(promptAsync.mock.calls[0]?.[0].body.parts[0].text).toContain("[source:whatsapp account:default chat:self-chat]")
    expect(promptAsync.mock.calls[0]?.[0].body.parts[0].text).toContain("build the feature")
    expect(bridge.sentMessages[0]).toEqual({
      accountId: "default",
      chatId: "self-chat",
      text: "好的，我开始处理了。",
    })

    await injector.notifyCompletedByUserMessageId("user-1")

    expect(bridge.sentMessages[1]).toEqual({
      accountId: "default",
      chatId: "self-chat",
      text: "已经处理完了，等你回来验收。",
    })
  })

  test("ignores inbound messages for accounts that are not receive-enabled", async () => {
    const { bridge, promptAsync, injector } = createInjectorTestContext()

    const result = await injector.handleInboundMessage({
      accountId: "default",
      messageId: "wa-1",
      sender: "self@c.us",
      chatId: "self-chat",
      body: "build the feature",
      receivedAt: "2026-03-16T10:00:00.000Z",
      pushName: "Self",
    })

    expect(result).toEqual({ accepted: false, reason: "unbound" })
    expect(promptAsync).not.toHaveBeenCalled()
    expect(bridge.sentMessages).toHaveLength(0)
  })
})
