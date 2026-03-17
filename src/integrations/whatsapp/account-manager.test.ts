import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, test } from "vitest"

import { createDefaultConfig } from "../../shared/default-config.js"
import { loadOpenCodingClawConfig } from "../../shared/config.js"
import { WhatsAppAccountManager } from "./account-manager.js"

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe("whatsapp account manager", () => {
  test("creates a config file and persists a new account", () => {
    const projectDir = mkdtempSync(join(tmpdir(), "open-coding-claw-account-"))
    tempDirs.push(projectDir)

    const config = createDefaultConfig()
    const manager = new WhatsAppAccountManager(projectDir, config)
    const result = manager.upsertAccount({
      accountId: "ops",
      allowedSenders: ["491234567890@c.us"],
      setAsDefault: true,
    })

    expect(existsSync(result.configPath)).toBe(true)
    expect(result.accountIds).toContain("ops")
    expect(result.defaultAccount).toBe("ops")

    const raw = readFileSync(result.configPath, "utf8")
    expect(raw).toContain('"ops"')

    const reloaded = loadOpenCodingClawConfig(projectDir)
    expect(reloaded.whatsapp.defaultAccount).toBe("ops")
    expect(reloaded.whatsapp.accounts?.ops).toEqual(
      expect.objectContaining({
        allowedSenders: ["491234567890@c.us"],
      }),
    )
  })
})
