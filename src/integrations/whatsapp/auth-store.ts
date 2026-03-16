import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { mkdir, stat } from "node:fs/promises"
import { join, resolve } from "node:path"

export function resolveWhatsAppAuthDir(authDir: string): string {
  return resolve(authDir)
}

export function ensureWhatsAppAuthDir(authDir: string): string {
  const resolved = resolveWhatsAppAuthDir(authDir)
  mkdirSync(resolved, { recursive: true })
  return resolved
}

export function resolveWebCredsPath(authDir: string): string {
  return join(resolveWhatsAppAuthDir(authDir), "creds.json")
}

export function resolveWebCredsBackupPath(authDir: string): string {
  return join(resolveWhatsAppAuthDir(authDir), "creds.json.bak")
}

export function readCredsJsonRaw(filePath: string): string | null {
  try {
    if (!existsSync(filePath)) {
      return null
    }
    const stats = statSync(filePath)
    if (!stats.isFile() || stats.size <= 1) {
      return null
    }
    return readFileSync(filePath, "utf8")
  } catch {
    return null
  }
}

export function maybeRestoreCredsFromBackup(authDir: string): void {
  try {
    const credsPath = resolveWebCredsPath(authDir)
    const raw = readCredsJsonRaw(credsPath)
    if (raw) {
      JSON.parse(raw)
      return
    }

    const backupPath = resolveWebCredsBackupPath(authDir)
    const backupRaw = readCredsJsonRaw(backupPath)
    if (!backupRaw) {
      return
    }
    JSON.parse(backupRaw)
    writeFileSync(credsPath, backupRaw, "utf8")
  } catch {
    // Keep existing state untouched on restore failures.
  }
}

export async function webAuthExists(authDir: string): Promise<boolean> {
  const resolved = ensureWhatsAppAuthDir(authDir)
  maybeRestoreCredsFromBackup(resolved)
  try {
    const stats = await stat(resolveWebCredsPath(resolved))
    if (!stats.isFile() || stats.size <= 1) {
      return false
    }
    const raw = readFileSync(resolveWebCredsPath(resolved), "utf8")
    JSON.parse(raw)
    return true
  } catch {
    return false
  }
}

export async function logoutWeb(authDir: string): Promise<boolean> {
  const resolved = resolveWhatsAppAuthDir(authDir)
  if (!existsSync(resolved)) {
    return false
  }
  rmSync(resolved, { recursive: true, force: true })
  await mkdir(resolved, { recursive: true })
  return true
}

export function readWebSelfId(authDir: string): { jid: string | null; e164: string | null } {
  try {
    const raw = readFileSync(resolveWebCredsPath(authDir), "utf8")
    const parsed = JSON.parse(raw) as { me?: { id?: string } }
    const jid = parsed.me?.id ?? null
    if (!jid) {
      return { jid: null, e164: null }
    }
    const e164 = `+${jid.replace(/(?::\d+)?@s\.whatsapp\.net$/i, "")}`
    return { jid, e164 }
  } catch {
    return { jid: null, e164: null }
  }
}
