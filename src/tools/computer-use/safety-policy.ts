import type { ComputerUseAction, OpenCodingClawConfig } from "../../shared/types.js"
import type { ComputerUseDecision } from "./types.js"

const RISKY_ACTIONS = new Set<ComputerUseAction["type"]>([
  "send-external-message",
  "delete-file",
  "payment-submit",
  "credential-fill",
])

export function evaluateComputerUseAction(
  action: ComputerUseAction,
  config: Pick<OpenCodingClawConfig["computerUse"], "requireConfirmationForRiskyActions">,
): ComputerUseDecision {
  const risky = RISKY_ACTIONS.has(action.type)
  if (!risky) {
    return {
      allowed: true,
      reason: "The action is non-destructive.",
      requiresConfirmation: false,
      action,
    }
  }

  return {
    allowed: !config.requireConfirmationForRiskyActions,
    reason: "The action is risky and requires an explicit approval gate.",
    requiresConfirmation: config.requireConfirmationForRiskyActions,
    action,
  }
}
