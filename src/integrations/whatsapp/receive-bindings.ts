import type { WhatsAppReceiveBinding } from "../../shared/types.js"

export class WhatsAppReceiveBindings {
  private readonly byAccountId = new Map<string, WhatsAppReceiveBinding>()

  bind(sessionId: string, accountId: string): WhatsAppReceiveBinding {
    const existing = this.byAccountId.get(accountId)
    if (existing && existing.sessionId !== sessionId) {
      throw new Error(
        `WhatsApp account "${accountId}" is already bound to session "${existing.sessionId}".`,
      )
    }

    const binding: WhatsAppReceiveBinding = {
      accountId,
      sessionId,
      enabledAt: new Date().toISOString(),
    }
    this.byAccountId.set(accountId, binding)
    return binding
  }

  unbind(params: { sessionId: string; accountId?: string }): WhatsAppReceiveBinding[] {
    const removed: WhatsAppReceiveBinding[] = []
    for (const [accountId, binding] of this.byAccountId.entries()) {
      if (binding.sessionId !== params.sessionId) {
        continue
      }
      if (params.accountId && accountId !== params.accountId) {
        continue
      }
      this.byAccountId.delete(accountId)
      removed.push(binding)
    }
    return removed
  }

  getBindingForAccount(accountId: string): WhatsAppReceiveBinding | undefined {
    return this.byAccountId.get(accountId)
  }

  listBindings(): WhatsAppReceiveBinding[] {
    return Array.from(this.byAccountId.values())
  }

  listBindingsForSession(sessionId: string): WhatsAppReceiveBinding[] {
    return this.listBindings().filter((binding) => binding.sessionId === sessionId)
  }

  clearSession(sessionId: string): void {
    this.unbind({ sessionId })
  }
}
