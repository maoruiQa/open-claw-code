import { randomUUID } from "node:crypto"
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { join } from "node:path"

import type {
  WhatsAppPairingPending,
  WhatsAppPairedUser,
  ResolvedWhatsAppAccount,
} from "../../shared/types.js"
import { ensureWhatsAppAuthDir } from "./auth-store.js"

interface PairingStoreFile {
  approved: WhatsAppPairedUser[]
  pending: WhatsAppPairingPending[]
}

function readStore(filePath: string): PairingStoreFile {
  try {
    if (!existsSync(filePath)) {
      return { approved: [], pending: [] }
    }
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as PairingStoreFile
    return {
      approved: Array.isArray(parsed.approved) ? parsed.approved : [],
      pending: Array.isArray(parsed.pending) ? parsed.pending : [],
    }
  } catch {
    return { approved: [], pending: [] }
  }
}

function persistStore(filePath: string, store: PairingStoreFile): void {
  writeFileSync(filePath, JSON.stringify(store, null, 2), "utf8")
}

function generatePairingCode(): string {
  return randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()
}

export class WhatsAppPairingStore {
  private readonly filePath: string

  constructor(private readonly account: ResolvedWhatsAppAccount) {
    const authDir = ensureWhatsAppAuthDir(account.authDir)
    this.filePath = join(authDir, "pairing-store.json")
  }

  createPending(ttlMinutes: number): WhatsAppPairingPending {
    const store = this.read()
    const pending: WhatsAppPairingPending = {
      pairingId: `wa_pair_${randomUUID().slice(0, 8)}`,
      accountId: this.account.accountId,
      code: generatePairingCode(),
      token: randomUUID(),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString(),
    }
    store.pending.push(pending)
    persistStore(this.filePath, store)
    return pending
  }

  listPending(): WhatsAppPairingPending[] {
    const now = Date.now()
    const store = this.read()
    const active = store.pending.filter((item) => new Date(item.expiresAt).getTime() > now)
    if (active.length !== store.pending.length) {
      store.pending = active
      persistStore(this.filePath, store)
    }
    return active
  }

  listApproved(): WhatsAppPairedUser[] {
    return this.read().approved
  }

  findPendingByToken(token: string): WhatsAppPairingPending | undefined {
    return this.listPending().find((item) => item.token === token)
  }

  consumeCode(input: {
    code: string
    sender: string
    chatId: string
    pushName?: string
  }): WhatsAppPairedUser | undefined {
    const store = this.read()
    const now = Date.now()
    const index = store.pending.findIndex(
      (item) =>
        item.code.toUpperCase() === input.code.toUpperCase() &&
        new Date(item.expiresAt).getTime() > now,
    )
    if (index === -1) {
      return undefined
    }

    const approved: WhatsAppPairedUser = {
      pairedUserId: `wa_user_${randomUUID().slice(0, 8)}`,
      accountId: this.account.accountId,
      sender: input.sender,
      chatId: input.chatId,
      pushName: input.pushName,
      pairedAt: new Date().toISOString(),
    }
    store.pending.splice(index, 1)
    store.approved = [
      ...store.approved.filter((item) => item.sender !== input.sender),
      approved,
    ]
    persistStore(this.filePath, store)
    return approved
  }

  revokeSender(sender: string): WhatsAppPairedUser[] {
    const store = this.read()
    const removed = store.approved.filter((item) => item.sender === sender)
    if (removed.length === 0) {
      return []
    }
    store.approved = store.approved.filter((item) => item.sender !== sender)
    persistStore(this.filePath, store)
    return removed
  }

  isApprovedSender(sender: string): boolean {
    return this.read().approved.some((item) => item.sender === sender)
  }

  private read(): PairingStoreFile {
    return readStore(this.filePath)
  }
}
