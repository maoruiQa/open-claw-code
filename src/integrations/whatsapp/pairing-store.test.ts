import { mkdtempSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, test } from "vitest"

import { WhatsAppPairingStore } from "./pairing-store.js"

const tempDirs: string[] = []

function createAccount() {
  const authDir = mkdtempSync(join(tmpdir(), "open-coding-claw-pairing-"))
  tempDirs.push(authDir)
  writeFileSync(
    join(authDir, "creds.json"),
    JSON.stringify({ me: { id: "491234567890@s.whatsapp.net" } }),
    "utf8",
  )
  return {
    accountId: "default",
    enabled: true,
    allowedSenders: [],
    authDir,
    printQrInTerminal: false,
    browserLabel: ["Open Coding Claw", "plugin", "0.1.0"] as [string, string, string],
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe("whatsapp pairing store", () => {
  test("creates pending codes and approves a sender by code", () => {
    const store = new WhatsAppPairingStore(createAccount())

    const pending = store.createPending(15)
    expect(store.listPending()).toHaveLength(1)

    const approved = store.consumeCode({
      code: pending.code,
      sender: "user@c.us",
      chatId: "user-chat",
      pushName: "User",
    })

    expect(approved).toEqual(
      expect.objectContaining({
        accountId: "default",
        sender: "user@c.us",
        chatId: "user-chat",
      }),
    )
    expect(store.listPending()).toHaveLength(0)
    expect(store.isApprovedSender("user@c.us")).toBe(true)
  })

  test("revokes approved senders", () => {
    const store = new WhatsAppPairingStore(createAccount())
    const pending = store.createPending(15)
    store.consumeCode({
      code: pending.code,
      sender: "user@c.us",
      chatId: "user-chat",
    })

    expect(store.revokeSender("user@c.us")).toHaveLength(1)
    expect(store.isApprovedSender("user@c.us")).toBe(false)
  })
})
