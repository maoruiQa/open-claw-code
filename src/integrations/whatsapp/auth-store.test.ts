import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { describe, expect, test } from "vitest"

import {
  maybeRestoreCredsFromBackup,
  readWebSelfId,
  resolveWebCredsBackupPath,
  resolveWebCredsPath,
  webAuthExists,
} from "./auth-store.js"

describe("whatsapp auth store", () => {
  test("restores creds.json from backup when the main file is corrupted", async () => {
    const root = mkdtempSync(join(tmpdir(), "occ-wa-"))
    try {
      mkdirSync(root, { recursive: true })
      writeFileSync(resolveWebCredsPath(root), "{", "utf8")
      writeFileSync(
        resolveWebCredsBackupPath(root),
        JSON.stringify({ me: { id: "15551234567@s.whatsapp.net" } }),
        "utf8",
      )

      maybeRestoreCredsFromBackup(root)

      expect(await webAuthExists(root)).toBe(true)
      expect(readWebSelfId(root).e164).toBe("+15551234567")
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
