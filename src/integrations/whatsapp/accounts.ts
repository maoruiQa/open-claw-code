import { join } from "node:path"

import type {
  OpenCodingClawConfig,
  ResolvedWhatsAppAccount,
} from "../../shared/types.js"

export function listWhatsAppAccountIds(config: OpenCodingClawConfig["whatsapp"]): string[] {
  const configured = Object.keys(config.accounts ?? {})
  const ids = new Set<string>([config.defaultAccount, ...configured])
  return Array.from(ids)
}

export function resolveWhatsAppAccount(
  config: OpenCodingClawConfig["whatsapp"],
  accountId?: string,
): ResolvedWhatsAppAccount {
  const resolvedAccountId = (accountId ?? config.defaultAccount).trim() || config.defaultAccount
  const account = config.accounts?.[resolvedAccountId]
  return {
    accountId: resolvedAccountId,
    enabled: account?.enabled ?? true,
    allowedSenders: account?.allowedSenders ?? config.allowedSenders,
    authDir: account?.authDir ?? join(config.authDir, resolvedAccountId),
    printQrInTerminal: account?.printQrInTerminal ?? config.printQrInTerminal,
    defaultTarget: account?.defaultTarget ?? config.defaultTarget,
    browserLabel: account?.browserLabel ?? config.browserLabel,
  }
}
