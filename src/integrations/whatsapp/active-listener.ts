export interface WhatsAppPollOption {
  optionName: string
}

export interface ActiveWebSendOptions {
  fileName?: string
}

export interface ActiveWebListener {
  sendMessage: (
    to: string,
    text: string,
    mediaBuffer?: Buffer,
    mediaType?: string,
    options?: ActiveWebSendOptions,
  ) => Promise<{ messageId: string }>
  sendPoll: (
    to: string,
    name: string,
    options: WhatsAppPollOption[],
  ) => Promise<{ messageId: string }>
  sendComposingTo: (to: string) => Promise<void>
  close?: () => Promise<void>
}

const DEFAULT_ACCOUNT_ID = "default"
let currentListener: ActiveWebListener | null = null
const listeners = new Map<string, ActiveWebListener>()

function resolveAccountId(accountId?: string | null): string {
  return (accountId ?? "").trim() || DEFAULT_ACCOUNT_ID
}

export function setActiveWebListener(listener: ActiveWebListener | null): void
export function setActiveWebListener(
  accountId: string | null | undefined,
  listener: ActiveWebListener | null,
): void
export function setActiveWebListener(
  accountIdOrListener: string | ActiveWebListener | null | undefined,
  maybeListener?: ActiveWebListener | null,
): void {
  const accountId =
    typeof accountIdOrListener === "string"
      ? resolveAccountId(accountIdOrListener)
      : DEFAULT_ACCOUNT_ID
  const listener =
    typeof accountIdOrListener === "string"
      ? maybeListener ?? null
      : accountIdOrListener ?? null

  if (!listener) {
    listeners.delete(accountId)
  } else {
    listeners.set(accountId, listener)
  }

  if (accountId === DEFAULT_ACCOUNT_ID) {
    currentListener = listener
  }
}

export function getActiveWebListener(accountId?: string | null): ActiveWebListener | null {
  const resolvedAccountId = resolveAccountId(accountId)
  return listeners.get(resolvedAccountId) ?? (resolvedAccountId === DEFAULT_ACCOUNT_ID ? currentListener : null)
}

export function requireActiveWebListener(accountId?: string | null): ActiveWebListener {
  const listener = getActiveWebListener(accountId)
  if (!listener) {
    const resolvedAccountId = resolveAccountId(accountId)
    throw new Error(
      `No active WhatsApp Web listener for account "${resolvedAccountId}". Start login and link the device first.`,
    )
  }
  return listener
}
