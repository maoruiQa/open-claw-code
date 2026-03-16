import { describe, expect, test } from "vitest"

import { toInboundMessage } from "./inbound-message.js"

describe("whatsapp inbound message", () => {
  test("extracts direct text messages", () => {
    const inbound = toInboundMessage(
      {
        key: {
          id: "msg-1",
          fromMe: false,
          remoteJid: "15551234567@s.whatsapp.net",
        },
        message: {
          conversation: "hello claw",
        },
        messageTimestamp: 1_700_000_000,
        pushName: "Owner",
      },
      "default",
    )

    expect(inbound).toEqual({
      accountId: "default",
      messageId: "msg-1",
      sender: "15551234567@s.whatsapp.net",
      chatId: "15551234567@s.whatsapp.net",
      body: "hello claw",
      receivedAt: new Date(1_700_000_000 * 1000).toISOString(),
      pushName: "Owner",
    })
  })

  test("ignores fromMe messages and empty bodies", () => {
    expect(
      toInboundMessage(
        {
          key: {
            id: "msg-2",
            fromMe: true,
            remoteJid: "15551234567@s.whatsapp.net",
          },
          message: {
            conversation: "ignored",
          },
        },
        "default",
      ),
    ).toBeNull()

    expect(
      toInboundMessage(
        {
          key: {
            id: "msg-3",
            fromMe: false,
            remoteJid: "15551234567@s.whatsapp.net",
          },
          message: {},
        },
        "default",
      ),
    ).toBeNull()
  })
})
