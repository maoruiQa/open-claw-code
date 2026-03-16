import { createId } from "../../shared/id.js"
import type { WhatsAppCommand } from "../../shared/types.js"

export interface QueuedWhatsAppCommand extends WhatsAppCommand {
  inboxId: string
  status: "pending" | "acknowledged"
}

export class WhatsAppCommandInbox {
  private readonly commands = new Map<string, QueuedWhatsAppCommand>()

  enqueue(command: WhatsAppCommand): QueuedWhatsAppCommand {
    const queued: QueuedWhatsAppCommand = {
      ...command,
      inboxId: createId("wa_inbox"),
      status: "pending",
    }
    this.commands.set(queued.inboxId, queued)
    return queued
  }

  listPending(): QueuedWhatsAppCommand[] {
    return Array.from(this.commands.values()).filter((command) => command.status === "pending")
  }

  acknowledge(inboxId: string): QueuedWhatsAppCommand {
    const current = this.commands.get(inboxId)
    if (!current) {
      throw new Error(`Unknown WhatsApp inbox id: ${inboxId}`)
    }
    const next: QueuedWhatsAppCommand = {
      ...current,
      status: "acknowledged",
    }
    this.commands.set(inboxId, next)
    return next
  }
}
