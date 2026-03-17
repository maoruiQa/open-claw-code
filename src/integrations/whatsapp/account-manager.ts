import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { applyEdits, modify } from "jsonc-parser"

import { resolveConfigPath } from "../../shared/config.js"
import type { OpenCodingClawConfig, WhatsAppAccountConfig } from "../../shared/types.js"
import { listWhatsAppAccountIds } from "./accounts.js"

const DEFAULT_CONFIG_PATH = join(".opencode", "open-coding-claw.jsonc")
const INITIAL_CONFIG_TEXT = `{
  "whatsapp": {
    "accounts": {}
  }
}
`

function applyJsoncEdit(text: string, path: (string | number)[], value: unknown): string {
  return applyEdits(
    text,
    modify(text, path, value, {
      formattingOptions: {
        insertSpaces: true,
        tabSize: 2,
        eol: "\n",
      },
    }),
  )
}

function sanitizeAccountUpdate(input: {
  enabled?: boolean
  allowedSenders?: string[]
  authDir?: string
  printQrInTerminal?: boolean
  defaultTarget?: string
  browserLabel?: [string, string, string]
}): WhatsAppAccountConfig {
  return Object.fromEntries(
    Object.entries({
      enabled: input.enabled,
      allowedSenders: input.allowedSenders,
      authDir: input.authDir,
      printQrInTerminal: input.printQrInTerminal,
      defaultTarget: input.defaultTarget,
      browserLabel: input.browserLabel,
    }).filter(([, value]) => value !== undefined),
  ) as WhatsAppAccountConfig
}

export class WhatsAppAccountManager {
  constructor(
    private readonly projectDir: string,
    private readonly config: OpenCodingClawConfig,
  ) {}

  upsertAccount(input: {
    accountId: string
    enabled?: boolean
    allowedSenders?: string[]
    authDir?: string
    printQrInTerminal?: boolean
    defaultTarget?: string
    browserLabel?: [string, string, string]
    setAsDefault?: boolean
  }): {
    configPath: string
    accountId: string
    account: WhatsAppAccountConfig
    defaultAccount: string
    accountIds: string[]
  } {
    const accountId = input.accountId.trim()
    if (!accountId) {
      throw new Error("WhatsApp account id is required.")
    }

    const configPath = this.ensureConfigPath()
    const nextUpdate = sanitizeAccountUpdate(input)

    let text = this.readConfigText(configPath)
    text = applyJsoncEdit(text, ["whatsapp", "accounts"], this.config.whatsapp.accounts ?? {})

    const currentAccount = this.config.whatsapp.accounts?.[accountId] ?? {}
    const nextAccount = {
      ...currentAccount,
      ...nextUpdate,
    }

    text = applyJsoncEdit(text, ["whatsapp", "accounts", accountId], nextAccount)

    if (input.setAsDefault) {
      text = applyJsoncEdit(text, ["whatsapp", "defaultAccount"], accountId)
      this.config.whatsapp.defaultAccount = accountId
    }

    mkdirSync(dirname(configPath), { recursive: true })
    writeFileSync(configPath, text, "utf8")

    this.config.whatsapp.accounts ??= {}
    this.config.whatsapp.accounts[accountId] = nextAccount

    return {
      configPath,
      accountId,
      account: nextAccount,
      defaultAccount: this.config.whatsapp.defaultAccount,
      accountIds: listWhatsAppAccountIds(this.config.whatsapp),
    }
  }

  private ensureConfigPath(): string {
    return resolveConfigPath(this.projectDir) ?? join(this.projectDir, DEFAULT_CONFIG_PATH)
  }

  private readConfigText(configPath: string): string {
    if (existsSync(configPath)) {
      return readFileSync(configPath, "utf8")
    }

    mkdirSync(dirname(configPath), { recursive: true })
    writeFileSync(configPath, INITIAL_CONFIG_TEXT, "utf8")
    return INITIAL_CONFIG_TEXT
  }
}
