import type { ConnectionState, WASocket } from "@whiskeysockets/baileys"

import type { OpenCodingClawConfig, ResolvedWhatsAppAccount } from "../../shared/types.js"
import { listWhatsAppAccountIds, resolveWhatsAppAccount } from "./accounts.js"
import { ensureWhatsAppAuthDir, readWebSelfId, webAuthExists } from "./auth-store.js"
import { requireActiveWebListener, setActiveWebListener, type ActiveWebListener } from "./active-listener.js"
import { toInboundMessage, type WhatsAppInboundMessage } from "./inbound-message.js"
import { createWaSocket, waitForWaConnection } from "./session.js"
import { normalizeWhatsAppTarget } from "./normalize.js"
import type { WhatsAppPollOption } from "./active-listener.js"

export interface WhatsAppLoginState {
  accountId: string
  linked: boolean
  message: string
  qr?: string
  jid?: string | null
  e164?: string | null
}

export interface WhatsAppWebBridge {
  sendMessage(chatId: string, text: string, accountId?: string): Promise<void>
  sendPoll?(chatId: string, name: string, options: WhatsAppPollOption[], accountId?: string): Promise<void>
  connectIfLinked(accountId?: string): Promise<boolean>
  connectAllLinked(): Promise<void>
  getLoginState(accountId?: string): Promise<WhatsAppLoginState>
  listLoginStates(): Promise<WhatsAppLoginState[]>
  startLogin(accountId?: string): Promise<WhatsAppLoginState>
  setInboundHandler(handler: ((message: WhatsAppInboundMessage) => Promise<void> | void) | null): void
  listAccountIds(): string[]
  resolveDefaultAccountId(): string
}

export class InMemoryWhatsAppWebBridge implements WhatsAppWebBridge {
  readonly sentMessages: Array<{ accountId: string; chatId: string; text: string }> = []
  private inboundHandler: ((message: WhatsAppInboundMessage) => Promise<void> | void) | null = null
  private readonly accountIds: string[]
  private readonly defaultAccountId: string

  constructor(config?: OpenCodingClawConfig["whatsapp"]) {
    this.defaultAccountId = config?.defaultAccount ?? "default"
    this.accountIds = config ? listWhatsAppAccountIds(config) : [this.defaultAccountId]
  }

  async sendMessage(chatId: string, text: string, accountId?: string): Promise<void> {
    this.sentMessages.push({
      accountId: accountId ?? this.defaultAccountId,
      chatId,
      text,
    })
  }

  async getLoginState(accountId?: string): Promise<WhatsAppLoginState> {
    return {
      accountId: accountId ?? this.defaultAccountId,
      linked: true,
      message: "In-memory WhatsApp bridge is active.",
    }
  }

  async listLoginStates(): Promise<WhatsAppLoginState[]> {
    return Promise.all(this.accountIds.map((accountId) => this.getLoginState(accountId)))
  }

  async startLogin(accountId?: string): Promise<WhatsAppLoginState> {
    return {
      accountId: accountId ?? this.defaultAccountId,
      linked: true,
      message: "In-memory WhatsApp bridge does not require login.",
    }
  }

  async connectIfLinked(): Promise<boolean> {
    return true
  }

  async connectAllLinked(): Promise<void> {
    return
  }

  setInboundHandler(handler: ((message: WhatsAppInboundMessage) => Promise<void> | void) | null): void {
    this.inboundHandler = handler
  }

  async emitInbound(message: WhatsAppInboundMessage): Promise<void> {
    await this.inboundHandler?.(message)
  }

  listAccountIds(): string[] {
    return [...this.accountIds]
  }

  resolveDefaultAccountId(): string {
    return this.defaultAccountId
  }
}

function buildActiveListener(sock: WASocket): ActiveWebListener {
  return {
    async sendMessage(to, text) {
      const normalized = normalizeWhatsAppTarget(to)
      if (!normalized) {
        throw new Error(`Invalid WhatsApp target: ${to}`)
      }
      const result = await sock.sendMessage(normalized, { text })
      return {
        messageId: result?.key?.id ?? "unknown",
      }
    },
    async sendPoll(to, name, options) {
      const normalized = normalizeWhatsAppTarget(to)
      if (!normalized) {
        throw new Error(`Invalid WhatsApp target: ${to}`)
      }
      const result = await sock.sendMessage(normalized, {
        poll: {
          name,
          values: options.map((option) => option.optionName),
          selectableCount: 1,
        },
      })
      return {
        messageId: result?.key?.id ?? "unknown",
      }
    },
    async sendComposingTo(to) {
      const normalized = normalizeWhatsAppTarget(to)
      if (!normalized) {
        throw new Error(`Invalid WhatsApp target: ${to}`)
      }
      await sock.sendPresenceUpdate("composing", normalized)
    },
    async close() {
      try {
        sock.ws.close()
      } catch {
        // ignore
      }
    },
  }
}

class SingleAccountBaileysBridge {
  private socket: WASocket | null = null
  private latestQr: string | undefined
  private readonly seenMessageIds = new Set<string>()

  constructor(
    private readonly account: ResolvedWhatsAppAccount,
    private readonly onInbound: (message: WhatsAppInboundMessage) => Promise<void> | void,
  ) {}

  private async ensureSocket(): Promise<WASocket> {
    if (this.socket) {
      return this.socket
    }

    const authDir = ensureWhatsAppAuthDir(this.account.authDir)
    const socket = await createWaSocket(this.account.printQrInTerminal, {
      authDir,
      browserLabel: this.account.browserLabel,
      onQr: (qr) => {
        this.latestQr = qr
      },
    })

    socket.ev.on("connection.update", (update: Partial<ConnectionState>) => {
      if (update.connection === "open") {
        setActiveWebListener(this.account.accountId, buildActiveListener(socket))
      }
      if (update.connection === "close") {
        setActiveWebListener(this.account.accountId, null)
      }
      if (update.qr) {
        this.latestQr = update.qr
      }
    })

    socket.ev.on("messages.upsert", async (event: any) => {
      for (const message of event?.messages ?? []) {
        const inbound = toInboundMessage(message, this.account.accountId)
        if (!inbound || !inbound.messageId || this.seenMessageIds.has(inbound.messageId)) {
          continue
        }
        this.seenMessageIds.add(inbound.messageId)
        await this.onInbound(inbound)
      }
    })

    this.socket = socket
    return socket
  }

  async getLoginState(): Promise<WhatsAppLoginState> {
    const linked = await webAuthExists(this.account.authDir)
    const identity = readWebSelfId(this.account.authDir)
    return {
      accountId: this.account.accountId,
      linked,
      message: linked
        ? "WhatsApp Web credentials are present."
        : "WhatsApp Web is not linked yet.",
      jid: identity.jid,
      e164: identity.e164,
      qr: this.latestQr,
    }
  }

  async connectIfLinked(): Promise<boolean> {
    const linked = await webAuthExists(this.account.authDir)
    if (!linked || !this.account.enabled) {
      return false
    }
    await this.ensureSocket()
    return true
  }

  async startLogin(): Promise<WhatsAppLoginState> {
    const linked = await webAuthExists(this.account.authDir)
    if (linked) {
      const identity = readWebSelfId(this.account.authDir)
      return {
        accountId: this.account.accountId,
        linked: true,
        message: "WhatsApp Web is already linked.",
        jid: identity.jid,
        e164: identity.e164,
      }
    }

    const socket = await this.ensureSocket()
    return Promise.race([
      waitForWaConnection(socket).then<WhatsAppLoginState>(() => {
        const identity = readWebSelfId(this.account.authDir)
        return {
          accountId: this.account.accountId,
          linked: true,
          message: "WhatsApp Web linked successfully.",
          jid: identity.jid,
          e164: identity.e164,
        }
      }),
      new Promise<WhatsAppLoginState>((resolve) => {
        setTimeout(() => {
          resolve({
            accountId: this.account.accountId,
            linked: false,
            message: this.latestQr
              ? "Scan the QR code in WhatsApp Linked Devices."
              : "Waiting for WhatsApp QR code.",
            qr: this.latestQr,
          })
        }, 1500)
      }),
    ])
  }
}

export class BaileysWhatsAppWebBridge implements WhatsAppWebBridge {
  private inboundHandler: ((message: WhatsAppInboundMessage) => Promise<void> | void) | null = null
  private readonly bridges = new Map<string, SingleAccountBaileysBridge>()

  constructor(private readonly config: OpenCodingClawConfig["whatsapp"]) {}

  private resolveAccountId(accountId?: string): string {
    return (accountId ?? this.config.defaultAccount).trim() || this.config.defaultAccount
  }

  private getBridge(accountId?: string): SingleAccountBaileysBridge {
    const resolvedAccountId = this.resolveAccountId(accountId)
    const existing = this.bridges.get(resolvedAccountId)
    if (existing) {
      return existing
    }

    const account = resolveWhatsAppAccount(this.config, resolvedAccountId)
    const bridge = new SingleAccountBaileysBridge(account, async (message) => {
      await this.inboundHandler?.(message)
    })
    this.bridges.set(resolvedAccountId, bridge)
    return bridge
  }

  async sendMessage(chatId: string, text: string, accountId?: string): Promise<void> {
    await this.connectIfLinked(accountId)
    const listener = requireActiveWebListener(this.resolveAccountId(accountId))
    await listener.sendMessage(chatId, text)
  }

  async sendPoll(chatId: string, name: string, options: WhatsAppPollOption[], accountId?: string): Promise<void> {
    await this.connectIfLinked(accountId)
    const listener = requireActiveWebListener(this.resolveAccountId(accountId))
    await listener.sendPoll(chatId, name, options)
  }

  async connectIfLinked(accountId?: string): Promise<boolean> {
    return this.getBridge(accountId).connectIfLinked()
  }

  async connectAllLinked(): Promise<void> {
    await Promise.all(this.listAccountIds().map((accountId) => this.connectIfLinked(accountId)))
  }

  async getLoginState(accountId?: string): Promise<WhatsAppLoginState> {
    return this.getBridge(accountId).getLoginState()
  }

  async listLoginStates(): Promise<WhatsAppLoginState[]> {
    return Promise.all(this.listAccountIds().map((accountId) => this.getLoginState(accountId)))
  }

  async startLogin(accountId?: string): Promise<WhatsAppLoginState> {
    return this.getBridge(accountId).startLogin()
  }

  setInboundHandler(handler: ((message: WhatsAppInboundMessage) => Promise<void> | void) | null): void {
    this.inboundHandler = handler
  }

  listAccountIds(): string[] {
    return listWhatsAppAccountIds(this.config)
  }

  resolveDefaultAccountId(): string {
    return this.config.defaultAccount
  }
}
