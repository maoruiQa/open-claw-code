import type { ComputerUseAction } from "../../shared/types.js"

export interface ComputerUseDecision {
  allowed: boolean
  reason: string
  requiresConfirmation: boolean
  action: ComputerUseAction
}
