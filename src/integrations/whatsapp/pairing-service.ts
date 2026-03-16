import qrcodeTerminal from "qrcode-terminal"

import type {
  OpenCodingClawConfig,
  ResolvedWhatsAppAccount,
  WhatsAppPairedUser,
  WhatsAppPairingPending,
} from "../../shared/types.js"
import { readWebSelfId } from "./auth-store.js"
import { resolveWhatsAppAccount } from "./accounts.js"
import type { WhatsAppInboundMessage } from "./inbound-message.js"
import { jidToE164 } from "./normalize.js"
import type { WhatsAppWebBridge } from "./web-bridge.js"
import { WhatsAppPairingServer } from "./pairing-server.js"
import { WhatsAppPairingStore } from "./pairing-store.js"

function renderQrAscii(value: string): Promise<string> {
  return new Promise((resolve) => {
    qrcodeTerminal.generate(value, { small: true }, (output) => resolve(output))
  })
}

function readPairingCode(body: string): string | undefined {
  const match = body.trim().match(/^pair\s+([a-z0-9-]+)$/i)
  return match?.[1]?.trim()
}

export class WhatsAppPairingService {
  private readonly stores = new Map<string, WhatsAppPairingStore>()

  constructor(
    private readonly config: OpenCodingClawConfig["whatsapp"],
    private readonly bridge: WhatsAppWebBridge,
    private readonly server: WhatsAppPairingServer,
  ) {}

  async startPairing(accountId?: string): Promise<{
    accountId: string
    pending: WhatsAppPairingPending
    url: string
    messageUrl?: string
    qr: string
  }> {
    if (!this.config.pairing.enabled) {
      throw new Error("WhatsApp pairing is disabled in config.")
    }

    const account = resolveWhatsAppAccount(this.config, accountId)
    const pending = this.getStore(account).createPending(this.config.pairing.tokenTtlMinutes)
    const messageUrl = this.buildMessageUrl(account, pending)
    const registration = await this.server.registerPairing(account, pending, messageUrl)
    const qrPayload = messageUrl ?? registration.url
    return {
      accountId: account.accountId,
      pending,
      url: registration.url,
      messageUrl: messageUrl ?? undefined,
      qr: await renderQrAscii(qrPayload),
    }
  }

  listPending(accountId?: string): WhatsAppPairingPending[] {
    if (accountId) {
      return this.getStore(resolveWhatsAppAccount(this.config, accountId)).listPending()
    }

    return this.bridge
      .listAccountIds()
      .flatMap((id) => this.getStore(resolveWhatsAppAccount(this.config, id)).listPending())
  }

  listApproved(accountId?: string): WhatsAppPairedUser[] {
    if (accountId) {
      return this.getStore(resolveWhatsAppAccount(this.config, accountId)).listApproved()
    }

    return this.bridge
      .listAccountIds()
      .flatMap((id) => this.getStore(resolveWhatsAppAccount(this.config, id)).listApproved())
  }

  revoke(accountId: string, sender: string): WhatsAppPairedUser[] {
    return this.getStore(resolveWhatsAppAccount(this.config, accountId)).revokeSender(sender)
  }

  listApprovedSenders(accountId?: string): string[] {
    return this.listApproved(accountId).map((item) => item.sender)
  }

  async tryConsumeInboundPairing(message: WhatsAppInboundMessage): Promise<WhatsAppPairedUser | undefined> {
    const code = readPairingCode(message.body)
    if (!code) {
      return undefined
    }

    const store = this.getStore(resolveWhatsAppAccount(this.config, message.accountId))
    const approved = store.consumeCode({
      code,
      sender: message.sender,
      chatId: message.chatId,
      pushName: message.pushName,
    })
    if (!approved) {
      return undefined
    }

    await this.bridge.sendMessage(
      message.chatId,
      "Pairing approved. You can now send tasks to this account when receive is enabled.",
      message.accountId,
    )
    return approved
  }

  private getStore(account: ResolvedWhatsAppAccount): WhatsAppPairingStore {
    const existing = this.stores.get(account.accountId)
    if (existing) {
      return existing
    }
    const store = new WhatsAppPairingStore(account)
    this.stores.set(account.accountId, store)
    return store
  }

  private buildMessageUrl(
    account: ResolvedWhatsAppAccount,
    pending: WhatsAppPairingPending,
  ): string | null {
    const selfId = readWebSelfId(account.authDir)
    const e164 = selfId.e164 ?? (account.defaultTarget ? jidToE164(account.defaultTarget) : null)
    if (!e164) {
      return null
    }
    const digits = e164.replace(/^\+/, "")
    return `https://wa.me/${digits}?text=${encodeURIComponent(`PAIR ${pending.code}`)}`
  }
}
